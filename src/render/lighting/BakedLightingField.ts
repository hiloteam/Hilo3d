import { CLAMP_TO_EDGE, NEAREST, RGBA } from '../../constants/webgl';
import { HALF_FLOAT, RGBA16F } from '../../constants/webgl2';
import Texture from '../../texture/Texture';
import UniformBuffer from '../UniformBuffer';
import { registerUniformBlockBinding } from '../ubo/UniformBlockBindings';
import { createStd140Layout } from '../ubo/Std140Layout';
import { parseBakedCellLighting, type BakedCellLighting } from './BakedCellLighting';

const layout = createStd140Layout({
    u_bakedCellMin: { type: 'vec4', arrayLength: 2 },
    u_bakedCellMax: { type: 'vec4', arrayLength: 2 },
    u_bakedCellGrid: { type: 'vec4', arrayLength: 2 }
});

// Input validation caps values at the largest finite binary16 number. Subnormals have
// a fixed 2^-24 step; normal values carry an implicit leading one and ten fraction bits.
function positiveHalf(value: number): number {
    if (value < 2 ** -14) return Math.round(value * 2 ** 24);
    const exponent = Math.floor(Math.log2(value));
    return (exponent + 14) * 1024 + Math.round(value * 2 ** (10 - exponent));
}

function atlas(image: Uint16Array, width: number, height: number): Texture<Uint16Array> {
    return new Texture({
        image,
        width,
        height,
        format: RGBA,
        internalFormat: RGBA16F,
        type: HALF_FLOAT,
        magFilter: NEAREST,
        minFilter: NEAREST,
        wrapS: CLAMP_TO_EDGE,
        wrapT: CLAMP_TO_EDGE
    });
}

function pack(cell: BakedCellLighting): Texture<Uint16Array> {
    const texels = cell.visibility.length;
    const width = Math.min(256, texels);
    const height = Math.ceil(texels / width);
    const data = new Uint16Array(width * height * 4);
    for (let texel = 0; texel < texels; texel++) {
        for (let channel = 0; channel < 3; channel++) {
            data[texel * 4 + channel] = positiveHalf(cell.irradiance[texel * 3 + channel] ?? 0);
        }
        data[texel * 4 + 3] = positiveHalf(cell.visibility[texel] ?? 0);
    }
    return atlas(data, width, height);
}

// A culled mesh may retain its last resolved texture identities until its next prepare.
// Release their CPU pixels now as well as their submission-fenced native allocations.
function retireAtlases(textures: readonly Texture<Uint16Array>[]): void {
    const failures: unknown[] = [];
    for (const texture of textures) {
        try {
            texture.destroy();
        } catch (error) {
            failures.push(error);
        } finally {
            texture.image = null;
        }
    }
    if (failures.length) throw new AggregateError(failures, 'Baked atlas retirement failed');
}

interface ResidentCell {
    readonly source: BakedCellLighting;
    readonly bounds: Pick<BakedCellLighting, 'id' | 'min' | 'max' | 'dimensions'>;
    readonly texture: Texture<Uint16Array>;
}

/**
 * A shared, portable diffuse probe field. Assign the field to every moving PBR receiver in
 * the active region. Each resident cell owns one nearest-filtered RGBA16F atlas, independent
 * of viewport resolution and shared by all its receivers.
 */
export class BakedLightingField {
    readonly #block = new UniformBuffer(layout);
    readonly #empty = atlas(new Uint16Array(4), 1, 1);
    #cells: readonly ResidentCell[] = [];
    #destroyed = false;

    constructor() {
        // Reserve a flat binding only when this optional feature is used. Applications
        // that registered explicit custom bindings before construction retain their slots.
        registerUniformBlockBinding('BakedCellLightingBlock');
    }

    /**
     * Between frames, replace the active cell and optional neighbor together. Adjacent cells blend across half a
     * probe spacing on either side. Reuse immutable input objects to retain unchanged atlases.
     * An empty list restores ordinary environment lighting for probe receivers.
     */
    setCells(cells: readonly BakedCellLighting[]): void {
        if (this.#destroyed) throw new Error('BakedLightingField is destroyed');
        const candidate: unknown = cells;
        if (!Array.isArray(candidate) || cells.length > 2)
            throw new RangeError('BakedLightingField accepts up to two resident cells');
        if (
            this.#cells.length === cells.length &&
            this.#cells.every((entry, i) => entry.source === cells[i])
        )
            return;

        const next: ResidentCell[] = [];
        try {
            for (const source of cells) {
                const resident = this.#cells.find(entry => entry.source === source);
                if (resident) {
                    next.push(resident);
                } else {
                    const cell = parseBakedCellLighting(source);
                    const { id, min, max, dimensions } = cell;
                    for (const axis of [0, 1, 2] as const) {
                        if (Math.fround(max[axis]) <= Math.fround(min[axis]))
                            throw new RangeError('Baked cell bounds collapse at render precision');
                    }
                    next.push({
                        source,
                        bounds: { id, min, max, dimensions },
                        texture: pack(cell)
                    });
                }
            }
            if (next.length === 2 && next[0]?.bounds.id === next[1]?.bounds.id)
                throw new TypeError('BakedLightingField needs distinct resident cell IDs');
        } catch (error) {
            for (const cell of next) if (!this.#cells.includes(cell)) cell.texture.destroy();
            throw error;
        }
        const minimum = new Float32Array(8);
        const maximum = new Float32Array(8);
        const grid = new Float32Array(8);
        for (const [i, entry] of next.entries()) {
            minimum.set(entry.bounds.min, i * 4);
            maximum.set(entry.bounds.max, i * 4);
            grid.set(entry.bounds.dimensions, i * 4);
        }
        this.#block.set('u_bakedCellMin', minimum);
        this.#block.set('u_bakedCellMax', maximum);
        this.#block.set('u_bakedCellGrid', grid);
        const previous = this.#cells;
        this.#cells = next;
        retireAtlases(previous.filter(cell => !next.includes(cell)).map(cell => cell.texture));
    }

    /** Bytes of resident probe atlas texels, including row padding and the shared empty texel. */
    get residentBytes(): number {
        return this.#destroyed
            ? 0
            : this.#cells.reduce(
                  (bytes, cell) => bytes + cell.texture.width * cell.texture.height * 8,
                  8
              );
    }

    /** @internal Per-field std140 material binding. */
    get buffer(): UniformBuffer {
        if (this.#destroyed) throw new Error('BakedLightingField is destroyed');
        return this.#block;
    }

    /** @internal Logical texture sampled by either backend. */
    texture(index: 0 | 1): Texture<Uint16Array> {
        if (this.#destroyed) throw new Error('BakedLightingField is destroyed');
        return this.#cells[index]?.texture ?? this.#empty;
    }

    /** Release resident textures through the renderer’s submission-aware texture lifetime. */
    destroy(): void {
        if (this.#destroyed) return;
        this.#destroyed = true;
        const textures = this.#cells.map(cell => cell.texture);
        this.#cells = [];
        retireAtlases([...textures, this.#empty]);
    }
}

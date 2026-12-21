import Mesh from '../core/Mesh';
import Node from '../core/Node';
import BasicMaterial from '../material/BasicMaterial';
import type MaterialInstance from '../material/MaterialInstance';
import type Vector3 from '../math/Vector3';
import Geometry from './Geometry';
import GeometryData from './GeometryData';

/** A terrain paint layer blended in linear light at original height samples. */
export interface TerrainLayer {
    /** Linear RGB albedo. */
    readonly color: readonly [number, number, number];
    /** Nonnegative paint weight. Slope is the horizontal rise per unit of run. */
    readonly weight: (x: number, z: number, height: number, slope: number) => number;
}

/** Square height map, row-major from negative to positive Z. One unit is one world unit. */
export interface HeightfieldTerrainOptions {
    /** (N + 1)² samples including the outer edges. Copied during construction. */
    readonly heights: Float32Array;
    /** Side length, centered at the local origin. */
    readonly size: number;
    /** Cells along one tile edge. Must evenly divide N. */
    readonly tileCells?: number;
    /** Increasing distances to a tile's nearest point. Each step doubles the sample stride. */
    readonly lodDistances?: readonly number[];
    /** Material consuming linear vertex colors. Defaults to Lambert. */
    readonly material?: MaterialInstance;
    /** Layer weights are normalized per vertex. Zero coverage selects the first layer. */
    readonly layers: readonly TerrainLayer[];
}

/** Deterministic, tiled vegetation batching for static indexed prototypes. */
export interface VegetationScatterOptions {
    /** Indexed triangle prototype. Positions and normals must be tightly packed float3. */
    readonly geometry: Geometry;
    /** Material shared by the batch. Use wind with a vertex-colored BasicMaterial. */
    readonly material: MaterialInstance;
    /** Maximum candidate count over the whole field, before filtering. */
    readonly count: number;
    /** Deterministic uint32 seed. */
    readonly seed: number;
    /** Optional probability at each candidate, in [0,1]. */
    readonly density?: (x: number, z: number, height: number, slope: number) => number;
    /** Uniform scale interval. */
    readonly scale?: readonly [number, number];
    /** Default linear color for a prototype without vertex color. */
    readonly tint?: readonly [number, number, number];
    /** Optional camera distance after which only every fourth instance remains. */
    readonly thinDistance?: number;
    /** Optional distance to stop drawing a cell. */
    readonly maxDistance?: number;
    /** Cast into the shared atlas. Defaults to false for grass. */
    readonly castShadows?: boolean;
}

interface Tile {
    x: number;
    z: number;
    levels: Mesh[];
    distances: readonly number[];
    active: number;
}
interface Plant {
    x: number;
    y: number;
    z: number;
    angle: number;
    size: number;
    tint: number;
}

function positive(n: number, label: string): number {
    if (!Number.isFinite(n) || n <= 0) throw new RangeError(`Invalid ${label}`);
    return n;
}
function indices(values: number[], count: number): GeometryData {
    return new GeometryData(count > 65535 ? new Uint32Array(values) : new Uint16Array(values), 1);
}
function packed(stream: GeometryData | null, count: number, size: number): Float32Array {
    if (
        stream?.size !== size ||
        stream.count !== count ||
        !(stream.data instanceof Float32Array) ||
        stream.data.length !== count * size ||
        stream.offset !== 0 ||
        (stream.stride !== 0 && stream.stride !== size * 4)
    )
        throw new TypeError('Vegetation requires tightly packed float vertex attributes');
    return stream.data;
}

function batch(
    source: Geometry,
    plants: readonly Plant[],
    stride: number,
    tint: readonly number[]
): Geometry {
    const count = source.vertices?.count ?? 0;
    const vertex = packed(source.vertices, count, 3),
        normal = packed(source.normals, count, 3);
    const channels = source.colors?.size ?? 3;
    if (channels !== 3 && channels !== 4)
        throw new RangeError('Vegetation colors must be RGB or RGBA');
    const color = source.colors ? packed(source.colors, count, channels) : null;
    const texcoord = source.uvs ? packed(source.uvs, count, 2) : null;
    const index = source.indices?.data;
    if (!index?.length || index.length % 3 !== 0)
        throw new TypeError('Vegetation requires indexed triangles');
    for (const i of index)
        if (!Number.isInteger(i) || i < 0 || i >= count)
            throw new RangeError('Invalid vegetation index');
    const n = Math.ceil(plants.length / stride);
    const vertices = new Float32Array(n * count * 3),
        normals = new Float32Array(n * count * 3),
        colors = new Float32Array(n * count * 4);
    const uv = texcoord ? new Float32Array(n * count * 2) : null;
    const faces =
        n * count > 65535 ? new Uint32Array(index.length * n) : new Uint16Array(index.length * n);
    let low = Infinity,
        high = -Infinity;
    for (let i = 1; i < vertex.length; i += 3) {
        low = Math.min(low, vertex[i] ?? 0);
        high = Math.max(high, vertex[i] ?? 0);
    }
    for (let j = 0; j < n; j++) {
        const plant = plants[j * stride];
        if (!plant) throw new Error('Missing vegetation sample');
        const c = Math.cos(plant.angle),
            s = Math.sin(plant.angle);
        for (let i = 0; i < count; i++) {
            const a = i * 3,
                b = (j * count + i) * 3,
                k = (j * count + i) * 4;
            const x = vertex[a] ?? 0,
                y = vertex[a + 1] ?? 0,
                z = vertex[a + 2] ?? 0;
            vertices[b] = plant.x + (c * x + s * z) * plant.size;
            vertices[b + 1] = plant.y + y * plant.size;
            vertices[b + 2] = plant.z + (c * z - s * x) * plant.size;
            normals[b] = c * (normal[a] ?? 0) + s * (normal[a + 2] ?? 0);
            normals[b + 1] = normal[a + 1] ?? 0;
            normals[b + 2] = c * (normal[a + 2] ?? 0) - s * (normal[a] ?? 0);
            for (let ch = 0; ch < 3; ch++)
                colors[k + ch] = (color?.[i * channels + ch] ?? tint[ch] ?? 1) * plant.tint;
            colors[k + 3] =
                channels === 4
                    ? (color?.[i * 4 + 3] ?? 0)
                    : ((y - low) / Math.max(high - low, 0.001)) ** 2;
        }
        if (texcoord && uv) uv.set(texcoord, j * count * 2);
        for (let i = 0; i < index.length; i++)
            faces[j * index.length + i] = (index[i] ?? 0) + j * count;
    }
    return new Geometry({
        vertices: new GeometryData(vertices, 3),
        normals: new GeometryData(normals, 3),
        colors: new GeometryData(colors, 4),
        indices: new GeometryData(faces, 1),
        uvs: uv ? new GeometryData(uv, 2) : null
    });
}

/**
 * Reusable terrain and vegetation with prebuilt tile LODs. Attach root to the scene.
 * No vertex uploads are required for wind or changing camera distance after warmup.
 */
export class HeightfieldTerrain {
    /** Terrain and vegetation root. Positions passed to this API are root-local. */
    readonly root = new Node();
    readonly #heights: Float32Array;
    readonly #cells: number;
    readonly #size: number;
    readonly #tileSize: number;
    readonly #across: number;
    readonly #tiles: Tile[] = [];

    constructor(options: Readonly<HeightfieldTerrainOptions>) {
        this.#size = positive(options.size, 'terrain size');
        const cells = Math.sqrt(options.heights.length) - 1;
        const tile = options.tileCells ?? Math.min(32, cells);
        const distances = Object.freeze([...(options.lodDistances ?? [])]);
        if (
            !Number.isInteger(cells) ||
            cells < 1 ||
            cells > 2048 ||
            !Number.isInteger(tile) ||
            tile < 1 ||
            cells % tile ||
            tile > 256 ||
            distances.length > 6 ||
            tile % 2 ** distances.length !== 0 ||
            cells / tile > 64 ||
            distances.some((d, i) => !Number.isFinite(d) || d <= (distances[i - 1] ?? 0))
        )
            throw new RangeError('Invalid terrain grid, tile or LOD distances');
        if (
            !options.layers.length ||
            !options.heights.every(Number.isFinite) ||
            options.layers.some(
                layer =>
                    !layer.color.every(
                        channel => Number.isFinite(channel) && channel >= 0 && channel <= 65504
                    )
            )
        )
            throw new RangeError('Terrain requires finite heights and paint layers');
        this.#cells = cells;
        this.#heights = options.heights.slice();
        this.#across = cells / tile;
        this.#tileSize = this.#size / this.#across;
        const material = options.material ?? new BasicMaterial({ lightType: 'LAMBERT' });
        const step = this.#size / cells;
        const colors = new Float32Array(options.heights.length * 3);
        const normals = new Float32Array(colors.length);
        for (let row = 0; row <= cells; row++)
            for (let col = 0; col <= cells; col++) {
                const i = row * (cells + 1) + col;
                const x = col * step - this.#size / 2,
                    z = row * step - this.#size / 2;
                const dx = (this.heightAt(x - step, z) - this.heightAt(x + step, z)) / (2 * step);
                const dz = (this.heightAt(x, z - step) - this.heightAt(x, z + step)) / (2 * step);
                const slope = Math.hypot(dx, dz),
                    len = Math.hypot(1, slope);
                normals[3 * i] = dx / len;
                normals[3 * i + 1] = 1 / len;
                normals[3 * i + 2] = dz / len;
                let total = 0;
                for (const layer of options.layers) {
                    const w = layer.weight(x, z, this.#heights[i] ?? 0, slope);
                    if (!Number.isFinite(w) || w < 0)
                        throw new RangeError('Invalid terrain layer weight');
                    total += w;
                    for (let c = 0; c < 3; c++)
                        colors[3 * i + c] = (colors[3 * i + c] ?? 0) + w * (layer.color[c] ?? 0);
                }
                for (let c = 0; c < 3; c++)
                    colors[3 * i + c] =
                        total > 0
                            ? (colors[3 * i + c] ?? 0) / total
                            : (options.layers[0]?.color[c] ?? 0);
            }
        for (let tz = 0; tz < cells; tz += tile)
            for (let tx = 0; tx < cells; tx += tile) {
                const levels: Mesh[] = [];
                for (let level = 0; level <= distances.length; level++) {
                    const stride = 2 ** level,
                        n = tile / stride;
                    const pos: number[] = [],
                        norm: number[] = [],
                        rgb: number[] = [],
                        uv: number[] = [],
                        faces: number[] = [];
                    const add = (a: number, b: number): void => {
                        const x = tx + a * stride,
                            z = tz + b * stride,
                            id = z * (cells + 1) + x;
                        pos.push(
                            x * step - this.#size / 2,
                            this.#heights[id] ?? 0,
                            z * step - this.#size / 2
                        );
                        for (let c = 0; c < 3; c++) {
                            norm.push(normals[id * 3 + c] ?? 0);
                            rgb.push(colors[id * 3 + c] ?? 0);
                        }
                        uv.push(x / cells, z / cells);
                    };
                    for (let z = 0; z <= n; z++)
                        for (let x = 0; x <= n; x++) {
                            add(x, z);
                            if (x < n && z < n) {
                                const i = z * (n + 1) + x;
                                faces.push(i, i + n + 1, i + 1, i + 1, i + n + 1, i + n + 2);
                            }
                        }
                    // Vertical skirts bridge nonmatching perimeter samples without a frame-time rebuild.
                    if (distances.length) {
                        const ring: number[] = [];
                        for (let a = 0; a < n; a++) ring.push(a);
                        for (let b = 0; b < n; b++) ring.push(b * (n + 1) + n);
                        for (let a = n; a > 0; a--) ring.push(n * (n + 1) + a);
                        for (let b = n; b > 0; b--) ring.push(b * (n + 1));
                        const base = pos.length / 3;
                        // A shared edge can have an arbitrarily tall peak between coarse samples.
                        // Cover the full range on this tile's boundary, even at the coarsest LOD.
                        let bottom = Infinity;
                        for (let j = 0; j <= tile; j++) {
                            const start = tz * (cells + 1) + tx;
                            bottom = Math.min(
                                bottom,
                                this.#heights[start + j] ?? Infinity,
                                this.#heights[start + tile * (cells + 1) + j] ?? Infinity,
                                this.#heights[start + j * (cells + 1)] ?? Infinity,
                                this.#heights[start + j * (cells + 1) + tile] ?? Infinity
                            );
                        }
                        ring.forEach((id, k) => {
                            const next = (k + 1) % ring.length;
                            add(id % (n + 1), Math.floor(id / (n + 1)));
                            pos[pos.length - 2] = bottom - step;
                            const end = ring[next] ?? 0;
                            faces.push(id, end, base + k, base + k, end, base + next);
                        });
                    }
                    const geometry = new Geometry({
                        vertices: new GeometryData(new Float32Array(pos), 3),
                        normals: new GeometryData(new Float32Array(norm), 3),
                        colors: new GeometryData(new Float32Array(rgb), 3),
                        uvs: new GeometryData(new Float32Array(uv), 2),
                        indices: indices(faces, pos.length / 3)
                    });
                    levels.push(
                        new Mesh({ geometry, material, visible: level === 0 }).addTo(this.root)
                    );
                }
                this.#tiles.push({
                    x: (tx + tile / 2) * step - this.#size / 2,
                    z: (tz + tile / 2) * step - this.#size / 2,
                    levels,
                    distances,
                    active: 0
                });
            }
    }

    /** Exact height on the two full-resolution triangles of a cell. Queries clamp to field edges. */
    heightAt(x: number, z: number): number {
        const n = this.#cells;
        const u = Math.min(n, Math.max(0, (x / this.#size + 0.5) * n)),
            v = Math.min(n, Math.max(0, (z / this.#size + 0.5) * n));
        const c = Math.min(n - 1, Math.floor(u)),
            r = Math.min(n - 1, Math.floor(v)),
            i = r * (n + 1) + c;
        const a = u - c,
            b = v - r;
        const h00 = this.#heights[i] ?? 0,
            h10 = this.#heights[i + 1] ?? 0,
            h01 = this.#heights[i + n + 1] ?? 0,
            h11 = this.#heights[i + n + 2] ?? 0;
        return a + b <= 1
            ? h00 + (h10 - h00) * a + (h01 - h00) * b
            : h11 + (h01 - h11) * (1 - a) + (h10 - h11) * (1 - b);
    }

    /** Merge a seeded distribution into bounded per-tile batches. Returns admitted plant count. */
    scatter(options: Readonly<VegetationScatterOptions>): number {
        const { count, seed, geometry, material } = options;
        const [min, max] = options.scale ?? [1, 1];
        if (
            !Number.isSafeInteger(count) ||
            count < 0 ||
            count > 1e6 ||
            !Number.isInteger(seed) ||
            seed < 0 ||
            seed > 0xffffffff ||
            !geometry.vertices ||
            count * geometry.vertices.count > 4e6 ||
            count * (geometry.indices?.count ?? 0) > 24e6 ||
            !Number.isFinite(max) ||
            max < positive(min, 'scale')
        )
            throw new RangeError('Invalid vegetation seed, scale or geometry budget');
        const distances: number[] = [];
        if (options.thinDistance !== undefined)
            distances.push(positive(options.thinDistance, 'thin distance'));
        if (options.maxDistance !== undefined) {
            if (positive(options.maxDistance, 'max distance') <= (options.thinDistance ?? 0))
                throw new RangeError('Vegetation distances must increase');
            distances.push(options.maxDistance);
        }
        let state = seed;
        const random = (): number => {
            state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
            return state / 4294967296;
        };
        const groups = new Map<number, Plant[]>();
        const step = this.#size / this.#cells;
        let admitted = 0;
        for (let i = 0; i < count; i++) {
            const u = random(),
                v = random(),
                x = (u - 0.5) * this.#size,
                z = (v - 0.5) * this.#size,
                y = this.heightAt(x, z);
            const slope =
                Math.hypot(
                    this.heightAt(x + step, z) - this.heightAt(x - step, z),
                    this.heightAt(x, z + step) - this.heightAt(x, z - step)
                ) /
                (2 * step);
            const density = options.density?.(x, z, y, slope) ?? 1;
            if (!(density >= 0 && density <= 1)) throw new RangeError('Invalid vegetation density');
            const roll = random(),
                angle = random() * Math.PI * 2,
                size = min + random() * (max - min),
                tint = 0.79 + 0.35 * random();
            if (roll >= density) continue;
            const id = Math.floor(v * this.#across) * this.#across + Math.floor(u * this.#across);
            const list = groups.get(id) ?? [];
            list.push({ x, y, z, angle, size, tint });
            groups.set(id, list);
            admitted++;
        }
        for (const [id, plants] of groups) {
            const tile = this.#tiles[id];
            if (!tile) throw new Error('Missing terrain cell');
            const levels = (options.thinDistance === undefined ? [1] : [1, 4]).map(stride => {
                const group = batch(geometry, plants, stride, options.tint ?? [1, 1, 1]);
                return new Mesh({
                    geometry: group,
                    material,
                    visible: stride === 1,
                    castShadows: options.castShadows ?? false
                }).addTo(this.root);
            });
            this.#tiles.push({ x: tile.x, z: tile.z, levels, distances, active: 0 });
        }
        return admitted;
    }

    /** Apply a 10% hysteresis band to distance transitions. Returns the number of visible tiles. */
    updateLOD(eye: Pick<Vector3, 'x' | 'z'>): number {
        let visible = 0;
        for (const tile of this.#tiles) {
            const d = Math.hypot(
                Math.max(Math.abs(eye.x - tile.x) - this.#tileSize / 2, 0),
                Math.max(Math.abs(eye.z - tile.z) - this.#tileSize / 2, 0)
            );
            let level = tile.active;
            while (level < tile.distances.length && d > (tile.distances[level] ?? Infinity) * 1.05)
                level++;
            while (level > 0 && d < (tile.distances[level - 1] ?? 0) * 0.95) level--;
            if (tile.active !== level) {
                const last = tile.levels[tile.active],
                    next = tile.levels[level];
                if (last) last.visible = false;
                if (next) next.visible = true;
                tile.active = level;
            }
            if (tile.levels[level]) visible++;
        }
        return visible;
    }
}

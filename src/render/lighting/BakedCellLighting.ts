import {
    grid,
    id,
    integer,
    list,
    MAX_LIGHTMAP_TEXELS,
    numberIn,
    object,
    uniqueIds
} from './lightingData';

/** World-space XYZ or linear RGB. */
export type BakedLightingVec3 = readonly [number, number, number];

/** A linear RGBA8 RGBD lightmap, row-major from the top left; decoded RGB is RGB divided by alpha. */
export interface BakedCellLightmap {
    readonly id: string;
    readonly width: number;
    readonly height: number;
    readonly rgbd: readonly number[];
}

/** Versioned, independently loadable cell. Probe index is x + nx * (y + ny * z). */
export interface BakedCellLighting {
    readonly version: 1;
    readonly id: string;
    readonly min: BakedLightingVec3;
    readonly max: BakedLightingVec3;
    /** Inclusive grid endpoints. Each dimension is 2–32, with up to 4096 probes per cell. */
    readonly dimensions: BakedLightingVec3;
    /** Six RGB lobes per probe in +X, -X, +Y, -Y, +Z, -Z order. Units are diffuse irradiance / π. */
    readonly irradiance: readonly number[];
    /** Six nearest axial blocker distances per probe, in world units and the same lobe order. */
    readonly visibility: readonly number[];
    readonly lightmaps: readonly BakedCellLightmap[];
}

function numbers(value: unknown, length: number, byte = false): number[] {
    const input = list(value, length, 'lighting payload');
    if (input.length !== length) throw new RangeError('incorrect cell lighting payload length');
    return Array.from(input, n =>
        byte ? integer(n, 0, 255, 'RGBD byte') : numberIn(n, 0, 65504, 'probe value')
    );
}

/** Validate untrusted JSON, enforce the v1 budgets and return an independent snapshot. */
export function parseBakedCellLighting(value: unknown): BakedCellLighting {
    const input = object(value, 'baked cell lighting');
    if (input['version'] !== 1) throw new RangeError('unsupported baked cell lighting version');
    const bounds = grid(input);
    const [nx, ny, nz] = bounds.dimensions;
    let texels = 0;
    const lightmaps = Array.from(list(input['lightmaps'], 64, 'lightmaps'), element => {
        const map = object(element, 'lightmap');
        const width = integer(map['width'], 1, 1024, 'lightmap width');
        const height = integer(map['height'], 1, 1024, 'lightmap height');
        texels += width * height;
        if (texels > MAX_LIGHTMAP_TEXELS)
            throw new RangeError('cell lightmap texel budget exceeded');
        const rgbd = numbers(map['rgbd'], width * height * 4, true);
        for (let i = 3; i < rgbd.length; i += 4)
            if (rgbd[i] === 0) throw new RangeError('RGBD divisor must be positive');
        return { id: id(map['id']), width, height, rgbd };
    });
    uniqueIds(
        lightmaps.map(map => map.id),
        'lightmap'
    );
    return {
        version: 1,
        id: id(input['id']),
        ...bounds,
        irradiance: numbers(input['irradiance'], nx * ny * nz * 18),
        visibility: numbers(input['visibility'], nx * ny * nz * 6),
        lightmaps
    };
}

/** Reference sampler for a single cell. Trilinear weights reject probes behind any axial blocker. */
export function sampleBakedCellLighting(
    cell: BakedCellLighting,
    position: BakedLightingVec3,
    normal: BakedLightingVec3
): BakedLightingVec3 {
    const { min, max, dimensions } = cell;
    const length = Math.hypot(...normal);
    if (!Number.isFinite(length) || length === 0 || !position.every(Number.isFinite))
        return [0, 0, 0];
    const axes = [0, 1, 2] as const;
    if (axes.some(a => position[a] < min[a] || position[a] > max[a])) return [0, 0, 0];
    const spacing = axes.map(a => (max[a] - min[a]) / (dimensions[a] - 1));
    const coordinate = axes.map(a => (position[a] - min[a]) / (spacing[a] ?? 1));
    const base = axes.map(a =>
        Math.min(dimensions[a] - 2, Math.max(0, Math.floor(coordinate[a] ?? 0)))
    );
    const color = [0, 0, 0];
    let total = 0;
    for (let corner = 0; corner < 8; corner++) {
        let probe = 0;
        let stride = 1;
        let weight = 1;
        const offset = [0, 0, 0];
        for (const a of axes) {
            const upper = (corner >> a) & 1;
            const i = (base[a] ?? 0) + upper;
            const t = (coordinate[a] ?? 0) - (base[a] ?? 0);
            weight *= upper === 1 ? t : 1 - t;
            probe += i * stride;
            stride *= dimensions[a];
            offset[a] = position[a] - (min[a] + i * (spacing[a] ?? 1));
        }
        if (
            weight <= 0 ||
            axes.some(a => {
                const delta = offset[a] ?? 0;
                return (
                    Math.abs(delta) >
                    (cell.visibility[probe * 6 + 2 * a + (delta < 0 ? 1 : 0)] ?? 0) +
                        Math.max(1e-5, Math.abs(delta) * 0.0005)
                );
            })
        )
            continue;
        total += weight;
        for (const a of axes) {
            const component = normal[a] / length;
            const first = (probe * 6 + 2 * a + (component < 0 ? 1 : 0)) * 3;
            for (const c of axes)
                color[c] =
                    (color[c] ?? 0) +
                    weight * component * component * (cell.irradiance[first + c] ?? 0);
        }
    }
    return total > 0
        ? [(color[0] ?? 0) / total, (color[1] ?? 0) / total, (color[2] ?? 0) / total]
        : [0, 0, 0];
}

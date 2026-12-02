import type { BakedCellLighting, BakedCellLightmap, BakedLightingVec3 } from './BakedCellLighting';
import {
    grid,
    id,
    integer,
    list,
    MAX_LIGHTMAP_TEXELS,
    numberIn,
    object,
    uniqueIds,
    vector
} from './lightingData';
import { createBakeScene } from './CellLightingTransport';
import { sha256 } from '../../utils/sha256';

/** Opaque, two-sided static transport triangle; albedo is linear reflectance in [0,1]. */
export interface CellLightingTriangle {
    readonly a: BakedLightingVec3;
    readonly b: BakedLightingVec3;
    readonly c: BakedLightingVec3;
    readonly albedo: BakedLightingVec3;
    readonly emission?: BakedLightingVec3;
}

/** Static point emitter with linear RGB radiant intensity and inverse-square attenuation. */
export interface CellLightingPointLight {
    readonly position: BakedLightingVec3;
    readonly intensity: BakedLightingVec3;
    /** Match the runtime PBR falloff in world units. Zero has unlimited reach. Omit for an ideal inverse-square emitter. */
    readonly range?: number;
}

/** Planar top-left UV chart. Texel centers use origin + U * u + V * v, in world space. */
export interface CellLightingSurface {
    readonly id: string;
    readonly width: number;
    readonly height: number;
    readonly origin: BakedLightingVec3;
    readonly u: BakedLightingVec3;
    readonly v: BakedLightingVec3;
    readonly normal: BakedLightingVec3;
}

/** All authoring inputs for one cell. Neighbor IDs explicitly name additional static transport sources. */
export interface CellLightingBakeInput {
    readonly id: string;
    readonly min: BakedLightingVec3;
    readonly max: BakedLightingVec3;
    readonly dimensions: BakedLightingVec3;
    readonly neighbors: readonly string[];
    readonly triangles: readonly CellLightingTriangle[];
    readonly lights: readonly CellLightingPointLight[];
    /** Incoming diffuse environment radiance on a ray miss. */
    readonly sky: BakedLightingVec3;
    readonly maxDistance: number;
    /** Deterministic spherical quadrature directions at each location. Defaults to 32, range 8–256. */
    readonly samples?: number;
    readonly surfaces?: readonly CellLightingSurface[];
}

/** A reusable immutable bake result keyed by the baker version, local settings and transport dependencies. */
export interface CellLightingBakeRecord {
    readonly key: string;
    readonly asset: BakedCellLighting;
}

const AXES = [0, 1, 2] as const;
const ENCODER = new TextEncoder();

function contentKey(value: unknown): string {
    return sha256(ENCODER.encode(JSON.stringify(value)));
}

function crossLength(a: BakedLightingVec3, b: BakedLightingVec3): number {
    return Math.hypot(
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0]
    );
}

function triangle(value: unknown): CellLightingTriangle {
    const data = object(value, 'lighting triangle');
    const a = vector(data['a'], 'triangle A'),
        b = vector(data['b'], 'triangle B'),
        c = vector(data['c'], 'triangle C');
    if (
        crossLength(
            [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
            [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
        ) < 1e-12
    )
        throw new RangeError('degenerate lighting triangle');
    return {
        a,
        b,
        c,
        albedo: vector(data['albedo'], 'triangle albedo', 0, 1),
        ...(data['emission'] === undefined
            ? {}
            : { emission: vector(data['emission'], 'triangle emission', 0, 65504) })
    };
}

function surface(value: unknown): CellLightingSurface {
    const data = object(value, 'lighting surface');
    const u = vector(data['u'], 'surface U');
    const v = vector(data['v'], 'surface V');
    const normal = vector(data['normal'], 'surface normal');
    if (crossLength(u, v) < 1e-12 || Math.hypot(...normal) < 1e-8)
        throw new RangeError('degenerate lighting surface');
    return {
        id: id(data['id']),
        origin: vector(data['origin'], 'surface origin'),
        u,
        v,
        normal,
        width: integer(data['width'], 1, 1024, 'surface width'),
        height: integer(data['height'], 1, 1024, 'surface height')
    };
}

/** Snapshot and bound authored transport data before using it for a bake or storing it in Studio. */
export function parseCellLightingBakeInput(value: unknown): CellLightingBakeInput {
    const data = object(value, 'cell lighting bake input');
    const cellId = id(data['id']);
    const neighbors = Array.from(list(data['neighbors'], 26, 'neighbors'), id).sort();
    uniqueIds([cellId, ...neighbors], 'cell neighbor');
    const triangles = Array.from(list(data['triangles'], 16384, 'triangles'), triangle);
    const lights = Array.from(list(data['lights'], 128, 'lights'), element => {
        const light = object(element, 'point light');
        return {
            position: vector(light['position'], 'light position'),
            intensity: vector(light['intensity'], 'light intensity', 0, 65504),
            ...(light['range'] === undefined
                ? {}
                : { range: numberIn(light['range'], 0, Number.MAX_VALUE, 'point light range') })
        };
    });
    const surfaces = Array.from(
        list(data['surfaces'] === undefined ? [] : data['surfaces'], 64, 'surfaces'),
        surface
    );
    uniqueIds(
        surfaces.map(s => s.id),
        'surface'
    );
    if (surfaces.reduce((sum, s) => sum + s.width * s.height, 0) > MAX_LIGHTMAP_TEXELS)
        throw new RangeError('cell lightmap texel budget exceeded');
    return {
        id: cellId,
        ...grid(data),
        neighbors,
        triangles,
        lights,
        sky: vector(data['sky'], 'cell sky', 0, 65504),
        maxDistance: numberIn(data['maxDistance'], 1e-4, 65504, 'ray distance'),
        samples: integer(
            data['samples'] === undefined ? 32 : data['samples'],
            8,
            256,
            'ray samples'
        ),
        surfaces
    };
}

function quadrature(samples: number): BakedLightingVec3[] {
    return Array.from({ length: samples }, (_, index) => {
        const y = 1 - (2 * (index + 0.5)) / samples;
        const radius = Math.sqrt(1 - y * y);
        const angle = index * Math.PI * (3 - Math.sqrt(5));
        return [Math.cos(angle) * radius, y, Math.sin(angle) * radius];
    });
}

function lightmap(
    s: CellLightingSurface,
    evaluate: (position: BakedLightingVec3, normal: BakedLightingVec3) => BakedLightingVec3
): BakedCellLightmap {
    const rgbd: number[] = [];
    const normalLength = Math.hypot(...s.normal);
    const normal: BakedLightingVec3 = [
        s.normal[0] / normalLength,
        s.normal[1] / normalLength,
        s.normal[2] / normalLength
    ];
    for (let y = 0; y < s.height; y++) {
        for (let x = 0; x < s.width; x++) {
            const u = (x + 0.5) / s.width,
                v = (y + 0.5) / s.height;
            const point = (a: 0 | 1 | 2): number =>
                s.origin[a] + s.u[a] * u + s.v[a] * v + normal[a] * 1e-4;
            const color = evaluate([point(0), point(1), point(2)], normal);
            const divisor = Math.max(1, Math.floor(255 / Math.max(1, ...color)));
            rgbd.push(...color.map(c => Math.min(255, Math.round(c * divisor))), divisor);
        }
    }
    return { id: s.id, width: s.width, height: s.height, rgbd };
}

function bake(
    cell: CellLightingBakeInput,
    sources: readonly CellLightingBakeInput[]
): BakedCellLighting {
    const scene = createBakeScene(
        sources.flatMap(source => source.triangles),
        sources.flatMap(source => source.lights),
        cell.maxDistance,
        cell.sky
    );
    const directions = quadrature(cell.samples ?? 32);
    const visibility: number[] = [],
        irradiance: number[] = [];
    const [nx, ny, nz] = cell.dimensions;
    const coord = (axis: 0 | 1 | 2, i: number): number =>
        cell.min[axis] + ((cell.max[axis] - cell.min[axis]) * i) / (cell.dimensions[axis] - 1);
    const lobes: readonly BakedLightingVec3[] = [
        [1, 0, 0],
        [-1, 0, 0],
        [0, 1, 0],
        [0, -1, 0],
        [0, 0, 1],
        [0, 0, -1]
    ];
    // Trace once per direction and project the same samples into the six signed cosine lobes.
    function integrate(
        origin: BakedLightingVec3,
        normals: readonly BakedLightingVec3[]
    ): BakedLightingVec3[] {
        const colors = normals.map(() => [0, 0, 0]);
        const weights = new Float64Array(normals.length);
        for (const dir of directions) {
            const color = scene.radiance(origin, dir);
            for (const [index, normal] of normals.entries()) {
                const weight = Math.max(
                    0,
                    dir[0] * normal[0] + dir[1] * normal[1] + dir[2] * normal[2]
                );
                const result = colors[index];
                if (!result || weight === 0) continue;
                weights[index] = (weights[index] ?? 0) + weight;
                for (const a of AXES) result[a] = (result[a] ?? 0) + color[a] * weight;
            }
        }
        return colors.map((c, i) => {
            const w = weights[i] ?? 0;
            if (w <= 0) return [0, 0, 0];
            const value = (a: 0 | 1 | 2): number => Math.fround(Math.min(65504, (c[a] ?? 0) / w));
            return [value(0), value(1), value(2)];
        });
    }
    for (let z = 0; z < nz; z++)
        for (let y = 0; y < ny; y++)
            for (let x = 0; x < nx; x++) {
                const origin: BakedLightingVec3 = [coord(0, x), coord(1, y), coord(2, z)];
                for (const axis of lobes)
                    visibility.push(Math.fround(scene.distance(origin, axis)));
                for (const color of integrate(origin, lobes)) irradiance.push(...color);
            }
    const lightmaps = (cell.surfaces ?? []).map(s =>
        lightmap(s, (p, n) => integrate(p, [n])[0] ?? [0, 0, 0])
    );
    return {
        version: 1,
        id: cell.id,
        min: cell.min,
        max: cell.max,
        dimensions: cell.dimensions,
        irradiance,
        visibility,
        lightmaps
    };
}

/**
 * Bake the supplied world or reuse matching records from a previous run. A neighbor contributes its
 * geometry and static emitters; changing only its chart layout is local. Cell iteration and source
 * accumulation order are canonical. Failed bakes leave the previous result intact.
 */
export function bakeCellLightingWorld(
    cells: readonly CellLightingBakeInput[],
    previous?: ReadonlyMap<string, CellLightingBakeRecord>
): Map<string, CellLightingBakeRecord> {
    if (cells.length > 4096) throw new RangeError('lighting world exceeds 4096 cells');
    const normalized = Array.from(cells, parseCellLightingBakeInput);
    uniqueIds(
        normalized.map(c => c.id),
        'cell'
    );
    const world = new Map(normalized.map(cell => [cell.id, cell]));
    const transport = new Map(
        normalized.map(cell => [cell.id, contentKey([cell.triangles, cell.lights])])
    );
    const records = new Map<string, CellLightingBakeRecord>();
    for (const name of [...world.keys()].sort()) {
        const cell = world.get(name);
        if (!cell) throw new Error('missing lighting cell');
        const sources = [name, ...cell.neighbors].sort().map(n => {
            const source = world.get(n);
            if (!source) throw new Error(`unknown lighting neighbor ${n} for ${name}`);
            return source;
        });
        const key = contentKey([
            'baked-cell-lighting/1.0',
            name,
            cell.min,
            cell.max,
            cell.dimensions,
            cell.maxDistance,
            cell.sky,
            cell.samples,
            cell.surfaces,
            sources.map(s => [s.id, transport.get(s.id)])
        ]);
        const old = previous?.get(name);
        records.set(
            name,
            old?.key === key && old.asset.id === name ? old : { key, asset: bake(cell, sources) }
        );
    }
    return records;
}

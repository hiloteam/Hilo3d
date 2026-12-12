import { describe, expect, it } from 'vitest';
import { createBakeScene } from '../../../src/render/lighting/CellLightingTransport';
import {
    bakeCellLightingWorld,
    parseCellLightingBakeInput,
    type CellLightingBakeInput,
    type CellLightingTriangle
} from '../../../src/render/lighting/BakeCellLighting';
import {
    parseBakedCellLighting,
    sampleBakedCellLighting,
    type BakedCellLighting,
    type BakedLightingVec3
} from '../../../src/render/lighting/BakedCellLighting';

function cell(id: string): CellLightingBakeInput {
    return {
        id,
        min: [0, 0, 0],
        max: [1, 1, 1],
        dimensions: [2, 2, 2],
        neighbors: [],
        triangles: [],
        lights: [],
        sky: [0.125, 0.25, 0.5],
        maxDistance: 12,
        samples: 32
    };
}

function asset(input: CellLightingBakeInput): BakedCellLighting {
    const record = bakeCellLightingWorld([input]).get(input.id);
    if (!record) throw new Error('missing baked cell');
    return record.asset;
}

function wall(
    x: number,
    albedo: BakedLightingVec3,
    emission: BakedLightingVec3 = [0, 0, 0]
): CellLightingTriangle[] {
    const a: BakedLightingVec3 = [x, -30, -30],
        b: BakedLightingVec3 = [x, 30, -30],
        c: BakedLightingVec3 = [x, 30, 30],
        d: BakedLightingVec3 = [x, -30, 30];
    return [
        { a, b, c, albedo, emission },
        { a, b: c, c: d, albedo, emission }
    ];
}

describe('offline spatially streamed cell lighting', () => {
    it('projects constant sky into every signed lobe, retains HDR in top-left RGBD charts and snapshots JSON', () => {
        const source = {
            ...cell('field'),
            sky: [2, 0.5, 0.25] as const,
            surfaces: [
                {
                    id: 'floor',
                    origin: [0, 0, 0] as const,
                    u: [1, 0, 0] as const,
                    v: [0, 0, 1] as const,
                    normal: [0, 1, 0] as const,
                    width: 2,
                    height: 1
                }
            ]
        };
        const baked = asset(source);
        expect(baked.irradiance).toHaveLength(144);
        expect(baked.visibility).toEqual(Array(48).fill(12));
        expect(sampleBakedCellLighting(baked, [0.4, 1, 0.82], [-1, 3, 1])[0]).toBeCloseTo(2);
        expect(sampleBakedCellLighting(baked, [0, 4, 0], [0, 1, 0])).toEqual([0, 0, 0]);
        expect(baked.lightmaps[0]?.rgbd).toEqual([254, 64, 32, 127, 254, 64, 32, 127]);
        const parsed = parseBakedCellLighting(JSON.parse(JSON.stringify(baked)) as unknown);
        expect(parsed).toEqual(baked);
        expect(parsed.irradiance).not.toBe(baked.irradiance);
    });

    it('cooks axial blocker distances and rejects trilinear cross-wall contributions', () => {
        const baked = asset({ ...cell('wall'), triangles: wall(0.5, [0, 0, 0]), sky: [1, 1, 1] });
        expect(baked.visibility.slice(0, 2)).toEqual([0.5, 12]);
        expect(baked.visibility.slice(6, 8)).toEqual([12, 0.5]);
        const facingWall = sampleBakedCellLighting(baked, [0.49, 0.5, 0.5], [1, 0, 0])[0];
        const facingSky = sampleBakedCellLighting(baked, [0.51, 0.5, 0.5], [1, 0, 0])[0];
        expect(facingSky).toBeCloseTo(1);
        expect(facingWall).toBeLessThan(0.05);
    });

    it('integrates colored diffuse bounce from occlusion-tested local emitters, excluding direct receiver light', () => {
        const base = cell('bounce');
        const emitter = { position: [0.5, 0.5, 0.5] as const, intensity: [50, 0, 0] as const };
        const source = { ...base, sky: [0, 0, 0] as const, lights: [emitter] };
        expect(Math.max(...asset(source).irradiance)).toBe(0);
        const reflected = asset({ ...source, triangles: wall(1.5, [0.75, 0.5, 0.5]) });
        expect(Math.max(...reflected.irradiance)).toBeGreaterThan(0.2);
        expect(reflected.irradiance.filter((_, i) => i % 3 !== 0).every(v => v === 0)).toBe(true);
        // Put the point light on the other side of the opaque wall. The probe still sees its unlit front.
        const behind = asset({
            ...source,
            triangles: wall(1.5, [1, 1, 1]),
            lights: [{ ...emitter, position: [2, 0.5, 0.5] }]
        });
        expect(Math.max(...behind.irradiance)).toBe(0);
    });

    it('matches physical PBR range attenuation with separate ideal and finite-near-field modes', () => {
        const source = cell('lamp');
        const distance = 2;
        const wallX = 1;
        const hitOffset = 0.00004;
        function reflected(r: number, range?: number): number {
            const emitter = {
                position: [wallX - hitOffset - r, 0, 0] as const,
                intensity: [1, 0, 0] as const,
                ...(range === undefined ? {} : { range })
            };
            const input = parseCellLightingBakeInput({ ...source, lights: [emitter] });
            const scene = createBakeScene(wall(wallX, [1, 1, 1]), input.lights, 12, [0, 0, 0]);
            return scene.radiance([0, 0, 0], [1, 0, 0])[0];
        }
        expect(reflected(distance)).toBeCloseTo(1 / (4 * Math.PI), 9);
        expect(reflected(distance, 4)).toBeCloseTo((1 - 0.5 ** 4) ** 2 / (4 * Math.PI), 9);
        expect(reflected(distance, 0.5)).toBe(0);
        expect(reflected(0.0625, 0)).toBeCloseTo(100 / Math.PI, 7);
        expect(reflected(0.0625)).toBeCloseTo(256 / Math.PI, 7);
        for (const bad of [-1, NaN, Infinity])
            expect(() => reflected(distance, bad)).toThrow(/point light range/);
    });

    it('samples charts at actual surface centers in top-left UV order', () => {
        const s = {
            id: 'panel',
            width: 1,
            height: 2,
            origin: [0, 0, 0] as const,
            u: [0, 0, 1] as const,
            v: [1, 0, 0] as const,
            normal: [0, 1, 0] as const
        };
        const baked = asset({
            ...cell('panel'),
            triangles: wall(0.5, [0, 0, 0]),
            sky: [1, 1, 1],
            surfaces: [{ ...s, normal: [1, 0, 0] }]
        });
        const rgbd = baked.lightmaps[0]?.rgbd ?? [];
        expect(rgbd[0]).toBeLessThan(20);
        expect(rgbd[4]).toBe(255);
    });

    it('is independent of cell order and rebuilds only local or transport-dependent cells', () => {
        const a = { ...cell('a'), neighbors: ['b'] };
        const b = { ...cell('b'), triangles: wall(0.5, [1, 1, 1], [1, 0, 0]) };
        const c = cell('c');
        const first = bakeCellLightingWorld([c, b, a]);
        expect([...first.keys()]).toEqual(['a', 'b', 'c']);
        expect(bakeCellLightingWorld([a, c, b])).toEqual(first);
        expect(bakeCellLightingWorld([b, a, c], first).get('a')).toBe(first.get('a'));
        const layoutEdit = bakeCellLightingWorld([a, { ...b, dimensions: [3, 2, 2] }, c], first);
        expect(layoutEdit.get('a')).toBe(first.get('a'));
        expect(layoutEdit.get('b')).not.toBe(first.get('b'));
        const transportEdit = bakeCellLightingWorld(
            [a, { ...b, triangles: wall(0.25, [1, 1, 1], [0, 0, 4]) }, c],
            first
        );
        expect(transportEdit.get('a')?.asset.irradiance).not.toEqual(
            first.get('a')?.asset.irradiance
        );
        expect(transportEdit.get('c')).toBe(first.get('c'));
        expect(transportEdit.get('a')?.key).toMatch(/^[0-9a-f]{64}$/u);
        expect(() => bakeCellLightingWorld([a, c], first)).toThrow(/unknown lighting neighbor/u);
        expect(first.get('a')?.asset.visibility[0]).toBe(0.5);
    });

    it('rejects malformed or oversized load and bake inputs before allocating the fields', () => {
        const source = cell('malformed');
        const baked = asset(source);
        expect(() => parseBakedCellLighting({ ...baked, version: 2 })).toThrow(/version/u);
        expect(() => parseBakedCellLighting({ ...baked, dimensions: [32, 32, 32] })).toThrow(
            /4096/u
        );
        expect(() => parseBakedCellLighting({ ...baked, visibility: [] })).toThrow(/length/u);
        expect(() =>
            parseBakedCellLighting({ ...baked, irradiance: baked.irradiance.map(() => Infinity) })
        ).toThrow(/probe value/u);
        expect(() =>
            parseBakedCellLighting({
                ...baked,
                lightmaps: [{ id: 'x', width: 1, height: 1, rgbd: [10, 0, 0, 0] }]
            })
        ).toThrow(/divisor/u);
        expect(() => parseCellLightingBakeInput({ ...source, samples: 0 })).toThrow(/samples/u);
        expect(() => parseCellLightingBakeInput({ ...source, neighbors: ['malformed'] })).toThrow(
            /duplicate/u
        );
        expect(() => parseCellLightingBakeInput({ ...source, sky: [1, -1, 0] })).toThrow(/sky/u);
        expect(() => bakeCellLightingWorld([source, source])).toThrow(/duplicate/u);
    });
});

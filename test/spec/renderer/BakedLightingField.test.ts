import { describe, expect, it } from 'vitest';
import PerspectiveCamera from '../../../src/camera/PerspectiveCamera';
import Mesh from '../../../src/core/Mesh';
import Node from '../../../src/core/Node';
import BoxGeometry from '../../../src/geometry/BoxGeometry';
import Vector3 from '../../../src/math/Vector3';
import Color from '../../../src/math/Color';
import { ClusteredForwardPlusPipelineFactory } from '../../../src/render/pipeline/ClusteredForwardPlus';
import PlaneGeometry from '../../../src/geometry/PlaneGeometry';
import PBRMaterial from '../../../src/material/PBRMaterial';
import { BakedLightingField } from '../../../src/render/lighting/BakedLightingField';
import type {
    BakedCellLighting,
    BakedLightingVec3
} from '../../../src/render/lighting/BakedCellLighting';
import Renderer from '../../../src/render/Renderer';
import Texture from '../../../src/texture/Texture';
import { LINEAR, RGBA, UNSIGNED_BYTE } from '../../../src/constants/webgl';
import { RGBA8 } from '../../../src/constants/webgl2';
import { SceneMaterialBuilder } from '../../../src/render/gi/scene/SceneMaterials';
import { bucketMaterialIssue } from '../../../src/render/pipeline/internal/clusteredMaterialVariants';

function cell(id: string, minX: number, rgb: BakedLightingVec3): BakedCellLighting {
    // Z rows land in the second atlas row. Only +Z lights the camera-facing plane;
    // a flipped atlas, sign or row address changes a real receiver pixel.
    const dimensions = [5, 5, 4] as const;
    const probes = dimensions[0] * dimensions[1] * dimensions[2];
    const irradiance: number[] = [];
    for (let probe = 0; probe < probes; probe++) {
        for (let axis = 0; axis < 6; axis++) {
            irradiance.push(...(axis === 4 && probe >= 50 ? rgb : [0, 0.45, 0]));
        }
    }
    return {
        version: 1,
        id,
        dimensions,
        min: [minX, -2, -3],
        max: [minX + 4, 2, 1],
        irradiance,
        visibility: Array.from({ length: probes * 6 }, () => 32),
        lightmaps: []
    };
}

describe('Baked cell lighting material and residency', () => {
    it('retains resident atlases and rolls back invalid replacements', () => {
        const field = new BakedLightingField();
        const a = cell('left', -4, [1, 0, 0]);
        const b = cell('right', 0, [0, 0, 1]);
        field.setCells([a]);
        const first = field.texture(0);
        let retired = 0;
        first.on('destroy', () => {
            retired++;
        });
        const revision = field.buffer.revision;
        field.setCells([a]);
        expect(field.texture(0)).toBe(first);
        expect(field.buffer.revision).toBe(revision);
        expect(() => {
            field.setCells([b, { ...b, id: 'bad', irradiance: [] }]);
        }).toThrow();
        expect(field.texture(0)).toBe(first);
        expect(retired).toBe(0);
        field.setCells([b, a]);
        expect(field.texture(1)).toBe(first);
        expect(() => {
            field.setCells([b, b]);
        }).toThrow(/distinct/);
        expect(field.residentBytes).toBe(2 * 3 * 256 * 8 + 8);
        field.setCells([b]);
        expect(retired).toBe(1);
        expect(first.image).toBeNull();
        field.destroy();
        field.destroy();
        expect(field.residentBytes).toBe(0);
        expect(() => {
            field.setCells([]);
        }).toThrow(/destroyed/);
    });

    it('keeps incoming baked irradiance out of DDGI ray-hit emission and compact buckets', () => {
        const field = new BakedLightingField();
        const lightMap = new Texture({
            width: 1,
            height: 1,
            image: new Uint8Array([128, 0, 0, 255]),
            format: RGBA,
            internalFormat: RGBA8,
            type: UNSIGNED_BYTE,
            minFilter: LINEAR,
            magFilter: LINEAR
        });
        try {
            const geometry = new PlaneGeometry();
            const ordinary = new PBRMaterial({ lightMap });
            const baked = new PBRMaterial({ bakedLighting: field, lightMap });
            const materials = new SceneMaterialBuilder(1);
            materials.material(baked, geometry, true);
            expect(materials.texelCount).toBe(0);
            expect(bucketMaterialIssue(baked)).toMatch(/baked cell lighting/);
            materials.material(ordinary, geometry, true);
            expect(materials.texelCount).toBe(1);
            expect(() => new PBRMaterial({ unlit: true, bakedLighting: field })).toThrow(/lit PBR/);
        } finally {
            lightMap.destroy();
            field.destroy();
        }
    });

    it('replaces baked diffuse inside the live DDGI field and preserves it outside on Clustered WebGPU', async () => {
        const field = new BakedLightingField();
        field.setCells([cell('left', -4, [0.8, 0, 0]), cell('right', 0, [0, 0, 0.8])]);
        const root = new Node();
        const mesh = new Mesh({
            geometry: new PlaneGeometry({ width: 2, height: 2 }),
            material: new PBRMaterial({ metallic: 0, bakedLighting: field })
        }).addTo(root);
        const camera = new PerspectiveCamera({ z: 3, near: 0.1, far: 10, aspect: 1 });
        const factory = new ClusteredForwardPlusPipelineFactory({
            buckets: [{ geometry: new BoxGeometry(), material: new PBRMaterial() }],
            maxObjects: 4,
            maxLights: 1,
            maxLightIndices: 32,
            maxLightsPerCluster: 1,
            maxViewportWidth: 16,
            maxViewportHeight: 16,
            hiZ: false,
            bloomStrength: 0,
            dynamicGlobalIllumination: {
                origin: new Vector3(-3, -1, -1),
                spacing: new Vector3(1, 1, 1),
                probeCounts: [3, 3, 3],
                maxProbesPerFrame: 27,
                maxTriangles: 16,
                maxLights: 1,
                maxMeshes: 2,
                maxTextureTexels: 1,
                relocation: false,
                raysPerProbe: 64,
                hysteresis: 0,
                environment: new Color(0, 1, 0)
            }
        });
        const renderer = await Renderer.create({
            backend: 'webgpu',
            domElement: document.createElement('canvas'),
            width: 16,
            height: 16,
            antialias: false,
            renderPipeline: factory
        });
        const target = renderer.createRenderTarget({ width: 16, height: 16 });
        const sample = async (x: number): Promise<Uint8Array> => {
            mesh.x = camera.x = x;
            for (let i = 0; i < 2; i++) {
                renderer.renderToTarget(target, root, camera);
                await renderer.waitForIdle();
            }
            return (await target.readColorAttachment({ x: 8, y: 8, width: 1, height: 1 })).data;
        };
        try {
            const outside = await sample(2);
            expect(outside[2]).toBeGreaterThan(60);
            expect(outside[1]).toBeLessThan(5);
            const inside = await sample(-2);
            expect(inside[1]).toBeGreaterThan(60);
            expect(inside[0]).toBeLessThan(5);
            factory.setDynamicGlobalIlluminationIntensity(0);
            const fallback = await sample(-2);
            expect(fallback[0]).toBeGreaterThan(60);
            expect(fallback[1]).toBeLessThan(5);
        } finally {
            target.destroy();
            renderer.destroy();
            field.destroy();
        }
    }, 60_000);

    for (const backend of ['webgl2', 'webgpu'] as const) {
        it(`samples signed probe lobes, blends cells and respects metallic response on ${backend}`, async () => {
            const field = new BakedLightingField();
            const left = cell('left', -4, [0.8, 0, 0]);
            const right = cell('right', 0, [0, 0, 0.8]);
            field.setCells([left, right]);
            const root = new Node();
            const camera = new PerspectiveCamera({ z: 3, aspect: 1, near: 0.1, far: 10 });
            const material = new PBRMaterial({ metallic: 0, bakedLighting: field });
            const mesh = new Mesh({
                geometry: new PlaneGeometry({ width: 2, height: 2 }),
                material
            });
            root.addChild(mesh);
            const renderer = await Renderer.create({
                backend,
                domElement: document.createElement('canvas'),
                width: 16,
                height: 16,
                antialias: false
            });
            const target = renderer.createRenderTarget({ width: 16, height: 16 });
            const sample = async (x: number): Promise<Uint8Array> => {
                mesh.x = camera.x = x;
                renderer.renderToTarget(target, root, camera);
                return (await target.readColorAttachment({ x: 8, y: 8, width: 1, height: 1 })).data;
            };
            try {
                const a = await sample(-1);
                expect(a[0]).toBeGreaterThan(100);
                expect(a[1]).toBeLessThan(4);
                expect(a[2]).toBeLessThan(4);
                const b = await sample(1);
                expect(b[2]).toBeGreaterThan(100);
                expect(b[0]).toBeLessThan(4);
                const border = await sample(0);
                expect(border[0]).toBeGreaterThan(25);
                expect(border[2]).toBeGreaterThan(25);
                material.metallic = 1;
                expect((await sample(-1))[0]).toBeLessThan(4);
                material.metallic = 0;
                field.setCells([{ ...left, visibility: left.visibility.map(() => 0) }, right]);
                expect((await sample(-1))[0]).toBeLessThan(4);
                field.setCells([]);
                expect((await sample(1))[2]).toBeLessThan(4);
                const staticMap = new Texture({
                    width: 1,
                    height: 1,
                    image: new Uint8Array([0, 128, 0, 255]),
                    internalFormat: RGBA8,
                    format: RGBA,
                    type: UNSIGNED_BYTE,
                    magFilter: LINEAR,
                    minFilter: LINEAR
                });
                try {
                    mesh.material = new PBRMaterial({
                        bakedLighting: field,
                        lightMap: staticMap,
                        metallic: 0
                    });
                    field.setCells([left]);
                    const baked = await sample(-1);
                    expect(baked[1]).toBeGreaterThan(65);
                    expect(baked[0]).toBeLessThan(4);
                } finally {
                    staticMap.destroy();
                }
            } finally {
                target.destroy();
                renderer.destroy();
                field.destroy();
            }
        }, 60_000);
    }
});

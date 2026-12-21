import { describe, it, expect } from 'vitest';
import * as H from '../../../src/Hilo3d';
import { registerRendererDiagnostics } from '../../../src/render/diagnostics/RendererDiagnosticsRegistry';
import type { RHIDevice } from '../../../src/render/rhi/core';

function cube(): H.Texture<Uint8Array> {
    const rgb = new Float32Array(24);
    for (let i = 0; i < 8; i++) rgb.set([i & 1, (i >> 1) & 1, (i >> 2) & 1], 3 * i);
    return H.createColorLUT(2, rgb);
}

describe('outdoor rendering', () => {
    it.each(['webgl2', 'webgpu'] as const)(
        'composes water after a stable depth rebuild with visible transparent geometry on %s',
        async backend => {
            const canvas = document.createElement('canvas');
            const diagnostics = registerRendererDiagnostics(canvas);
            const water = new H.WaterSurface({
                reflectionSize: 64,
                deep: [0.01, 0.4, 0.48],
                amplitude: 0
            });
            const renderer = await H.Renderer.create({
                backend,
                domElement: canvas,
                width: 64,
                height: 64,
                antialias: false,
                renderPipeline: new H.PostProcessRenderPipelineFactory({
                    temporalAA: { renderScale: 0.75 },
                    water,
                    bloom: false,
                    opaqueTexture: false,
                    colorUber: { dithering: false }
                })
            });
            try {
                const scene = new H.Node();
                const camera = new H.PerspectiveCamera({ near: 0.1, far: 30 });
                const target = renderer.createRenderTarget({
                    width: 64,
                    height: 64,
                    depthStencilAttachment: false
                });
                new H.Mesh({
                    geometry: new H.BoxGeometry(),
                    material: new H.BasicMaterial({
                        lightType: 'NONE',
                        diffuse: new H.Color(1, 0.1, 0.1),
                        compositing: { mode: 'additive', premultiplied: false }
                    }),
                    x: -0.87,
                    scaleX: 0.28,
                    scaleY: 4,
                    frustumTest: false
                }).addTo(scene);
                for (const y of [1, -1]) {
                    camera.setPosition(0, y, 4).lookAt(new H.Vector3(0, y - 1, 0));
                    camera.invalidateTransformHistory();
                    renderer.renderToTarget(target, scene, camera);
                    const { data } = await target.readColorAttachment();
                    const names = diagnostics.snapshot().renderGraph?.passes.map(pass => pass.name);
                    expect(names).toContain('Water depth and radiance');
                    expect(names?.includes('Water planar reflection')).toBe(y > 0);
                    expect(data[4 * (48 * 64 + 32) + 1]).toBeGreaterThan(80);
                }
            } finally {
                renderer.destroy();
            }
        },
        30000
    );
    it('interpolates triangles, normalizes layers, and applies LOD hysteresis', () => {
        const field = new H.HeightfieldTerrain({
            size: 2,
            tileCells: 2,
            lodDistances: [5],
            heights: new Float32Array([0, 1, 1, 1, 4, 1, 1, 1, 1]),
            layers: [
                { color: [1, 0, 0], weight: () => 1 },
                { color: [0, 0, 1], weight: () => 3 }
            ]
        });
        expect(field.heightAt(-0.5, -0.5)).toBe(1);
        expect(field.heightAt(-0.25, -0.25)).toBe(2.5);
        expect(field.heightAt(2, 3)).toBe(1);
        const tile = field.root.children[0];
        if (!(tile instanceof H.Mesh)) throw new Error('Missing tile');
        expect(tile.geometry?.colors?.data.slice(0, 3)).toEqual(new Float32Array([0.25, 0, 0.75]));
        field.updateLOD({ x: 6.1, z: 0 });
        expect(tile.visible).toBe(true);
        field.updateLOD({ x: 6.3, z: 0 });
        expect(tile.visible).toBe(false);
        field.updateLOD({ x: 5.9, z: 0 });
        expect(tile.visible).toBe(false);
        field.updateLOD({ x: 5, z: 0 });
        expect(tile.visible).toBe(true);
        const parameters = {
            seed: 743,
            count: 11,
            geometry: new H.BoxGeometry(),
            material: new H.BasicMaterial({ wind: { amplitude: 0.25 } }),
            thinDistance: 4,
            maxDistance: 10
        };
        expect(field.scatter(parameters)).toBe(11);
        expect(field.scatter(parameters)).toBe(11);
        const data = field.root.children
            .filter((node): node is H.Mesh => node instanceof H.Mesh)
            .map(mesh => mesh.geometry?.vertices?.data);
        expect(data[2]).toEqual(data[4]);
        expect(field.updateLOD({ x: 15, z: 0 })).toBe(1);
        expect(() => field.scatter({ ...parameters, count: 20000000 })).toThrow();
    });
    it('blends two priority volumes without changing their defaults', () => {
        const lens = new H.CinematicLens({
            focusDistance: 8,
            volumes: [
                { min: [0, 0, 0], max: [6, 6, 6], fade: 2, settings: { focusDistance: 4 } },
                {
                    min: [0, 0, 0],
                    max: [6, 6, 6],
                    fade: 0,
                    weight: 0.5,
                    settings: { focusDistance: 2, grain: 0.2 }
                }
            ]
        });
        expect(lens.evaluate(-1, 1, 1).focusDistance).toBe(8);
        expect(lens.evaluate(1, 2, 3)).toMatchObject({ focusDistance: 4, grain: 0.1 });
        expect(lens.evaluate(3, 3, 3).focusDistance).toBe(3);
        expect(() => new H.WaterSurface({ reflectionSize: 5000 })).toThrow();
        expect(() => new H.BasicMaterial({ toon: { bands: 1 } })).toThrow();
        expect(() => new H.CinematicLens({ lutStrength: 1 })).toThrow();
        expect(() => H.createColorLUT(2, new Float32Array(23))).toThrow();
    });
    it.each(['webgl2', 'webgpu'] as const)(
        'draws a mirrored shoreline, LUT, ink and wind on %s',
        async backend => {
            const canvas = document.createElement('canvas');
            const diag = registerRendererDiagnostics(canvas);
            const water = new H.WaterSurface({ reflectionSize: 64 });
            const lut = cube();
            const lens = new H.CinematicLens({
                aperture: 4,
                shutter: 0.5,
                focusDistance: 6,
                outline: 1,
                lut,
                aberration: 0.4
            });
            const renderer = await H.Renderer.create({
                backend,
                domElement: canvas,
                width: 96,
                height: 80,
                antialias: false,
                renderPipeline: new H.PostProcessRenderPipelineFactory({
                    bloom: false,
                    water,
                    lens,
                    opaqueTexture: false
                })
            });
            try {
                const scene = new H.Node(),
                    camera = new H.PerspectiveCamera({ aspect: 1.2, near: 0.1, far: 40 });
                camera.setPosition(0, 2, 7).lookAt(new H.Vector3(0, 0.5, 0));
                const target = renderer.createRenderTarget({
                    width: 96,
                    height: 80,
                    depthStencilAttachment: false
                });
                const field = new H.HeightfieldTerrain({
                    size: 30,
                    heights: new Float32Array(9).fill(-1),
                    material: new H.BasicMaterial({
                        terrainMaps: [{ texture: lut }, { texture: lut }, { texture: lut }]
                    }),
                    layers: [{ color: [0.25, 0.3, 0.18], weight: () => 1 }]
                });
                field.root.addTo(scene);
                const material = new H.BasicMaterial({
                    toon: { bands: 3 },
                    wind: { amplitude: 0.2 }
                });
                field.scatter({
                    count: 17,
                    seed: 50,
                    material,
                    geometry: new H.BoxGeometry(),
                    scale: [1, 3]
                });
                new H.Mesh({
                    geometry: new H.BoxGeometry(),
                    material: new H.BasicMaterial({
                        diffuse: new H.Color(1, 0.08, 0.04),
                        toon: { bands: 4, matcap: lut }
                    }),
                    y: 1,
                    scaleY: 2
                }).addTo(scene);
                new H.DirectionalLight({ direction: new H.Vector3(0, -1, -1), amount: 1 }).addTo(
                    scene
                );
                new H.AmbientLight({ amount: 0.7 }).addTo(scene);
                const render = async (): Promise<Uint8Array> => {
                    renderer.renderToTarget(target, scene, camera);
                    return (await target.readColorAttachment()).data;
                };
                const start = await render();
                expect(diag.snapshot().renderGraph?.passes.map(x => x.name)).toEqual(
                    expect.arrayContaining([
                        'Water planar reflection',
                        'Water depth and radiance',
                        'Cinematic lens',
                        'Lens opaque velocity'
                    ])
                );
                expect(start.some((v, i) => i % 4 === 1 && v > 80)).toBe(true);
                material.setWindTime(1, 0);
                water.time = 2;
                water.enabled = false;
                const dry = await render();
                expect(dry).not.toEqual(start);
                expect(diag.snapshot().renderGraph?.passes.map(x => x.name)).not.toContain(
                    'Water planar reflection'
                );
                lens.enabled = false;
                expect(await render()).not.toEqual(dry);
                water.enabled = true;
                camera.depthMode = 'reversed';
                camera.setPosition(0, -0.2, 3).lookAt(new H.Vector3(0, -0.3, 0));
                const submerged = await render();
                expect(submerged).not.toEqual(start);
                expect(diag.snapshot().renderGraph?.passes.map(x => x.name)).not.toContain(
                    'Water planar reflection'
                );
            } finally {
                renderer.destroy();
                lut.destroy();
            }
        },
        30000
    );
    it.each(['webgl2', 'webgpu'] as const)(
        'keeps asymmetric mirror and LUT rows after retry, release and recovery on %s',
        async backend => {
            const water = new H.WaterSurface({
                reflectionSize: 128,
                amplitude: 0,
                absorption: 5,
                reflectivity: 10,
                caustics: 0,
                deep: [0, 0, 0],
                shallow: [0, 0, 0],
                sun: [0, 1, 0, 0]
            });
            const lut = cube(),
                lens = new H.CinematicLens({ lut });
            const renderer = await H.Renderer.create({
                backend,
                domElement: document.createElement('canvas'),
                width: 96,
                height: 64,
                antialias: false,
                renderPipeline: new H.PostProcessRenderPipelineFactory({
                    water,
                    lens,
                    bloom: false,
                    opaqueTexture: false,
                    colorUber: { toneMapping: 'none', dithering: false }
                })
            });
            try {
                const scene = new H.Node(),
                    camera = new H.PerspectiveCamera({ near: 0.1, far: 40, aspect: 1.5 });
                camera.setPosition(0, 2.4, 6).lookAt(new H.Vector3(0, 0.6, 0));
                const geometry = new H.BoxGeometry();
                for (const x of [-1.3, 1.3])
                    new H.Mesh({
                        geometry,
                        x,
                        y: 1,
                        material: new H.BasicMaterial({
                            lightType: 'NONE',
                            diffuse: x < 0 ? new H.Color(1, 0, 0) : new H.Color(0, 1, 0)
                        })
                    }).addTo(scene);
                const target = (): H.RenderTarget =>
                    renderer.createRenderTarget({
                        width: 96,
                        height: 64,
                        depthStencilAttachment: false
                    });
                let output = target();
                const draw = (): void => {
                    renderer.renderToTarget(output, scene, camera);
                };
                const check = async (): Promise<void> => {
                    draw();
                    const { data } = await output.readColorAttachment();
                    for (const x of [-1.3, 1.3])
                        for (const y of [-1, 1]) {
                            const pixel = camera.projectVector(new H.Vector3(x, y, 0), 96, 64);
                            const offset = 4 * (Math.floor(pixel.x) + 96 * Math.floor(pixel.y));
                            expect(
                                data[offset + (x < 0 ? 0 : 1)],
                                `bright ${String(x)},${String(y)}`
                            ).toBeGreaterThan(185);
                            expect(
                                data[offset + (x < 0 ? 1 : 0)],
                                `dark ${String(x)},${String(y)}`
                            ).toBeLessThan(24);
                        }
                };
                await check();
                water.time = NaN;
                expect(draw).toThrow(/water-surface/);
                water.time = 0;
                camera.depthMode = 'reversed';
                await check();
                await renderer.waitForIdle();
                renderer.releaseGPUResources();
                output = target();
                await check();
                if (backend === 'webgpu') {
                    const ext = renderer.getExtension('rhi') as {
                        readonly device: RHIDevice;
                    } | null;
                    if (!ext) throw new Error('Missing RHI extension');
                    const restored = new Promise<void>(resolve =>
                        renderer.on(
                            'webgpuDeviceRestored',
                            () => {
                                resolve();
                            },
                            true
                        )
                    );
                    ext.device.destroy();
                    await restored;
                    await check();
                }
            } finally {
                renderer.destroy();
                lut.destroy();
            }
        },
        30000
    );
});

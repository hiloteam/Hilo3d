import { registerRendererDiagnostics } from '../../../src/render/diagnostics/RendererDiagnosticsRegistry';
import { describe, expect, it, vi } from 'vitest';
import * as H from '../../../src/Hilo3d';
import { GPUDrivenPipelineResourceCache } from '../../../src/render/renderer/GPUDrivenPipelineResourceCache';
import { MeshDrawProcessor } from '../../../src/render/renderer/MeshDrawProcessor';
import type { RHIDevice } from '../../../src/render/rhi/core';

function camera(): H.PerspectiveCamera {
    return new H.PerspectiveCamera({ aspect: 1, near: 0.1, far: 30, visibility: 1 })
        .setPosition(0, 0, 6)
        .lookAt(new H.Vector3());
}

function deviceOf(renderer: H.Renderer): RHIDevice {
    const extension = renderer.getExtension('rhi') as { readonly device: RHIDevice } | null;
    if (!extension) throw new Error('Missing RHI extension');
    return extension.device;
}

describe('shared scene draw preparation', () => {
    it.each(['webgl2', 'webgpu'] as const)(
        'keeps shared triangle data and pixels after a wireframe draw on %s',
        async backend => {
            const renderer = await H.Renderer.create({
                backend,
                domElement: document.createElement('canvas'),
                width: 32,
                height: 32,
                antialias: false
            });
            try {
                const target = renderer.createRenderTarget({ width: 32, height: 32 });
                const geometry = new H.BoxGeometry(),
                    scene = new H.Node(),
                    view = camera();
                new H.Mesh({
                    geometry,
                    material: new H.BasicMaterial({
                        lightType: 'NONE',
                        diffuse: new H.Color(1, 0, 0)
                    })
                }).addTo(scene);
                const draw = async (): Promise<Uint8Array> => {
                    renderer.renderToTarget(target, scene, view);
                    return (await target.readColorAttachment()).data;
                };
                const before = await draw(),
                    indices = geometry.indices?.data;
                const wire = new H.Mesh({
                    geometry,
                    material: new H.BasicMaterial({ lightType: 'NONE', state: { wireframe: true } })
                }).addTo(scene);
                await draw();
                wire.visible = false;
                const after = await draw();
                expect(geometry.indices?.data).toBe(indices);
                expect(geometry.mode).toBe(H.constants.TRIANGLES);
                expect(before.some((value, i) => i % 4 === 0 && value > 0)).toBe(true);
                expect(after).toEqual(before);
            } finally {
                renderer.destroy();
            }
        }
    );

    it('reuses the native pipeline when only alpha cutoffs differ', async () => {
        const renderer = await H.Renderer.create({
            backend: 'webgpu',
            domElement: document.createElement('canvas'),
            width: 16,
            height: 16,
            antialias: false
        });
        try {
            const geometry = new H.BoxGeometry(),
                scene = new H.Node(),
                view = camera(),
                target = renderer.createRenderTarget({ width: 16, height: 16 });
            const materials = Array.from(
                { length: 12 },
                (_, i) => new H.PBRMaterial({ coverage: { mode: 'mask', cutoff: (i + 1) / 13 } })
            );
            const meshes = materials.map(() =>
                new H.Mesh({ geometry, material: materials[0] ?? null }).addTo(scene)
            );
            const create = vi.spyOn(deviceOf(renderer), 'createGraphicsPipeline');
            renderer.renderToTarget(target, scene, view);
            await renderer.waitForIdle();
            expect(create).toHaveBeenCalled();
            create.mockClear();
            meshes.forEach((mesh, i) => {
                mesh.material = materials[i] ?? null;
            });
            renderer.renderToTarget(target, scene, view);
            await renderer.waitForIdle();
            expect(create).not.toHaveBeenCalled();
        } finally {
            renderer.destroy();
        }
    });

    it('retains the raster camera of each renderer-list invocation until prepare', async () => {
        const renderer = await H.Renderer.create({
            backend: 'webgl2',
            domElement: document.createElement('canvas'),
            width: 32,
            height: 32,
            antialias: false
        });
        try {
            const onAxis = renderer.createRenderTarget({ width: 32, height: 32 });
            const offAxis = renderer.createRenderTarget({ width: 32, height: 32 });
            const scene = new H.Node();
            const view = camera();
            const material = new H.BasicMaterial({
                lightType: 'NONE',
                diffuse: new H.Color(1, 0, 0)
            });
            new H.Mesh({ geometry: new H.BoxGeometry(), material, frustumTest: false }).addTo(
                scene
            );
            renderer.clearColor = new H.Color(0, 0, 0);
            renderer.renderFrame(frame => {
                frame.renderToTarget(onAxis, scene, view);
                view.x = 30;
                frame.renderToTarget(offAxis, scene, view);
            });
            const center = (16 * 32 + 16) * 4;
            expect((await onAxis.readColorAttachment()).data[center]).toBeGreaterThan(200);
            expect((await offAxis.readColorAttachment()).data[center]).toBe(0);
        } finally {
            renderer.destroy();
        }
    });

    it.each(['webgl2', 'webgpu'] as const)(
        'keeps the recorded lighting for two views of the same mutable light on %s',
        async backend => {
            const renderer = await H.Renderer.create({
                backend,
                domElement: document.createElement('canvas'),
                width: 16,
                height: 16,
                antialias: false
            });
            try {
                const red = renderer.createRenderTarget({ width: 16, height: 16 });
                const green = renderer.createRenderTarget({ width: 16, height: 16 });
                const scene = new H.Node(),
                    view = camera();
                const light = new H.AmbientLight({ color: new H.Color(1, 0, 0), amount: 1 }).addTo(
                    scene
                );
                new H.Mesh({
                    geometry: new H.BoxGeometry(),
                    material: new H.BasicMaterial({
                        lightType: 'LAMBERT',
                        diffuse: new H.Color(1, 1, 1)
                    })
                }).addTo(scene);
                renderer.renderFrame(frame => {
                    frame.renderToTarget(red, scene, view);
                    light.color.set(0, 1, 0, 1);
                    frame.renderToTarget(green, scene, view);
                });
                const index = (8 * 16 + 8) * 4;
                const before = (await red.readColorAttachment()).data;
                const after = (await green.readColorAttachment()).data;
                expect(before[index]).toBeGreaterThan(200);
                expect(before[index + 1]).toBeLessThan(8);
                expect(after[index]).toBeLessThan(8);
                expect(after[index + 1]).toBeGreaterThan(200);
            } finally {
                renderer.destroy();
            }
        }
    );

    it('prepares draws and native pipelines only for surviving renderer lists', async () => {
        let consumed = false;
        const pass = new H.SceneRenderPass('Optional scene');
        const clear = new H.SceneRenderPass('Output clear');
        const factory: H.RenderPipelineFactory = {
            name: 'Optional camera pass',
            create: () => ({
                name: 'Optional camera pass',
                destroy(): void {
                    /* This test pipeline has no owned resources. */
                },
                record(c): void {
                    const cullingResults = c.cull(),
                        output = c.graph.importOutput();
                    const attachment = (
                        texture: H.RenderGraphTextureAccessHandle
                    ): H.RenderPipelineColorAttachment => ({
                        texture,
                        loadOp: 'clear',
                        storeOp: 'store',
                        clearValue: { r: 0, g: 0, b: 0, a: 1 }
                    });
                    c.graph.addPass(clear, {
                        rendererList: c.createOrderedRendererList({ cullingResults, meshes: [] }),
                        colorAttachments: [attachment(output.color(0))]
                    });
                    const color = consumed
                        ? output.color(0)
                        : c.graph.createTexture('Unused intermediate', {
                              format: 'rgba8unorm',
                              extent: { width: 16, height: 16 }
                          });
                    c.graph.addPass(pass, {
                        rendererList: c.createRendererList({
                            cullingResults,
                            queue: 'all',
                            sorting: 'none'
                        }),
                        colorAttachments: [attachment(color)]
                    });
                }
            })
        };
        const renderer = await H.Renderer.create({
            backend: 'webgpu',
            domElement: document.createElement('canvas'),
            width: 16,
            height: 16,
            antialias: false,
            renderPipeline: factory
        });
        try {
            const scene = new H.Node(),
                view = camera(),
                target = renderer.createRenderTarget({
                    width: 16,
                    height: 16,
                    depthStencilAttachment: false
                });
            const material = new H.BasicMaterial({
                lightType: 'NONE',
                state: { depthWrite: false, depthTest: false }
            });
            new H.Mesh({ geometry: new H.BoxGeometry(), material }).addTo(scene);
            const create = vi.spyOn(deviceOf(renderer), 'createGraphicsPipeline');
            const prepare = vi.spyOn(MeshDrawProcessor.prototype, 'prepare');
            renderer.renderToTarget(target, scene, view);
            await renderer.waitForIdle();
            expect(prepare).not.toHaveBeenCalled();
            expect(create).not.toHaveBeenCalled();
            expect(renderer.renderInfo.drawCount).toBe(0);
            consumed = true;
            renderer.renderToTarget(target, scene, view);
            await renderer.waitForIdle();
            expect(prepare).toHaveBeenCalledOnce();
            expect(create).toHaveBeenCalledOnce();
            const { data } = await target.readColorAttachment();
            expect(data.some((value, i) => i % 4 === 0 && value > 0)).toBe(true);
        } finally {
            renderer.destroy();
        }
    });

    it('avoids empty Clustered addon walks and sees hidden or newly attached participants', async () => {
        const geometry = new H.BoxGeometry();
        const material = new H.PBRMaterial({ emissionFactor: new H.Color(1, 0, 0) });
        const factory = new H.ClusteredForwardPlusPipelineFactory({
            buckets: [{ geometry, material }],
            maxObjects: 4,
            maxLights: 1,
            maxLightIndices: 8,
            maxViewportWidth: 32,
            maxViewportHeight: 32,
            bloomStrength: 0
        });
        const renderer = await H.Renderer.create({
            backend: 'webgpu',
            domElement: document.createElement('canvas'),
            width: 32,
            height: 32,
            antialias: false,
            renderPipeline: factory
        });
        try {
            const target = renderer.createRenderTarget({
                width: 32,
                height: 32,
                depthStencilAttachment: false
            });
            const scene = new H.Node();
            new H.Mesh({ geometry, material }).addTo(scene);
            const view = camera();
            const traverse = vi.spyOn(scene, 'traverse');
            renderer.renderToTarget(target, scene, view);
            // View preparation, world transforms and GPU Scene collection cover the whole tree.
            expect(traverse.mock.calls.length).toBeLessThanOrEqual(3);
            const pixels = (await target.readColorAttachment()).data;
            expect(pixels[(16 * 32 + 16) * 4]).toBeGreaterThan(0);

            const record = vi.fn<H.RenderNodeGPUExtension['record']>();
            const submitted = vi.fn();
            const extension: H.RenderNodeExtension = {
                gpu: {
                    hasOpaqueRenderers: false,
                    hasPendingWork: true,
                    requiresSampledDepth: false,
                    isVisible: () => false,
                    record,
                    frameSubmitted: submitted,
                    frameDiscarded: vi.fn()
                }
            };
            const addon = new H.Node();
            Reflect.set(addon, H.RENDER_NODE_EXTENSION, extension);
            const hidden = new H.Node({ visible: false }).addChild(addon).addTo(scene);
            renderer.renderToTarget(target, scene, view);
            expect(record).toHaveBeenCalledOnce();
            expect(record.mock.calls[0]?.slice(-2)).toEqual([false, 'transparent']);
            expect(submitted).toHaveBeenCalledOnce();
            expect((await target.readColorAttachment()).data).toEqual(pixels);

            hidden.removeFromParent();
            addon.removeFromParent();
            traverse.mockClear();
            record.mockClear();
            renderer.renderToTarget(target, scene, view);
            expect(traverse.mock.calls.length).toBeLessThanOrEqual(3);
            expect(record).not.toHaveBeenCalled();

            const direct = new H.Mesh({
                geometry,
                material: new H.BasicMaterial({ lightType: 'NONE' })
            }).addTo(scene);
            direct.on('beforeRender', () => addon.addTo(scene), true);
            renderer.renderToTarget(target, scene, view, true);
            expect(record).toHaveBeenCalledOnce();
            expect(submitted).toHaveBeenCalledTimes(2);
        } finally {
            renderer.destroy();
        }
    });

    it('keeps previous Hi-Z outside a moving occluder and reveals objects in its old footprint', async () => {
        const geometry = new H.BoxGeometry(),
            material = new H.PBRMaterial();
        const factory = new H.ClusteredForwardPlusPipelineFactory({
            buckets: [{ geometry, material }],
            maxObjects: 4,
            maxLights: 1,
            maxLightIndices: 8,
            maxViewportWidth: 129,
            maxViewportHeight: 127,
            bloomStrength: 0
        });
        const renderer = await H.Renderer.create({
            backend: 'webgpu',
            domElement: document.createElement('canvas'),
            width: 129,
            height: 127,
            antialias: false,
            renderingProfile: 'high-end',
            renderPipeline: factory
        });
        try {
            const scene = new H.Node(),
                view = camera(),
                target = renderer.createRenderTarget({
                    width: 129,
                    height: 127,
                    depthStencilAttachment: false
                });
            const make = (x: number, z: number, width: number): H.Mesh =>
                new H.Mesh({
                    geometry,
                    material,
                    x,
                    z,
                    scaleX: width,
                    scaleY: 1.3,
                    scaleZ: 0.1
                }).addTo(scene);
            const mover = make(-1.5, 1, 1.45);
            make(1.5, 1, 1.45);
            // Perspective-aligned small receivers under separate previously visible walls.
            const left = make(-2.4, -2, 0.12).setScale(0.12);
            make(2.4, -2, 0.12).setScale(0.12);
            const draw = async (): Promise<Readonly<H.ClusteredForwardPlusDiagnostics>> => {
                renderer.renderToTarget(target, scene, view);
                await renderer.waitForIdle();
                return factory.readDiagnostics();
            };
            await draw();
            expect(await draw()).toMatchObject({
                hiZValid: true,
                visibleObjectCount: 2,
                occludedObjectCount: 2
            });
            mover.x = -20;
            expect(await draw()).toMatchObject({
                hiZValid: true,
                visibleObjectCount: 2,
                occludedObjectCount: 1
            });
            left.layer = 2;
            expect((await draw()).visibleObjectCount).toBe(1);
        } finally {
            renderer.destroy();
        }
    }, 20000);

    it('shares registered streams, culls stable objects, retries layer edits and reuses warmed scene PSOs', async () => {
        const geometry = new H.BoxGeometry();
        const frontMaterial = new H.PBRMaterial({ roughness: 0.2 }),
            backMaterial = new H.PBRMaterial({ roughness: 0.8 });
        const direct = new H.Mesh({
            geometry,
            material: new H.PBRMaterial({ clearcoatFactor: 0.5 }),
            x: 20
        });
        const prepare = vi.spyOn(GPUDrivenPipelineResourceCache.prototype, 'prepareScene');
        const factory = new H.ClusteredForwardPlusPipelineFactory({
            buckets: [
                { geometry, material: frontMaterial },
                { geometry, material: backMaterial }
            ],
            variantManifest: { entries: [{ mesh: direct, shadowed: false }] },
            maxObjects: 4,
            maxLights: 4,
            maxLightIndices: 512,
            maxLightsPerCluster: 4,
            maxViewportWidth: 96,
            maxViewportHeight: 96,
            bloomStrength: 0
        });
        const canvas = document.createElement('canvas');
        const diagnostics = registerRendererDiagnostics(canvas);
        const renderer = await H.Renderer.create({
            backend: 'webgpu',
            domElement: canvas,
            width: 96,
            height: 96,
            antialias: false,
            renderingProfile: 'high-end',
            renderPipeline: factory
        });
        try {
            expect(prepare).toHaveBeenCalledOnce();
            const warmed: unknown = prepare.mock.results[0]?.value;
            prepare.mockClear();
            const create = vi.spyOn(deviceOf(renderer), 'createBuffer');
            const scene = new H.Node(),
                view = camera(),
                target = renderer.createRenderTarget({
                    width: 96,
                    height: 96,
                    depthStencilAttachment: false
                });
            const front = new H.Mesh({
                geometry,
                material: frontMaterial,
                scaleX: 3,
                scaleY: 3,
                scaleZ: 0.2,
                z: 1
            }).addTo(scene);
            new H.Mesh({
                geometry,
                material: backMaterial,
                scaleX: 0.2,
                scaleY: 0.2,
                scaleZ: 0.2,
                z: -2
            }).addTo(scene);
            const draw = async (): Promise<Readonly<H.ClusteredForwardPlusDiagnostics>> => {
                renderer.renderToTarget(target, scene, view);
                await renderer.waitForIdle();
                return factory.readDiagnostics();
            };
            await draw();
            await draw();
            expect(await draw()).toMatchObject({
                visibleObjectCount: 1,
                occludedObjectCount: 1,
                clusterLightIndexCount: 0
            });
            const passNames = (): readonly string[] =>
                diagnostics.snapshot().renderGraph?.passes.map(pass => pass.name) ?? [];
            // readDiagnostics() itself submits readbacks. Capture the production graph first.
            renderer.renderToTarget(target, scene, view);
            expect(passNames()).toContain('Clustered Forward+ empty local-light grid');
            expect(passNames()).not.toContain('Clustered Forward+ light index write');
            for (const stream of ['positions', 'normals', 'indices']) {
                expect(
                    create.mock.calls.filter(
                        ([desc]) =>
                            desc.label?.startsWith('GPU Scene bucket ') &&
                            desc.label.endsWith(` ${stream}`)
                    )
                ).toHaveLength(1);
            }
            front.autoUpdateWorldMatrix = false;
            front.layer = 2;
            expect(() => {
                renderer.renderFrame(frame => {
                    frame.renderToTarget(target, scene, view);
                    throw new Error('discard layer edit');
                });
            }).toThrow('discard layer edit');
            front.layer = 1;
            await draw();
            front.layer = 2;
            expect(await draw()).toMatchObject({ visibleObjectCount: 1, occludedObjectCount: 0 });
            const lamp = new H.PointLight({ z: 1, range: 10 }).addTo(scene);
            expect((await draw()).clusterLightIndexCount).toBeGreaterThan(0);
            lamp.enabled = false;
            expect((await draw()).clusterLightIndexCount).toBe(0);
            direct.x = 0;
            direct.addTo(scene);
            await draw();
            expect(prepare.mock.results.some(result => result.value === warmed)).toBe(true);
        } finally {
            renderer.destroy();
        }
    }, 20000);
});

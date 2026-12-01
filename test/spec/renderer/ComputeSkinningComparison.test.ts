import { describe, expect, it } from 'vitest';
import * as H from '../../../src/Hilo3d';
import type { RHIDevice } from '../../../src/render/rhi/core';
import { registerRendererDiagnostics } from '../../../src/render/diagnostics/RendererDiagnosticsRegistry';
import { PORTABLE_FULLSCREEN_VERTEX_SOURCE } from '../../../src/render/pipeline/passes/internal/PortableFullscreenShader';
import {
    createPennantRest,
    pennantDeformPass,
    pennantVertexCount,
    pennantPass,
    PennantComparison,
    type PennantMode
} from '../../../editor/character-deformation';

async function capture(mode: PennantMode, motion: boolean): Promise<Uint8Array> {
    const scene = new H.Node(),
        anchor = new H.Node().addTo(scene);
    const camera = new H.PerspectiveCamera({ aspect: 1, fov: 46, near: 0.1, far: 30 });
    camera.setPosition(0.04, 0, 2.2).lookAt(new H.Vector3(0, 0, 0));
    const feature = new PennantComparison(mode, motion);
    feature.anchor = anchor;
    const canvas = document.createElement('canvas');
    const diagnostics = registerRendererDiagnostics(canvas);
    const renderer = await H.Renderer.create({
        backend: 'webgpu',
        domElement: canvas,
        width: 64,
        height: 64,
        antialias: false,
        renderPipeline: new H.ForwardRenderPipelineFactory({ features: [feature] })
    });
    try {
        const target = renderer.createRenderTarget({ width: 64, height: 64 });
        feature.elapsed = 0;
        renderer.renderToTarget(target, scene, camera);
        feature.elapsed = -0.9;
        expect(() => {
            renderer.renderFrame(frame => {
                frame.renderToTarget(target, scene, camera);
                throw new Error('discard staged joints');
            });
        }).toThrow('discard staged joints');
        feature.elapsed = 0.23;
        renderer.renderToTarget(target, scene, camera);
        const names = diagnostics.snapshot().renderGraph?.passes.map(pass => pass.name) ?? [];
        expect(names).toContain('Pennant depth');
        expect(names).toContain(motion ? 'Pennant motion' : 'Pennant color');
        const dispatches = diagnostics.snapshot().frame.dispatches;
        expect(dispatches).toBe(mode === 'compute' ? 1 : 0);
        const image = (await target.readColorAttachment()).data;
        expect(image.filter((v, i) => i % 4 === 0 && v > 25).length).toBeGreaterThan(330);
        if (mode === 'compute' && !motion) {
            const extension = renderer.getExtension('rhi') as { readonly device: RHIDevice } | null;
            if (!extension) throw new Error('Missing WebGPU device');
            const recovered = new Promise<void>(resolve => {
                renderer.on(
                    'webgpuDeviceRestored',
                    () => {
                        resolve();
                    },
                    true
                );
            });
            extension.device.destroy();
            await recovered;
            renderer.renderToTarget(target, scene, camera);
            expect((await target.readColorAttachment()).data).toEqual(image);
        }
        target.destroy();
        return image;
    } finally {
        renderer.destroy();
    }
}

describe('two-joint pennant deformation', () => {
    it('shares posed vertices across depth and shading, with vertex-path pixel parity after discard and device recovery', async () => {
        const color = await capture('vertex', false);
        const motion = await capture('vertex', true);
        expect(color).not.toEqual(motion);
        expect(await capture('compute', false)).toEqual(color);
        expect(await capture('compute', true)).toEqual(motion);
    }, 30000);
});

/** An orthographic receiver spans clip space in both views. A translated light
 * projects the caster to another part of that plane. Both projections consume the
 * same prepared vertices in one graph, without a readback between the two draws. */
async function receiver(mode: PennantMode): Promise<Uint8Array[]> {
    const compute = mode === 'compute';
    const shadowPass = pennantPass(compute, 'depth');
    const shadedPass = pennantPass(compute, 'color');
    const sample = new H.FullscreenRenderPass({
        name: 'Shadow on receiver',
        shader: new H.Shader({
            vs: PORTABLE_FULLSCREEN_VERTEX_SOURCE,
            fs: `#version 300 es
precision highp float;
// The shared fullscreen vertex stage normalizes attachment rows once. The orthographic
// light shear shifts only X, preserving that native Y coordinate.
in vec2 v_uv;
uniform sampler2D lightDepth;
layout(location=0) out vec4 color;
void main(){
    vec2 lightUV = v_uv + vec2(0.5 * 0.8 * 0.5, 0.0);
    float occluder = texture(lightDepth, lightUV).r;
    float irradiance = lightUV.x <= 1.0 && occluder + 0.001 < 0.9 ? 0.15 : 0.9;
    color = vec4(vec3(irradiance),1.0);
}`
        }),
        pipelineState: {
            ...H.DEFAULT_MATERIAL_PIPELINE_STATE,
            depthTest: false,
            depthWrite: false,
            cullMode: 'none'
        }
    });
    const renderer = await H.Renderer.create({
        backend: 'webgpu',
        width: 64,
        height: 64,
        domElement: document.createElement('canvas'),
        antialias: false,
        renderPipeline: {
            name: 'Two-view deformation fixture',
            requirements: { requiredCapabilities: ['storage-buffer', 'compute-pass'] },
            create(context) {
                const rest = createPennantRest(context);
                const palette = (light: boolean): H.StorageBuffer => {
                    const data = new Float32Array(68);
                    new H.Matrix4().rotateZ(0.4).toArray(data, 0);
                    new H.Matrix4().toArray(data, 16);
                    data[32] = 0.42;
                    const view = new H.Matrix4();
                    view.elements[8] = light ? 0.5 : 0;
                    view.toArray(data, 36);
                    view.toArray(data, 52);
                    return context.createStorageBuffer({
                        byteLength: data.byteLength,
                        usage: ['storage', 'copy-destination'],
                        initialData: data
                    });
                };
                const cameraPose = palette(false),
                    lightPose = palette(true);
                return {
                    name: 'Compare shadows',
                    record(ctx): void {
                        const graph = ctx.graph;
                        const final = graph.importOutput();
                        const base = graph.importStorageBuffer(rest);
                        const camera = graph.importStorageBuffer(cameraPose);
                        const light = graph.importStorageBuffer(lightPose);
                        let vertices = base;
                        if (compute) {
                            vertices = graph.createBuffer('Shared posed mesh', {
                                byteLength: 64 * pennantVertexCount
                            });
                            graph.addPass(pennantDeformPass, {
                                buffers: [
                                    { buffer: base },
                                    { buffer: camera },
                                    { buffer: vertices }
                                ],
                                textures: [],
                                dispatch: { x: 1 }
                            });
                        }
                        const shadow = graph.createTexture('Light depth', {
                            format: 'depth32float',
                            extent: { width: 64, height: 64 }
                        });
                        const draw = { kind: 'draw' as const, vertexCount: pennantVertexCount };
                        graph.addPass(shadowPass, {
                            buffers: [{ buffer: vertices }, { buffer: light }],
                            draw,
                            colorAttachments: [],
                            depthStencilAttachment: {
                                texture: shadow,
                                depthLoadOp: 'clear',
                                depthStoreOp: 'store',
                                depthClearValue: 1
                            }
                        });
                        const attachment = (index: number): H.RenderPipelineColorAttachment => ({
                            texture: final.color(index),
                            loadOp: 'clear',
                            clearValue: { r: 0, g: 0, b: 0, a: 1 },
                            storeOp: 'store'
                        });
                        const sceneDepth = graph.createTexture('Receiver camera depth', {
                            format: 'depth32float',
                            extent: { width: 64, height: 64 }
                        });
                        graph.addPass(shadedPass, {
                            buffers: [{ buffer: vertices }, { buffer: camera }],
                            draw,
                            colorAttachments: [attachment(0)],
                            depthStencilAttachment: {
                                texture: sceneDepth,
                                depthLoadOp: 'clear',
                                depthStoreOp: 'store',
                                depthClearValue: 1
                            }
                        });
                        graph.addPass(sample, {
                            inputTextures: [shadow],
                            colorAttachments: [attachment(1)]
                        });
                    },
                    destroy(): void {
                        rest.destroy();
                        cameraPose.destroy();
                        lightPose.destroy();
                    }
                };
            }
        }
    });
    try {
        const target = renderer.createRenderTarget({
            width: 64,
            height: 64,
            colorAttachments: [{}, {}],
            depthStencilAttachment: false
        });
        renderer.renderToTarget(target, new H.Node(), new H.PerspectiveCamera());
        const shaded = (await target.readColorAttachment()).data;
        const sampled = (await target.readColorAttachment({ attachmentIndex: 1 })).data;
        target.destroy();
        return [shaded, sampled];
    } finally {
        renderer.destroy();
    }
}

it('keeps an offset light-space shadow and camera-view shading in the same frame at identical poses', async () => {
    const vertex = await receiver('vertex');
    const compute = await receiver('compute');
    expect(compute).toEqual(vertex);
    const shadow = compute[1];
    const caster = compute[0];
    if (!shadow || !caster) throw new Error('Missing shadow comparison image');
    let shadowMoment = 0,
        casterMoment = 0,
        shadedPixels = 0,
        casterPixels = 0;
    for (let pixel = 0; pixel < 64 * 64; pixel++) {
        if ((shadow[pixel * 4] ?? 255) < 60) {
            shadowMoment += pixel % 64;
            shadedPixels++;
        }
        if ((caster[pixel * 4] ?? 0) > 25) {
            casterMoment += pixel % 64;
            casterPixels++;
        }
    }
    expect(casterMoment / casterPixels - shadowMoment / shadedPixels).toBeGreaterThan(10);
    expect(shadow.filter((v, i) => i % 4 === 0 && v < 60).length).toBeGreaterThan(200);
    expect(shadow.filter((v, i) => i % 4 === 0 && v > 200).length).toBeGreaterThan(1000);
});

import { describe, expect, it } from 'vitest';
import * as H from 'hilo3d';
import { createMuTracerStageSystem, MUTRACER_STAGE_SERVICE } from '@hilo/addon-mutracer';

describe('MuTracer WebGPU preview', () => {
    it('reports unmapped surfaces and restores canvas ownership on uninstall', async () => {
        const canvas = document.createElement('canvas');
        canvas.style.visibility = 'visible';
        const system = createMuTracerStageSystem({ canvas });
        const stage = await H.Stage.create({
            backend: 'webgpu',
            camera: new H.PerspectiveCamera({ z: 4 }),
            width: 32,
            height: 32,
            systems: [system]
        });
        try {
            const preview = stage.systems.get(MUTRACER_STAGE_SERVICE);
            expect(preview.status).toBe('realtime');
            expect(canvas.style.pointerEvents).toBe('none');
            await expect(preview.exportPNG()).rejects.toThrow(/no current image/);
            new H.Mesh({ geometry: new H.BoxGeometry(), material: new H.BasicMaterial() }).addTo(
                stage
            );
            stage.tick(0);
            expect(preview.status).toBe('error');
            expect(preview.error?.message).toMatch(/PBR material or adapter/);
            stage.uninstallSystem(system.descriptor.id);
            expect(preview.status).toBe('disposed');
            expect(canvas.style.visibility).toBe('visible');
            expect(canvas.style.pointerEvents).toBe('');
            expect(stage.systems.getOptional(MUTRACER_STAGE_SERVICE)).toBeUndefined();
            stage.tick(0);
        } finally {
            stage.destroy();
        }
    });
});

it(
    'preserves asymmetric emissive map rows, invalidates on edits and resizes the real preview',
    { timeout: 60000 },
    async () => {
        const canvas = document.createElement('canvas');
        const system = createMuTracerStageSystem({
            canvas,
            maxSamples: 2,
            idleDelayMs: 0,
            bounces: 1,
            aovs: ['id', 'centerDepth', 'centerNormal'],
            samplingPattern: 'zsobol',
            display: { toneMapping: 'aces' },
            lens: { fStop: 0, focusDistance: 2 }
        });
        const camera = new H.PerspectiveCamera({ z: 2, fov: 42 });
        const stage = await H.Stage.create({
            backend: 'webgpu',
            camera,
            width: 32,
            height: 32,
            systems: [system]
        });
        try {
            const emission = new H.Texture({
                width: 1,
                height: 2,
                image: new Uint8Array([255, 0, 0, 255, 0, 0, 255, 255]),
                wrapS: H.constants.CLAMP_TO_EDGE,
                wrapT: H.constants.CLAMP_TO_EDGE
            });
            const material = new H.PBRMaterial({
                emission,
                emissionFactor: new H.Color(1, 1, 1),
                metallic: 0
            });
            const geometry = new H.Geometry({
                vertices: new H.GeometryData(
                    new Float32Array([-1, 1, 0, -1, -1, 0, 1, -1, 0, 1, 1, 0]),
                    3
                ),
                uvs: new H.GeometryData(new Float32Array([0, 0, 0, 1, 1, 1, 1, 0]), 2),
                indices: new H.GeometryData(new Uint16Array([0, 1, 2, 0, 2, 3]), 1)
            });
            new H.Mesh({ material, geometry }).addTo(stage);
            const preview = stage.systems.get(MUTRACER_STAGE_SERVICE);
            async function settle(): Promise<void> {
                while (preview.status !== 'finished') {
                    stage.tick(0);
                    if (preview.error) throw preview.error;
                    await stage.renderer.waitForIdle();
                    await new Promise<void>(resolve =>
                        requestAnimationFrame(() => {
                            resolve();
                        })
                    );
                }
            }
            await settle();
            const { width, height, data } = await preview.readHDR();
            expect(width).toBe(32);
            expect(height).toBe(32);
            const upper = (5 * width + 16) * 4;
            const lower = (26 * width + 16) * 4;
            expect(data[upper]).toBeGreaterThan(0.7);
            expect(data[upper + 2]).toBeLessThan(0.3);
            expect(data[lower + 2]).toBeGreaterThan(0.7);
            expect(data[lower]).toBeLessThan(0.3);
            const ids = await preview.readPixels('id');
            expect(ids.data).toBeInstanceOf(Uint32Array);
            expect(ids.data).toHaveLength(4 * width * height);
            expect((await preview.readPixels('centerDepth')).data[upper]).toBeCloseTo(2, 2);
            expect((await preview.readPixels('centerNormal')).data[upper + 2]).toBeGreaterThan(0.9);
            await expect(preview.readPixels('roughness')).rejects.toThrow(/not enabled/);
            expect(() => {
                preview.setDisplay({ channel: 'position' });
            }).toThrow(/Enable position/);
            preview.setDisplay({ channel: 'centerDepth', aovDepthRange: [0, 4] });
            expect(preview.samples).toBe(2);
            const webp = await preview.exportImage({ type: 'image/webp', quality: 0.9 });
            expect(webp.type).toBe('image/webp');
            preview.setDisplay({ channel: 'final' });
            preview.setCaustics({
                lightTracing: { photonsPerSample: 1024 },
                photonMapping: { photonsPerSample: 1024, initialRadius: 0.01 }
            });
            expect(preview.samples).toBe(0);
            await settle();
            preview.setCaustics();
            await settle();
            material.emissionFactor.r = 0.1;
            stage.tick(0);
            expect(preview.samples).toBe(0);
            expect(canvas.style.visibility).toBe('hidden');
            await settle();
            expect((await preview.readHDR()).data[upper]).toBeLessThan(0.2);
            stage.resize(48, 32);
            camera.aspect = 1.5;
            stage.tick(0);
            expect(canvas.width).toBe(48);
            expect(preview.samples).toBe(0);
            await settle();
            expect((await preview.readHDR()).width).toBe(48);
        } finally {
            stage.destroy();
        }
    }
);

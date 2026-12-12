import { expect, it } from 'vitest';
import { createScene, type Spectrum } from '../../website/shader/scene';

it.each(['webgl2', 'webgpu'] as const)(
    'presents the homepage shader and animates the bright disk on %s',
    async backend => {
        const canvas = document.createElement('canvas');
        const scene = await createScene(canvas, backend);
        const { stage } = scene;
        const { renderer, camera } = stage;
        const width = 384;
        const height = 192;
        try {
            expect(renderer.backend).toBe(backend);
            if (!camera) throw new Error('Missing scene camera');
            stage.resize(width, height, 1);
            const target = renderer.createRenderTarget({
                width,
                height,
                colorAttachments: [{ format: 'rgba8unorm' }]
            });
            try {
                const sample = async (t: number, spectrum?: Spectrum): Promise<Uint8Array> => {
                    scene.draw(t, 0, 0, false, spectrum);
                    await renderer.waitForIdle();
                    renderer.renderToTarget(target, stage, camera, true);
                    return (await target.readColorAttachment()).data;
                };
                const first = await sample(0);
                const second = await sample(0.8);
                const solar = await sample(0.8, 'solar');
                const nova = await sample(0.8, 'nova');
                let blue = 0;
                let orange = 0;
                let violet = 0;
                let changed = 0;
                for (let i = 0; i < first.length; i += 4) {
                    const intensity = first[i + 2] ?? 0;
                    if (intensity > 180 && intensity > (first[i] ?? 0) * 1.5) blue++;
                    const red = solar[i] ?? 0;
                    if (red > 180 && red > (solar[i + 2] ?? 0) * 1.5) orange++;
                    if ((nova[i + 2] ?? 0) > 180 && (nova[i] ?? 0) > (nova[i + 1] ?? 0) * 1.5)
                        violet++;
                    if (Math.abs(intensity - (second[i + 2] ?? 0)) > 16) changed++;
                }
                expect(blue).toBeGreaterThan(1500);
                expect(orange).toBeGreaterThan(1500);
                expect(violet).toBeGreaterThan(1500);
                expect(changed).toBeGreaterThan(500);
                expect(first[(93 * width + 280) * 4]).toBeLessThan(15);
            } finally {
                target.destroy();
            }
        } finally {
            stage.destroy();
        }
    }
);

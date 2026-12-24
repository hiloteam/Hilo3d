import { expect, it } from 'vitest';
import { BasicMaterial, BoxGeometry, Mesh, Node, OrthographicCamera } from 'hilo3d';
import { createMuTracerSession, MuTracer } from '../src/advanced.js';

it(
    'commits poses and converges offscreen without acquiring a Hilo swapchain',
    { timeout: 60000 },
    async () => {
        const root = new Node();
        const camera = new OrthographicCamera({
            left: -1,
            right: 1,
            bottom: -1,
            top: 1,
            near: 0.1,
            far: 10,
            z: 3
        });
        const model = new Mesh({
            geometry: new BoxGeometry(),
            material: new BasicMaterial()
        }).addTo(root);
        const emission = new MuTracer.OpenPBRMaterial({
            emissionColor: [1, 0.2, 0.1],
            emissionLuminance: 1
        });
        const session = await createMuTracerSession({
            root,
            camera,
            engine: { canvas: new OffscreenCanvas(32, 32) },
            render: { width: 32, height: 32, bounces: 1, aovs: ['centerDepth'] },
            adapter: { material: mesh => (mesh === model ? emission : null) }
        });
        try {
            expect(session.engine.backend).toBe('webgpu');
            expect(session.update()).toBe(true);
            expect(session.update()).toBe(false);
            const work = session.converge({ samples: 2, sampleSequenceOffset: 0 });
            await expect(session.converge({ samples: 1 })).rejects.toThrow(/already converging/);
            expect((await work).samples).toBe(2);
            const center = 4 * (16 * 32 + 16);
            const image = await session.render.readPixels('hdr');
            expect(image.width).toBe(32);
            expect(image.data[center]).toBeGreaterThan(0.5);
            const before = await session.render.readPixels('centerDepth');
            model.z = 1;
            await session.converge({ samples: 2 });
            const after = await session.render.readPixels('centerDepth');
            expect(before.data[center]).toBeCloseTo((after.data[center] ?? 0) + 1, 3);
            const controller = new AbortController();
            controller.abort();
            await expect(
                session.converge({ samples: 1, signal: controller.signal })
            ).rejects.toMatchObject({ name: 'AbortError' });
        } finally {
            session.dispose();
        }
        session.dispose();
        expect(() => session.update()).toThrow(/disposed/);
    }
);

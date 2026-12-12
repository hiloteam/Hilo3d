import { expect, it } from 'vitest';
import { Node, PerspectiveCamera, Renderer } from '../../src/Hilo3d';
import { PelagiaWater } from './pelagiaWater';

it.each(['webgl2', 'webgpu'] as const)(
    'renders the animated Pelagia water shader through %s',
    async backend => {
        const renderer = await Renderer.create({
            backend,
            domElement: document.createElement('canvas'),
            width: 128,
            height: 80,
            antialias: false
        });
        const target = renderer.createRenderTarget({ width: 128, height: 80 });
        const camera = new PerspectiveCamera({ z: 5, aspect: 1.6 });
        const scene = new Node();
        const water = new PelagiaWater();
        scene.addChild(water.mesh);
        async function capture(t: number): Promise<Uint8Array> {
            water.update(t, camera.aspect, 'aurora', false);
            renderer.renderToTarget(target, scene, camera);
            return (await target.readColorAttachment()).data;
        }
        try {
            const first = await capture(0);
            const top = first[(3 * 128 + 100) * 4 + 2] ?? 0;
            const bottom = first[(76 * 128 + 18) * 4 + 2] ?? 0;
            expect(top).toBeGreaterThan(bottom + 25);
            const later = await capture(1);
            expect(later).not.toEqual(first);
            expect(await capture(0)).toEqual(first);
        } finally {
            scene.destroy(renderer);
            target.destroy();
            renderer.destroy();
        }
    }
);

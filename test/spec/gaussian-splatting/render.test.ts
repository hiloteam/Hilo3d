import { expect, it } from 'vitest';
import { GaussianSplat, parseGaussianSplat } from '@hilo/addon-gaussian-splatting';
import {
    BasicMaterial,
    BoxGeometry,
    Color,
    Mesh,
    Node,
    OrthographicCamera,
    PerspectiveCamera,
    Renderer,
    Vector3,
    type Camera,
    type RenderTarget
} from 'hilo3d';
import type { RHIDevice } from '../../../src/render/rhi/core';
import { plyFixture, splatFixture } from './fixtures';

const size = 97;
const center = (48 * size + 48) * 4;

it('orders across 257 blocks, isolates views, preserves opaque depth and rebuilds after discard and release', async () => {
    const renderer = await Renderer.create({
        backend: 'webgpu',
        domElement: document.createElement('canvas'),
        width: size,
        height: size,
        antialias: false,
        clearColor: new Color(0, 0, 0, 1)
    });
    const createTarget = (depthMode: 'standard' | 'reversed'): RenderTarget =>
        renderer.createRenderTarget({
            width: size,
            height: size,
            depthStencilAttachment: { format: 'depth32float', depthMode }
        });
    let target = createTarget('standard');
    let second = createTarget('reversed');
    const scene = new Node();
    // Far blue comes last in the file. The intervening records are fully transparent.
    const bytes = splatFixture(65537);
    const last = 65536 * 32;
    new DataView(bytes.buffer).setFloat32(last + 8, -1, true);
    bytes.set([0, 0, 255, 180], last + 24);
    const cloud = new GaussianSplat(parseGaussianSplat(bytes));
    const group = new Node();
    group.addChild(cloud);
    scene.addChild(group);
    const camera = new PerspectiveCamera({ aspect: 1, z: 3, far: 10 });
    const reversed = new OrthographicCamera({ z: -3, near: 0.1, far: 10, depthMode: 'reversed' });
    reversed.lookAt(new Vector3());
    const read = async (attachment: RenderTarget): Promise<Uint8Array> =>
        (await attachment.readColorAttachment()).data;
    const render = async (
        view: Camera = camera,
        attachment: RenderTarget = target
    ): Promise<Uint8Array> => {
        renderer.renderToTarget(attachment, scene, view);
        return read(attachment);
    };
    try {
        cloud.prepare(renderer);
        expect(() => {
            renderer.renderFrame(frame => {
                frame.renderToTarget(target, scene, camera);
                throw new Error('Deliberate discard');
            });
        }).toThrow(/Deliberate discard/u);
        renderer.renderFrame(frame => {
            frame.renderToTarget(target, scene, camera);
            frame.renderToTarget(second, scene, reversed);
        });
        await renderer.waitForIdle();
        const front = await read(target);
        const back = await read(second);
        expect(front[center]).toBeCloseTo(180, 0);
        expect(front[center + 2]).toBeCloseTo(53, 0);
        expect(back[center + 2]).toBeCloseTo(180, 0);
        expect(back[center]).toBeCloseTo(53, 0);
        expect(front[center + 40]).toBeGreaterThan(90);
        expect(front[center + 40 * size]).toBeLessThan(5);

        renderer.releaseGPUResources();
        target = createTarget('standard');
        second = createTarget('reversed');
        expect(await render()).toEqual(front);
        group.rotationZ = 90;
        const vertical = await render();
        expect(vertical[center + 40]).toBeLessThan(5);
        expect(vertical[center + size * 40]).toBeGreaterThan(90);
        group.visible = false;
        expect((await render())[center]).toBe(0);
        group.visible = true;
        cloud.layer = 2;
        camera.visibility = 1;
        expect((await render())[center]).toBe(0);
        cloud.layer = 1;
        cloud.x = 50;
        expect((await render())[center]).toBe(0);
        cloud.x = 0;
        const blocker = new Mesh({
            geometry: new BoxGeometry({ width: 1, height: 1, depth: 0.1 }),
            material: new BasicMaterial({ lightType: 'NONE', diffuse: new Color(0, 1, 0) }),
            z: -0.5
        });
        scene.addChild(blocker);
        // Both camera conventions must retain the opaque green surface between the layers.
        const mixed = await render();
        expect([...mixed.slice(center, center + 3)]).toEqual([180, 75, 0]);
        const reverseMixed = await render(reversed, second);
        expect([...reverseMixed.slice(center, center + 3)]).toEqual([0, 75, 180]);
        cloud.destroy(renderer).destroy(renderer);
        expect(() => {
            cloud.prepare(renderer);
        }).toThrow(/destroyed/u);
    } finally {
        scene.destroy(renderer);
        target.destroy();
        second.destroy();
        renderer.destroy();
    }
}, 30000);

it('evaluates directional SH, keeps equal-depth input order and clips invisible centers', async () => {
    const renderer = await Renderer.create({
        backend: 'webgpu',
        domElement: document.createElement('canvas'),
        width: size,
        height: size,
        antialias: false,
        clearColor: new Color(0, 0, 0, 1)
    });
    const target = renderer.createRenderTarget({ width: size, height: size });
    const scene = new Node();
    const camera = new PerspectiveCamera({ aspect: 1, z: 3, far: 8 });
    const cloud = new GaussianSplat(
        parseGaussianSplat(plyFixture(3, { f_rest_1: 0.8, f_rest_16: -0.8, f_rest_41: 0.45 })),
        { colorSpace: 'linear' }
    );
    scene.addChild(cloud);
    async function rgb(): Promise<Uint8Array> {
        renderer.renderToTarget(target, scene, camera);
        return (await target.readColorAttachment({ x: 48, y: 48, width: 1, height: 1 })).data;
    }
    try {
        const a = await rgb();
        expect(a[0]).toBeLessThan(40);
        expect(a[1]).toBeGreaterThan(210);
        expect(a[2]).toBeLessThan(70);
        const extension = renderer.getExtension('rhi') as { readonly device: RHIDevice } | null;
        if (!extension) throw new Error('Missing WebGPU device');
        const device = extension.device;
        const restored = new Promise<void>((resolve, reject) => {
            renderer.on(
                'webgpuDeviceRestored',
                () => {
                    resolve();
                },
                true
            );
            renderer.on(
                'webgpuDeviceRecoveryFailed',
                () => {
                    reject(new Error('Device recovery failed'));
                },
                true
            );
        });
        device.destroy();
        await restored;
        expect(extension.device).not.toBe(device);
        expect(await rgb()).toEqual(a);
        cloud.rotationY = 180;
        const b = await rgb();
        expect(b[0]).toBeGreaterThan(210);
        expect(b[1]).toBeLessThan(40);
        expect(b[2]).toBeGreaterThan(195);
        cloud.shDegree = 0;
        const dc = await rgb();
        expect(dc[0]).toBe(dc[1]);
        expect(dc[1]).toBe(dc[2]);
        cloud.z = 4;
        expect((await rgb())[0]).toBe(0);
        cloud.z = -10;
        expect((await rgb())[0]).toBe(0);
        cloud.destroy(renderer);
        const data = splatFixture(259);
        data.set([0, 0, 255, 180], 258 * 32 + 24);
        scene.addChild(new GaussianSplat(parseGaussianSplat(data)));
        const tie = await rgb();
        expect([...tie.slice(0, 3)]).toEqual([53, 0, 180]);
    } finally {
        scene.destroy(renderer);
        target.destroy();
        renderer.destroy();
    }
}, 30000);

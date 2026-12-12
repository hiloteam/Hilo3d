import { expect, it } from 'vitest';
import { GaussianSplat, parseGaussianSplat } from '@hilo/addon-gaussian-splatting';
import { Color, ForwardRenderPipelineFactory, Node, OrthographicCamera, Renderer } from 'hilo3d';
import { registerRendererDiagnostics } from '../../../src/render/diagnostics/RendererDiagnosticsRegistry';
import { splatFixture } from './fixtures';

async function setup(highPrecision = false) {
    const canvas = document.createElement('canvas');
    const diagnostics = registerRendererDiagnostics(canvas);
    const renderer = await Renderer.create({
        backend: 'webgpu',
        ...(highPrecision
            ? {
                  renderPipeline: new ForwardRenderPipelineFactory({
                      sceneColorFormat: 'rgba16float'
                  })
              }
            : {}),
        domElement: canvas,
        width: 97,
        height: 97,
        antialias: false,
        clearColor: new Color(0, 0, 0, 1)
    });
    const target = renderer.createRenderTarget({ width: 97, height: 97 });
    const scene = new Node();
    const camera = new OrthographicCamera({ z: 3, near: 0.1, far: 20 });
    return {
        renderer,
        target,
        scene,
        camera,
        async capture() {
            renderer.renderToTarget(target, scene, camera);
            const { dispatches, indirectDraws } = diagnostics.snapshot().frame;
            const pixels = (await target.readColorAttachment()).data;
            return {
                dispatches,
                indirectDraws,
                pixels,
                center: Array.from(pixels.subarray((48 * 97 + 48) * 4, (48 * 97 + 48) * 4 + 3))
            };
        },
        destroy() {
            scene.destroy(renderer);
            target.destroy();
            renderer.destroy();
        }
    };
}

it('sorts interleaved clouds together regardless of attachment order or camera layers', async () => {
    const fixture = await setup();
    try {
        const outer = splatFixture(2);
        outer.set([0, 0, 255, 180], 56);
        new DataView(outer.buffer).setFloat32(40, -2, true);
        const middle = splatFixture();
        middle.set([0, 255, 0, 180], 24);
        const redBlue = new GaussianSplat(parseGaussianSplat(outer));
        const green = new GaussianSplat(parseGaussianSplat(middle));
        green.z = -1;
        green.layer = 2;
        redBlue.layer = 1;
        fixture.scene.addChild(redBlue);
        fixture.scene.addChild(green);
        const a = await fixture.capture();
        // Red over green over blue. No per-node draw order can yield this color.
        expect(a.center).toEqual([180, 53, 16]);
        expect(a.indirectDraws).toBe(1);
        fixture.scene.addChild(redBlue);
        const b = await fixture.capture();
        expect(b.pixels).toEqual(a.pixels);
        green.z = 1;
        expect((await fixture.capture()).center).toEqual([53, 180, 16]);
        fixture.camera.visibility = 1;
        expect((await fixture.capture()).center).toEqual([180, 0, 53]);
        fixture.camera.visibility = 3;
        green.x = -9;
        expect((await fixture.capture()).center).toEqual([180, 0, 53]);
    } finally {
        fixture.destroy();
    }
}, 30000);

it('reuses only submitted views, protects clone ownership and culls whole clouds without clipping tails', async () => {
    const fixture = await setup();
    const { renderer, camera, scene, target } = fixture;
    try {
        const node = new GaussianSplat(parseGaussianSplat(splatFixture()));
        scene.addChild(node);
        const cold = await fixture.capture();
        expect(cold.dispatches).toBeGreaterThan(0);
        const warm = await fixture.capture();
        expect(warm.dispatches).toBe(0);
        expect(warm.indirectDraws).toBe(1);
        expect(warm.pixels).toEqual(cold.pixels);
        node.opacity = 0.5;
        expect(() => {
            renderer.renderFrame(frame => {
                frame.renderToTarget(target, scene, camera);
                throw new Error('Discard cache miss');
            });
        }).toThrow(/Discard cache miss/u);
        const retried = await fixture.capture();
        expect(retried.dispatches).toBe(cold.dispatches);
        expect(retried.center).toEqual([90, 0, 0]);
        node.antialiased = true;
        expect((await fixture.capture()).dispatches).toBe(cold.dispatches);
        node.antialiased = false;
        node.x = 1.15;
        const edge = await fixture.capture();
        expect(edge.pixels[(48 * 97 + 96) * 4]).toBeGreaterThan(45);
        node.x = 42;
        const absent = await fixture.capture();
        expect(absent.indirectDraws).toBe(0);
        expect(absent.dispatches).toBe(0);
        node.x = 0;
        const copy = node.clone();
        copy.x = 0.5;
        scene.addChild(copy);
        const pair = await fixture.capture();
        expect(pair.indirectDraws).toBe(1);
        node.destroy(renderer);
        const remaining = await fixture.capture();
        expect(remaining.center[0]).toBeGreaterThan(30);
        expect(remaining.center[0]).toBeLessThan(50);
        expect((await fixture.capture()).dispatches).toBe(0);
        renderer.releaseGPUResources();
        const fresh = renderer.createRenderTarget({ width: 97, height: 97 });
        renderer.renderToTarget(fresh, scene, camera);
        expect((await fresh.readColorAttachment()).data).toEqual(remaining.pixels);
        fresh.destroy();
    } finally {
        fixture.destroy();
    }
}, 30000);

it('retains the same Gaussian falloff when a close-up is clipped to its raster budget', async () => {
    const fixture = await setup();
    try {
        const data = parseGaussianSplat(splatFixture());
        const original = new GaussianSplat(data);
        fixture.scene.addChild(original);
        const full = await fixture.capture();
        original.destroy(fixture.renderer);
        const clipped = new GaussianSplat(data, { maxRadius: 12 });
        fixture.scene.addChild(clipped);
        const capped = await fixture.capture();
        for (let dx = -11; dx <= 11; dx++) {
            const i = (48 * 97 + 48 + dx) * 4;
            expect(capped.pixels[i]).toBe(full.pixels[i]);
        }
        expect(capped.pixels[(48 * 97 + 63) * 4]).toBe(0);
        expect(full.pixels[(48 * 97 + 63) * 4]).toBeGreaterThan(100);
    } finally {
        fixture.destroy();
    }
}, 30000);

it('accumulates dim sub-byte contributions in linear half float and supports transient-only views', async () => {
    const fixture = await setup(true);
    try {
        const count = 256;
        const bytes = splatFixture(count);
        for (let i = 0; i < count; i++) bytes.set([64, 100, 128, 2], i * 32 + 24);
        const node = new GaussianSplat(parseGaussianSplat(bytes), { cacheView: false });
        fixture.scene.addChild(node);
        const { center, dispatches } = await fixture.capture();
        // The analytic center alpha is 1 - (1-a)^N. Each individual RGB contribution
        // is below half an 8-bit code, so rounding to RGBA8 per layer would give black.
        const opacity = 1 - (1 - 2 / 255) ** count;
        const expected = [64, 100, 128].map(
            channel => 255 * opacity * ((channel / 255 + 0.055) / 1.055) ** 2.4
        );
        for (const [i, value] of expected.entries()) {
            expect(Math.abs((center[i] ?? -100) - value)).toBeLessThan(2);
        }
        expect(dispatches).toBeGreaterThan(0);
        const next = await fixture.capture();
        expect(next.dispatches).toBe(dispatches);
        expect(next.center).toEqual(center);
    } finally {
        fixture.destroy();
    }
}, 30000);

import { describe, expect, it } from 'vitest';
import {
    GaussianSplat,
    loadGaussianSplat,
    parseGaussianSplat
} from '@hilo/addon-gaussian-splatting';
import { Renderer } from 'hilo3d';
import { sourceFor } from '../../../addon-gaussian-splatting/src/data';
import { plyFixture, splatFixture } from './fixtures';

function ngsp(version: number): Uint8Array<ArrayBuffer> {
    const bytes = new Uint8Array(version === 2 ? 35 : 36);
    bytes.set([78, 71, 83, 80, version, 0, 0, 0, 1, 0, 0, 0, 0, 12, 1, 0]);
    bytes.set([0, 240, 255, 0, 16, 0, 0, 8, 0, 128, 255, 127, 0, 160, 144, 128], 16);
    if (version === 2) bytes.set([128, 128, 128], 32);
    else bytes[35] = 192;
    return bytes;
}

describe('Gaussian splat decoding', () => {
    it('normalizes WXYZ in an offset SPLAT view without retaining the input buffer', () => {
        const input = splatFixture();
        input.set([218, 128, 128, 218], 28);
        const padded = new Uint8Array(38);
        padded.set(input, 3);
        const data = parseGaussianSplat(padded.subarray(3, 35));
        padded.fill(0);
        expect(data).toMatchObject({
            count: 1,
            format: 'splat',
            min: [0, 0, 0],
            max: [0, 0, 0],
            shDegree: 0
        });
        const { axes } = sourceFor(data);
        expect(axes[4]).toBeCloseTo(0, 6);
        expect(axes[5]).toBeCloseTo(0.4, 6);
        expect(axes[8]).toBeCloseTo(-0.08, 6);
        expect(axes[3]).toBeCloseTo(180 / 255);
        expect(axes[7]).toBe(1);
    });
    it('decodes non-aligned PLY columns with CRLF and transposes channel-major SH before truncation', () => {
        const bytes = plyFixture(3, {
            opacity: 0,
            f_dc_2: 1,
            x: -8,
            y: 2,
            f_rest_0: 1,
            f_rest_15: -1,
            f_rest_30: 2
        });
        const data = parseGaussianSplat(bytes, { maxSHDegree: 1 });
        expect(data).toMatchObject({
            format: 'ply',
            shDegree: 1,
            min: [-8, 2, 0],
            max: [-8, 2, 0],
            byteLength: 84
        });
        const { axes, harmonics } = sourceFor(data);
        expect(axes[3]).toBe(0.5);
        expect(axes[4]).toBeCloseTo(0.3);
        expect(axes[15]).toBeCloseTo(0.78209479);
        expect(harmonics[0]).toBe(0xbc003c00);
        expect(harmonics[1]).toBe(0x4000);
        expect(parseGaussianSplat(bytes, { maxSHDegree: 0 }).byteLength).toBeLessThan(
            data.byteLength
        );
    });
    it('respects a SPLAT file extension even if the first coordinate resembles gzip', async () => {
        const input = splatFixture();
        input.set([0x1f, 0x8b, 0x08, 0x3f], 0);
        const asset = await loadGaussianSplat(new File([input], 'capture.splat'));
        expect(asset.min[0]).toBe(new DataView(input.buffer).getFloat32(0, true));
    });
    it.each([2, 3, 4])(
        'opens gzip NGSP v%i with signed coordinates and a bounded inflater',
        async version => {
            const raw = ngsp(version);
            const gzip = await new Response(
                new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'))
            ).blob();
            const data = await loadGaussianSplat(gzip);
            expect(data).toMatchObject({ format: 'spz', min: [-1, 1, 0.5], antialiased: true });
            expect(sourceFor(data).axes[4]).toBeCloseTo(1, 3);
            expect(() => parseGaussianSplat(raw.subarray(0, raw.length - 1))).toThrow(/length/u);
        }
    );
    it('checks flags, byte budgets, SH layout, finite values and positive radii before rendering', async () => {
        const raw = ngsp(3);
        raw[12] = 4;
        expect(() => parseGaussianSplat(raw)).toThrow(/degree/u);
        expect(() => parseGaussianSplat(splatFixture(2), { maxSplats: 1 })).toThrow(/maxSplats/u);
        expect(() => parseGaussianSplat(splatFixture().subarray(0, 31))).toThrow(/32-byte/u);
        expect(() => parseGaussianSplat(plyFixture().subarray(0, -1))).toThrow(/Truncated/u);
        expect(() => parseGaussianSplat(plyFixture(1, { f_rest_12: 0 }))).toThrow(/degree/u);
        expect(() => parseGaussianSplat(plyFixture(1, { f_rest_1: NaN }))).toThrow(/coefficient/u);
        expect(() => parseGaussianSplat(plyFixture(0, { rot_0: 0 }))).toThrow(/index 0/u);
        expect(() => parseGaussianSplat(plyFixture(0, { scale_0: Infinity }))).toThrow(/index 0/u);
        expect(() => parseGaussianSplat(plyFixture(0, { z: NaN }))).toThrow(/index 0/u);
        const invalid = splatFixture();
        new DataView(invalid.buffer).setFloat32(12, -1, true);
        expect(() => parseGaussianSplat(invalid)).toThrow(/index 0/u);
        const rawGzip = await new Response(
            new Blob([splatFixture(200)]).stream().pipeThrough(new CompressionStream('gzip'))
        ).blob();
        await expect(loadGaussianSplat(rawGzip, { maxBytes: rawGzip.size })).rejects.toThrow(
            /maxBytes/u
        );
        await expect(loadGaussianSplat(new Response(null, { status: 404 }))).rejects.toThrow(
            /404/u
        );
    });
    it('cancels readers when aborted or over budget without a content-length', async () => {
        for (const abort of [true, false]) {
            let cancelled = false;
            const controller = new AbortController();
            const stream = new ReadableStream<Uint8Array>({
                start(sink) {
                    sink.enqueue(splatFixture());
                },
                cancel() {
                    cancelled = true;
                }
            });
            const pending = loadGaussianSplat(new Response(stream), {
                signal: controller.signal,
                maxBytes: abort ? 100 : 10
            });
            if (abort) controller.abort(new Error('stop'));
            await expect(pending).rejects.toThrow(abort ? /stop/u : /maxBytes/u);
            expect(cancelled).toBe(true);
        }
    });
    it('validates settings, clones node state and explicitly rejects WebGL2', async () => {
        const data = parseGaussianSplat(splatFixture());
        const cloud = new GaussianSplat(data, { opacity: 0.7 });
        cloud.setPosition(1, 2, 3);
        cloud.rotationZ = 42;
        expect(() => {
            cloud.shDegree = 2;
        }).toThrow(/shDegree/u);
        expect(() => {
            cloud.splatScale = -1;
        }).toThrow(/splatScale/u);
        expect(() => new GaussianSplat(data, { opacity: NaN })).toThrow(/opacity/u);
        const clone = cloud.clone();
        expect(clone.data).toBe(data);
        expect(clone.x).toBe(1);
        expect(clone.opacity).toBe(0.7);
        expect(clone.rotationZ).toBeCloseTo(42);
        const renderer = await Renderer.create({
            backend: 'webgl2',
            domElement: document.createElement('canvas'),
            width: 16,
            height: 16
        });
        try {
            expect(() => {
                cloud.prepare(renderer);
            }).toThrow(/requires WebGPU/u);
        } finally {
            renderer.destroy();
        }
    });
});

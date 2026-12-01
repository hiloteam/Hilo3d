import { stat } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { PNG } from 'pngjs';
import type { ExampleBackend } from './example-paths';
import { installPageFailureMonitor } from './page-failure-monitor';
import {
    assertStableInstrumentationHealth,
    awaitTrackedGPUQueues,
    installRenderHealthProbe,
    nativeRenderProgress,
    nativeRenderProgressAdvanced,
    readRenderHealth,
    waitForStableAnimationFrames
} from './render-health';
import { captureStableFrame } from './stable-capture';

const harborCells = ['beacon', 'east', 'west'];
const sceneStyle = `body * { visibility: hidden !important; }
canvas[data-hilo3d-backend] { visibility: visible !important; }`;

async function capture(page: Page, backend: ExampleBackend): Promise<Buffer> {
    return captureStableFrame(page, backend, { style: sceneStyle, frames: 2 });
}

function compareBeacon(
    coarse: Buffer,
    detail: Buffer
): {
    coverage: number;
    overlap: number;
    changed: number;
} {
    const a = PNG.sync.read(coarse);
    const b = PNG.sync.read(detail);
    expect([a.width, a.height]).toEqual([b.width, b.height]);
    let sampled = 0;
    let union = 0;
    let intersection = 0;
    let changed = 0;
    // Warm masonry and terracotta against the sky and sea identify the harbor's architecture.
    // A missing proxy leaves the close camera looking straight through the landmark.
    const masonry = (image: PNG, i: number): boolean => {
        const red = image.data.readUInt8(i);
        return red - image.data.readUInt8(i + 1) > 12 && red - image.data.readUInt8(i + 2) > 20;
    };
    for (let y = Math.floor(a.height * 0.1); y < a.height * 0.8; y++) {
        for (let x = Math.floor(a.width * 0.25); x < a.width * 0.75; x++) {
            const offset = (y * a.width + x) * 4;
            const inCoarse = masonry(a, offset);
            const inDetail = masonry(b, offset);
            sampled++;
            if (!inCoarse && !inDetail) continue;
            union++;
            if (inCoarse && inDetail) intersection++;
            if (
                [0, 1, 2].some(
                    channel =>
                        Math.abs(
                            a.data.readUInt8(offset + channel) - b.data.readUInt8(offset + channel)
                        ) > 8
                )
            )
                changed++;
        }
    }
    return {
        coverage: union / sampled,
        overlap: intersection / Math.max(1, union),
        changed: changed / Math.max(1, union)
    };
}

for (const backend of ['webgl2', 'webgpu'] as const) {
    test(`Tidepost Harbor preserves the beacon through a delayed, corrupt detail response and retry @${backend}`, async ({
        page
    }, testInfo) => {
        test.setTimeout(90_000);
        await page.setViewportSize({ width: 960, height: 640 });
        const failures = await installPageFailureMonitor(page);
        await installRenderHealthProbe(page);
        const started: string[] = [];
        const finished: string[] = [];
        const assetName = (url: string): string | undefined =>
            /\/tidepost\/([^/?]+\.glb)(?:\?|$)/u.exec(url)?.[1];
        page.on('request', req => {
            const name = assetName(req.url());
            if (name) started.push(name);
        });
        page.on('requestfinished', req => {
            const name = assetName(req.url());
            if (name) finished.push(name);
        });
        let release!: () => void;
        const gate = new Promise<void>(resolve => {
            release = resolve;
        });
        // Give the production reader a complete transfer of the declared size with an invalid GLB header.
        // The ordinary retry continues to the asset on disk and exercises the full decoder.
        let attempts = 0;
        await page.route('**/tidepost/beacon-detail.glb*', async route => {
            if (++attempts === 1) {
                await gate;
                const file = await stat(
                    new URL('../../examples/assets/tidepost/beacon-detail.glb', import.meta.url)
                );
                const corrupt = Buffer.alloc(file.size);
                corrupt.write('glTF'); // GLB version zero must be rejected after transport completes.
                await route.fulfill({
                    status: 200,
                    contentType: 'model/gltf-binary',
                    body: corrupt
                });
            } else {
                await route.continue();
            }
        });
        try {
            await page.goto(`/examples/tidepost_harbor.html?test=1&backend=${backend}`);
            const body = page.locator('body');
            await expect(body).toHaveAttribute('data-ready', 'true', { timeout: 30_000 });
            const coarseCells = page.locator('[data-cell][data-lod="coarse"]');
            await expect(coarseCells).toHaveCount(3);
            await expect
                .poll(() => [...finished].sort())
                .toEqual(harborCells.map(id => `${id}-coarse.glb`));
            expect(started).toHaveLength(3);
            const overview = await capture(page, backend);
            await testInfo.attach('harbor-overview', { body: overview, contentType: 'image/png' });

            const beacon = page.locator('[data-cell="beacon"]');
            await page.locator('#view-beacon').click();
            await expect.poll(() => started.includes('beacon-detail.glb')).toBe(true);
            await expect(beacon).toHaveAttribute('data-lod', 'coarse');
            const before = nativeRenderProgress(await readRenderHealth(page), backend);
            const proxy = await capture(page, backend);
            expect(
                nativeRenderProgressAdvanced(
                    before,
                    nativeRenderProgress(await readRenderHealth(page), backend),
                    backend
                )
            ).toBe(true);
            await expect(beacon).toHaveAttribute('data-lod', 'coarse');
            expect(finished).not.toContain('beacon-detail.glb');
            release();

            const status = page.locator('#stream-status');
            await expect(status).toHaveAttribute('data-failed', '1');
            await expect(beacon).toHaveAttribute('data-lod', 'coarse');
            await page.locator('summary').click();
            await page.locator('#retry').click();
            await expect(beacon).toHaveAttribute('data-lod', 'detail', { timeout: 25_000 });
            await expect(status).toHaveAttribute('data-failed', '0');
            await expect
                .poll(() => finished.filter(name => name === 'beacon-detail.glb').length)
                .toBe(2);
            expect(attempts).toBe(2);
            const refined = await capture(page, backend);
            const geometry = compareBeacon(proxy, refined);
            await testInfo.attach('beacon-coarse', { body: proxy, contentType: 'image/png' });
            await testInfo.attach('beacon-refined', { body: refined, contentType: 'image/png' });
            await testInfo.attach('beacon-footprint', {
                body: JSON.stringify(geometry),
                contentType: 'application/json'
            });
            expect(geometry.coverage).toBeGreaterThan(0.03);
            expect(geometry.overlap).toBeGreaterThan(0.5);
            expect(geometry.changed).toBeGreaterThan(0.005);
            // The change in projected error from ordinary wheel navigation must evict the detail
            // even when the selected camera preset stays on the beacon.
            await page.mouse.move(480, 320);
            await page.mouse.wheel(0, 1400);
            await expect(coarseCells).toHaveCount(3);
            await expect(page.locator('#view-beacon')).toHaveAttribute('aria-pressed', 'true');
            await page.locator('#view-overview').click();
            const distanceView = await capture(page, backend);
            expect(compareBeacon(overview, distanceView).changed).toBeLessThan(0.03);
            expect(compareBeacon(refined, distanceView).changed).toBeGreaterThan(0.15);
            await assertStableInstrumentationHealth(backend, 'Tidepost swaps and releases detail', {
                waitForStableAnimationFrames: () => waitForStableAnimationFrames(page),
                awaitTrackedGPUQueues: () => awaitTrackedGPUQueues(page),
                readRenderHealth: () => readRenderHealth(page)
            });

            await page.evaluate(() =>
                window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false }))
            );
            await expect(body).toHaveAttribute('data-disposed', 'true');
            await awaitTrackedGPUQueues(page);
            const stopped = nativeRenderProgress(await readRenderHealth(page), backend);
            await waitForStableAnimationFrames(page);
            await waitForStableAnimationFrames(page);
            expect(nativeRenderProgress(await readRenderHealth(page), backend)).toEqual(stopped);
            failures.assertEmpty(`Tidepost Harbor ${backend}, including teardown`);
        } finally {
            release();
            await failures.dispose();
        }
    });
}

interface TidepostRoofDiagnostics {
    readonly coarsePages: number;
    readonly requestedFinePages: number;
    readonly residentFinePages: number;
    readonly failedPages: number;
    readonly gpu: {
        readonly residentPageCount: number;
        readonly visibleMeshletCount: number;
    } | null;
}

async function readRoof(page: Page): Promise<TidepostRoofDiagnostics | null> {
    return page.evaluate(async () => {
        const harbor = (
            window as Window & {
                __HILO3D_TIDEPOST__?: {
                    readRoofDiagnostics(): Promise<TidepostRoofDiagnostics | null>;
                };
            }
        ).__HILO3D_TIDEPOST__;
        if (!harbor) throw new Error('The roof diagnostics require a ready test page.');
        return harbor.readRoofDiagnostics();
    });
}

test('Tidepost West streams and draws roof meshlets under the moving camera @webgpu', async ({
    page
}, testInfo) => {
    test.setTimeout(110_000);
    await page.setViewportSize({ width: 960, height: 640 });
    const failures = await installPageFailureMonitor(page);
    await installRenderHealthProbe(page);
    const completed = new Set<string>();
    page.on('requestfinished', request => {
        const path = new URL(request.url()).pathname;
        if (/\/tidepost\/roof\/page-\d+\.bin$/u.test(path)) completed.add(path);
    });
    try {
        await page.goto('/examples/tidepost_harbor.html?backend=webgpu&meshlets=1&test=1');
        await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', {
            timeout: 40_000
        });
        await expect
            .poll(
                async () => {
                    const roof = await readRoof(page);
                    return (
                        roof !== null &&
                        roof.coarsePages > 0 &&
                        roof.gpu?.residentPageCount === roof.coarsePages
                    );
                },
                { timeout: 35_000 }
            )
            .toBe(true);
        const initial = await readRoof(page);
        if (!initial?.gpu) throw new Error('Missing submitted roof residency at the overview.');
        expect(initial.coarsePages).toBeGreaterThan(0);
        expect(initial.gpu.residentPageCount).toBe(initial.coarsePages);
        expect(initial.requestedFinePages).toBe(0);
        expect(completed.size).toBe(initial.coarsePages);

        await page.locator('#view-west').click();
        await expect(page.locator('[data-cell="west"]')).toHaveAttribute('data-lod', 'detail');
        await expect
            .poll(async () => (await readRoof(page))?.gpu?.residentPageCount ?? 0, {
                timeout: 25_000
            })
            .toBeGreaterThan(initial.coarsePages);
        const near = await readRoof(page);
        if (!near?.gpu) throw new Error('Missing West roof after refinement.');
        expect(near.failedPages).toBe(0);
        expect(near.requestedFinePages).toBeGreaterThan(0);
        expect(near.residentFinePages).toBeGreaterThan(0);
        expect(near.gpu.visibleMeshletCount).toBeGreaterThan(0);
        expect(completed.size).toBeGreaterThan(initial.coarsePages);
        await testInfo.attach('west-refined-roof', {
            body: await capture(page, 'webgpu'),
            contentType: 'image/png'
        });

        await page.locator('#view-overview').click();
        await expect
            .poll(async () => (await readRoof(page))?.gpu?.residentPageCount, { timeout: 25_000 })
            .toBe(initial.coarsePages);
        const far = await readRoof(page);
        expect(far).toMatchObject({ failedPages: 0, requestedFinePages: 0, residentFinePages: 0 });
        await assertStableInstrumentationHealth('webgpu', 'Tidepost roof meshlet traversal', {
            waitForStableAnimationFrames: () => waitForStableAnimationFrames(page),
            awaitTrackedGPUQueues: () => awaitTrackedGPUQueues(page),
            readRenderHealth: () => readRenderHealth(page)
        });
        await page.evaluate(() =>
            window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false }))
        );
        await expect(page.locator('body')).toHaveAttribute('data-disposed', 'true');
        await awaitTrackedGPUQueues(page);
        await waitForStableAnimationFrames(page);
        failures.assertEmpty('Tidepost West roof lifecycle');
    } finally {
        await failures.dispose();
    }
});

type TourTestWindow = Window & {
    __HILO3D_TIDEPOST__?: { cameraPosition(): readonly number[] };
    __HILO3D_TEST_CAPTURE__?: { waitForFrames(count: number): Promise<void> };
};

test('Tidepost Harbor streams the west quay during a continuous tour and yields to manual navigation @webgl2', async ({
    page
}) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 960, height: 640 });
    const failures = await installPageFailureMonitor(page);
    await installRenderHealthProbe(page);
    const westFiles = new Set<string>();
    page.on('requestfinished', request => {
        const url = new URL(request.url());
        if (
            url.pathname.endsWith('/west-detail.glb') ||
            url.pathname.endsWith('/west-roof-detail.glb')
        )
            westFiles.add(url.pathname.split('/').at(-1) ?? '');
    });
    try {
        await page.goto('/examples/tidepost_harbor.html?test=1&backend=webgl2');
        await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
        await expect(page.locator('[data-lod="coarse"]')).toHaveCount(3);
        const tour = page.locator('#tour');
        await expect(tour).toHaveAttribute('aria-pressed', 'false');
        expect(westFiles.size).toBe(0);
        const before = nativeRenderProgress(await readRenderHealth(page), 'webgl2');
        await tour.click();
        await expect(tour).toHaveAttribute('aria-pressed', 'true');
        // Observe every submitted scene tick through the first promotion; a preset jump would
        // finish that leg in a single sample, even if the subsequent file transfer takes time.
        const travel = await page.evaluate(async () => {
            const { __HILO3D_TIDEPOST__: api, __HILO3D_TEST_CAPTURE__: frames } =
                window as TourTestWindow;
            if (!api || !frames) throw new Error('Tour monitoring requires a ready test page.');
            const start = api.cameraPosition();
            let previous = start;
            let maxStep = 0;
            let movingFrames = 0;
            const distance = (a: readonly number[], b: readonly number[]): number =>
                Math.hypot(...a.map((component, index) => component - (b[index] ?? 0)));
            while (
                document.querySelector('[data-cell="west"]')?.getAttribute('data-lod') !== 'detail'
            ) {
                await frames.waitForFrames(1);
                const position = api.cameraPosition();
                const step = distance(previous, position);
                if (step > 0.01) movingFrames++;
                maxStep = Math.max(maxStep, step);
                previous = position;
            }
            return { movingFrames, maxStep, distance: distance(previous, start) };
        });
        expect(travel.distance).toBeGreaterThan(5);
        expect(travel.movingFrames).toBeGreaterThan(4);
        expect(travel.maxStep).toBeLessThan(travel.distance / 2);
        expect([...westFiles].sort()).toEqual(['west-detail.glb', 'west-roof-detail.glb']);
        await page.mouse.move(480, 320);
        await page.mouse.wheel(0, 100);
        await expect(tour).toHaveAttribute('aria-pressed', 'false');
        const stopped = await page.evaluate(async () => {
            const { __HILO3D_TIDEPOST__: api, __HILO3D_TEST_CAPTURE__: frames } =
                window as TourTestWindow;
            if (!api || !frames) throw new Error('Tour monitoring requires a ready test page.');
            const atInterruption = api.cameraPosition();
            await frames.waitForFrames(5);
            return [atInterruption, api.cameraPosition()];
        });
        expect(stopped[0]).toEqual(stopped[1]);
        expect(
            nativeRenderProgressAdvanced(
                before,
                nativeRenderProgress(await readRenderHealth(page), 'webgl2'),
                'webgl2'
            )
        ).toBe(true);
        await page.evaluate(() =>
            window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false }))
        );
        await expect(page.locator('body')).toHaveAttribute('data-disposed', 'true');
        await waitForStableAnimationFrames(page);
        failures.assertEmpty('Tidepost tour, manual takeover and teardown');
    } finally {
        await failures.dispose();
    }
});

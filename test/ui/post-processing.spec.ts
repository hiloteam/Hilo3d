import { expect, test, type Page } from '@playwright/test';
import { PNG } from 'pngjs';
import type { ExampleBackend } from './example-paths';
import { installPageFailureMonitor } from './page-failure-monitor';
import { captureStableFrame } from './stable-capture';
import {
    assertStableInstrumentationHealth,
    awaitTrackedGPUQueues,
    installRenderHealthProbe,
    nativeRenderProgress,
    nativeRenderProgressAdvanced,
    readRenderHealth,
    waitForStableAnimationFrames,
    type NativeRenderProgress
} from './render-health';

const backends = ['webgl2', 'webgpu'] as const;

for (const backend of backends) {
    test(`Windmere renders water, vegetation and cinematic focus across camera cuts @${backend}`, async ({
        page
    }, testInfo) => {
        test.setTimeout(180_000);
        await installRenderHealthProbe(page);
        const failures = await installPageFailureMonitor(page);
        try {
            await page.setViewportSize({ width: 800, height: 500 });
            await page.goto(`/examples/windmere.html?backend=${backend}&test=1`, {
                waitUntil: 'domcontentloaded'
            });
            await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', {
                timeout: 60000
            });
            await page.locator('#play').click();
            const capture = (): Promise<Buffer> =>
                captureStableFrame(page, backend, {
                    frames: 2,
                    style: 'header,details,footer{visibility:hidden!important}'
                });
            const lake = await capture();
            await testInfo.attach('Windmere lake', { body: lake, contentType: 'image/png' });
            const before = await currentProgress(page, backend);
            await page.locator('summary').click();
            for (const name of ['water', 'grass', 'toon', 'clouds']) {
                const toggle = page.locator(`#${name}`);
                await toggle.uncheck();
                const delta = compareCanvasPixels(lake, await capture());
                expect(delta.changedPixelCount, name).toBeGreaterThan(4000);
                expect(delta.meanChannelDelta, name).toBeGreaterThan(0.8);
                await toggle.check();
            }
            await page.locator('#wind').fill('2');
            await expect(page.locator('#breeze')).toHaveText('2.0 ×');
            await page.locator('summary').click();
            await page.locator('[data-view=meadow]').click();
            const meadow = await capture();
            await testInfo.attach('Windmere meadow', { body: meadow, contentType: 'image/png' });
            expect(compareCanvasPixels(meadow, lake).meanChannelDelta).toBeGreaterThan(15);
            await page.locator('#play').click();
            const blowing = await captureStableFrame(page, backend, {
                frames: 7,
                style: 'header,details,footer{visibility:hidden!important}'
            });
            const pixels = PNG.sync.read(meadow),
                shifted = PNG.sync.read(blowing);
            let swept = 0;
            // Only the lower grass bank. Mill rotation, birds and sky cannot satisfy this check.
            for (
                let offset = Math.floor(pixels.height * 0.76) * pixels.width * 4;
                offset < pixels.data.length;
                offset += 4
            ) {
                if (Math.abs((pixels.data[offset + 1] ?? 0) - (shifted.data[offset + 1] ?? 0)) > 12)
                    swept++;
            }
            expect(swept).toBeGreaterThan(4000);
            await page.locator('#play').click();
            await page.locator('[data-view=fox]').click();
            const portrait = await capture();
            expect(compareCanvasPixels(lake, portrait).meanChannelDelta).toBeGreaterThan(15);
            await page.locator('summary').click();
            await page.locator('#lens').uncheck();
            expect(compareCanvasPixels(portrait, await capture()).meanChannelDelta).toBeGreaterThan(
                2
            );
            await page.locator('#lens').check();
            await page.locator('summary').click();
            await page.locator('[data-view=dive]').click();
            const dive = await capture();
            expect(compareCanvasPixels(dive, lake).meanChannelDelta).toBeGreaterThan(15);
            await expectActionProgress(page, backend, before, 'Camera controls submit real draws');
            await page.setViewportSize({ width: 420, height: 656 });
            await page.locator('[data-view=mill]').click();
            await capture();
            await page.evaluate(() =>
                window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))
            );
            await waitForStableAnimationFrames(page);
            const suspended = await currentProgress(page, backend);
            await waitForStableAnimationFrames(page);
            expect(await currentProgress(page, backend)).toEqual(suspended);
            await page.evaluate(() =>
                window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
            );
            await expectActionProgress(
                page,
                backend,
                suspended,
                'Resume the lake after navigation'
            );
            await assertFinalGraphicsHealth(page, backend, 'Windmere graphics health');
            await page.evaluate(() =>
                window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false }))
            );
            await expect(page.locator('body')).toHaveAttribute('data-disposed', 'true');
            await waitForStableAnimationFrames(page);
            const disposed = await currentProgress(page, backend);
            await waitForStableAnimationFrames(page);
            expect(await currentProgress(page, backend)).toEqual(disposed);
            failures.assertEmpty('Windmere rendering and teardown');
        } finally {
            await failures.dispose();
        }
    });
}
type LocalReflectionWindow = Window & {
    __HILO3D_LOCAL_REFLECTIONS__?: {
        probes: readonly {
            getDiagnostics(): {
                captures: number;
                capturedRevision: number;
                requestedRevision: number;
            };
        }[];
        dispose(): void;
    };
};

for (const backend of backends) {
    test(`local reflection gallery captures rooms, blends moving receivers and survives teardown @${backend}`, async ({
        page
    }, testInfo) => {
        test.setTimeout(120_000);
        await installRenderHealthProbe(page);
        const failures = await installPageFailureMonitor(page);
        try {
            const quality =
                process.env['HILO3D_REFLECTION_CAPTURE_QUALITY'] === 'production'
                    ? '&quality=production'
                    : '';
            await page.goto(
                `/examples/local_reflections_gallery.html?backend=${backend}&test=1${quality}`,
                {
                    waitUntil: 'domcontentloaded'
                }
            );
            await expect(page.locator('body')).toHaveAttribute('data-reflections-ready', 'true', {
                timeout: 60_000
            });
            const initial = await captureStableFrame(page, backend, { frames: 2 });
            await testInfo.attach('local-reflections-initial', {
                body: initial,
                contentType: 'image/png'
            });
            const before = nativeRenderProgress(await readRenderHealth(page), backend);
            await page.locator('#reflections').click();
            const disabled = await captureStableFrame(page, backend, { frames: 2 });
            const difference = compareCanvasPixels(initial, disabled);
            expect(difference.changedPixelCount).toBeGreaterThan(1_000);
            expect(difference.meanChannelDelta).toBeGreaterThan(0.5);
            await page.locator('#reflections').click();
            await page.locator('#move').click();
            const moved = await captureStableFrame(page, backend, { frames: 2 });
            expect(compareCanvasPixels(initial, moved).changedPixelCount).toBeGreaterThan(1_000);
            await page.locator('#light').click();
            const changed = await captureStableFrame(page, backend, {
                frames: quality.length > 0 ? 32 : 4
            });
            expect(
                await page.evaluate(() =>
                    (window as LocalReflectionWindow).__HILO3D_LOCAL_REFLECTIONS__?.probes.every(
                        probe => {
                            const status = probe.getDiagnostics();
                            return (
                                status.captures >= 2 &&
                                status.capturedRevision === status.requestedRevision
                            );
                        }
                    )
                )
            ).toBe(true);
            expect(compareCanvasPixels(moved, changed).meanChannelDelta).toBeGreaterThan(0.5);
            expect(
                nativeRenderProgressAdvanced(
                    before,
                    nativeRenderProgress(await readRenderHealth(page), backend),
                    backend
                )
            ).toBe(true);
            await page.setViewportSize({ width: 716, height: 860 });
            await captureStableFrame(page, backend, { frames: 2 });
            await page.evaluate(() => {
                (window as LocalReflectionWindow).__HILO3D_LOCAL_REFLECTIONS__?.dispose();
            });
            await expect(page.locator('body')).toHaveAttribute('data-reflections-disposed', 'true');
            await page.evaluate(
                () =>
                    new Promise<void>(resolve => {
                        requestAnimationFrame(() => {
                            requestAnimationFrame(() => {
                                resolve();
                            });
                        });
                    })
            );
            await page.goto('about:blank');
            failures.assertEmpty(`Local reflection lifecycle on ${backend}`);
        } finally {
            await failures.dispose();
        }
    });
}

interface PixelDifference {
    readonly changedPixelCount: number;
    readonly brightenedPixelCount: number;
    readonly darkenedPixelCount: number;
    readonly meanChannelDelta: number;
    readonly pixelCount: number;
}

function compareCanvasPixels(enabledPng: Buffer, disabledPng: Buffer): PixelDifference {
    const enabled = PNG.sync.read(enabledPng);
    const disabled = PNG.sync.read(disabledPng);
    expect([enabled.width, enabled.height]).toEqual([disabled.width, disabled.height]);
    let changedPixelCount = 0;
    let brightenedPixelCount = 0;
    let darkenedPixelCount = 0;
    let channelDelta = 0;
    const pixelCount = enabled.width * enabled.height;
    for (let offset = 0; offset < enabled.data.length; offset += 4) {
        const enabledLuminance =
            (enabled.data[offset] ?? 0) * 0.2126 +
            (enabled.data[offset + 1] ?? 0) * 0.7152 +
            (enabled.data[offset + 2] ?? 0) * 0.0722;
        const disabledLuminance =
            (disabled.data[offset] ?? 0) * 0.2126 +
            (disabled.data[offset + 1] ?? 0) * 0.7152 +
            (disabled.data[offset + 2] ?? 0) * 0.0722;
        const difference = Math.abs(enabledLuminance - disabledLuminance);
        channelDelta += difference;
        if (difference >= 2) changedPixelCount++;
        if (enabledLuminance - disabledLuminance >= 2) brightenedPixelCount++;
        if (disabledLuminance - enabledLuminance >= 2) darkenedPixelCount++;
    }
    return {
        changedPixelCount,
        brightenedPixelCount,
        darkenedPixelCount,
        meanChannelDelta: channelDelta / pixelCount,
        pixelCount
    };
}

async function currentProgress(page: Page, backend: ExampleBackend): Promise<NativeRenderProgress> {
    return nativeRenderProgress(await readRenderHealth(page), backend);
}

async function expectActionProgress(
    page: Page,
    backend: ExampleBackend,
    before: NativeRenderProgress,
    context: string
): Promise<void> {
    await expect
        .poll(
            async () =>
                nativeRenderProgressAdvanced(before, await currentProgress(page, backend), backend),
            { message: context, timeout: 15_000 }
        )
        .toBe(true);
}

async function assertFinalGraphicsHealth(
    page: Page,
    backend: ExampleBackend,
    context: string
): Promise<void> {
    await assertStableInstrumentationHealth(backend, context, {
        waitForStableAnimationFrames: () => waitForStableAnimationFrames(page),
        awaitTrackedGPUQueues: () => awaitTrackedGPUQueues(page),
        readRenderHealth: () => readRenderHealth(page)
    });
}

test('GTAO acceptance lab keeps WebGL2 and WebGPU output within the parity budget', async ({
    page
}) => {
    test.setTimeout(240_000);
    await installRenderHealthProbe(page);
    const failures = await installPageFailureMonitor(page);
    try {
        const captures: Buffer[] = [];
        for (const backend of backends) {
            await page.goto(`/examples/gtao_acceptance_lab.html?backend=${backend}&test=1`, {
                waitUntil: 'domcontentloaded'
            });
            await expect(page.locator('body')).toHaveAttribute(
                'data-ao-acceptance-phase',
                'ready',
                { timeout: 45_000 }
            );
            await waitForStableAnimationFrames(page);
            await awaitTrackedGPUQueues(page);
            const canvas = page.locator(`canvas[data-hilo3d-backend="${backend}"]`);
            captures.push(await canvas.screenshot({ type: 'png' }));
            await assertFinalGraphicsHealth(page, backend, `GTAO acceptance parity on ${backend}`);
        }
        const webgl2Capture = captures[0];
        const webgpuCapture = captures[1];
        if (webgl2Capture === undefined || webgpuCapture === undefined) {
            throw new Error('GTAO acceptance parity captures are incomplete');
        }
        const parity = compareCanvasPixels(webgpuCapture, webgl2Capture);
        expect(parity.changedPixelCount).toBeLessThan(parity.pixelCount * 0.2);
        expect(parity.meanChannelDelta).toBeLessThan(3);

        await page.goto('about:blank');
        failures.assertEmpty('GTAO acceptance backend-parity failures');
    } finally {
        await failures.dispose();
    }
});

for (const backend of backends) {
    test(`GTAO produces stable non-black contact visibility on ${backend} @${backend}`, async ({
        page
    }) => {
        test.setTimeout(240_000);
        await installRenderHealthProbe(page);
        const failures = await installPageFailureMonitor(page);
        try {
            const canvasSelector = `canvas[data-hilo3d-backend="${backend}"]`;
            await page.goto(
                `/examples/ground_truth_ambient_occlusion.html?backend=${backend}&test=1&gtao=true`,
                { waitUntil: 'domcontentloaded' }
            );
            await expect(page.locator('body')).toHaveAttribute('data-gtao-phase', 'ready', {
                timeout: 45_000
            });
            const enabledCanvas = page.locator(canvasSelector);
            await expect(enabledCanvas).toBeVisible();
            await waitForStableAnimationFrames(page);
            await awaitTrackedGPUQueues(page);
            const enabled = await enabledCanvas.screenshot({ type: 'png' });
            await assertFinalGraphicsHealth(page, backend, `GTAO enabled health on ${backend}`);

            const runtimeCanvas = await page.evaluate(selector => {
                const canvas = document.querySelector<HTMLCanvasElement>(selector);
                if (canvas === null) throw new Error('GTAO canvas is unavailable');
                canvas.dataset['runtimeIdentity'] = 'preserved';
                return canvas.dataset['runtimeIdentity'];
            }, canvasSelector);
            await page.getByRole('button', { name: /indirect visibility GTAO on/u }).click();
            await expect(page.locator('body')).toHaveAttribute('data-gtao', 'disabled');
            await expect(
                page.getByRole('button', { name: /indirect visibility GTAO off/u })
            ).toHaveAttribute('aria-pressed', 'false');
            await expect(page).toHaveURL(/gtao=false/u);
            expect(
                await page.evaluate(selector => {
                    const canvas = document.querySelector<HTMLCanvasElement>(selector);
                    return canvas?.dataset['runtimeIdentity'];
                }, canvasSelector)
            ).toBe(runtimeCanvas);
            const disabledCanvas = page.locator(canvasSelector);
            await expect(disabledCanvas).toBeVisible();
            await waitForStableAnimationFrames(page);
            await awaitTrackedGPUQueues(page);
            const disabled = await disabledCanvas.screenshot({ type: 'png' });
            await assertFinalGraphicsHealth(page, backend, `GTAO disabled health on ${backend}`);

            const difference = compareCanvasPixels(enabled, disabled);
            expect(difference.changedPixelCount).toBeGreaterThan(difference.pixelCount * 0.08);
            expect(difference.darkenedPixelCount).toBeGreaterThan(difference.pixelCount * 0.05);
            expect(difference.meanChannelDelta).toBeGreaterThan(1);

            await page.getByRole('button', { name: /indirect visibility GTAO off/u }).click();
            await expect(page.locator('body')).toHaveAttribute('data-gtao', 'enabled');
            await expect(
                page.getByRole('button', { name: /indirect visibility GTAO on/u })
            ).toHaveAttribute('aria-pressed', 'true');
            await expect(page).toHaveURL(/gtao=true/u);
            await waitForStableAnimationFrames(page);
            await awaitTrackedGPUQueues(page);
            await assertFinalGraphicsHealth(page, backend, `GTAO re-enabled health on ${backend}`);
            expect(
                await page.evaluate(selector => {
                    const canvas = document.querySelector<HTMLCanvasElement>(selector);
                    return canvas?.dataset['runtimeIdentity'];
                }, canvasSelector)
            ).toBe(runtimeCanvas);

            await page.goto('about:blank');
            failures.assertEmpty(`GTAO browser failures on ${backend}`);
        } finally {
            await failures.dispose();
        }
    });

    test(`GTAO acceptance lab covers spatial, temporal, edge, and log-depth cases on ${backend} @${backend}`, async ({
        page
    }) => {
        test.setTimeout(240_000);
        await installRenderHealthProbe(page);
        const failures = await installPageFailureMonitor(page);
        try {
            const canvasSelector = `canvas[data-hilo3d-backend="${backend}"]`;
            await page.goto(`/examples/gtao_acceptance_lab.html?backend=${backend}&test=1`, {
                waitUntil: 'domcontentloaded'
            });
            await expect(page.locator('body')).toHaveAttribute(
                'data-ao-acceptance-phase',
                'ready',
                { timeout: 45_000 }
            );
            const canvas = page.locator(canvasSelector);
            await expect(canvas).toBeVisible();
            await waitForStableAnimationFrames(page);
            await awaitTrackedGPUQueues(page);
            const enabled = await canvas.screenshot({ type: 'png' });
            await assertFinalGraphicsHealth(page, backend, `GTAO acceptance enabled on ${backend}`);

            await page.getByRole('button', { name: 'AO enabled' }).click();
            await expect(page.locator('body')).toHaveAttribute('data-ao', 'disabled');
            await waitForStableAnimationFrames(page);
            await awaitTrackedGPUQueues(page);
            const disabled = await canvas.screenshot({ type: 'png' });
            const aoDifference = compareCanvasPixels(enabled, disabled);
            expect(aoDifference.changedPixelCount).toBeGreaterThan(aoDifference.pixelCount * 0.03);
            expect(aoDifference.darkenedPixelCount).toBeGreaterThan(aoDifference.pixelCount * 0.02);
            expect(aoDifference.meanChannelDelta).toBeGreaterThan(0.75);

            await page.getByRole('button', { name: 'AO disabled' }).click();
            const beforeMotion = await currentProgress(page, backend);
            await page.getByRole('button', { name: 'start motion' }).click();
            await expect(page.locator('body')).toHaveAttribute('data-motion', 'running');
            await expectActionProgress(
                page,
                backend,
                beforeMotion,
                `GTAO moving-occluder progress on ${backend}`
            );
            await waitForStableAnimationFrames(page);
            await awaitTrackedGPUQueues(page);
            await assertFinalGraphicsHealth(page, backend, `GTAO moving occluder on ${backend}`);

            await page.getByRole('button', { name: 'edge view' }).click();
            await expect(page.getByRole('button', { name: 'hero view' })).toHaveAttribute(
                'aria-pressed',
                'true'
            );
            await waitForStableAnimationFrames(page);
            await awaitTrackedGPUQueues(page);
            await assertFinalGraphicsHealth(page, backend, `GTAO screen-edge view on ${backend}`);

            await page.goto(
                `/examples/gtao_acceptance_lab.html?backend=${backend}&test=1&logDepth=true`,
                { waitUntil: 'domcontentloaded' }
            );
            await expect(page.locator('body')).toHaveAttribute(
                'data-ao-acceptance-phase',
                'ready',
                { timeout: 45_000 }
            );
            await expect(page.locator('#backendLabel')).toContainText('log depth');
            await waitForStableAnimationFrames(page);
            await awaitTrackedGPUQueues(page);
            await assertFinalGraphicsHealth(page, backend, `GTAO logarithmic depth on ${backend}`);

            await page.goto('about:blank');
            failures.assertEmpty(`GTAO acceptance browser failures on ${backend}`);
        } finally {
            await failures.dispose();
        }
    });

    test(`SSGI transports stable colored diffuse radiance on ${backend} @${backend}`, async ({
        page
    }) => {
        test.setTimeout(240_000);
        await installRenderHealthProbe(page);
        const failures = await installPageFailureMonitor(page);
        try {
            const canvasSelector = `canvas[data-hilo3d-backend="${backend}"]`;
            await page.goto(
                `/examples/screen_space_global_illumination_chapel.html?backend=${backend}&test=1&ssgi=true`,
                { waitUntil: 'domcontentloaded' }
            );
            await expect(page.locator('body')).toHaveAttribute('data-ssgi-phase', 'ready', {
                timeout: 45_000
            });
            const enabledCanvas = page.locator(canvasSelector);
            await expect(enabledCanvas).toBeVisible();
            await waitForStableAnimationFrames(page);
            await awaitTrackedGPUQueues(page);
            const enabled = await enabledCanvas.screenshot({ type: 'png' });
            await assertFinalGraphicsHealth(page, backend, `SSGI enabled health on ${backend}`);

            await page.getByRole('button', { name: /diffuse transport SSGI on/u }).click();
            await expect(page).toHaveURL(/ssgi=false/u);
            await expect(page.locator('body')).toHaveAttribute('data-ssgi-phase', 'ready', {
                timeout: 45_000
            });
            await expect(
                page.getByRole('button', { name: /diffuse transport SSGI off/u })
            ).toHaveAttribute('aria-pressed', 'false');
            const disabledCanvas = page.locator(canvasSelector);
            await expect(disabledCanvas).toBeVisible();
            await waitForStableAnimationFrames(page);
            await awaitTrackedGPUQueues(page);
            const disabled = await disabledCanvas.screenshot({ type: 'png' });
            await assertFinalGraphicsHealth(page, backend, `SSGI disabled health on ${backend}`);

            const difference = compareCanvasPixels(enabled, disabled);
            expect(difference.changedPixelCount).toBeGreaterThan(difference.pixelCount * 0.03);
            expect(difference.brightenedPixelCount).toBeGreaterThan(difference.pixelCount * 0.02);
            expect(difference.meanChannelDelta).toBeGreaterThan(0.5);

            await page.goto('about:blank');
            failures.assertEmpty(`SSGI browser failures on ${backend}`);
        } finally {
            await failures.dispose();
        }
    });

    test(`managed textures preserve row orientation on ${backend} @${backend}`, async ({
        page
    }) => {
        await installRenderHealthProbe(page);
        const failures = await installPageFailureMonitor(page);
        try {
            await page.goto(`/test/ui/fixtures/fullscreen-orientation.html?backend=${backend}`, {
                waitUntil: 'networkidle'
            });
            await expect(page.locator('body')).toHaveAttribute(
                'data-fullscreen-orientation-complete',
                'true'
            );
            const result = await page.evaluate(
                () => window.__HILO3D_FULLSCREEN_ORIENTATION_RESULT__
            );
            expect(result?.backend).toBe(backend);
            expect(result?.source).toEqual(result?.copied);
            expect(result?.source.slice(0, 16)).toEqual([
                0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255, 255
            ]);
            expect(result?.source.slice(-16)).toEqual([
                255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255
            ]);
            expect(result?.managed2D.slice(0, 16)).toEqual([
                255, 0, 0, 255, 255, 0, 0, 255, 0, 255, 0, 255, 0, 255, 0, 255
            ]);
            expect(result?.managed2D.slice(-16)).toEqual([
                0, 0, 255, 255, 0, 0, 255, 255, 255, 255, 0, 255, 255, 255, 0, 255
            ]);
            expect(result?.managedCube.slice(0, 16)).toEqual([
                255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255
            ]);
            expect(result?.managedCube.slice(-16)).toEqual([
                0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255, 255
            ]);
            const particle = result?.particle ?? [];
            let upperRed = 0;
            let upperBlue = 0;
            let lowerRed = 0;
            let lowerBlue = 0;
            for (let y = 0; y < 8; y += 1) {
                for (let x = 0; x < 8; x += 1) {
                    const offset = (y * 8 + x) * 4;
                    if (y < 4) {
                        upperRed += particle[offset] ?? 0;
                        upperBlue += particle[offset + 2] ?? 0;
                    } else {
                        lowerRed += particle[offset] ?? 0;
                        lowerBlue += particle[offset + 2] ?? 0;
                    }
                }
            }
            expect(upperRed).toBeGreaterThan(upperBlue + 1_000);
            expect(lowerBlue).toBeGreaterThan(lowerRed + 1_000);
            const sprite = result?.sprite ?? [];
            let spriteUpperRed = 0;
            let spriteUpperBlue = 0;
            let spriteLowerRed = 0;
            let spriteLowerBlue = 0;
            for (let y = 0; y < 8; y += 1) {
                for (let x = 0; x < 8; x += 1) {
                    const offset = (y * 8 + x) * 4;
                    if (y < 4) {
                        spriteUpperRed += sprite[offset] ?? 0;
                        spriteUpperBlue += sprite[offset + 2] ?? 0;
                    } else {
                        spriteLowerRed += sprite[offset] ?? 0;
                        spriteLowerBlue += sprite[offset + 2] ?? 0;
                    }
                }
            }
            expect(spriteUpperRed).toBeGreaterThan(spriteUpperBlue + 1_000);
            expect(spriteLowerBlue).toBeGreaterThan(spriteLowerRed + 1_000);
            await assertFinalGraphicsHealth(
                page,
                backend,
                `fullscreen orientation graphics errors on ${backend}`
            );

            await page.goto('about:blank');
            failures.assertEmpty(`fullscreen orientation failures on ${backend}`);
        } finally {
            await failures.dispose();
        }
    });

    test(`shadow atlas preserves projected row orientation on ${backend} @${backend}`, async ({
        page
    }) => {
        await installRenderHealthProbe(page);
        const failures = await installPageFailureMonitor(page);
        try {
            await page.goto(`/test/ui/fixtures/shadow-orientation.html?backend=${backend}`, {
                waitUntil: 'networkidle'
            });
            await expect(page.locator('body')).toHaveAttribute(
                'data-shadow-orientation-complete',
                'true'
            );
            const result = await page.evaluate(() => {
                const diagnostics = window.__HILO3D_SHADOW_ORIENTATION_RESULT__;
                if (!diagnostics) throw new Error('Shadow orientation diagnostics are unavailable');
                return {
                    backend: diagnostics.backend,
                    cascadeCount: diagnostics.cascadeCount,
                    shadowAtlasSize: diagnostics.shadowAtlasSize,
                    summary: diagnostics.summaries.find(entry => entry.threshold === 80)
                };
            });

            expect(result.backend).toBe(backend);
            expect(result.cascadeCount).toBe(4);
            expect(result.shadowAtlasSize).toEqual([1536, 1024]);
            expect(result.summary?.count).toBeGreaterThan(250);
            expect(result.summary?.centroid?.[0]).toBeGreaterThan(30);
            expect(result.summary?.centroid?.[0]).toBeLessThan(45);
            expect(result.summary?.centroid?.[1]).toBeGreaterThan(38);
            expect(result.summary?.centroid?.[1]).toBeLessThan(48);
            expect(result.summary?.bounds?.[0]).toBeLessThan(20);
            expect(result.summary?.bounds?.[2]).toBeGreaterThan(65);
            await assertFinalGraphicsHealth(
                page,
                backend,
                `shadow atlas orientation graphics errors on ${backend}`
            );

            await page.goto('about:blank');
            failures.assertEmpty(`shadow atlas orientation failures on ${backend}`);
        } finally {
            await failures.dispose();
        }
    });

    test(`life-game ping-pong preserves exact state and public texture updates through ${backend} @${backend}`, async ({
        page
    }) => {
        await installRenderHealthProbe(page);
        const failures = await installPageFailureMonitor(page);
        try {
            // An odd-sized grid gives the two-phase oscillator an exact center cell.
            await page.setViewportSize({ width: 808, height: 616 });
            await page.goto(`/examples/lifegame.html?backend=${backend}&test=1`, {
                waitUntil: 'networkidle'
            });
            const canvas = page.locator(`canvas[data-hilo3d-backend="${backend}"]`);
            await expect(canvas).toBeVisible();
            const generations = await page.evaluate(async () => {
                const diagnostics = window.__HILO3D_LIFE_GAME_TEST_API__;
                if (!diagnostics) throw new Error('Life-game state diagnostics are unavailable.');
                return diagnostics.blinker();
            });
            const expectedPixels = (rows: readonly string[]): number[] =>
                rows.flatMap(row =>
                    Array.from(row).flatMap(cell =>
                        cell === '#' ? [255, 255, 255, 255] : [0, 0, 0, 255]
                    )
                );
            expect(generations).toEqual([
                expectedPixels(['.....', '..#..', '..#..', '..#..', '.....']),
                expectedPixels(['.....', '.....', '.###.', '.....', '.....'])
            ]);
            const before = await currentProgress(page, backend);

            await canvas.click({ position: { x: 24, y: 24 } });
            await page.waitForFunction(
                () => window.__HILO3D_LIFE_GAME_INTERACTION_RESULT__?.sequence === 1
            );
            const result = await page.evaluate(
                () => window.__HILO3D_LIFE_GAME_INTERACTION_RESULT__
            );
            expect(result).toMatchObject({ backend, sequence: 1 });
            expect(result?.beforeHash).not.toBe(result?.afterHash);
            expect(result?.changedPixelCount).toBeGreaterThan(0);
            expect(result?.injectedPixelCount).toBeGreaterThan(0);
            await expectActionProgress(
                page,
                backend,
                before,
                `life-game click must issue a new native ${backend} draw${backend === 'webgpu' ? ' and queue submission' : ''}`
            );
            await assertFinalGraphicsHealth(
                page,
                backend,
                `life-game interaction graphics errors on ${backend}`
            );

            await page.goto('about:blank');
            failures.assertEmpty(`life-game interaction failures on ${backend}`);
        } finally {
            await failures.dispose();
        }
    });

    test(`post-process kernel can change while rendering through ${backend} @${backend}`, async ({
        page
    }) => {
        await installRenderHealthProbe(page);
        const failures = await installPageFailureMonitor(page);
        try {
            await page.goto(`/examples/post_process.html?backend=${backend}`, {
                waitUntil: 'networkidle'
            });
            const canvas = page.locator(`canvas[data-hilo3d-backend="${backend}"]`);
            const kernel = page.locator('#kernelSelect');
            await expect(canvas).toBeVisible();
            const before = await currentProgress(page, backend);

            await kernel.selectOption('gaussianBlur');
            await page.waitForFunction(
                () => window.__HILO3D_POST_PROCESS_INTERACTION_RESULT__?.sequence === 1
            );
            const result = await page.evaluate(
                () => window.__HILO3D_POST_PROCESS_INTERACTION_RESULT__
            );
            expect(result).toMatchObject({
                backend,
                sequence: 1,
                previousKernel: 'edgeDetect6',
                currentKernel: 'gaussianBlur'
            });
            expect(result?.beforeHash).not.toBe(result?.afterHash);
            expect(result?.changedPixelCount).toBeGreaterThan(0);
            await expect(kernel).toHaveValue('gaussianBlur');
            await expectActionProgress(
                page,
                backend,
                before,
                `post-process kernel change must issue a new native ${backend} draw${backend === 'webgpu' ? ' and queue submission' : ''}`
            );
            await page.evaluate(() => {
                const selector = document.querySelector<HTMLSelectElement>('#kernelSelect');
                if (selector === null) throw new Error('Post-process selector is missing');
                for (const value of ['sharpness', 'normal']) {
                    selector.value = value;
                    selector.dispatchEvent(new Event('change'));
                }
            });
            await page.waitForFunction(
                () => window.__HILO3D_POST_PROCESS_INTERACTION_RESULT__?.sequence === 3
            );
            expect(
                await page.evaluate(() => window.__HILO3D_POST_PROCESS_INTERACTION_RESULT__)
            ).toMatchObject({ previousKernel: 'sharpness', currentKernel: 'normal' });
            await expect(kernel).toHaveValue('normal');

            await page.evaluate(() => {
                window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
            });
            await waitForStableAnimationFrames(page);
            const suspended = await currentProgress(page, backend);
            await waitForStableAnimationFrames(page);
            expect(await currentProgress(page, backend)).toEqual(suspended);
            await page.evaluate(() => {
                window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
            });
            await expectActionProgress(
                page,
                backend,
                suspended,
                'BFCache restoration resumes draws'
            );
            await assertFinalGraphicsHealth(
                page,
                backend,
                `post-process interaction graphics errors on ${backend}`
            );

            // Let the queued comparison begin its real readback, then tear down while it is pending.
            await page.evaluate(async () => {
                const selector = document.querySelector<HTMLSelectElement>('#kernelSelect');
                if (selector === null) throw new Error('Post-process selector is missing');
                selector.value = 'emboss';
                selector.dispatchEvent(new Event('change'));
                await Promise.resolve();
                window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false }));
            });
            await waitForStableAnimationFrames(page);
            const disposed = await currentProgress(page, backend);
            await waitForStableAnimationFrames(page);
            expect(await currentProgress(page, backend)).toEqual(disposed);
            failures.assertEmpty(`post-process late readback failures on ${backend}`);

            await page.goto('about:blank');
            failures.assertEmpty(`post-process interaction failures on ${backend}`);
        } finally {
            await failures.dispose();
        }
    });
}

declare global {
    interface Window {
        __HILO3D_LIFE_GAME_TEST_API__?: {
            blinker(): Promise<readonly (readonly number[])[]>;
        };
        __HILO3D_LIFE_GAME_INTERACTION_RESULT__?: {
            readonly backend: ExampleBackend;
            readonly sequence: number;
            readonly beforeHash: string;
            readonly afterHash: string;
            readonly changedPixelCount: number;
            readonly injectedPixelCount: number;
        };
        __HILO3D_POST_PROCESS_INTERACTION_RESULT__?: {
            readonly backend: ExampleBackend;
            readonly sequence: number;
            readonly previousKernel: string;
            readonly currentKernel: string;
            readonly beforeHash: string;
            readonly afterHash: string;
            readonly changedPixelCount: number;
        };
        __HILO3D_FULLSCREEN_ORIENTATION_RESULT__?: {
            readonly backend: ExampleBackend;
            readonly source: readonly number[];
            readonly copied: readonly number[];
            readonly managed2D: readonly number[];
            readonly managedCube: readonly number[];
            readonly particle: readonly number[];
            readonly sprite: readonly number[];
        };
    }
}

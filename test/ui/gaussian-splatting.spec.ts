import { expect, test, type Page } from '@playwright/test';
import { PNG } from 'pngjs';
import { captureStableFrame } from './stable-capture';
import { installPageFailureMonitor } from './page-failure-monitor';
import {
    assertStableInstrumentationHealth,
    awaitTrackedGPUQueues,
    completedRenderCommands,
    installRenderHealthProbe,
    readRenderHealth,
    waitForStableAnimationFrames
} from './render-health';

// The paused sculpture and the capture viewer draw on demand. Wait for the submitted frame, then inspect the compositor image.
async function capture(page: Page): Promise<Buffer> {
    await assertStableInstrumentationHealth('webgpu', 'Seashell', {
        waitForStableAnimationFrames: () => waitForStableAnimationFrames(page),
        awaitTrackedGPUQueues: () => awaitTrackedGPUQueues(page),
        readRenderHealth: () => readRenderHealth(page)
    });
    const image = PNG.sync.read(
        await page.screenshot({
            style: '#notice {visibility: hidden}',
            clip: { x: 300, y: 190, width: 680, height: 390 }
        })
    );
    return image.data;
}

function changed(a: Buffer, b: Buffer): number {
    let count = 0;
    for (let i = 0; i < a.length; i += 4)
        if (Math.abs(a.readUInt8(i) - b.readUInt8(i)) > 12) count++;
    return count;
}

test('orbits a real SPZ and replaces it with a local Gaussian cloud @webgpu', async ({
    page
}, testInfo) => {
    test.setTimeout(90000);
    await installRenderHealthProbe(page);
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
        if (message.type() === 'error') errors.push(message.text());
    });
    const native = testInfo.project.name === 'chromium-native-webgpu';
    const finished = page.waitForEvent('requestfinished', request =>
        request.url().endsWith('/Seashell/seashell.spz')
    );
    await page.goto(
        `gaussian_splatting.html?backend=webgpu&scene=seashell&test=1&native=${native ? '1' : '0'}`
    );
    await finished;
    await expect(page.locator('#notice')).toHaveText('', { timeout: 45000 });
    await expect(page.locator('#info')).toContainText('193,984 splats · SH 3');
    const before = await capture(page);
    let bright = 0;
    for (let i = 0; i < before.length; i += 4) if (before.readUInt8(i) > 110) bright++;
    expect(bright).toBeGreaterThan(80000);
    const draws = async (): Promise<number> =>
        completedRenderCommands(await readRenderHealth(page), 'webgpu');
    const initial = await draws();
    expect(initial).toBeGreaterThan(0);
    await page.mouse.move(600, 350);
    await page.mouse.down();
    await page.mouse.move(770, 390);
    await page.mouse.up();
    await expect.poll(draws).toBeGreaterThan(initial);
    const rotated = await capture(page);
    expect(changed(before, rotated)).toBeGreaterThan(55000);
    await page.locator('#adjust').click();
    await page.locator('#sh').uncheck();
    await page.locator('#adjust').click();
    const dc = await capture(page);
    expect(changed(rotated, dc)).toBeGreaterThan(1000);

    const file = page.locator('#file');
    await file.setInputFiles({
        name: 'broken.ply',
        mimeType: 'application/octet-stream',
        buffer: Buffer.from('ply\n')
    });
    await expect(page.locator('#notice')).toContainText('PLY header');
    expect(dc.equals(await capture(page))).toBe(true);
    const blob = Buffer.alloc(64);
    for (const offset of [0, 32]) {
        blob.writeFloatLE(offset === 0 ? -0.6 : 0.6, offset);
        for (const d of [12, 16, 20]) blob.writeFloatLE(0.12, offset + d);
        blob.set([255, 0, 0, 255, 255, 128, 128, 128], offset + 24);
    }
    await file.setInputFiles({
        name: 'pair.splat',
        mimeType: 'application/octet-stream',
        buffer: blob
    });
    await expect(page.locator('#title')).toHaveText('pair.splat');
    await expect(page.locator('#notice')).toHaveText('');
    const pair = await capture(page);
    expect(changed(dc, pair)).toBeGreaterThan(100000);
    const rendered = await draws();
    await page.evaluate(() =>
        window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))
    );
    await page.locator('#reset').click();
    await waitForStableAnimationFrames(page);
    expect(await draws()).toBe(rendered);
    await page.evaluate(() =>
        window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    );
    await expect.poll(draws).toBeGreaterThan(rendered);
    await awaitTrackedGPUQueues(page);
    await page.evaluate(() =>
        window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false }))
    );
    const disposed = await draws();
    await page.locator('#reset').click();
    await waitForStableAnimationFrames(page);
    expect(await draws()).toBe(disposed);
    expect(errors).toEqual([]);
});

test('Pelagia moves, resolves to points and switches between the sculpture and scan @webgpu', async ({
    page
}, testInfo) => {
    test.setTimeout(120000);
    await installRenderHealthProbe(page);
    const failures = await installPageFailureMonitor(page);
    const native = testInfo.project.name === 'chromium-native-webgpu';
    try {
        await page.goto(
            `gaussian_splatting.html?backend=webgpu&test=1&native=${native ? '1' : '0'}`
        );
        await expect(page.locator('#title')).toHaveText('Pelagia');
        await expect(page.locator('#notice')).toHaveText('', { timeout: 45000 });
        const draws = async (): Promise<number> =>
            completedRenderCommands(await readRenderHealth(page), 'webgpu');
        await expect.poll(draws).toBeGreaterThan(0);
        const initial = await captureStableFrame(page, 'webgpu');
        const later = await captureStableFrame(page, 'webgpu', { frames: 4 });
        await testInfo.attach('pelagia.png', { body: later, contentType: 'image/png' });
        expect(changed(PNG.sync.read(initial).data, PNG.sync.read(later).data)).toBeGreaterThan(
            15000
        );

        await page.locator('#motion').click();
        await expect(page.locator('#motion')).toHaveAttribute('aria-pressed', 'false');
        const form = await capture(page);
        const paused = await draws();
        await waitForStableAnimationFrames(page);
        expect(await draws()).toBe(paused);
        await page.locator('#points').click();
        await expect.poll(draws).toBeGreaterThan(paused);
        const points = await capture(page);
        expect(changed(form, points)).toBeGreaterThan(50000);
        await page.locator('#form').click();
        await page.getByRole('button', { name: 'Coral' }).click();
        const coral = await capture(page);
        expect(changed(form, coral)).toBeGreaterThan(70000);
        await page.getByRole('button', { name: 'Lagoon' }).click();
        expect(changed(coral, await capture(page))).toBeGreaterThan(70000);
        await page.locator('#sample').click();
        await expect(page.locator('#title')).toHaveText('Seashell', { timeout: 30000 });
        await expect(page.locator('#notice')).toHaveText('');
        expect(changed(form, await capture(page))).toBeGreaterThan(80000);
        await page.locator('#sample').click();
        await expect(page.locator('#title')).toHaveText('Pelagia');
        await page.locator('#motion').click();
        await captureStableFrame(page, 'webgpu', { frames: 2 });
        await page.evaluate(() =>
            window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))
        );
        const suspended = await draws();
        await waitForStableAnimationFrames(page);
        expect(await draws()).toBe(suspended);
        await page.evaluate(() =>
            window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
        );
        await expect.poll(draws).toBeGreaterThan(suspended);
        await awaitTrackedGPUQueues(page);
        await page.evaluate(() =>
            window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false }))
        );
        const stopped = await draws();
        await waitForStableAnimationFrames(page);
        expect(await draws()).toBe(stopped);
        failures.assertEmpty('Pelagia including teardown');
    } finally {
        await failures.dispose();
    }
});

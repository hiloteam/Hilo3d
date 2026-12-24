import { expect, test } from '@playwright/test';
import { preview, type PreviewServer } from 'vite';
import {
    completedRenderCommands,
    installRenderHealthProbe,
    readRenderHealth,
    waitForStableAnimationFrames,
    instrumentationErrors
} from '../ui/render-health';

test.use({
    launchOptions: { args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] },
    channel: 'chromium',
    contextOptions: { reducedMotion: 'reduce' },
    // A Chinese browser must still start in English until the visitor chooses Chinese.
    locale: 'zh-CN'
});

for (const base of ['/', '/Hilo3d/']) {
    test.describe(`published homepage at ${base}`, () => {
        let server: PreviewServer;
        let home: string;

        test.beforeAll(async () => {
            server = await preview({
                configFile: false,
                appType: 'mpa',
                base,
                build: { outDir: 'site' },
                preview: { host: '127.0.0.1', port: 0 }
            });
            const url = server.resolvedUrls?.local[0];
            if (!url) throw new Error('No local homepage preview URL');
            home = url;
        });

        test.afterAll(async () => {
            await server.close();
        });

        test('defers motion and stops real draws when paused or offscreen', async ({ page }) => {
            await page.setViewportSize({ width: 860, height: 650 });
            await installRenderHealthProbe(page);
            const modules: string[] = [];
            page.on('request', request => {
                if (request.resourceType() === 'script') modules.push(request.url());
            });
            const draws = async (): Promise<number> =>
                completedRenderCommands(await readRenderHealth(page), 'webgl2');
            const verifyStopped = async (): Promise<number> => {
                await waitForStableAnimationFrames(page);
                const count = await draws();
                await waitForStableAnimationFrames(page);
                await waitForStableAnimationFrames(page);
                expect(await draws()).toBe(count);
                return count;
            };
            await page.goto(home);
            const play = page.getByRole('button', { name: 'Play animation' });
            await expect(play).toBeVisible();
            expect(await verifyStopped()).toBe(0);
            expect(modules.some(url => url.includes('/scene-'))).toBe(false);
            await play.click();
            await expect(page.locator('.backend')).toHaveText('WebGL 2');
            await expect.poll(draws).toBeGreaterThan(2);
            await page.getByRole('button', { name: 'Pause animation' }).click();
            const paused = await verifyStopped();
            await expect(page.getByRole('radio', { name: 'Ion', exact: true })).toBeChecked();
            await page.getByRole('radio', { name: 'Solar', exact: true }).check();
            await expect(page.locator('html')).toHaveAttribute('data-spectrum', 'solar');
            await expect.poll(draws).toBeGreaterThan(paused);
            const recolored = await verifyStopped();
            await page.keyboard.press('ArrowRight');
            await expect(page.getByRole('radio', { name: 'Nova', exact: true })).toBeChecked();
            await expect.poll(draws).toBeGreaterThan(recolored);
            expect((await readRenderHealth(page))[0]?.snapshot.webgl2Contexts).toBe(1);
            const still = await verifyStopped();
            await play.click();
            await expect.poll(draws).toBeGreaterThan(still);
            await page.getByRole('link', { name: 'Get started', exact: true }).click();
            await expect(page.locator('.simulation')).not.toBeInViewport();
            const away = await verifyStopped();
            await page.locator('header .brand').click();
            await expect.poll(draws).toBeGreaterThan(away);
            expect(instrumentationErrors(await readRenderHealth(page), 'webgl2')).toEqual([]);
        });

        test('compares matching render passes and selects independent feature previews', async ({
            page
        }) => {
            await page.goto(home);
            const slider = page.getByRole('slider', { name: 'Compare contours and final render' });
            await slider.focus();
            await slider.press('Home');
            await expect(slider).toHaveValue('0');
            await slider.press('End');
            await expect(slider).toHaveValue('100');
            const study = page.locator('figure.study:visible');
            await expect(study).toHaveCSS('--split', '100%');
            await page.getByText('Materials and lighting', { exact: true }).click();
            await expect(
                page.getByRole('slider', { name: 'Compare material effects' })
            ).toHaveValue('42');
            await expect(study.locator('img')).toHaveCount(2);
            await page.getByText('2D and 3D composition', { exact: true }).click();
            await expect(page.getByRole('slider')).toHaveCount(0);
            await expect(study.locator('img')).toHaveAttribute('alt', /courier/);
            await page.getByText('Optional add-ons', { exact: true }).click();
            await expect(study.locator('img')).toHaveAttribute('alt', /piano/);
            await page.getByText('Scriptable rendering', { exact: true }).click();
            await expect(slider).toHaveValue('100');
        });

        test('limits high-DPI mobile rendering and respects changes to motion preferences', async ({
            browser
        }) => {
            const page = await browser.newPage({
                viewport: { width: 390, height: 844 },
                deviceScaleFactor: 3,
                reducedMotion: 'no-preference',
                locale: 'zh-CN'
            });
            try {
                await installRenderHealthProbe(page);
                await page.goto(home);
                const draws = async (): Promise<number> =>
                    completedRenderCommands(await readRenderHealth(page), 'webgl2');
                await expect.poll(draws).toBeGreaterThan(2);
                const pixels = await page
                    .locator('.simulation canvas')
                    .evaluate((canvas: HTMLCanvasElement) => canvas.width * canvas.height);
                expect(pixels).toBeLessThanOrEqual(321_000);
                await page.evaluate(() => {
                    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
                });
                const suspended = await draws();
                await waitForStableAnimationFrames(page);
                expect(await draws()).toBe(suspended);
                await page.evaluate(() => {
                    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
                });
                await expect.poll(draws).toBeGreaterThan(suspended);
                await page.emulateMedia({ reducedMotion: 'reduce' });
                await expect(page.getByRole('button', { name: 'Play animation' })).toBeVisible();
                const paused = await draws();
                await waitForStableAnimationFrames(page);
                expect(await draws()).toBe(paused);
            } finally {
                await page.close();
            }
        });

        test('keeps the video gallery and install command accessible', async ({
            page,
            context
        }) => {
            await context.grantPermissions(['clipboard-read', 'clipboard-write']);
            const clips: string[] = [];
            page.on('request', request => {
                if (request.url().endsWith('.mp4')) clips.push(request.url());
            });
            await page.goto(home);
            await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hilo3D');
            const viewer = page.getByRole('dialog');
            await page.getByRole('link', { name: 'Get started', exact: true }).click();
            await expect(page.locator('#start')).toBeInViewport();
            await page.getByRole('button', { name: 'Copy install command' }).click();
            await expect(page.getByRole('status')).toContainText('Install command copied.', {
                useInnerText: true
            });
            expect(await page.evaluate(async () => navigator.clipboard.readText())).toBe(
                'npm install --save-exact hilo3d@next'
            );
            expect(clips).toEqual([]);
            await page.locator('.product').first().click();
            await expect(viewer).toBeVisible();
            await expect(viewer.locator('video')).toHaveAttribute(
                'src',
                new URL('assets/showcase-taobao-life.mp4', home).href
            );
            await viewer.getByRole('button', { name: 'Close' }).click();
            await expect(page.locator('video')).not.toHaveAttribute('src');
            await expect(viewer).not.toBeVisible();
        });

        test('keeps language, navigation and local links usable at 320px', async ({ page }) => {
            await page.setViewportSize({ width: 701, height: 720 });
            await page.goto(home);
            await page.evaluate(async () => {
                await document.fonts.ready;
            });
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(701);
            const still = page.locator('.simulation .still');
            const mobileSource = await page
                .locator('.simulation picture source')
                .evaluate(
                    (source: HTMLSourceElement) => new URL(source.srcset, source.baseURI).href
                );
            await page.setViewportSize({ width: 320, height: 720 });
            await expect(page.locator('html')).toHaveAttribute('lang', 'en');
            await expect(
                page.getByRole('link', { name: 'Get started', exact: true })
            ).toBeVisible();
            // The desktop image can still report complete while <picture> switches sources.
            await expect(still).toHaveJSProperty('currentSrc', mobileSource);
            await still.evaluate((image: HTMLImageElement) => image.decode());
            await expect(still).toHaveJSProperty('complete', true);
            expect(
                await still.evaluate((image: HTMLImageElement) => image.naturalWidth)
            ).toBeGreaterThan(0);
            await page.evaluate(async () => {
                await document.fonts.ready;
            });
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
            await page.locator('.languages summary').click();
            await page.getByRole('button', { name: '简体中文' }).click();
            await page.reload();
            await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
            const menu = page.getByRole('button', { name: '菜单' });
            await expect(menu).toBeVisible();
            expect(await page.locator('header').evaluate(el => el.clientHeight)).toBeLessThan(75);
            await menu.click();
            const nav = page.getByRole('navigation', { name: '主导航' });
            await expect(nav.getByRole('link', { name: '打开编辑器' })).toHaveAttribute(
                'href',
                './editor/'
            );
            await nav.getByRole('link', { name: '示例' }).click();
            await expect(nav).toBeHidden();
            await expect(page.locator('#examples')).toBeInViewport();
            const local = await page.evaluate(() =>
                Array.from(document.links, link => link.href).filter(
                    href => new URL(href).origin === location.origin
                )
            );
            for (const href of new Set(local)) {
                expect(href.startsWith(home), href).toBe(true);
                expect((await page.request.head(href)).ok(), href).toBe(true);
            }
            await menu.click();
            await nav.locator('summary').click();
            await nav.getByRole('link', { name: '引擎文档' }).click();
            await expect(page).toHaveURL(new URL('docs/documents/README_ZH.html', home).href);
        });

        test('keeps the install guide, examples and videos linked without JavaScript', async ({
            browser
        }) => {
            const page = await browser.newPage({
                javaScriptEnabled: false,
                viewport: { width: 390, height: 844 }
            });
            try {
                await page.goto(home);
                await expect(page.locator('.simulation-controls')).toBeHidden();
                await expect(page.locator('.product').first()).toHaveAttribute('href', /\.mp4$/);
                await expect(page.getByRole('link', { name: 'Explore examples' })).toHaveAttribute(
                    'href',
                    './examples/list.html'
                );
                await page.getByRole('link', { name: 'Get started', exact: true }).click();
                await expect(page.getByRole('link', { name: 'Read the guide' })).toBeInViewport();
                await expect(page.locator('.command code')).toHaveText(
                    'npm install --save-exact hilo3d@next'
                );
            } finally {
                await page.close();
            }
        });
    });
}

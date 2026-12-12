import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { detectedRHIBrowserGpuIdentity } from './rhi-playwright-collector';
import { rhiPhysicalGpuBrowserArguments } from './rhi-phase0-preflight';

const [, , output, mode, ...extra] = process.argv;
if ((mode !== undefined && mode !== '--dynamic') || extra.length)
    throw new Error('Usage: measure-cell-lighting.ts <fresh-output.json> [--dynamic]');
if (!output) throw new Error('Provide a fresh JSON report path');
const server = await createServer({
    configFile: resolve('vite.config.ts'),
    logLevel: 'error',
    server: {
        host: '127.0.0.1',
        port: 0,
        hmr: false,
        headers: {
            'Cross-Origin-Opener-Policy': 'same-origin',
            'Cross-Origin-Embedder-Policy': 'require-corp'
        }
    }
});
try {
    await server.listen();
    const address = server.httpServer?.address();
    if (!address || typeof address === 'string') throw new Error('Missing fixture server');
    const rounds = [];
    const backends = mode === '--dynamic' ? (['webgpu'] as const) : (['webgl2', 'webgpu'] as const);
    for (const backend of backends) {
        const browser = await chromium.launch({
            args: [...rhiPhysicalGpuBrowserArguments(process.platform)]
        });
        try {
            const cdp = await browser.newBrowserCDPSession();
            const gpu = detectedRHIBrowserGpuIdentity(await cdp.send('SystemInfo.getInfo'));
            if (gpu.fallback) throw new Error('Software adapter selected');
            const page = await browser.newPage();
            const errors: string[] = [];
            page.on('pageerror', failure => errors.push(failure.message));
            await page.route('**/measure-cell-lighting', async route => {
                await route.fulfill({
                    contentType: 'text/html',
                    headers: {
                        'Cross-Origin-Opener-Policy': 'same-origin',
                        'Cross-Origin-Embedder-Policy': 'require-corp'
                    },
                    body: '<!doctype html><title>Cell lighting diagnostic</title>'
                });
            });
            await page.goto(`http://127.0.0.1:${String(address.port)}/measure-cell-lighting`);
            // Run the native ESM import in Chromium; the Node TypeScript loader owns this script.
            const result: unknown = await page.evaluate(
                mode === '--dynamic'
                    ? "import('/test/performance/fixtures/cell-lighting-convergence.ts').then(module => module.measureCellLightingConvergence())"
                    : `import('/test/performance/fixtures/cell-lighting-route.ts').then(module => module.captureCellLighting(${JSON.stringify(backend)}))`
            );
            if (errors.length) throw new Error(errors.join('\n'));
            rounds.push({ backend, browser: browser.version(), gpu, result });
        } finally {
            await browser.close();
        }
    }
    await mkdir(dirname(output), { recursive: true });
    await writeFile(output, `${JSON.stringify(rounds, null, 2)}\n`, { flag: 'wx' });
} finally {
    await server.close();
}

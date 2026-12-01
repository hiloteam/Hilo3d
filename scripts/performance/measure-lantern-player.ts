import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { basename, extname, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { cpus, release } from 'node:os';
import { readFile, writeFile } from 'node:fs/promises';
import { chromium, type Page } from 'playwright';
import { PNG } from 'pngjs';
import { rhiPhysicalGpuBrowserArguments } from './rhi-phase0-preflight';
import { detectedRHIBrowserGpuIdentity } from './rhi-playwright-collector';
import { rhiBenchmarkQuantile } from './rhi-benchmark-statistics';

type Tier = 'forward' | 'temporal' | 'indirect';
interface Adapter {
    vendor: string;
    architecture: string;
    description: string;
    fallback: boolean | null;
}
type Comparison = 'vertex' | 'compute' | 'gzip';
interface BufferCounts {
    creations: number;
    requestedBytes: number;
    peakLiveBytes: number;
    liveBytes: number;
}
interface Trace {
    dispatches: number;
    buffers: Record<string, BufferCounts>;
    adapter: Adapter | null;
    ready: number | null;
    gesture: number | null;
    input: number | null;
    movementSubmit: number | null;
    collecting: boolean;
    frames: number[];
    opportunities: number[];
}
type MeasuredWindow = typeof window & {
    __lanternTrace: Trace;
    __HILO_PLAYER_TEST__: {
        snapshot(): { transforms: Record<string, { x: number; y: number; z: number }> };
    };
};

function instrument(geometryCounters: boolean): void {
    const trace: Trace = {
        adapter: null,
        dispatches: 0,
        buffers: {},
        ready: null,
        gesture: null,
        input: null,
        movementSubmit: null,
        collecting: false,
        frames: [],
        opportunities: []
    };
    (window as MeasuredWindow).__lanternTrace = trace;
    const opportunity = (stamp: number): void => {
        if (trace.collecting) trace.opportunities.push(stamp);
        requestAnimationFrame(opportunity);
    };
    requestAnimationFrame(opportunity);
    if (geometryCounters) {
        const dispatch = Reflect.get(GPUComputePassEncoder.prototype, 'dispatchWorkgroups');
        GPUComputePassEncoder.prototype.dispatchWorkgroups = function (x, y, z): void {
            dispatch.call(this, x, y, z);
            if (trace.collecting) trace.dispatches++;
        };
        const retained = new WeakMap<GPUBuffer, { stats: BufferCounts; size: number }>();
        const create = Reflect.get(GPUDevice.prototype, 'createBuffer');
        GPUDevice.prototype.createBuffer = function (descriptor): GPUBuffer {
            const buffer = create.call(this, descriptor);
            const label = descriptor.label;
            if (label?.toLowerCase().includes('pennant')) {
                const stats = (trace.buffers[label] ??= {
                    creations: 0,
                    requestedBytes: 0,
                    peakLiveBytes: 0,
                    liveBytes: 0
                });
                stats.creations++;
                stats.requestedBytes += descriptor.size;
                stats.liveBytes += descriptor.size;
                stats.peakLiveBytes = Math.max(stats.peakLiveBytes, stats.liveBytes);
                retained.set(buffer, { stats, size: descriptor.size });
            }
            return buffer;
        };
        const destroy = Reflect.get(GPUBuffer.prototype, 'destroy');
        GPUBuffer.prototype.destroy = function (): void {
            destroy.call(this);
            const entry = retained.get(this);
            if (entry) {
                entry.stats.liveBytes -= entry.size;
                retained.delete(this);
            }
        };
    }
    const devices = new WeakMap<GPUDevice, Adapter>();
    const requestDevice = Reflect.get(GPUAdapter.prototype, 'requestDevice');
    GPUAdapter.prototype.requestDevice = async function (descriptor): Promise<GPUDevice> {
        const device = await requestDevice.call(this, descriptor);
        const fallback: unknown = Reflect.get(this.info, 'isFallbackAdapter');
        devices.set(device, {
            vendor: this.info.vendor,
            architecture: this.info.architecture,
            description: this.info.description,
            fallback: typeof fallback === 'boolean' ? fallback : null
        });
        return device;
    };
    let canvasQueue: GPUQueue | undefined;
    const configure = Reflect.get(GPUCanvasContext.prototype, 'configure');
    GPUCanvasContext.prototype.configure = function (settings): void {
        configure.call(this, settings);
        if (this.canvas instanceof HTMLCanvasElement && this.canvas.closest('#viewport')) {
            trace.adapter = devices.get(settings.device) ?? null;
            canvasQueue = settings.device.queue;
        }
    };
    const texture = Reflect.get(GPUCanvasContext.prototype, 'getCurrentTexture');
    let acquired = false;
    GPUCanvasContext.prototype.getCurrentTexture = function (): GPUTexture {
        const result = texture.call(this);
        if (this.canvas instanceof HTMLCanvasElement && this.canvas.closest('#viewport'))
            acquired = true;
        return result;
    };
    const submit = Reflect.get(GPUQueue.prototype, 'submit');
    GPUQueue.prototype.submit = function (buffers): void {
        submit.call(this, buffers);
        if (this === canvasQueue && acquired) {
            acquired = false;
            if (trace.collecting) trace.frames.push(performance.now());
            if (trace.input !== null && trace.movementSubmit === null) {
                const courier = (window as MeasuredWindow).__HILO_PLAYER_TEST__.snapshot()
                    .transforms['courier'];
                if (courier && courier.x > -2.78) trace.movementSubmit = performance.now();
            }
        }
    };
    document.addEventListener(
        'click',
        event => {
            if (
                trace.gesture === null &&
                event.target instanceof Element &&
                event.target.id === 'start'
            )
                trace.gesture = performance.now();
        },
        true
    );
    document.addEventListener(
        'keydown',
        event => {
            if (trace.input === null && event.code === 'ArrowRight')
                trace.input = performance.now();
        },
        true
    );
    const observer = new MutationObserver(() => {
        if (document.getElementById('player')?.dataset['ready'] === 'true') {
            trace.ready = performance.now();
            observer.disconnect();
        }
    });
    observer.observe(document, {
        attributes: true,
        subtree: true,
        attributeFilter: ['data-ready']
    });
}

async function host(archive: string) {
    // Read only the supplied website ZIP. No dev server, runtime rebuild or stale site directory.
    const root = resolve(archive);
    const entries = execFileSync('unzip', ['-Z1', root], {
        encoding: 'utf8',
        maxBuffer: 1024 * 1024
    })
        .trimEnd()
        .split('\n');
    const files = new Map<string, Buffer>();
    const compressed = new Map<string, Buffer>();
    let expanded = 0;
    for (const name of entries) {
        if (
            entries.length > 1024 ||
            !/^[a-z0-9._/-]+$/iu.test(name) ||
            name.split('/').some(part => !part || part === '..' || part === '.') ||
            files.has(name)
        )
            throw new Error('Invalid website ZIP directory');
        const data = execFileSync('unzip', ['-p', root, name], { maxBuffer: 128 * 1024 * 1024 });
        expanded += data.length;
        if (expanded > 255 * 1024 * 1024) throw new Error('Website ZIP exceeds size budget');
        files.set(name, data);
        const gzip = gzipSync(data, { level: 6 });
        if (gzip.length < data.length) compressed.set(name, gzip);
    }
    const types: Record<string, string> = {
        '.wasm': 'application/wasm',
        '.js': 'text/javascript',
        '.html': 'text/html',
        '.css': 'text/css',
        '.json': 'application/json'
    };
    const server = createServer((request, response) => {
        const path = new URL(request.url ?? '/', 'http://localhost').pathname;
        const useGzip = path.startsWith('/gzip/');
        const name = (useGzip ? path.slice(6) : path.slice(1)) || 'index.html';
        const encoded =
            useGzip && /\bgzip\b/u.test(request.headers['accept-encoding'] ?? '')
                ? compressed.get(name)
                : undefined;
        const bytes = encoded ?? files.get(name);
        if (!bytes) {
            response.writeHead(404).end();
            return;
        }
        response.writeHead(200, {
            ...(useGzip ? { Vary: 'Accept-Encoding' } : {}),
            ...(encoded ? { 'Content-Encoding': 'gzip' } : {}),
            'content-type': types[extname(name)] ?? 'application/octet-stream',
            'content-length': bytes.length,
            'cache-control': 'no-store'
        });
        response.end(bytes);
    });
    await new Promise<void>(done => {
        server.listen(0, '127.0.0.1', done);
    });
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Missing static host');
    return {
        url: `http://127.0.0.1:${String(address.port)}/`,
        close: async (): Promise<void> => {
            await new Promise<void>((done, reject) => {
                server.close(error => {
                    if (error) reject(error);
                    else done();
                });
                server.closeAllConnections();
            });
        }
    };
}

function changedPixels(before: Buffer, after: Buffer): number {
    const a = PNG.sync.read(before);
    const b = PNG.sync.read(after);
    if (a.width !== b.width || a.height !== b.height)
        throw new Error('Courier capture sizes differ');
    let changed = 0;
    for (let i = 0; i < a.data.length; i += 4) {
        let distance = 0;
        for (let j = 0; j < 3; j++)
            distance += Math.abs((a.data[i + j] ?? 0) - (b.data[i + j] ?? 0));
        if (distance > 32) changed++;
    }
    return changed;
}

async function reached(
    page: Page,
    object: string,
    axis: 'x' | 'y',
    threshold: number
): Promise<void> {
    await page.waitForFunction(
        target => {
            const pose = (window as MeasuredWindow).__HILO_PLAYER_TEST__.snapshot().transforms[
                target.object
            ];
            return pose !== undefined && pose[target.axis] > target.threshold;
        },
        { object, axis, threshold },
        { polling: 50, timeout: 60_000 }
    );
}

async function measure(origin: string, tier: Tier, output: string, comparison?: Comparison) {
    const browser = await chromium.launch({
        executablePath: chromium.executablePath(),
        headless: true,
        args: [...rhiPhysicalGpuBrowserArguments(process.platform)]
    });
    try {
        const gpu = detectedRHIBrowserGpuIdentity(
            await (await browser.newBrowserCDPSession()).send('SystemInfo.getInfo')
        );
        if (gpu.fallback) throw new Error('Physical GPU required');
        const page = await browser.newPage({
            viewport: { width: 1920, height: 1080 },
            deviceScaleFactor: 1
        });
        const errors: string[] = [];
        page.on('pageerror', error => errors.push(error.message));
        page.on('requestfailed', request =>
            errors.push(`${request.url()} ${request.failure()?.errorText ?? ''}`)
        );
        page.on('response', response => {
            if (response.status() >= 400)
                errors.push(`${response.url()} ${String(response.status())}`);
        });
        const deform = comparison === 'compute' || comparison === 'vertex';
        await page.addInitScript(instrument, deform);
        const client = await page.context().newCDPSession(page);
        await client.send('Network.enable');
        await client.send('Network.setCacheDisabled', { cacheDisabled: true });
        await client.send('Network.emulateNetworkConditions', {
            offline: false,
            latency: 100,
            downloadThroughput: 1_250_000,
            uploadThroughput: 1_250_000
        });
        await page.goto(
            `${origin}${comparison === 'gzip' ? 'gzip/' : ''}?backend=webgpu&quality=${tier}${deform ? `&deformation=${comparison}` : ''}&benchmark=1&test=1`,
            {
                waitUntil: 'commit'
            }
        );
        await page.locator('#start').click({ timeout: 120_000 });
        await page.locator('#player[data-state=playing]').waitFor({ timeout: 60_000 });
        const canvas = await page.locator('#viewport canvas').evaluate(element => ({
            width: (element as HTMLCanvasElement).width,
            height: (element as HTMLCanvasElement).height
        }));
        const adapter = await page.evaluate(
            () => (window as MeasuredWindow).__lanternTrace.adapter
        );
        if (adapter?.fallback !== false || canvas.width !== 1920 || canvas.height !== 1080)
            throw new Error(
                `Native 1920x1080 canvas required: ${JSON.stringify({ adapter, canvas })}`
            );
        await page.locator('#viewport').focus();
        // Gatehouse courier starts left of center. Exclude toolbar, welcome panel and gate.
        const clip = { x: 385, y: 435, width: 325, height: 330 };
        const before = await page.screenshot({ clip });
        await page.keyboard.down('ArrowRight');
        await reached(page, 'courier', 'x', -2.76);
        await page.evaluate(
            () =>
                new Promise<void>(done => {
                    requestAnimationFrame(() => {
                        requestAnimationFrame(() => {
                            done();
                        });
                    });
                })
        );
        const after = await page.screenshot({ clip });
        const displayedByMs = await page.evaluate(() => performance.now());
        await page.keyboard.up('ArrowRight');
        const changed = changedPixels(before, after);
        if (changed < 120)
            throw new Error(`Insufficient displayed courier change: ${String(changed)}`);
        await writeFile(`${output}.${comparison ?? tier}.before.png`, before, { flag: 'wx' });
        await writeFile(`${output}.${comparison ?? tier}.after.png`, after, { flag: 'wx' });
        const cold = await page.evaluate(() => {
            const t = (window as MeasuredWindow).__lanternTrace;
            return {
                readyMs: t.ready,
                startGestureMs: t.gesture,
                moveInputMs: t.input,
                firstMotionSubmitMs: t.movementSubmit,
                resources: [
                    ...performance.getEntriesByType('navigation'),
                    ...performance.getEntriesByType('resource')
                ].map(entry => {
                    const item = entry as PerformanceResourceTiming;
                    return {
                        path: new URL(item.name).pathname,
                        encodedBytes: item.encodedBodySize,
                        decodedBytes: item.decodedBodySize,
                        transferBytes: item.transferSize,
                        responseEndMs: item.responseEnd
                    };
                })
            };
        });

        if (
            cold.firstMotionSubmitMs === null ||
            cold.moveInputMs === null ||
            cold.startGestureMs === null ||
            cold.readyMs === null ||
            cold.firstMotionSubmitMs < cold.moveInputMs ||
            cold.firstMotionSubmitMs > displayedByMs
        )
            throw new Error('Input, motion submission and capture boundaries did not agree');
        // Restart at the authored gatehouse pose, then collect the route without screenshots or readback.
        await page.locator('#restart').click();
        await page.waitForFunction(() => {
            const actor = (window as MeasuredWindow).__HILO_PLAYER_TEST__.snapshot().transforms[
                'courier'
            ];
            return (
                document.getElementById('player')?.dataset['state'] === 'playing' &&
                actor !== undefined &&
                Math.abs(actor.x + 2.8) < 0.02
            );
        });
        await page.locator('#viewport').focus();
        await page.evaluate(() => {
            (window as MeasuredWindow).__lanternTrace.collecting = true;
        });
        await page.keyboard.down('ArrowRight');
        await reached(page, 'courier', 'x', -0.5);
        const blocked = await page.evaluate(
            () => (window as MeasuredWindow).__HILO_PLAYER_TEST__.snapshot().transforms['gate']?.y
        );
        if (blocked !== 1) throw new Error('Closed gate expected');
        await page.keyboard.down('Space');
        await reached(page, 'gate', 'y', 3.5);
        await page.keyboard.up('Space');
        await reached(page, 'courier', 'x', 2.2);
        await page.keyboard.up('ArrowRight');
        await page.keyboard.down('e');
        await page
            .locator('#player[data-scene=courtyard][data-state=playing]')
            .waitFor({ timeout: 60_000 });
        await page.keyboard.up('e');
        await page.keyboard.down('ArrowRight');
        await reached(page, 'courier', 'x', -0.6);
        await page.keyboard.up('ArrowRight');
        const { frames, opportunities, dispatches, buffers } = await page.evaluate(() => {
            const trace = (window as MeasuredWindow).__lanternTrace;
            trace.collecting = false;
            return {
                frames: trace.frames,
                opportunities: trace.opportunities,
                dispatches: trace.dispatches,
                buffers: trace.buffers
            };
        });
        if (frames.length < 20 || errors.length || (await page.locator('#error').isVisible()))
            throw new Error(
                `Route verification failed: ${JSON.stringify({
                    frames: frames.length,
                    errors,
                    ui: await page.locator('#error').textContent()
                })}`
            );
        if (comparison === 'compute' && dispatches === 0)
            throw new Error('Missing compute skinning dispatches');
        if (
            comparison === 'gzip' &&
            !cold.resources.some(item => item.encodedBytes < item.decodedBytes)
        )
            throw new Error('No compressed deployment resources observed');
        const sorted = frames
            .slice(1)
            .map((t, i) => t - (frames[i] ?? t))
            .sort((a, b) => a - b);
        return {
            tier,
            comparison,
            canvas,
            adapter,
            gpu,
            chromium: browser.version(),
            cold: { ...cold, displayedByMs, changedPixels: changed },
            route: {
                frames,
                opportunities,
                dispatches,
                buffers,
                intervals: sorted.length,
                p50Ms: rhiBenchmarkQuantile(sorted, 0.5),
                p95Ms: rhiBenchmarkQuantile(sorted, 0.95),
                maximumMs: sorted.at(-1)
            }
        };
    } finally {
        await browser.close();
    }
}

async function main(): Promise<void> {
    const [archive, filename, order] = process.argv.slice(2);
    if (order && order !== '--extra' && order !== '--reverse')
        throw new Error('Optional mode is --extra or --reverse');
    if (!archive || !filename)
        throw new Error('Pass the original website ZIP and a fresh output JSON path.');
    const zip = await readFile(archive);
    const fingerprint = createHash('sha256').update(zip).digest('hex');
    const server = await host(archive);
    try {
        const results = [];
        const cases: { tier: Tier; comparison?: Comparison }[] =
            order === '--extra'
                ? [
                      { tier: 'forward', comparison: 'vertex' },
                      { tier: 'forward', comparison: 'compute' },
                      { tier: 'forward', comparison: 'gzip' }
                  ]
                : [{ tier: 'forward' }, { tier: 'temporal' }, { tier: 'indirect' }];
        if (order === '--reverse') cases.reverse();
        for (const { tier, comparison } of cases) {
            const row = await measure(server.url, tier, filename, comparison);
            results.push(row);
            console.log(
                comparison ?? tier,
                JSON.stringify({
                    displayedByMs: row.cold.displayedByMs,
                    frames: row.route.intervals,
                    p50Ms: row.route.p50Ms,
                    p95Ms: row.route.p95Ms
                })
            );
        }
        await writeFile(
            filename,
            `${JSON.stringify(
                {
                    capturedAt: new Date().toISOString(),
                    archive: basename(archive),
                    archiveSha256: fingerprint,
                    node: process.version,
                    os: release(),
                    cpu: cpus()[0]?.model,
                    results
                },
                null,
                2
            )}\n`,
            { flag: 'wx' }
        );
    } finally {
        await server.close();
    }
}
await main();

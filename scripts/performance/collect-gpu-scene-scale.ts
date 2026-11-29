import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import { createServer } from 'vite';
import {
    GPU_SCENE_SCALE,
    type GPUSceneScaleRound,
    type GPUSceneScaleSample
} from '../../benchmarks/gpu-scene-scale/contract';
import { srpSpatialPixelRange } from '../../benchmarks/srp/statistics';
import { installPageFailureMonitor } from '../../test/ui/page-failure-monitor';
import { auditedRHIBenchmarkCommit } from './collect-rhi-benchmark';
import { rhiBenchmarkQuantile } from './rhi-benchmark-statistics';
import {
    assertRHIPhase0Preflight,
    readRHIPhase0EnvironmentFile,
    rhiPhysicalGpuBrowserArguments,
    type RHIPhase0PreflightResult
} from './rhi-phase0-preflight';
import { detectedRHIBrowserGpuIdentity } from './rhi-playwright-collector';
import { sha256 } from './verify-rhi-baseline';

const root = fileURLToPath(new URL('../../', import.meta.url));
const fixture = 'test/ui/fixtures/clustered-forward-plus-scale';
interface CapturedRound extends GPUSceneScaleRound {
    readonly pixelSha256: string;
    readonly pixelRange: number;
}
const metrics = [
    'updateMs',
    'cpuRecordMs',
    'graphRecordMs',
    'graphCompileMs',
    'graphPrepareMs',
    'graphExecuteMs',
    'fenceWaitMs',
    'gpuPassSumMs',
    'stagedUploadBytes',
    'bufferBytes',
    'textureBytes',
    'uploadArenaBytes',
    'residentBytes'
] as const;

function distribution(values: number[]): { median: number; p95: number } {
    if (values.some(value => !Number.isFinite(value) || value < 0))
        throw new Error('Invalid GPU Scene measurement');
    values.sort((a, b) => a - b);
    return { median: rhiBenchmarkQuantile(values, 0.5), p95: rhiBenchmarkQuantile(values, 0.95) };
}

/** Retain the ordered pass identity even when two graph passes have the same label. */
export function summarizeScaleSamples(samples: readonly GPUSceneScaleSample[]): {
    metrics: Record<string, { median: number; p95: number }>;
    gpuPasses: { name: string; kind: 'render' | 'compute'; median: number; p95: number }[];
} {
    const first = samples[0];
    if (!first?.gpuPasses.length) throw new Error('Missing GPU Scene pass timings');
    const gpuPasses = first.gpuPasses.map(({ name, kind }, index) => {
        const times = samples.map(sample => {
            const pass = sample.gpuPasses[index];
            if (
                sample.gpuPasses.length !== first.gpuPasses.length ||
                pass?.name !== name ||
                pass.kind !== kind
            ) {
                throw new Error('GPU Scene pass sequence changed during capture');
            }
            return pass.ms;
        });
        return { name, kind, ...distribution(times) };
    });
    return {
        metrics: Object.fromEntries(
            metrics.map(key => [key, distribution(samples.map(sample => sample[key]))])
        ),
        gpuPasses
    };
}

export function validateScaleRound({
    samples,
    counters
}: Pick<GPUSceneScaleRound, 'samples' | 'counters'>): void {
    const { staticObjects, dynamicObjects, lights, measuredFrames } = GPU_SCENE_SCALE;
    if (
        samples.length !== measuredFrames ||
        counters.objectCount !== staticObjects + dynamicObjects ||
        counters.lightCount !== lights ||
        counters.fallbackObjectCount !== 0 ||
        counters.droppedLightCount !== 0 ||
        counters.clusterOverflowCount !== 0 ||
        !counters.hiZValid ||
        !(counters.visibleObjectCount > 0 && counters.visibleObjectCount <= counters.objectCount)
    ) {
        throw new Error('Incomplete GPU Scene workload or visibility coverage');
    }
    const first = samples[0];
    if (!first || !Number.isSafeInteger(first.frameIndex) || first.frameIndex < 0)
        throw new Error('Missing first frame index');
    for (const [index, sample] of samples.entries()) {
        const bytes = [
            sample.stagedUploadBytes,
            sample.bufferBytes,
            sample.textureBytes,
            sample.uploadArenaBytes
        ];
        const sum = sample.gpuPasses.reduce((total, pass) => total + pass.ms, 0);
        if (
            sample.frameIndex !== first.frameIndex + index ||
            sample.movedObjects !== dynamicObjects ||
            sample.submissions !== 1 ||
            !(sample.indirectDraws > 0 && sample.dispatches > 0) ||
            !(sum > 0) ||
            sum !== sample.gpuPassSumMs ||
            bytes.some(value => !Number.isSafeInteger(value) || value <= 0) ||
            sample.residentBytes !==
                sample.bufferBytes + sample.textureBytes + sample.uploadArenaBytes
        ) {
            throw new Error(
                `Incomplete GPU Scene submission, timing or byte counts at frame ${String(sample.frameIndex)}`
            );
        }
    }
}

async function captureRound(url: string, rig: RHIPhase0PreflightResult): Promise<CapturedRound> {
    const browser = await chromium.launch({
        executablePath: rig.browserExecutablePath,
        args: [...rhiPhysicalGpuBrowserArguments(process.platform)]
    });
    try {
        const session = await browser.newBrowserCDPSession();
        const gpu = detectedRHIBrowserGpuIdentity(await session.send('SystemInfo.getInfo'));
        if (
            gpu.fallback ||
            gpu.fingerprint !== rig.environment.gpuFingerprint ||
            gpu.driver !== rig.environment.gpuDriver ||
            browser.version() !== rig.environment.browserVersion
        )
            throw new Error('Live GPU Scene browser or GPU differs from the audited rig');
        const { width, height } = GPU_SCENE_SCALE;
        const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
        const monitor = await installPageFailureMonitor(page);
        try {
            await page.goto(url);
            await page.waitForFunction(
                () => window.__HILO3D_GPU_SCENE_SCALE_BENCHMARK__ !== undefined,
                undefined,
                { timeout: 120_000 }
            );
            let deadline: ReturnType<typeof setTimeout> | undefined;
            let round: GPUSceneScaleRound;
            try {
                round = await Promise.race([
                    page.evaluate(async () => {
                        const benchmark = window.__HILO3D_GPU_SCENE_SCALE_BENCHMARK__;
                        if (!benchmark) throw new Error('Missing GPU Scene fixture');
                        return await benchmark.capture();
                    }),
                    new Promise<never>((_resolve, reject) => {
                        deadline = setTimeout(() => {
                            reject(new Error('GPU Scene round exceeded five minutes'));
                        }, 300_000);
                    })
                ]);
            } finally {
                if (deadline !== undefined) clearTimeout(deadline);
            }
            validateScaleRound(round);
            const pixels = PNG.sync.read(await page.locator('canvas').screenshot());
            const pixelRange = srpSpatialPixelRange(pixels.data);
            if (pixels.width !== width || pixels.height !== height || pixelRange < 16)
                throw new Error('GPU Scene output is empty or has unexpected dimensions');
            await page.evaluate(() => window.__HILO3D_GPU_SCENE_SCALE_BENCHMARK__?.destroy());
            return { ...round, pixelSha256: sha256(pixels.data), pixelRange };
        } finally {
            try {
                monitor.assertEmpty('GPU Scene browser');
            } finally {
                await monitor.dispose();
            }
        }
    } finally {
        await browser.close();
    }
}

async function audit(): Promise<RHIPhase0PreflightResult> {
    return assertRHIPhase0Preflight({
        repositoryRoot: root,
        manifestValue: JSON.parse(
            await readFile(resolve(root, 'benchmarks/rhi/manifest.json'), 'utf8')
        ) as unknown,
        environmentValue: await readRHIPhase0EnvironmentFile()
    });
}

async function main(): Promise<void> {
    const commit = await auditedRHIBenchmarkCommit(root);
    const rig = await audit();
    const protocolSha256 = sha256(
        execFileSync(
            'git',
            [
                'ls-tree',
                '-r',
                '-z',
                commit,
                '--',
                `${fixture}.html`,
                `${fixture}.ts`,
                'test/performance/fixtures/gpu-scene-scale.ts',
                'benchmarks/gpu-scene-scale/contract.ts',
                'benchmarks/srp/statistics.ts',
                'scripts/performance/collect-gpu-scene-scale.ts',
                'scripts/performance/rhi-benchmark-statistics.ts',
                'scripts/performance/rhi-phase0-preflight.ts',
                'scripts/performance/rhi-playwright-collector.ts',
                'test/ui/page-failure-monitor.ts',
                'package-lock.json',
                'vite.config.ts'
            ],
            { cwd: root }
        )
    );
    const server = await createServer({
        root,
        configFile: resolve(root, 'vite.config.ts'),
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
    const rounds: (CapturedRound & { summary: ReturnType<typeof summarizeScaleSamples> })[] = [];
    try {
        await server.listen();
        const address = server.httpServer?.address();
        if (!address || typeof address === 'string')
            throw new Error('GPU Scene fixture server unavailable');
        for (let index = 0; index < GPU_SCENE_SCALE.rounds; index++) {
            process.stderr.write(
                `GPU Scene scale round ${String(index + 1)}/${String(GPU_SCENE_SCALE.rounds)}\n`
            );
            const round = await captureRound(
                `http://127.0.0.1:${String(address.port)}/${fixture}.html?benchmark=1`,
                rig
            );
            rounds.push({ ...round, summary: summarizeScaleSamples(round.samples) });
        }
    } finally {
        await server.close();
    }
    const reference = rounds[0];
    if (
        !reference ||
        rounds.some(
            round =>
                round.pixelSha256 !== reference.pixelSha256 ||
                JSON.stringify(round.adapter) !== JSON.stringify(reference.adapter)
        )
    ) {
        throw new Error('GPU Scene adapter or pixels changed across rounds');
    }
    if (
        (await auditedRHIBenchmarkCommit(root)) !== commit ||
        (await audit()).environment.fingerprintSha256 !== rig.environment.fingerprintSha256
    ) {
        throw new Error('GPU Scene source or environment changed during capture');
    }
    const summary = summarizeScaleSamples(rounds.flatMap(round => round.samples));
    const capturedAt = new Date().toISOString();
    const report = {
        evidence: 'unreviewed-candidate',
        commit,
        capturedAt,
        protocol: GPU_SCENE_SCALE,
        protocolSha256,
        environment: rig.environment,
        rounds,
        summary
    };
    const directory = resolve(root, 'reports/gpu-scene-scale');
    await mkdir(directory, { recursive: true });
    const path = resolve(
        directory,
        `${commit.slice(0, 12)}-${capturedAt.replaceAll(':', '-')}.json`
    );
    await writeFile(path, `${JSON.stringify(report)}\n`, { flag: 'wx' });
    process.stdout.write(`${path}\n${JSON.stringify(summary.metrics, null, 2)}\n`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();

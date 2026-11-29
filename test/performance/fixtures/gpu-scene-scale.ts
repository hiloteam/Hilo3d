import {
    GPU_SCENE_SCALE,
    type GPUSceneScaleRound,
    type GPUSceneScaleSample
} from '../../../benchmarks/gpu-scene-scale/contract';
import type Renderer from '../../../src/render/Renderer';
import type { RendererDiagnostics } from '../../../src/render/RendererDiagnostics';
import type { ClusteredForwardPlusPipelineFactory } from '../../../src/render/pipeline/ClusteredForwardPlus';
import { WebGPUDevice } from '../../../src/render/rhi/backends/webgpu/WebGPUDevice';

/** Reuse the acceptance scene and render to its actual canvas under explicit frame control. */
export function installGPUSceneScaleBenchmark(
    renderer: Renderer,
    diagnostics: RendererDiagnostics,
    factory: ClusteredForwardPlusPipelineFactory,
    render: () => void,
    moveDynamicMeshes: (offset: boolean) => number
): void {
    const extension = renderer.getExtension('rhi');
    const device: unknown = extension && 'device' in extension ? extension.device : null;
    if (
        !(device instanceof WebGPUDevice) ||
        !Object.is(device.nativeHandle.adapterInfo.isFallbackAdapter, false) ||
        !device.capabilities.features.has('timestamp-query') ||
        device.directUploadWorkaround ||
        !window.crossOriginIsolated
    ) {
        throw new Error(
            'GPU Scene capture requires a physical WebGPU device, staged uploads, timestamps and an isolated clock'
        );
    }

    let previousFrame = -1;
    let started = false;
    async function frame(index: number, gpu: WebGPUDevice): Promise<GPUSceneScaleSample> {
        const updateStart = performance.now();
        const movedObjects = moveDynamicMeshes(index % 2 === 0);
        const recordStart = performance.now();
        render();
        const recordEnd = performance.now();
        const recorded = diagnostics.snapshot();
        const frameIndex = recorded.renderGraph?.frameIndex;
        if (frameIndex === undefined || (previousFrame >= 0 && frameIndex !== previousFrame + 1)) {
            throw new Error('Missing or nonconsecutive GPU Scene frame');
        }
        previousFrame = frameIndex;
        const fenceStart = performance.now();
        await renderer.waitForIdle();
        const fenceWaitMs = performance.now() - fenceStart;
        const deadline = performance.now() + 10_000;
        let timeline = diagnostics.snapshot().renderGraph;
        while (
            timeline?.frameIndex === frameIndex &&
            timeline.gpuStatus === 'pending' &&
            performance.now() < deadline
        ) {
            await new Promise<void>(resolve => setTimeout(resolve, 0));
            timeline = diagnostics.snapshot().renderGraph;
        }
        if (timeline?.frameIndex !== frameIndex || timeline.gpuStatus !== 'ready') {
            throw new Error('Missing GPU Scene timestamps for the submitted frame');
        }
        const gpuPasses: { name: string; kind: 'render' | 'compute'; ms: number }[] = [];
        for (const pass of timeline.passes) {
            if (pass.kind === null) continue;
            if (
                pass.gpuDurationMs === null ||
                !Number.isFinite(pass.gpuDurationMs) ||
                pass.gpuDurationMs < 0
            ) {
                throw new Error(`Invalid GPU timestamp for ${pass.name}`);
            }
            gpuPasses.push({ name: pass.name, kind: pass.kind, ms: pass.gpuDurationMs });
        }
        const bytes = gpu.snapshotResourceBytes();
        return {
            frameIndex,
            movedObjects,
            updateMs: recordStart - updateStart,
            cpuRecordMs: recordEnd - recordStart,
            graphRecordMs: timeline.recordDurationMs,
            graphCompileMs: timeline.compileDurationMs,
            graphPrepareMs: timeline.prepareDurationMs,
            graphExecuteMs: timeline.executeDurationMs,
            fenceWaitMs,
            gpuPassSumMs: gpuPasses.reduce((sum, pass) => sum + pass.ms, 0),
            gpuPasses,
            stagedUploadBytes: gpu.graphicsQueue.lastSubmittedStagingBytes,
            ...bytes,
            residentBytes: bytes.bufferBytes + bytes.textureBytes + bytes.uploadArenaBytes,
            indirectDraws: recorded.frame.indirectDraws,
            dispatches: recorded.frame.dispatches,
            submissions: recorded.frame.submissions
        };
    }

    window.__HILO3D_GPU_SCENE_SCALE_BENCHMARK__ = {
        async capture(): Promise<GPUSceneScaleRound> {
            if (started) throw new Error('Each GPU Scene round requires a fresh page and device');
            started = true;
            const samples: GPUSceneScaleSample[] = [];
            const { warmupFrames, measuredFrames } = GPU_SCENE_SCALE;
            for (let index = 0; index < warmupFrames + measuredFrames; index++) {
                const sample = await frame(index, device);
                if (index >= warmupFrames) samples.push(sample);
            }
            // GPU counter readbacks submit their own work and must follow all measured frames.
            const {
                objectCount,
                visibleObjectCount,
                fallbackObjectCount,
                lightCount,
                droppedLightCount,
                clusterOverflowCount,
                hiZValid
            } = await factory.readDiagnostics();
            const {
                vendor,
                architecture,
                device: adapterDevice,
                description
            } = device.nativeHandle.adapterInfo;
            return {
                adapter: { vendor, architecture, device: adapterDevice, description },
                samples,
                counters: {
                    objectCount,
                    visibleObjectCount,
                    fallbackObjectCount,
                    lightCount,
                    droppedLightCount,
                    clusterOverflowCount,
                    hiZValid
                }
            };
        },
        destroy(): void {
            renderer.destroy();
        }
    };
}

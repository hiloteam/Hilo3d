export const GPU_SCENE_SCALE = Object.freeze({
    version: 1,
    width: 320,
    height: 180,
    staticObjects: 100_000,
    dynamicObjects: 10_000,
    lights: 256,
    warmupFrames: 64,
    measuredFrames: 120,
    rounds: 3
});

export interface GPUSceneScaleSample {
    readonly frameIndex: number;
    readonly movedObjects: number;
    readonly updateMs: number;
    readonly cpuRecordMs: number;
    readonly graphRecordMs: number;
    readonly graphCompileMs: number;
    readonly graphPrepareMs: number;
    readonly graphExecuteMs: number;
    readonly fenceWaitMs: number;
    readonly gpuPassSumMs: number;
    readonly gpuPasses: readonly {
        readonly name: string;
        readonly kind: 'compute' | 'render';
        readonly ms: number;
    }[];
    readonly stagedUploadBytes: number;
    readonly bufferBytes: number;
    readonly textureBytes: number;
    readonly uploadArenaBytes: number;
    readonly residentBytes: number;
    readonly indirectDraws: number;
    readonly dispatches: number;
    readonly submissions: number;
}

export interface GPUSceneScaleCounters {
    readonly objectCount: number;
    readonly visibleObjectCount: number;
    readonly fallbackObjectCount: number;
    readonly lightCount: number;
    readonly droppedLightCount: number;
    readonly clusterOverflowCount: number;
    readonly hiZValid: boolean;
}

export interface GPUSceneScaleRound {
    readonly adapter: {
        readonly vendor: string;
        readonly architecture: string;
        readonly device: string;
        readonly description: string;
    };
    readonly samples: readonly GPUSceneScaleSample[];
    readonly counters: GPUSceneScaleCounters;
}

declare global {
    interface Window {
        __HILO3D_GPU_SCENE_SCALE_BENCHMARK__?: {
            capture(): Promise<GPUSceneScaleRound>;
            destroy(): void;
        };
    }
}

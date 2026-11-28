/** Independent SRP protocol; never mutates the enrolled RHI workload or baselines. */
export const SRP_PROTOCOL = Object.freeze({
    version: 1,
    width: 960,
    height: 600,
    warmupFrames: 64,
    sampleFrames: 120,
    allocationFrames: 3,
    rounds: 3,
    continuationPasses: 16
});

export const SRP_WORKLOADS = [
    'default',
    'postprocess',
    'custom',
    'material-cutoffs',
    'shared-wireframe',
    'renderer-list',
    'renderer-list-culled'
] as const;

export type SRPWorkload = (typeof SRP_WORKLOADS)[number];
export type SRPBackend = 'webgl2' | 'webgpu';

export function isSRPWorkload(value: string | null): value is SRPWorkload {
    return SRP_WORKLOADS.some(workload => workload === value);
}

export interface SRPFrameSample {
    readonly scheduleCacheHit: boolean;
    readonly cpuMs: number;
    readonly fenceMs: number;
    readonly recordMs: number;
    readonly compileMs: number;
    readonly prepareMs: number;
    readonly executeMs: number;
    readonly gpuPassMs: number | null;
    readonly logicalBytes: number;
    readonly peakLiveBytes: number;
    readonly physicalBytes: number;
    readonly aliasedTextures: number;
    readonly draws: number;
    readonly commands: number;
    readonly passes: number;
    readonly submissions: number;
    /** Cumulative device counters, including renderer setup and warmup. */
    readonly nativePipelinesCreated: number;
    readonly nativeProgramsCreated: number;
}

export interface SRPFixture {
    frame(): Promise<SRPFrameSample>;
    render(): void;
    settle(): Promise<void>;
    pixels(): Promise<{ sha256: string; range: number }>;
    destroy(): Promise<void>;
}

declare global {
    interface Window {
        __HILO3D_SRP_BENCHMARK__?: SRPFixture;
    }
}

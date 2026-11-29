import { describe, expect, it } from 'vitest';
import {
    GPU_SCENE_SCALE,
    type GPUSceneScaleSample
} from '../../benchmarks/gpu-scene-scale/contract';
import {
    summarizeScaleSamples,
    validateScaleRound
} from '../../scripts/performance/collect-gpu-scene-scale';

const fixture = GPU_SCENE_SCALE;
const counters = {
    objectCount: fixture.staticObjects + fixture.dynamicObjects,
    visibleObjectCount: 1,
    fallbackObjectCount: 0,
    lightCount: fixture.lights,
    droppedLightCount: 0,
    clusterOverflowCount: 0,
    hiZValid: true
};
const samples = Array.from({ length: fixture.measuredFrames }, (_, index): GPUSceneScaleSample => ({
    frameIndex: index + fixture.warmupFrames,
    movedObjects: fixture.dynamicObjects,
    updateMs: 1,
    cpuRecordMs: index + 1,
    graphRecordMs: 1,
    graphCompileMs: 0,
    graphPrepareMs: 0,
    graphExecuteMs: 0,
    fenceWaitMs: 5,
    gpuPasses: [
        { name: 'cull', kind: 'compute', ms: 1 },
        { name: 'draw', kind: 'render', ms: 2 }
    ],
    gpuPassSumMs: 3,
    stagedUploadBytes: 8,
    bufferBytes: 16,
    textureBytes: 64,
    uploadArenaBytes: 32,
    residentBytes: 112,
    indirectDraws: 1,
    dispatches: 1,
    submissions: 1
}));

describe('GPU Scene scale capture', () => {
    it('summarizes individual passes and the measured CPU distribution', () => {
        validateScaleRound({ samples, counters });
        const summary = summarizeScaleSamples(samples);
        expect(summary.metrics['cpuRecordMs']?.median).toBe(60.5);
        expect(summary.metrics['cpuRecordMs']?.p95).toBeCloseTo(114.05);
        expect(summary.gpuPasses.map(pass => pass.p95)).toEqual([1, 2]);
    });

    it('rejects incomplete, duplicated or fallback work and inconsistent byte/time evidence', () => {
        expect(() => {
            validateScaleRound({ samples: samples.slice(1), counters });
        }).toThrow();
        expect(() => {
            validateScaleRound({ samples, counters: { ...counters, fallbackObjectCount: 1 } });
        }).toThrow();
        for (const delta of [
            { frameIndex: -1 },
            { movedObjects: 1 },
            { submissions: 0 },
            { stagedUploadBytes: 0 },
            { residentBytes: 100 },
            { gpuPassSumMs: 4 }
        ]) {
            const invalid = samples.map((sample, index) =>
                index === 1 ? { ...sample, ...delta } : sample
            );
            expect(() => {
                validateScaleRound({ samples: invalid, counters });
            }).toThrow();
        }
        const missing = samples.map((sample, index) =>
            index === 1 ? { ...sample, gpuPasses: sample.gpuPasses.slice(1) } : sample
        );
        expect(() => summarizeScaleSamples(missing)).toThrow('pass sequence');
        expect(() =>
            summarizeScaleSamples(samples.map(sample => ({ ...sample, cpuRecordMs: NaN })))
        ).toThrow();
    });
});

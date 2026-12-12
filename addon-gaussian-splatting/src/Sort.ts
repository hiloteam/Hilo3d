import {
    UniformBuffer,
    createStd140Layout,
    type ComputeBufferBinding,
    type ComputeRenderPass,
    type ComputeRenderPassParameters,
    type RenderGraphBufferHandle,
    type RenderPipelineContext
} from 'hilo3d';
import { BLOCK, basesPass, histogramPass, prefixPass, scatterPass } from './radix.js';

const shiftLayout = createStd140Layout({ shift: 'uvec4' });
const totalsSize = { byteLength: 256 * 4 };
const basesSize = { byteLength: 257 * 4 };

export function binding(): { buffer: RenderGraphBufferHandle } {
    return { buffer: 0 as RenderGraphBufferHandle };
}

export function dispatch(
    groups: number | { x: number },
    buffers: readonly ComputeBufferBinding[],
    uniform?: UniformBuffer
): ComputeRenderPassParameters {
    return {
        buffers,
        uniformBuffers: uniform ? [uniform] : [],
        textures: [],
        dispatch: typeof groups === 'number' ? { x: groups } : groups
    };
}

interface Step {
    readonly pass: ComputeRenderPass;
    readonly parameters: ComputeRenderPassParameters;
}

// Each view owns one plan. All sixteen passes refer directly to the same six mutable slots.
// Only graph handles change on reuse. The fourth round places the compacted result back in keys.
export class GaussianSort {
    readonly #keys = binding();
    readonly #scratch = binding();
    readonly #counts = binding();
    readonly #totals = binding();
    readonly #bases = binding();
    readonly #args = binding();
    readonly #steps: Step[] = [];
    readonly #scratchSize = { byteLength: 0 };
    readonly #histogramSize = { byteLength: 0 };
    readonly #groups = { x: 1 };

    constructor() {
        const groups = this.#groups;
        for (let digit = 0; digit < 4; digit++) {
            const shift = new UniformBuffer(shiftLayout, { shift: [digit * 8, 0, 0, 0] });
            const source = digit % 2 === 0 ? this.#keys : this.#scratch;
            const destination = digit % 2 === 0 ? this.#scratch : this.#keys;
            this.#steps.push(
                {
                    pass: histogramPass,
                    parameters: dispatch(groups, [source, this.#counts], shift)
                },
                { pass: prefixPass, parameters: dispatch(256, [this.#counts, this.#totals]) },
                {
                    pass: basesPass,
                    parameters: dispatch(1, [this.#totals, this.#bases, this.#args])
                },
                {
                    pass: scatterPass,
                    parameters: dispatch(
                        groups,
                        [source, this.#counts, this.#bases, destination],
                        shift
                    )
                }
            );
        }
    }

    record(
        graph: RenderPipelineContext['graph'],
        keys: RenderGraphBufferHandle,
        args: RenderGraphBufferHandle,
        count: number
    ): void {
        this.#groups.x = Math.ceil(count / BLOCK);
        this.#scratchSize.byteLength = count * 8;
        this.#histogramSize.byteLength = this.#groups.x * 256 * 4;
        this.#keys.buffer = keys;
        this.#args.buffer = args;
        this.#scratch.buffer = graph.createBuffer('Gaussian radix scratch', this.#scratchSize);
        this.#counts.buffer = graph.createBuffer('Gaussian block counts', this.#histogramSize);
        this.#totals.buffer = graph.createBuffer('Gaussian totals', totalsSize);
        this.#bases.buffer = graph.createBuffer('Gaussian bucket bases', basesSize);
        for (const step of this.#steps) graph.addPass(step.pass, step.parameters);
    }
}

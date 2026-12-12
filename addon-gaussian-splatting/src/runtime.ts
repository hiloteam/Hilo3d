import {
    Matrix4,
    RenderPassParameterPool,
    UniformBuffer,
    createStd140Layout,
    type Node,
    type ComputeRenderPassParameters,
    type GPUDrivenRenderPassParameters,
    type RenderGraphBufferHandle,
    type RenderGraphTextureHandle,
    type RenderPipelineContext,
    type RendererContract,
    type ScriptableRenderPass
} from 'hilo3d';
import type { GaussianSplat } from './GaussianSplat.js';
import { CloudBounds } from './bounds.js';
import { projectPass, projectRangePass } from './project.js';
import { BLOCK } from './radix.js';
import { binding, dispatch, GaussianSort } from './Sort.js';
import { drawPass } from './raster.js';
import { argumentBytes, CloudBuffers, ellipseStride } from './resources.js';

const viewLayout = createStd140Layout({
    modelView: 'mat4',
    projection: 'mat4',
    eye: 'vec4',
    screen: 'vec4',
    tuning: 'vec4',
    bands: 'uvec4'
});
const pixelLayout = createStd140Layout({ u_pixelToClip: 'vec4' });
const withDepth = drawPass(true);
const colorOnly = drawPass(false);
const indirectSize = { byteLength: argumentBytes };

// Partial writers from multiple clouds must start from initialized graph buffers.
const initialize: ScriptableRenderPass<Batch> = {
    name: 'Initialize Gaussian batch',
    setup(builder, params) {
        builder.clearBuffer(params.ellipses.buffer);
        builder.clearBuffer(params.order.buffer);
    },
    execute(context, params) {
        context.commands.clearBuffer(params.ellipses.buffer);
        context.commands.clearBuffer(params.order.buffer);
    }
};

class Projection {
    readonly view = new UniformBuffer(viewLayout);
    readonly axes = binding();
    readonly harmonics = binding();
    readonly high = binding();
    readonly ellipses = binding();
    readonly order = binding();
    readonly project: ComputeRenderPassParameters;
    readonly modelView = new Matrix4();
    readonly inverse = new Matrix4();
    readonly eye = new Float32Array(4);
    readonly screen = new Float32Array(4);
    readonly tuning = new Float32Array(4);
    readonly bands = new Uint32Array(4);
    readonly bounds = new CloudBounds();

    constructor(
        count: number,
        readonly cacheView: boolean
    ) {
        this.project = dispatch(
            Math.ceil(count / BLOCK),
            [this.axes, this.harmonics, this.high, this.ellipses, this.order],
            this.view
        );
    }

    update(context: RenderPipelineContext, node: GaussianSplat, offset: number): boolean {
        const camera = context.camera;
        const viewport = context.viewport;
        this.modelView.multiply(camera.viewMatrix, node.worldMatrix);
        if (
            this.modelView.determinant() === 0 ||
            this.bounds.outside(
                node,
                this.modelView,
                camera.jitteredProjectionMatrix,
                viewport[2],
                viewport[3]
            )
        )
            return false;
        const inverse = this.inverse.invert(this.modelView).elements;
        const ortho = camera.isOrthographicCamera;
        const origin = ortho ? 8 : 12;
        this.eye[0] = inverse[origin];
        this.eye[1] = inverse[origin + 1] ?? 0;
        this.eye[2] = inverse[origin + 2] ?? 0;
        this.eye[3] = ortho ? 0 : 1;
        this.screen[0] = viewport[2] * 0.5;
        this.screen[1] = viewport[3] * 0.5;
        this.screen[2] = node.minRadius;
        this.screen[3] = offset;
        this.tuning[0] = node.opacity;
        this.tuning[1] = node.alphaCutoff;
        this.tuning[2] = node.splatScale;
        this.tuning[3] = node.maxRadius;
        const degree = node.data.shDegree;
        this.bands[0] = node.shDegree;
        this.bands[1] = Math.ceil((degree * (degree + 2) * 3) / 2);
        this.bands[2] = node.colorSpace === 'srgb' ? 1 : 0;
        this.bands[3] = node.antialiased ? 1 : 0;
        this.view.set('modelView', this.modelView.elements);
        this.view.set('projection', camera.jitteredProjectionMatrix.elements);
        this.view.set('eye', this.eye);
        this.view.set('screen', this.screen);
        this.view.set('tuning', this.tuning);
        this.view.set('bands', this.bands);
        return true;
    }

    record(context: RenderPipelineContext, source: CloudBuffers, batch: Batch): void {
        const graph = context.graph;
        this.axes.buffer = graph.importStorageBuffer(source.axes);
        this.harmonics.buffer = graph.importStorageBuffer(source.low);
        this.high.buffer = graph.importStorageBuffer(source.high);
        this.ellipses.buffer = batch.ellipses.buffer;
        this.order.buffer = batch.order.buffer;
        graph.addPass(batch.sources.length === 1 ? projectPass : projectRangePass, this.project);
    }
}

// One pooled plan per invocation. Each visible cloud writes disjoint ellipses and keys.
// Only the combined key array is sorted, so overlap does not depend on node submission order.
class Batch {
    readonly pixelToClip = new Float32Array(4);
    readonly pixelUniform = new UniformBuffer(pixelLayout);
    readonly viewport: [number, number, number, number] = [0, 0, 1, 1];
    readonly ellipses = binding();
    readonly order = binding();
    readonly indices = binding();
    readonly args = {
        kind: 'draw-indexed-indirect' as const,
        buffer: 0 as RenderGraphBufferHandle
    };
    readonly color = {
        texture: 0 as RenderGraphTextureHandle,
        loadOp: 'load' as const,
        storeOp: 'store' as const
    };
    readonly depth = { texture: 0 as RenderGraphTextureHandle, depthReadOnly: true };
    readonly draw: GPUDrivenRenderPassParameters = {
        draw: this.args,
        uniformBuffers: [this.pixelUniform],
        buffers: [this.ellipses],
        vertexBuffers: [this.order],
        indexBuffer: this.indices,
        colorAttachments: [this.color],
        viewport: this.viewport,
        scissor: this.viewport
    };
    readonly drawWithDepth: GPUDrivenRenderPassParameters = {
        ...this.draw,
        depthStencilAttachment: this.depth
    };
    readonly sources: CloudBuffers[] = [];
    readonly projections: Projection[] = [];
    readonly ellipseSize = { byteLength: 0 };
    readonly keySize = { byteLength: 0 };
    count = 0;
    readonly #sort = new GaussianSort();

    reset(): void {
        this.count = 0;
        this.sources.length = 0;
        this.projections.length = 0;
    }

    record(
        context: RenderPipelineContext,
        color: RenderGraphTextureHandle,
        depth: RenderGraphTextureHandle | null
    ): void {
        const first = this.sources[0];
        const projection = this.projections[0];
        if (!first || !projection) return;
        if (context.useLogDepth)
            throw new Error('Gaussian splatting does not support logarithmic depth');
        const limits = context.capabilities.limits;
        const limit = limits.maxStorageBufferBindingSize ?? 0;
        if (
            this.count * ellipseStride > limit ||
            Math.ceil(this.count / BLOCK) > (limits.maxComputeWorkgroupsPerDimension ?? 0)
        ) {
            throw new RangeError(
                'Combined visible Gaussian clouds exceed the WebGPU storage or dispatch limit'
            );
        }
        const graph = context.graph;
        const single = this.sources.length === 1;
        const cache = single && projection.cacheView ? first.view : null;
        const mode = cache?.begin(context.frameIndex, projection.view);
        if (!cache || mode === 'transient') {
            this.ellipseSize.byteLength = this.count * ellipseStride;
            this.keySize.byteLength = this.count * 8;
            this.ellipses.buffer = graph.createBuffer(
                'Gaussian projected ellipses',
                this.ellipseSize
            );
            this.order.buffer = graph.createBuffer('Gaussian keys', this.keySize);
            this.args.buffer = graph.createBuffer('Gaussian draw arguments', indirectSize);
            if (!single) graph.addPass(initialize, this);
        } else {
            this.ellipses.buffer = graph.importStorageBuffer(cache.ellipses);
            this.order.buffer = graph.importStorageBuffer(cache.order);
            this.args.buffer = graph.importStorageBuffer(cache.args);
        }
        if (mode !== 'reuse') {
            for (let i = 0; i < this.sources.length; i++) {
                const source = this.sources[i];
                const item = this.projections[i];
                if (!source || !item) throw new Error('Gaussian projection is missing');
                if (Math.max(source.axes.byteLength, source.low.byteLength) > limit)
                    throw new RangeError('Gaussian input exceeds the storage binding size');
                item.record(context, source, this);
            }
            this.#sort.record(graph, this.order.buffer, this.args.buffer, this.count);
        }
        const viewport = context.viewport;
        this.viewport[0] = viewport[0];
        this.viewport[1] = viewport[1];
        this.viewport[2] = viewport[2];
        this.viewport[3] = viewport[3];
        this.pixelToClip[0] = 2 / viewport[2];
        this.pixelToClip[1] = 2 / viewport[3];
        this.pixelUniform.set('u_pixelToClip', this.pixelToClip);
        this.indices.buffer = graph.importStorageBuffer(first.quad);
        this.color.texture = color;
        if (depth === null) graph.addPass(colorOnly, this.draw);
        else {
            this.depth.texture = depth;
            graph.addPass(withDepth, this.drawWithDepth);
        }
    }
}

const recorded = new WeakSet<RenderPipelineContext>();
const runtimes = new WeakMap<Node, SplatRuntime>();

export class SplatRuntime {
    readonly #buffers: CloudBuffers;
    readonly #views: RenderPassParameterPool<Projection>;
    readonly #batches = new RenderPassParameterPool(() => new Batch());
    constructor(
        readonly renderer: RendererContract,
        readonly node: GaussianSplat
    ) {
        this.#buffers = CloudBuffers.acquire(renderer, node.data, node.cacheView);
        this.#views = new RenderPassParameterPool(
            () => new Projection(node.data.count, node.cacheView)
        );
        runtimes.set(node, this);
    }

    static visible(node: GaussianSplat, camera: RenderPipelineContext['camera']): boolean {
        if (!node.visible || node.opacity <= node.alphaCutoff || !camera.isLayerVisible(node))
            return false;
        for (let parent = node.parent; parent; parent = parent.parent)
            if (!parent.visible) return false;
        return true;
    }

    private add(context: RenderPipelineContext, batch: Batch): void {
        const projection = context.acquirePassParameters(this.#views);
        if (!projection.update(context, this.node, batch.count)) return;
        batch.projections.push(projection);
        batch.sources.push(this.#buffers);
        batch.count += this.node.data.count;
    }

    record(
        context: RenderPipelineContext,
        color: RenderGraphTextureHandle,
        depth: RenderGraphTextureHandle | null
    ): void {
        // Every renderer invocation has its own short-lived context lease. A weak key cannot
        // keep that lease alive or leak a frame-scoped graph object into another invocation.
        if (recorded.has(context)) return;
        recorded.add(context);
        const batch = context.acquirePassParameters(this.#batches);
        try {
            if (this.#buffers.single) this.add(context, batch);
            else
                context.scene.traverse(child => {
                    const participant = runtimes.get(child);
                    if (participant && SplatRuntime.visible(participant.node, context.camera))
                        participant.add(context, batch);
                });
            batch.record(context, color, depth);
        } finally {
            batch.reset();
        }
    }

    finish(frame: number, submitted: boolean): void {
        this.#buffers.view?.finish(frame, submitted);
    }

    destroy(): void {
        runtimes.delete(this.node);
        this.#buffers.release(this.node.cacheView);
    }
}

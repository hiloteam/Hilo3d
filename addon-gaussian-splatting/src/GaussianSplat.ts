import {
    Node,
    RENDER_NODE_EXTENSION,
    type Renderer,
    type RendererContract,
    type RenderNodeExtension
} from 'hilo3d';
import { sourceFor, type GaussianSplatData, type GaussianSplatDegree } from './data.js';
import { SplatRuntime } from './runtime.js';

/** Rendering controls for one WebGPU Gaussian cloud. Distances in pixels use physical pixels. */
export interface GaussianSplatParameters {
    /** Retain the primary single-cloud projection across identical views. Defaults to true.
     * Disable for continuously moving cameras or when transient GPU scratch is preferred.
     */
    readonly cacheView?: boolean;
    /** Transfer function of the reconstructed colors. Defaults to sRGB. */
    readonly colorSpace?: 'linear' | 'srgb';
    /** Compensate opacity for the subpixel filter. Defaults to the asset's antialiasing flag. */
    readonly antialiased?: boolean;
    /** Minimum surviving opacity, strictly between 0 and 1. Defaults to 1/255. */
    readonly alphaCutoff?: number;
    /** Cull projected ellipses smaller than this major radius. Defaults to zero. */
    readonly minRadius?: number;
    /** Upper bound for either projected radius. Defaults to 2048 pixels. */
    readonly maxRadius?: number;
    /** Opacity multiplier from zero to one. */
    readonly opacity?: number;
    /** Positive multiplier of the three local standard deviations. Defaults to one. */
    readonly splatScale?: number;
    /** Highest retained SH degree evaluated per view. Defaults to the decoded degree. */
    readonly shDegree?: GaussianSplatDegree;
}

/** A WebGPU-only scene node for Forward and Clustered Forward+ pipelines. */
export class GaussianSplat extends Node {
    /** Local-space source data shared by clones. */
    readonly data: GaussianSplatData;
    /** Whether an unchanged primary view can reuse submitted projection and ordering data. */
    readonly cacheView: boolean;
    /** Source transfer function. Blending takes place in linear scene color. */
    readonly colorSpace: 'linear' | 'srgb';
    /** Ellipse support threshold. */
    readonly alphaCutoff: number;
    /** Culling radius in physical pixels. */
    readonly minRadius: number;
    /** Maximum radius in physical pixels. */
    readonly maxRadius: number;
    /** Enable opacity compensation for the screen-space low-pass filter. */
    antialiased: boolean;
    #opacity = 1;
    #splatScale = 1;
    #shDegree: GaussianSplatDegree = 0;
    #runtime: SplatRuntime | null = null;
    #destroyed = false;

    /** Construct without a device. The first Stage tick prepares the immutable storage buffers. */
    constructor(data: GaussianSplatData, parameters: GaussianSplatParameters = {}) {
        super({ pointerEnabled: false });
        sourceFor(data);
        this.data = data;
        this.cacheView = parameters.cacheView ?? true;
        if (typeof this.cacheView !== 'boolean') throw new TypeError('Invalid Gaussian cacheView');
        this.colorSpace = parameters.colorSpace ?? 'srgb';
        this.antialiased = parameters.antialiased ?? data.antialiased;
        this.alphaCutoff = parameters.alphaCutoff ?? 1 / 255;
        this.minRadius = parameters.minRadius ?? 0;
        this.maxRadius = parameters.maxRadius ?? 2048;
        if (!['linear', 'srgb'].includes(this.colorSpace))
            throw new TypeError('Invalid Gaussian colorSpace');
        if (!(Math.fround(this.alphaCutoff) > 0 && this.alphaCutoff < 1))
            throw new RangeError('Invalid Gaussian alphaCutoff');
        if (!(
            this.minRadius >= 0 &&
            this.maxRadius > 0 &&
            this.minRadius <= this.maxRadius &&
            Number.isFinite(Math.fround(this.maxRadius))
        )) {
            throw new RangeError('Invalid Gaussian radius range');
        }
        this.opacity = parameters.opacity ?? 1;
        this.splatScale = parameters.splatScale ?? 1;
        this.shDegree = parameters.shDegree ?? data.shDegree;
    }

    /** Global opacity multiplier for this cloud. */
    get opacity(): number {
        return this.#opacity;
    }
    set opacity(value: number) {
        if (!(value >= 0 && value <= 1)) throw new RangeError('Invalid Gaussian opacity');
        this.#opacity = value;
    }
    /** Scale Gaussian footprints independently of center positions. */
    get splatScale(): number {
        return this.#splatScale;
    }
    set splatScale(value: number) {
        if (!(Math.fround(value) > 0 && Number.isFinite(Math.fround(value))))
            throw new RangeError('Invalid Gaussian splatScale');
        this.#splatScale = value;
    }
    /** Current view-dependent lighting degree. Cannot exceed the decoded degree. */
    get shDegree(): GaussianSplatDegree {
        return this.#shDegree;
    }
    set shDegree(value: GaussianSplatDegree) {
        if (!Number.isInteger(value) || value < 0 || value > this.data.shDegree)
            throw new RangeError('Invalid Gaussian shDegree');
        this.#shDegree = value;
    }

    /** Prepare manually before first use inside an explicit Renderer.renderFrame callback. */
    prepare(renderer: RendererContract): void {
        if (this.#destroyed) throw new Error('GaussianSplat has been destroyed');
        if (renderer.backend !== 'webgpu') throw new Error('GaussianSplat requires WebGPU');
        if (this.#runtime && this.#runtime.renderer !== renderer)
            throw new Error('GaussianSplat belongs to another renderer');
        this.#runtime ??= new SplatRuntime(renderer, this);
    }

    readonly #extension: RenderNodeExtension = {
        prepareRenderer: renderer => {
            this.prepare(renderer);
        },
        gpu: {
            hasPendingWork: false,
            requiresSampledDepth: false,
            hasOpaqueRenderers: false,
            isVisible: camera => !this.#destroyed && SplatRuntime.visible(this, camera),
            record: (context, color, depth, visible, phase) => {
                if (!visible || phase !== 'transparent') return;
                if (!this.#runtime) throw new Error('Prepare the GaussianSplat before recording');
                this.#runtime.record(context, color, depth);
            },
            frameSubmitted: frame => {
                this.#runtime?.finish(frame, true);
            },
            frameDiscarded: frame => {
                this.#runtime?.finish(frame, false);
            }
        }
    };

    /** Renderer bridge for optional scene participants. @internal */
    get [RENDER_NODE_EXTENSION](): RenderNodeExtension {
        return this.#extension;
    }

    /** Clone local transforms and settings with independent renderer ownership. */
    override clone(isChild = false): GaussianSplat {
        const node = new GaussianSplat(this.data, this);
        node.name = this.name;
        node.visible = this.visible;
        node.layer = this.layer;
        node.setPosition(this.x, this.y, this.z);
        node.setScale(this.scaleX, this.scaleY, this.scaleZ);
        node.quaternion.copy(this.quaternion);
        node.pivot.copy(this.pivot);
        for (const child of this.children) node.addChild(child.clone(true));
        if (!isChild) {
            if (this.anim) node.anim = this.anim.clone(node);
            node.resetSkinnedMeshRootNode();
        }
        return node;
    }

    /** Release renderer buffers, detach and destroy descendants. Safe to repeat. */
    override destroy(renderer?: Renderer, destroyTextures = false): this {
        if (this.#destroyed) return this;
        this.#runtime?.destroy();
        this.#runtime = null;
        this.#destroyed = true;
        return super.destroy(renderer, destroyTextures);
    }
}

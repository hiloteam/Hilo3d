import {
    ForwardRenderPipelineFactory,
    type ForwardRenderPipelineFeature
} from '../pipeline/ForwardRenderPipeline';
import type {
    RenderPipeline,
    RenderPipelineCreateContext,
    RenderPipelineFactory,
    RenderPipelineInvocationPolicy,
    RenderPipelineRequirements
} from '../pipeline/RenderPipeline';
import { Bloom, type BloomOptions } from './Bloom';
import type { WaterSurface } from './WaterSurface';
import type { CinematicLens } from './CinematicLens';
import { AutoExposure, type AutoExposureOptions } from './AutoExposure';
import { ColorUber, type ColorUberOptions } from './ColorUber';
import {
    GroundTruthAmbientOcclusion,
    type GroundTruthAmbientOcclusionOptions
} from './GroundTruthAmbientOcclusion';
import {
    ScreenSpaceGlobalIllumination,
    type ScreenSpaceGlobalIlluminationOptions
} from './ScreenSpaceGlobalIllumination';
import { TemporalAA, type TemporalAAOptions } from './TemporalAA';
import { SubsurfaceScattering, type SubsurfaceScatteringOptions } from './SubsurfaceScattering';

/** Turnkey HDR forward/post-processing pipeline configuration. */
export interface PostProcessRenderPipelineOptions {
    /** Planar water after the opaque resolve and before transparent composition. */
    readonly water?: WaterSurface;
    /** Linear camera effects applied before bloom. */
    readonly lens?: CinematicLens;
    /** Profile-based diffuse subsurface scattering, or false to omit the diffusion passes. */
    readonly subsurfaceScattering?: Readonly<SubsurfaceScatteringOptions> | false;
    /** Ground-truth ambient occlusion settings, or false to omit GTAO. */
    readonly groundTruthAmbientOcclusion?: Readonly<GroundTruthAmbientOcclusionOptions> | false;
    /** Screen-space diffuse global illumination settings, or false to omit SSGI. */
    readonly screenSpaceGlobalIllumination?: Readonly<ScreenSpaceGlobalIlluminationOptions> | false;
    /** Temporal anti-aliasing/upscaling settings, or false to omit the temporal pass. */
    readonly temporalAA?: Readonly<TemporalAAOptions> | false;
    /** Bloom settings, or false to omit bloom. Bloom is enabled by default. */
    readonly bloom?: Readonly<BloomOptions> | false;
    /** GPU histogram eye adaptation, or false to keep manual exposure. */
    readonly autoExposure?: Readonly<AutoExposureOptions> | false;
    /** Final color grading/tone mapping settings. */
    readonly colorUber?: Readonly<ColorUberOptions>;
    /** Capture opaque scene color for transmission and volume. Defaults to true. */
    readonly opaqueTexture?: boolean;
    /** Additional ordered forward features inserted after the built-in features. */
    readonly features?: readonly ForwardRenderPipelineFeature[];
}

/**
 * Turnkey linear-HDR forward pipeline with optional GTAO/TAA, high-quality bloom, Color Uber,
 * and opaque scene color.
 */
export class PostProcessRenderPipelineFactory implements RenderPipelineFactory {
    readonly name = 'post-process-forward';
    readonly requirements: Readonly<RenderPipelineRequirements>;
    /** Camera and invocation contract inherited from the composed Forward factory. */
    readonly invocationPolicy: Readonly<RenderPipelineInvocationPolicy>;
    readonly #forward: ForwardRenderPipelineFactory;

    constructor(options: Readonly<PostProcessRenderPipelineOptions> = {}) {
        const features: ForwardRenderPipelineFeature[] = [];
        if (
            options.groundTruthAmbientOcclusion !== false &&
            options.groundTruthAmbientOcclusion !== undefined
        ) {
            features.push(new GroundTruthAmbientOcclusion(options.groundTruthAmbientOcclusion));
        }
        if (options.subsurfaceScattering !== false && options.subsurfaceScattering !== undefined) {
            features.push(new SubsurfaceScattering(options.subsurfaceScattering));
        }
        if (
            options.screenSpaceGlobalIllumination !== false &&
            options.screenSpaceGlobalIllumination !== undefined
        ) {
            features.push(new ScreenSpaceGlobalIllumination(options.screenSpaceGlobalIllumination));
        }
        if (options.temporalAA !== false && options.temporalAA !== undefined) {
            features.push(new TemporalAA(options.temporalAA));
        }
        if (options.water) features.push(options.water);
        if (options.lens) features.push(options.lens);
        if (options.bloom !== false) features.push(new Bloom(options.bloom ?? {}));
        if (options.autoExposure !== false && options.autoExposure !== undefined) {
            features.push(new AutoExposure(options.autoExposure));
        }
        features.push(new ColorUber(options.colorUber ?? {}));
        features.push(...(options.features ?? []));
        this.#forward = new ForwardRenderPipelineFactory({
            sceneColorFormat: 'rgba16float',
            opaqueTexture: options.opaqueTexture ?? true,
            features
        });
        this.requirements = this.#forward.requirements;
        this.invocationPolicy = this.#forward.invocationPolicy;
    }

    create(context: RenderPipelineCreateContext): RenderPipeline {
        return this.#forward.create(context);
    }
}

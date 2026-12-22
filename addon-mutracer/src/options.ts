/** Per-pixel surface outputs. ID returns four unsigned lanes, all other channels return floats. */
export type MuTracerAOV =
    | 'depth'
    | 'position'
    | 'roughness'
    | 'diffuseAlbedo'
    | 'specularAlbedo'
    | 'id'
    | 'motion'
    | 'diffuseColor'
    | 'specularColor'
    | 'centerNormal'
    | 'centerDepth'
    | 'centerPosition';

/** Top row first, four values per pixel, with no display transform. */
export interface MuTracerPixels<T extends Float32Array | Uint32Array = Float32Array> {
    /** Width of this output in pixels. */
    readonly width: number;
    /** Height of this output in pixels. */
    readonly height: number;
    /** RGBA data or object, instance, material and primitive identifiers. */
    readonly data: T;
}

/** Independent path estimators. Enable both for scenes with visible and refracted receivers. */
export interface MuTracerCaustics {
    /** Directly visible receivers, including caustics cast onto the floor. */
    readonly lightTracing?: boolean | { readonly photonsPerSample?: number };
    /** Indirect receivers or receivers behind glass. The gather radius is in scene units. */
    readonly photonMapping?:
        boolean | { readonly photonsPerSample?: number; readonly initialRadius?: number };
}

/** WebGPU material bindings and scene acceleration settings. */
export interface MuTracerEngineSettings {
    /** Material textures use an atlas by default. Auto also attempts bindless sampling. */
    readonly textureBinding?: 'atlas' | 'auto';
    /** Precompile variants for interactive material editing. */
    readonly shaderPrefetch?: 'off' | 'editing';
    /** Memory budget for material textures in bytes. */
    readonly textureAtlasBudgetBytes?: number;
    /** Static geometry acceleration structure builder. */
    readonly bvhBuilder?: 'builtin' | 'tinybvh';
    /** Static acceleration structure layout. */
    readonly bvhLayout?: 'bvh2' | 'bvh4' | 'bvh-gpu' | 'cwbvh';
    /** Allow spatial splits with TinyBVH. */
    readonly bvhSpatialSplits?: boolean;
    /** Upper bound on CPU workers during BVH construction. */
    readonly bvhWorkerCount?: number | 'auto';
}

/**
 * Latitude-longitude environment for importance-sampled lighting, reflections and transmission.
 * The environment is visible to camera rays unless a background is specified.
 */
export interface MuTracerEnvironment {
    /** Radiance .hdr URL or tightly packed linear RGBA pixels with the zenith at the top. */
    readonly map:
        string | { readonly data: Float32Array; readonly width: number; readonly height: number };
    /** Nonnegative radiance multiplier. */
    readonly intensity?: number;
    /** Rotation about positive Y in radians. */
    readonly rotation?: number;
}

/** Perspective depth of field. Orthographic cameras always use pinhole projection. */
export interface MuTracerLens {
    /** Aperture f-number. Zero disables depth of field. */
    readonly fStop?: number;
    /** Focus distance along the view axis in scene units. */
    readonly focusDistance?: number;
    /** Sensor height in millimeters. */
    readonly sensorHeight?: number;
    /** Physical scale of a scene unit. */
    readonly metersPerUnit?: number;
}

/** View transform and channel selection. Display adjustments never change the raw HDR data. */
export interface MuTracerDisplaySettings {
    /** Display transform. Defaults to AgX. */
    readonly toneMapping?: 'agx' | 'aces' | 'cineon' | 'reinhard' | 'linear';
    /** Linear exposure multiplier. */
    readonly toneMappingExposure?: number;
    /** Contrast multiplier. */
    readonly contrast?: number;
    /** Saturation multiplier. */
    readonly saturation?: number;
    /** White balance shift between -1 and 1. */
    readonly temperature?: number;
    /** Green to magenta shift between -1 and 1. */
    readonly tint?: number;
    /** Vignette strength between zero and one. */
    readonly vignette?: number;
    /** Bloom intensity. Zero disables bloom. */
    readonly bloomIntensity?: number;
    /** Brightness threshold for bloom. */
    readonly bloomThreshold?: number;
    /** Bloom radius from zero to one. */
    readonly bloomRadius?: number;
    /** Enable extended range on supported WebGPU displays. */
    readonly hdrOutputEnabled?: boolean;
    /** Surface channels must also be enabled in aovs. */
    readonly channel?: 'final' | 'shadow' | 'normal' | 'albedo' | 'shadowCatcher' | MuTracerAOV;
    /** Map near and far scene depths to black and white. */
    readonly aovDepthRange?: readonly [number, number];
    /** World coordinate half-range for the position view. */
    readonly aovPositionScale?: number;
    /** Input pixel displacement at full motion brightness. */
    readonly aovMotionScale?: number;
    /** ID lane used by the false-color view. */
    readonly aovIdComponent?: 'object' | 'instance' | 'material' | 'primitive';
    /** Linear RGB shadow catcher tint. */
    readonly shadowCatcherColor?: [number, number, number];
    /** Shadow catcher opacity multiplier. */
    readonly shadowCatcherAlpha?: number;
}

/** Quality and scheduling controls for the progressive WebGPU render. */
export interface MuTracerSampling {
    /** Complete samples per pixel before stopping. Defaults to 64. */
    readonly maxSamples?: number;
    /** Scattering depth from 1 to 50. Defaults to 4. */
    readonly bounces?: number;
    /** Sampling sequence. Defaults to Sobol. */
    readonly samplingPattern?: 'sobol' | 'zsobol' | 'random';
    /** Radiance clamp. Zero disables clamping. */
    readonly clamping?: number;
    /** Light candidates per vertex. */
    readonly directLightCandidates?: number;
    /** Enable light tracing and/or progressive photon mapping. */
    readonly caustics?: MuTracerCaustics;
    /** Round material edges when bevels are configured. */
    readonly bevel?: boolean;
    /** Neighborhood probes per bevel from 1 to 32. */
    readonly bevelSamples?: number;
    /** Color paths per dispersive sample. */
    readonly dispersionWavelengths?: 1 | 3;
    /** Primary ray alpha compositing method. */
    readonly alphaBlendStrategy?: 'stochastic' | 'deterministic-source-over';
    /** Transmissive path minimum output alpha. */
    readonly transmissiveOutputAlphaMin?: number;
    /** Target tile time per refinement. */
    readonly timeBudgetMs?: number;
    /** Maximum tiles per sample. */
    readonly maxTiles?: number;
    /** Submit several samples within the frame budget when timestamps are available. */
    readonly batchSamples?: boolean;
    /** Dynamically lower the traced resolution relative to the preview canvas. */
    readonly adaptiveResolution?:
        { readonly targetFrameMs: number; readonly minScale: number } | false;
    /** Optional surface outputs allocated in addition to the beauty image. */
    readonly aovs?: readonly MuTracerAOV[];
    /** Trace surface outputs at render or display resolution. */
    readonly aovResolution?: 'render' | 'display';
    /** Sample budget for enabled surface outputs. */
    readonly aovSamples?: number;
}

/** Browser image encoding options. The default is lossless PNG. */
export interface MuTracerImageOptions {
    /** Requested encoder. A browser may fall back to PNG. */
    readonly type?: 'image/png' | 'image/jpeg' | 'image/webp';
    /** Compression quality from zero to one for lossy encoders. */
    readonly quality?: number;
}

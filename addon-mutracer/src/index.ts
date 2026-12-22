import {
    createStageSystemService,
    STAGE_SYSTEM_API_VERSION,
    type StageSystemService,
    type Color,
    type StageSystem
} from 'hilo3d';

import { validateSettings } from './validate.js';
import type {
    MuTracerAOV,
    MuTracerCaustics,
    MuTracerDisplaySettings,
    MuTracerEngineSettings,
    MuTracerEnvironment,
    MuTracerImageOptions,
    MuTracerLens,
    MuTracerPixels,
    MuTracerSampling
} from './options.js';
export type {
    MuTracerAOV,
    MuTracerCaustics,
    MuTracerDisplaySettings,
    MuTracerEngineSettings,
    MuTracerEnvironment,
    MuTracerImageOptions,
    MuTracerLens,
    MuTracerPixels,
    MuTracerSampling
};

/** Current preview phase. The Hilo canvas remains visible until a sample can be presented. */
export type MuTracerStatus =
    'realtime' | 'preparing' | 'tracing' | 'denoising' | 'finished' | 'error' | 'disposed';

/** Options for a Stage-owned, independently presented path-traced preview. */
export interface MuTracerOptions extends MuTracerSampling {
    /** Separate overlay canvas. Match the Stage canvas CSS size. The addon manages visibility and pointer passthrough. */
    readonly canvas: HTMLCanvasElement;
    /** Milliseconds without scene or camera changes before tracing. Defaults to 300. */
    readonly idleDelayMs?: number;
    /** Fraction of the Stage drawing dimensions, greater than zero and at most one. Defaults to one. */
    readonly resolutionScale?: number;
    /** Denoising filter. Defaults to none. */
    readonly denoiser?: 'none' | 'oidn' | 'jnlm';
    /** Packaged WebGPU OIDN network. Defaults to standard. */
    readonly oidnModel?: 'standard' | 'small';
    /** When to denoise. Defaults to converged. */
    readonly denoiseSchedule?: 'converged' | 'progressive' | 'every-sample';
    /** Optional settings for acceleration structures and texture bindings. */
    readonly engine?: MuTracerEngineSettings;
    /** View transform, post effects and display channel. */
    readonly display?: MuTracerDisplaySettings;
    /** Optional physical lens parameters. */
    readonly lens?: MuTracerLens;
    /** Optional equirectangular HDR environment light. */
    readonly environment?: MuTracerEnvironment;
    /** Linear camera background. Omit to show environment lighting. */
    readonly background?: Color;
    /** Receives asynchronous preview errors. Synchronous setup failures reject installation. */
    readonly onError?: (error: Error) => void;
}

/** A per-Stage service. Stage ticks drive accumulation and camera-change detection. */
export interface MuTracerPreview {
    /** Turn automatic tracing off to display the live Hilo scene. */
    enabled: boolean;
    /** Current preview phase. */
    readonly status: MuTracerStatus;
    /** Complete samples for the current view, zero while invalidated. */
    readonly samples: number;
    /** Maximum samples per pixel for this preview. */
    readonly maxSamples: number;
    /** Last failure, or null. */
    readonly error: Error | null;
    /** Reset accumulation after changing the native render settings. */
    restart(): void;
    /** Change caustic estimators and restart accumulation. Omit the argument to disable them. */
    setCaustics(settings?: MuTracerCaustics): void;
    /** Change the display transform or select an enabled channel without resetting accumulation. */
    setDisplay(settings: MuTracerDisplaySettings): void;
    /** Export the current display including tone mapping and post effects. */
    exportImage(options?: MuTracerImageOptions): Promise<Blob>;
    /** Read per-pixel unsigned identifiers. Enable id in aovs first. */
    readPixels(kind: 'id'): Promise<MuTracerPixels<Uint32Array>>;
    /** Read the raw image, filtered result, denoising guides or enabled surface channels. */
    readPixels(
        kind: 'hdr' | 'denoised' | 'albedo' | 'normal' | Exclude<MuTracerAOV, 'id'>
    ): Promise<MuTracerPixels>;
    /** Export the currently displayed path-traced frame as PNG. */
    exportPNG(): Promise<Blob>;
    /** Read the unfiltered, linear RGBA path-traced image in top-to-bottom row order. */
    readHDR(): Promise<MuTracerPixels>;
}

/** Retrieve the installed path tracer with stage.systems.get(MUTRACER_STAGE_SERVICE). */
export const MUTRACER_STAGE_SERVICE: StageSystemService<MuTracerPreview> =
    createStageSystemService<MuTracerPreview>('@hilo/addon-mutracer/preview');

/** Create a Stage System for a WebGPU Stage that lazily loads MuTracer. */
export function createMuTracerStageSystem(options: MuTracerOptions): StageSystem {
    const {
        idleDelayMs = 300,
        maxSamples = 64,
        bounces = 4,
        resolutionScale = 1,
        denoiser = 'none'
    } = options;
    validateSettings(options);
    const settings = { ...options, idleDelayMs, maxSamples, bounces, resolutionScale, denoiser };
    return {
        descriptor: {
            id: '@hilo/addon-mutracer',
            version: '2.0.0-alpha.10',
            apiVersion: STAGE_SYSTEM_API_VERSION,
            provides: [MUTRACER_STAGE_SERVICE]
        },
        async setup(context) {
            if (context.stage.canvas === settings.canvas)
                throw new Error('MuTracer needs a separate preview canvas');
            if (context.stage.renderer.backend !== 'webgpu')
                throw new Error('MuTracer requires a WebGPU Stage');
            const { installPreview } = await import('./preview.js');
            return installPreview(context, settings, MUTRACER_STAGE_SERVICE);
        }
    };
}

import type { MuTracerOptions } from './index.js';
import type { MuTracerAOV, MuTracerCaustics, MuTracerDisplaySettings } from './options.js';

function range(name: string, value: number | undefined, min: number, max = Infinity): void {
    if (value !== undefined && (!Number.isFinite(value) || value < min || value > max))
        throw new RangeError(`${name} must be finite and in [${String(min)}, ${String(max)}]`);
}
function positive(name: string, value: number | undefined, integer = false): void {
    if (
        value !== undefined &&
        (!(value > 0) || !Number.isFinite(value) || (integer && !Number.isSafeInteger(value)))
    )
        throw new RangeError(`${name} must be a positive ${integer ? 'integer' : 'number'}`);
}

export function validateDisplay(
    display: MuTracerDisplaySettings,
    outputs: readonly MuTracerAOV[]
): void {
    const { channel, aovDepthRange } = display;
    if (
        channel &&
        channel !== 'final' &&
        channel !== 'shadow' &&
        channel !== 'normal' &&
        channel !== 'albedo' &&
        channel !== 'shadowCatcher' &&
        !outputs.includes(channel)
    )
        throw new RangeError(`Enable ${channel} in aovs before displaying it`);
    for (const key of [
        'toneMappingExposure',
        'contrast',
        'saturation',
        'bloomIntensity',
        'bloomThreshold',
        'shadowCatcherAlpha'
    ] as const)
        range(key, display[key], 0);
    for (const key of ['temperature', 'tint'] as const) range(key, display[key], -1, 1);
    for (const key of ['bloomRadius', 'vignette'] as const) range(key, display[key], 0, 1);
    if (aovDepthRange) {
        range('near', aovDepthRange[0], 0);
        positive('far', aovDepthRange[1]);
        if (aovDepthRange[0] >= aovDepthRange[1])
            throw new RangeError('aovDepthRange requires near < far');
    }
    positive('aovMotionScale', display.aovMotionScale);
    positive('aovPositionScale', display.aovPositionScale);
}

export function validateCaustics(caustics?: MuTracerCaustics): void {
    for (const field of [caustics?.lightTracing, caustics?.photonMapping])
        if (typeof field === 'object') positive('photonsPerSample', field.photonsPerSample, true);
    if (typeof caustics?.photonMapping === 'object')
        positive('initialRadius', caustics.photonMapping.initialRadius);
}

export function validateSettings(options: MuTracerOptions): void {
    const { lens, engine, caustics, adaptiveResolution, display } = options;
    for (const key of [
        'maxSamples',
        'bounces',
        'directLightCandidates',
        'bevelSamples',
        'maxTiles',
        'aovSamples'
    ] as const)
        positive(key, options[key], true);
    range('bounces', options.bounces, 1, 50);
    range('bevelSamples', options.bevelSamples, 1, 32);
    range('idleDelayMs', options.idleDelayMs, 0);
    range('clamping', options.clamping, 0);
    range('transmissiveOutputAlphaMin', options.transmissiveOutputAlphaMin, 0, 1);
    positive('timeBudgetMs', options.timeBudgetMs);
    positive('resolutionScale', options.resolutionScale);
    range('resolutionScale', options.resolutionScale, 0, 1);
    if (adaptiveResolution) {
        positive('targetFrameMs', adaptiveResolution.targetFrameMs);
        positive('minScale', adaptiveResolution.minScale);
        range('minScale', adaptiveResolution.minScale, 0, 1);
    }
    validateCaustics(caustics);
    range('fStop', lens?.fStop, 0);
    positive('focusDistance', lens?.focusDistance);
    positive('sensorHeight', lens?.sensorHeight);
    positive('metersPerUnit', lens?.metersPerUnit);
    if (engine?.bvhWorkerCount !== 'auto') positive('bvhWorkerCount', engine?.bvhWorkerCount, true);
    positive('textureAtlasBudgetBytes', engine?.textureAtlasBudgetBytes, true);
    const environment = options.environment;
    if (environment) {
        range('environment intensity', environment.intensity, 0);
        range('environment rotation', environment.rotation, -Infinity);
        const { map } = environment;
        if (typeof map === 'string') {
            if (!map.trim()) throw new RangeError('Expected a Radiance .hdr URL');
        } else {
            positive('environment width', map.width, true);
            positive('environment height', map.height, true);
            if (map.data.length !== map.width * map.height * 4)
                throw new RangeError('Expected tightly packed RGBA environment pixels');
        }
    }
    if (display) validateDisplay(display, options.aovs ?? []);
}

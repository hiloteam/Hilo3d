import {
    PostProcessRenderPipelineFactory,
    type ForwardRenderPipelineFeature,
    type StageParameters
} from '../src/Hilo3d';

export type ViewportQuality = 'forward' | 'temporal' | 'indirect';

/** Fixed comparison configurations share the target, tone curve and native output resolution. */
export function viewportQualityOptions(
    requested: string | null,
    feature?: ForwardRenderPipelineFeature
): Pick<StageParameters, 'renderPipeline' | 'antialias'> {
    if (requested === null && feature === undefined) return { antialias: true };
    requested ??= 'forward';
    if (requested !== 'forward' && requested !== 'temporal' && requested !== 'indirect')
        throw new RangeError(`Unknown viewport quality: ${requested}`);
    return {
        antialias: false,
        renderPipeline: new PostProcessRenderPipelineFactory({
            ...(feature ? { features: [feature] } : {}),
            bloom: false,
            opaqueTexture: false,
            colorUber: { toneMapping: 'pbr-neutral', dithering: false },
            temporalAA: requested === 'forward' ? false : { renderScale: 1, sharpness: 0 },
            screenSpaceGlobalIllumination:
                requested === 'indirect'
                    ? { resolutionScale: 0.5, rayCount: 6, stepCount: 8, denoisePasses: 2 }
                    : false
        })
    };
}

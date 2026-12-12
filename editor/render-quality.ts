import {
    ClusteredForwardPlusPipelineFactory,
    PostProcessRenderPipelineFactory,
    Vector3,
    type Geometry,
    type PBRMaterial,
    type ForwardRenderPipelineFeature,
    type StageParameters
} from '../src/Hilo3d';

export type ViewportQuality = 'forward' | 'temporal' | 'indirect' | 'cell-gi';

const probeCounts = [5, 4, 5] as const;
const probeSpacing = [1.25, 1, 1.25] as const;
const latticeOrigin = [0, 0.1, 0] as const;

/** Snap the rolling window around the center of a viewed cell and skip unchanged placements. */
export function updateViewportProbeWindow(
    factory: ClusteredForwardPlusPipelineFactory,
    previous: Vector3,
    x: number,
    y: number,
    z: number
): void {
    const first = (center: number, axis: 0 | 1 | 2): number =>
        Math.fround(
            latticeOrigin[axis] +
                probeSpacing[axis] *
                    Math.round(
                        (center - latticeOrigin[axis]) / probeSpacing[axis] -
                            (probeCounts[axis] - 1) / 2
                    )
        );
    const minX = first(x, 0);
    const minY = first(y, 1);
    const minZ = first(z, 2);
    if (previous.x === minX && previous.y === minY && previous.z === minZ) return;
    previous.set(minX, minY, minZ);
    factory.setDynamicGlobalIlluminationOrigin(previous);
}

/** Fixed comparison configurations share the target, tone curve and native output resolution. */
export function viewportQualityOptions(
    requested: string | null,
    bucket: { readonly geometry: Geometry; readonly material: PBRMaterial },
    feature?: ForwardRenderPipelineFeature
): Pick<StageParameters, 'renderPipeline' | 'antialias'> {
    if (requested === null && feature === undefined) return { antialias: true };
    requested ??= 'forward';
    if (requested === 'cell-gi') {
        if (feature)
            throw new RangeError('The pennant comparison requires a Forward quality preset.');
        return {
            antialias: false,
            renderPipeline: new ClusteredForwardPlusPipelineFactory({
                buckets: [bucket],
                maxObjects: 1024,
                maxLights: 64,
                maxLightIndices: 65536,
                maxLightsPerCluster: 32,
                tileSize: 64,
                zSlices: 12,
                maxViewportWidth: 4096,
                maxViewportHeight: 4096,
                hiZ: false,
                bloomStrength: 0,
                dynamicGlobalIllumination: {
                    cellUpdates: true,
                    origin: new Vector3(...latticeOrigin),
                    spacing: new Vector3(...probeSpacing),
                    probeCounts,
                    maxProbesPerFrame: 4,
                    raysPerProbe: 64,
                    maxRayDistance: 16,
                    maxTriangles: 16384,
                    maxMeshes: 512,
                    maxLights: 32,
                    maxTextureTexels: 262144,
                    unsupported: 'exclude'
                }
            })
        };
    }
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

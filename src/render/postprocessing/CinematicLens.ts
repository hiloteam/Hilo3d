import PerspectiveCamera from '../../camera/PerspectiveCamera';
import { CLAMP_TO_EDGE, LINEAR, RGBA, UNSIGNED_BYTE } from '../../constants/webgl';
import { RGBA8 } from '../../constants/webgl2';
import Texture from '../../texture/Texture';
import UniformBuffer from '../UniformBuffer';
import { renderTargetFormatHasStencil } from '../RenderTarget';
import type {
    ForwardRenderFeatureContext,
    ForwardRenderPipelineFeature,
    ForwardRenderPipelineFeatureRuntime
} from '../pipeline/ForwardRenderPipeline';
import { RenderPassParameterPool } from '../pipeline/RenderPassParameterPool';
import { SceneRenderPass } from '../pipeline/passes/SceneRenderPass';
import { createStd140Layout } from '../ubo/Std140Layout';
import { registerUniformBlockBinding } from '../ubo/UniformBlockBindings';
import { bounded, OutdoorPass, hdrRequirements, fullHDR } from './OutdoorPass';
import fragment from './lens.glsl';

/** Linear-light lens and finishing controls. Zero-strength effects are disabled. */
export interface LensSettings {
    /** Focus distance along the camera forward axis. */
    readonly focusDistance?: number;
    /** Half-width of the in-focus band, in world units. */
    readonly focusRange?: number;
    /** Maximum defocus radius in physical output pixels, 0–20. */
    readonly aperture?: number;
    /** Fraction of one frame's motion to integrate, 0–1. */
    readonly shutter?: number;
    /** Maximum distant haze opacity. */
    readonly haze?: number;
    /** Fractional strength of the linear RGB cube, 0–1. */
    readonly lutStrength?: number;
    /** Linear exposure offset in stops. */
    readonly exposure?: number;
    /** Depth silhouette ink width in physical pixels. */
    readonly outline?: number;
    /** Radial red/blue offset in pixels at a screen edge. */
    readonly aberration?: number;
    /** Luminance-dependent film grain strength. */
    readonly grain?: number;
    /** Intensity of chromatic lens ghosts from highlights above unit radiance. */
    readonly flare?: number;
}

/** Box post-process volume. Blend from zero at the outer wall to full strength inside. */
export interface LensVolume {
    /** World-space camera bounds, minimum corner. */
    readonly min: readonly [number, number, number];
    /** World-space camera bounds, maximum corner. */
    readonly max: readonly [number, number, number];
    /** Interior blend distance in world units. */
    readonly fade: number;
    /** Weight from zero to one. */
    readonly weight?: number;
    /** Override only these properties. Later volumes have higher priority. */
    readonly settings: Readonly<LensSettings>;
}

/** Linear HDR lens processing before bloom and the display transfer. */
export interface CinematicLensOptions extends LensSettings {
    /** Ordered, spatially blended camera volumes. */
    readonly volumes?: readonly LensVolume[];
    /** Linear RGB cube texture from createColorLUT, owned by the application. */
    readonly lut?: Texture<Uint8Array>;
    /** Blur sample count. */
    readonly samples?: 8 | 12 | 20;
    /** Linear haze color followed by the near and far ramp distances. */
    readonly atmosphere?: readonly [number, number, number, number, number];
    /** Linear ink RGB for depth edges. */
    readonly ink?: readonly [number, number, number];
}

/** Pack a linear RGB cube (red fastest, then green, then blue) into a portable 2D atlas. */
export function createColorLUT(size: number, rgb: Float32Array): Texture<Uint8Array> {
    if (!Number.isInteger(size) || size < 2 || size > 64 || rgb.length !== size ** 3 * 3)
        throw new RangeError('Invalid LUT dimensions');
    const data = new Uint8Array(size ** 3 * 4);
    for (let i = 0; i < size ** 3; i++) {
        const r = i % size,
            g = Math.floor(i / size) % size,
            b = Math.floor(i / (size * size));
        const dst = (g * size * size + b * size + r) * 4;
        for (let j = 0; j < 3; j++)
            data[dst + j] = Math.round(255 * bounded(rgb[i * 3 + j] ?? NaN, 0, 1, 'LUT component'));
        data[dst + 3] = 255;
    }
    return new Texture({
        image: data,
        width: size * size,
        height: size,
        internalFormat: RGBA8,
        format: RGBA,
        type: UNSIGNED_BYTE,
        minFilter: LINEAR,
        magFilter: LINEAR,
        wrapS: CLAMP_TO_EDGE,
        wrapT: CLAMP_TO_EDGE
    });
}

const ranges = {
    focusDistance: [0.001, 1e7, 10],
    focusRange: [0, 1e7, 0],
    aperture: [0, 20, 0],
    shutter: [0, 1, 0],
    haze: [0, 1, 0],
    lutStrength: [0, 1, 0],
    exposure: [-12, 12, 0],
    outline: [0, 6, 0],
    aberration: [0, 6, 0],
    grain: [0, 0.5, 0],
    flare: [0, 1, 0]
} as const;
type Key = keyof LensSettings;
type Settings = Record<Key, number>;
const keys = Object.keys(ranges) as Key[];
const validTriple = (tuple: readonly number[]): boolean =>
    tuple.length === 3 && tuple.every(Number.isFinite);

function validate(settings: Readonly<LensSettings>, lut: boolean): void {
    for (const key of keys) {
        const value = settings[key];
        if (value !== undefined) bounded(value, ranges[key][0], ranges[key][1], key);
    }
    if (!lut && settings.lutStrength) throw new Error('LUT strength requires a color cube');
}

function sample(
    base: Readonly<CinematicLensOptions>,
    focus: number | null,
    x: number,
    y: number,
    z: number,
    out: Settings
): Settings {
    for (const key of keys) out[key] = base[key] ?? ranges[key][2];
    for (const volume of base.volumes ?? []) {
        const { min, max, fade, settings } = volume;
        const distance = Math.min(
            x - min[0],
            y - min[1],
            z - min[2],
            max[0] - x,
            max[1] - y,
            max[2] - z
        );
        if (distance < 0) continue;
        const t = fade > 0 ? Math.min(1, distance / fade) : 1;
        const weight = t * t * (3 - 2 * t) * (volume.weight ?? 1);
        for (const key of keys) {
            const value = settings[key];
            if (value !== undefined) out[key] += (value - out[key]) * weight;
        }
    }
    if (focus !== null) out.focusDistance = bounded(focus, 0.001, 1e7, 'focus distance');
    return out;
}

/** HDR camera feature with bounded depth-aware bokeh, motion blur, outlines and trilinear LUT. */
export class CinematicLens implements ForwardRenderPipelineFeature {
    /** Diagnostic feature name. */
    readonly name = 'cinematic-lens';
    /** Resolve the lens on the transparent composite before bloom. */
    readonly injectionPoint = 'before-post-process' as const;
    /** Single-sample depth and filterable HDR color. */
    readonly requirements = hdrRequirements;
    /** Toggle all processing, including the optional motion geometry pass. */
    enabled = true;
    /** Optional live focus override, in world units. Set null to resume volume control. */
    focusDistance: number | null = null;
    readonly #options: Readonly<CinematicLensOptions>;

    /** Snapshot settings and bounds. LUT texture ownership remains with the application. */
    constructor(options: Readonly<CinematicLensOptions> = {}) {
        if (options.samples !== undefined && ![8, 12, 20].includes(options.samples))
            throw new RangeError('Invalid lens quality');
        const lut = options.lut;
        if (lut && (lut.height < 2 || lut.height > 64 || lut.width !== lut.height ** 2))
            throw new RangeError('Invalid lens LUT');
        validate(options, !!lut);
        const volumes =
            options.volumes?.map((volume): LensVolume => {
                const { min, max, settings } = volume;
                if (
                    !validTriple(min) ||
                    !validTriple(max) ||
                    !min.every((v, k) => v < (max[k] ?? NaN))
                )
                    throw new RangeError('Invalid lens volume');
                bounded(volume.fade, 0, 1e7, 'volume fade');
                bounded(volume.weight ?? 1, 0, 1, 'volume weight');
                validate(settings, !!lut);
                return { ...volume, min: [...min], max: [...max], settings: { ...settings } };
            }) ?? [];
        const ink = options.ink ?? [0.012, 0.022, 0.043];
        if (!validTriple(ink)) throw new RangeError('Invalid ink color');
        for (const v of ink) bounded(v, 0, 1, 'ink');
        const atmosphere = options.atmosphere ?? [0.6, 0.8, 1, 10, 100];
        for (const v of atmosphere) bounded(v, 0, 1e7, 'atmosphere');
        if (atmosphere[4] <= atmosphere[3]) throw new RangeError('Haze end must exceed start');
        this.#options = {
            ...options,
            atmosphere: [...atmosphere],
            lutStrength: options.lutStrength ?? (lut ? 1 : 0),
            volumes,
            ink: [...ink]
        };
    }
    /** Inspect the effective profile at a world-space camera position. */
    evaluate(x: number, y: number, z: number): Readonly<Required<LensSettings>> {
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z))
            throw new RangeError('Lens position must be finite');
        return sample(this.#options, this.focusDistance, x, y, z, {} as Settings);
    }
    /** Create an isolated renderer-local lens. */
    create(): ForwardRenderPipelineFeatureRuntime {
        return new LensRuntime(this, this.#options);
    }
}
const layout = createStd140Layout({
    u_optics: 'vec4',
    u_grade: 'vec4',
    u_lensDepth: 'vec4',
    u_ink: 'vec4',
    u_haze: 'vec4',
    u_motionParams: 'vec4'
});
const velocityPass = new SceneRenderPass('Lens opaque velocity');
class LensRuntime implements ForwardRenderPipelineFeatureRuntime {
    readonly #sample = {} as Settings;
    readonly #pools = new Map<number, RenderPassParameterPool<OutdoorPass>>();
    readonly #previous = new WeakMap<PerspectiveCamera, Float32Array>();
    readonly #pending = new Map<PerspectiveCamera, Float32Array>();
    constructor(
        private readonly lens: CinematicLens,
        private readonly options: Readonly<CinematicLensOptions>
    ) {
        registerUniformBlockBinding('CinematicBlock');
    }
    record({ resources, pipeline, cullingResults }: ForwardRenderFeatureContext): void {
        const camera = pipeline.camera;
        if (!this.lens.enabled || !(camera instanceof PerspectiveCamera)) return;
        if (pipeline.useLogDepth)
            throw new Error('Cinematic lens requires standard or reversed perspective depth');
        const position = camera.worldMatrix.elements;
        const s = sample(
            this.options,
            this.lens.focusDistance,
            position[12],
            position[13],
            position[14],
            this.#sample
        );
        const { depth, color } = resources;
        if (depth === null || color === null || resources.colorEncoding !== 'linear')
            throw new Error('Lens requires linear HDR color and depth');
        if (
            !s.flare &&
            !s.haze &&
            !s.aperture &&
            !s.outline &&
            !s.shutter &&
            !s.lutStrength &&
            !s.grain &&
            !s.aberration &&
            !s.exposure
        )
            return;
        const key = (s.shutter > 0 ? 1 : 0) + (s.lutStrength > 0 ? 2 : 0);
        let pool = this.#pools.get(key);
        if (!pool) {
            const defines = [
                '#version 300 es',
                `#define LENS_SAMPLES ${String(this.options.samples ?? 12)}`,
                key & 1 ? '#define LENS_MOTION 1' : '',
                key & 2 ? '#define LENS_LUT 1' : ''
            ].join('\n');
            const source = fragment.replace('#version 300 es', defines);
            pool = new RenderPassParameterPool(
                () => new OutdoorPass('Cinematic lens', source, UniformBuffer.fromSchema(layout))
            );
            this.#pools.set(key, pool);
        }
        const pass = pipeline.acquirePassParameters(pool);
        const textures = pass.inputTextures;
        textures.length = 0;
        textures.push(color, depth);
        const p = camera.projectionMatrix.elements;
        const air = this.options.atmosphere ?? [0.6, 0.8, 1, 10, 100];
        const ink = this.options.ink ?? [0, 0, 0];
        let dx = 0,
            dy = 0;
        if (s.shutter > 0) {
            let velocity = resources.motionDepth;
            if (velocity === null) {
                velocity = pipeline.graph.createTexture('Lens motion', fullHDR);
                const rendererList = pipeline.createRendererList({
                    cullingResults,
                    queue: 'opaque',
                    sorting: 'material-front-to-back',
                    materialPass: 'motion-vector'
                });
                pipeline.graph.addPass(velocityPass, {
                    rendererList,
                    colorAttachments: [
                        {
                            texture: velocity,
                            loadOp: 'clear',
                            storeOp: 'store',
                            clearValue: { r: 0, g: 0, b: -1, a: 0 }
                        }
                    ],
                    depthStencilAttachment: {
                        texture: depth,
                        depthReadOnly: true,
                        ...(renderTargetFormatHasStencil(
                            pipeline.output.depthStencilFormat ?? 'depth24plus'
                        )
                            ? { stencilReadOnly: true }
                            : {})
                    }
                });
            }
            textures.push(velocity);
            let jitter = this.#previous.get(camera);
            if (!jitter) {
                jitter = new Float32Array(4);
                this.#previous.set(camera, jitter);
            }
            jitter[2] = camera.projectionJitterX * 0.5;
            jitter[3] = camera.projectionJitterY * 0.5;
            dx = jitter[2] - (jitter[0] ?? 0);
            dy = jitter[3] - (jitter[1] ?? 0);
            this.#pending.set(camera, jitter);
        }
        if (s.lutStrength > 0 && this.options.lut)
            textures.push(pipeline.graph.importTexture(this.options.lut));
        pass.block
            .set('u_optics', [s.focusDistance, s.focusRange, s.aperture, s.shutter])
            .set('u_grade', [s.aberration, s.grain, s.lutStrength, s.exposure])
            .set('u_lensDepth', [p[10], p[14], air[3], air[4]])
            .set('u_haze', [air[0], air[1], air[2], s.haze])
            .set('u_ink', [ink[0], ink[1], ink[2], s.outline])
            .set('u_motionParams', [dx, dy, pipeline.frameIndex % 256, s.flare]);
        const output = pipeline.graph.createTexture('Lens output', fullHDR);
        pass.output(output);
        pipeline.graph.addPass(pass.pass, pass);
        resources.replaceColor(output, 'linear');
    }
    frameSubmitted(): void {
        for (const jitter of this.#pending.values()) {
            jitter[0] = jitter[2] ?? 0;
            jitter[1] = jitter[3] ?? 0;
        }
        this.#pending.clear();
    }
    frameDiscarded(): void {
        this.#pending.clear();
    }
    destroy(): void {
        this.#pending.clear();
        this.#pools.clear();
    }
}

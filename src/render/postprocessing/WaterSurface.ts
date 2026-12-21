import PerspectiveCamera from '../../camera/PerspectiveCamera';
import Matrix4 from '../../math/Matrix4';
import { renderTargetFormatHasStencil, type RenderTarget } from '../RenderTarget';
import UniformBuffer from '../UniformBuffer';
import type {
    ForwardRenderPipelineFeature,
    ForwardRenderFeatureContext,
    ForwardRenderPipelineFeatureRuntime
} from '../pipeline/ForwardRenderPipeline';
import type {
    RenderPipelineContext,
    RenderPipelineCreateContext
} from '../pipeline/RenderPipeline';
import { RenderPassParameterPool } from '../pipeline/RenderPassParameterPool';
import { SceneRenderPass } from '../pipeline/passes/SceneRenderPass';
import { registerUniformBlockBinding } from '../ubo/UniformBlockBindings';
import { createStd140Layout } from '../ubo/Std140Layout';
import { bounded, fullHDR, hdrRequirements, OutdoorPass } from './OutdoorPass';
import waterShader from './water.glsl';

const layout = createStd140Layout({
    u_worldFromClip: 'mat4',
    u_clipFromWorld: 'mat4',
    u_eyeLevel: 'vec4',
    u_waves: 'vec4',
    u_shallow: 'vec4',
    u_deep: 'vec4',
    u_sun: 'vec4',
    u_region: 'vec4'
});
const capture = new SceneRenderPass('Water planar reflection');

/** Horizontal water body, in world space. All color values are linear RGB. */
export interface WaterSurfaceOptions {
    /** Surface height in world units. */
    readonly level?: number;
    /** Center X, center Z, half-width, half-length. Defaults to a large plane. */
    readonly region?: readonly [number, number, number, number];
    /** Maximum wave height. */
    readonly amplitude?: number;
    /** Inverse absorption length. */
    readonly absorption?: number;
    /** Refraction and reflection perturbation. */
    readonly distortion?: number;
    /** Linear shallow-water scattering color. */
    readonly shallow?: readonly [number, number, number];
    /** Linear deep-water scattering color. */
    readonly deep?: readonly [number, number, number];
    /** Caustic brightness multiplier. */
    readonly caustics?: number;
    /** Fresnel multiplier. */
    readonly reflectivity?: number;
    /** Direction toward the sun, and glint intensity. */
    readonly sun?: readonly [number, number, number, number];
    /** Square HDR mirror resolution. Set to zero to omit the auxiliary scene view. */
    readonly reflectionSize?: number;
    /** Layer mask intersected with the main view during mirror capture. */
    readonly reflectionLayers?: number;
}

/** Shared user controls. A separate mirror and uniform pool are allocated per renderer. */
export class WaterSurface implements ForwardRenderPipelineFeature {
    /** Diagnostic feature name. */
    readonly name = 'water-surface';
    /** Compose on the stable opaque depth grid before sorted transparency. */
    readonly injectionPoint = 'opaque-composite' as const;
    /** Filterable linear HDR and mirror depth formats. */
    readonly requirements = {
        ...hdrRequirements,
        requiredTextureFormats: [
            ...hdrRequirements.requiredTextureFormats,
            { format: 'depth32float', use: 'depth-stencil-attachment' }
        ]
    } as const;
    /** Disable both the capture and composite for upcoming frames. */
    enabled = true;
    /** Animation time in seconds. */
    time = 0;
    readonly #values: Float32Array;
    readonly #size: number;
    readonly #layers: number;
    /** Construct an opt-in, single-level perspective surface. */
    constructor(options: Readonly<WaterSurfaceOptions> = {}) {
        const size = bounded(options.reflectionSize ?? 512, 0, 2048, 'reflection size');
        const layers = bounded(
            options.reflectionLayers ?? 0xffffffff,
            0,
            0xffffffff,
            'reflection mask'
        );
        if (!Number.isInteger(size) || !Number.isInteger(layers))
            throw new RangeError('Water reflection resolution and mask must be integers');
        this.#size = size;
        this.#layers = layers;
        const sun = options.sun ?? [-0.55, 0.47, -0.7, 3.5];
        const length = Math.hypot(sun[0], sun[1], sun[2]);
        if (length < 0.0001) throw new RangeError('Water sun direction must be nonzero');
        const region = options.region ?? [0, 0, 1e6, 1e6];
        if (region[2] <= 0 || region[3] <= 0) throw new RangeError('Invalid water region');
        this.#values = new Float32Array([
            options.level ?? 0,
            bounded(options.amplitude ?? 0.055, 0, 2, 'wave height'),
            bounded(options.absorption ?? 0.78, 0.001, 100, 'absorption'),
            bounded(options.distortion ?? 0.065, 0, 1, 'distortion'),
            ...(options.shallow ?? [0.075, 0.59, 0.47]),
            bounded(options.reflectivity ?? 1.2, 0, 10, 'reflectivity'),
            ...(options.deep ?? [0.006, 0.12, 0.2]),
            bounded(options.caustics ?? 1.3, 0, 12, 'caustics'),
            sun[0] / length,
            sun[1] / length,
            sun[2] / length,
            sun[3],
            ...region
        ]);
        if (
            this.#values.length !== 20 ||
            !this.#values.every(Number.isFinite) ||
            this.#values.slice(4, 12).some(c => c < 0) ||
            sun[3] < 0
        )
            throw new RangeError('Invalid water parameters');
    }
    /** Create independent graph resources for this renderer. */
    create(context: RenderPipelineCreateContext): ForwardRenderPipelineFeatureRuntime {
        return new WaterRuntime(context, this, this.#size, this.#layers, this.#values);
    }
}

class MirrorCamera extends PerspectiveCamera {
    synchronize(camera: PerspectiveCamera, level: number, mask: number): boolean {
        const w = camera.worldMatrix.elements;
        this.fov = camera.fov;
        this.aspect = camera.aspect;
        this.near = camera.near;
        this.far = camera.far;
        this.visibility = camera.visibility & mask;
        this.up.set(-w[4], w[5], -w[6]);
        this.setPosition(w[12], 2 * level - w[13], w[14]).lookAt({
            x: w[12] - w[8],
            y: 2 * level - w[13] + w[9],
            z: w[14] - w[10]
        });
        this.updateViewProjectionMatrix();
        // Replace the normal near clip with y >= level. Express the water plane in eye
        // coordinates and scale it so the opposite frustum corner stays on the far plane.
        const m = this.worldMatrix.elements,
            p = this.projectionMatrix.elements;
        const d = m[13] - level + 0.005;
        const denom =
            Math.abs(m[1]) / p[0] + Math.abs(m[5]) / p[5] - m[9] + (d * (1 + p[10])) / p[14];
        if (denom <= 0.0001) return false;
        const s = 2 / denom;
        p[2] = m[1] * s;
        p[6] = m[5] * s;
        p[10] = m[9] * s + 1;
        p[14] = d * s;
        this.updateJitteredProjectionMatrix();
        this.updateViewProjectionMatrix();
        return true;
    }
}

class WaterRuntime implements ForwardRenderPipelineFeatureRuntime {
    readonly #mirror: RenderTarget | null;
    readonly #cameraPool = new RenderPassParameterPool(() => new MirrorCamera());
    readonly #pool: RenderPassParameterPool<OutdoorPass>;
    readonly #inverse = new Matrix4();
    #reflected = false;
    readonly #level: number;
    constructor(
        context: RenderPipelineCreateContext,
        private readonly control: WaterSurface,
        size: number,
        private readonly layers: number,
        private readonly values: Float32Array
    ) {
        registerUniformBlockBinding('WaterBlock');
        this.#level = values[0] ?? 0;
        this.#pool = new RenderPassParameterPool(
            () =>
                new OutdoorPass(
                    'Water depth and radiance',
                    size > 0
                        ? waterShader.replace(
                              '#version 300 es',
                              '#version 300 es\n#define WATER_REFLECTION 1'
                          )
                        : waterShader,
                    UniformBuffer.fromSchema(layout, {
                        u_shallow: values.subarray(4, 8),
                        u_deep: values.subarray(8, 12),
                        u_sun: values.subarray(12, 16),
                        u_region: values.subarray(16)
                    }),
                    true
                )
        );
        this.#mirror =
            size > 0
                ? context.createRenderTarget({
                      label: 'Water mirror',
                      width: size,
                      height: size,
                      colorAttachments: [{ format: 'rgba16float' }],
                      depthStencilAttachment: { format: 'depth32float' }
                  })
                : null;
    }
    recordViews(context: RenderPipelineContext): void {
        this.#reflected = false;
        const camera = context.camera;
        if (!this.control.enabled || !(camera instanceof PerspectiveCamera)) return;
        if (context.useLogDepth)
            throw new Error('Water requires standard or reversed perspective depth');
        const mirror = this.#mirror;
        if (!mirror) return;
        context.prepareScene();
        if (camera.worldMatrix.elements[13] <= this.#level) return;
        const reflected = context.acquirePassParameters(this.#cameraPool);
        if (!reflected.synchronize(camera, this.#level, this.layers)) return;
        context.recordView(reflected, mirror, view => {
            const target = view.graph.importOutput();
            if (target.depthStencil === null) throw new Error('Missing mirror depth');
            const cullingResults = view.cull();
            view.recordShadows(cullingResults);
            const rendererList = view.createRendererList({
                cullingResults,
                queue: 'opaque',
                sorting: 'material-front-to-back'
            });
            view.graph.addPass(capture, {
                rendererList,
                colorAttachments: [
                    {
                        texture: target.color(0),
                        loadOp: 'clear',
                        storeOp: 'store',
                        clearValue: { r: 0.55, g: 0.82, b: 1, a: 1 }
                    }
                ],
                depthStencilAttachment: {
                    texture: target.depthStencil,
                    depthLoadOp: 'clear',
                    depthClearValue: 1,
                    depthStoreOp: 'discard'
                }
            });
        });
        this.#reflected = true;
    }
    record({ pipeline, resources }: ForwardRenderFeatureContext): void {
        const camera = pipeline.camera;
        // Temporal transparency uses a stable raster snapshot. It carries the
        // projection kind and matrices but does not inherit PerspectiveCamera.
        if (!this.control.enabled || !camera.isPerspectiveCamera) return;
        const { color, depth } = resources;
        if (color === null || depth === null)
            throw new Error('Water requires scene color and depth');
        const world = camera.worldMatrix.elements;
        if (this.#mirror && !this.#reflected && world[13] > this.#level) return;
        const pass = pipeline.acquirePassParameters(this.#pool);
        pass.block
            .set('u_worldFromClip', this.#inverse.invert(camera.viewProjectionMatrix).elements)
            .set('u_clipFromWorld', camera.viewProjectionMatrix.elements)
            .set('u_eyeLevel', [world[12], world[13], world[14], this.#level])
            .set('u_waves', [
                bounded(this.control.time, -1e8, 1e8, 'water time'),
                this.values[1] ?? 0,
                this.values[2] ?? 0,
                this.values[3] ?? 0
            ]);
        const result = pipeline.graph.createTexture('Water scene', fullHDR);
        const waterDepth = pipeline.graph.createTexture('Water depth', {
            format: pipeline.output.depthStencilFormat ?? 'depth24plus',
            extent: fullHDR.extent
        });
        pass.inputTextures[0] = color;
        pass.inputTextures[1] = depth;
        if (this.#mirror)
            pass.inputTextures[2] = this.#reflected
                ? pipeline.graph.importRenderTarget(this.#mirror).color(0)
                : color;
        pass.output(
            result,
            waterDepth,
            renderTargetFormatHasStencil(pipeline.output.depthStencilFormat ?? 'depth24plus')
        );
        pipeline.graph.addPass(pass.pass, pass);
        resources.replaceDepth(waterDepth);
        resources.replaceColor(result, 'linear');
    }
    destroy(): void {
        this.#mirror?.destroy();
    }
}

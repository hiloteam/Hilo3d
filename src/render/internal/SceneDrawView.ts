import type { ExternalTextureGraphDependency } from '../renderer/ExternalTextureBindingRegistry';
import { createLightBlockState } from '../renderer/ShadowAtlasSceneAdapter';
import { ShadowAtlasTextureBinding } from '../renderer/ShadowAtlasTextureBinding';
import type { ShaderSampledBindingResources } from '../renderer/ShaderBindGroupResourceCache';
import Camera from '../../camera/Camera';
import Fog from '../../core/Fog';
import type Mesh from '../../core/Mesh';
import { getTransformHistoryRevision } from '../../core/TransformHistory';
import LightManager from '../../light/LightManager';
import {
    clearDirectionalCascadeState,
    getDirectionalCascadeState,
    setDirectionalCascadeState
} from '../../light/DirectionalCascadeState';
import type Shader from '../../shader/Shader';
import type Material from '../../material/MaterialInstance';
import type Texture from '../../texture/Texture';
import type StorageGraphicsShader from '../compute/StorageGraphicsShader';
import {
    createRenderGraphFrameContext,
    type RenderGraphFrameContext
} from '../frame/RenderGraphFrameContext';

/** Record-time raster matrices with the original camera's temporal history identity. */
export class RecordedRasterCamera extends Camera {
    source: Camera | null = null;
    revision = 0;
    near = 0;
    far: number | null = null;

    capture(camera: Camera): void {
        this.source = camera;
        this.revision = getTransformHistoryRevision(camera);
        this.depthMode = camera.depthMode;
        this.visibility = camera.visibility;
        this.isPerspectiveCamera = camera.isPerspectiveCamera;
        this.isOrthographicCamera = camera.isOrthographicCamera;
        const near: unknown = Reflect.get(camera, 'near');
        const far: unknown = Reflect.get(camera, 'far');
        this.near = typeof near === 'number' ? near : 0;
        this.far = typeof far === 'number' ? far : null;
        this.matrix.copy(camera.worldMatrix);
        this.worldMatrix.copy(camera.worldMatrix);
        this.viewMatrix.copy(camera.viewMatrix);
        this.projectionMatrix.copy(camera.projectionMatrix);
        this.viewProjectionMatrix.copy(camera.viewProjectionMatrix);
        this.setProjectionJitter(camera.projectionJitterX, camera.projectionJitterY);
        this.updateFrustum(camera.viewProjectionMatrix);
        this.jitteredProjectionMatrix.copy(camera.jitteredProjectionMatrix);
        this.jitteredViewProjectionMatrix.copy(camera.jitteredViewProjectionMatrix);
    }
}

export type SceneSamplerSources = ReadonlyMap<string, readonly Texture<unknown>[]>;

/** Frame-scoped renderer-list inputs retained until graph prepare, independently for each view. */
export class SceneDrawView {
    readonly camera = new RecordedRasterCamera();
    readonly lights = new LightManager();
    readonly #fog = new Fog();
    #shadowBlock: ReturnType<typeof createLightBlockState> | null = null;
    shadowResources: Readonly<ShaderSampledBindingResources> | null = null;
    readonly dependencies: ExternalTextureGraphDependency[] = [];
    readonly materials = new Map<Mesh, Material>();
    readonly storageShaders = new Map<Mesh, StorageGraphicsShader>();
    readonly shaders = new Map<Mesh, Shader>();
    readonly samples = new Map<Mesh, SceneSamplerSources>();
    readonly #samplePool: {
        table: Map<string, Texture<unknown>[]>;
        arrays: Texture<unknown>[][];
    }[] = [];
    #usedSamples = 0;

    captureSamples(mesh: Mesh): {
        table: Map<string, Texture<unknown>[]>;
        arrays: Texture<unknown>[][];
    } {
        let slot = this.#samplePool[this.#usedSamples];
        if (!slot) {
            slot = { table: new Map(), arrays: [] };
            this.#samplePool.push(slot);
        }
        this.#usedSamples++;
        this.samples.set(mesh, slot.table);
        return slot;
    }
    context: RenderGraphFrameContext | null = null;

    capture(frame: RenderGraphFrameContext): void {
        this.camera.capture(frame.camera);
        const source = frame.lightManager;
        const lights = this.lights;
        Object.assign(lights.lightInfo, source.lightInfo);
        lights.ambientLights = source.ambientLights.slice();
        lights.directionalLights = source.directionalLights.slice();
        lights.pointLights = source.pointLights.slice();
        lights.spotLights = source.spotLights.slice();
        lights.areaLights = source.areaLights.slice();
        lights.ambientInfo.set(source.ambientInfo);
        // Ordinary packed light records are replaced on update. Atlas storage is reused by later views.
        lights.directionalInfo = source.directionalInfo;
        lights.pointInfo = source.pointInfo;
        lights.spotInfo = source.spotInfo;
        lights.areaInfo = source.areaInfo;
        lights.shadowEnabled = source.shadowEnabled;
        lights.shadowAtlas = source.shadowAtlas;
        lights.shadowAtlasSize = source.shadowAtlasSize;
        lights.shadowAtlasRects = source.shadowAtlasRects;
        lights.pointShadowMatrices = source.pointShadowMatrices;
        const cascades = getDirectionalCascadeState(source);
        if (cascades) setDirectionalCascadeState(lights, cascades);
        else clearDirectionalCascadeState(lights);
        if (source.shadowAtlas) {
            this.#shadowBlock ??= createLightBlockState();
            this.shadowResources = ShadowAtlasTextureBinding.captureView(
                source,
                lights,
                this.#shadowBlock
            );
        }
        if (frame.fog) {
            this.#fog.mode = frame.fog.mode;
            this.#fog.color.copy(frame.fog.color);
            this.#fog.start = frame.fog.start;
            this.#fog.end = frame.fog.end;
            this.#fog.density = frame.fog.density;
        }
        this.context = createRenderGraphFrameContext({
            ...frame,
            fog: frame.fog ? this.#fog : null,
            camera: this.camera,
            lightingCaptured: true,
            lightManager: lights
        });
    }

    release(): void {
        this.context = null;
        this.camera.source = null;
        this.shadowResources = null;
        this.dependencies.length = 0;
        this.materials.clear();
        this.storageShaders.clear();
        this.shaders.clear();
        this.samples.clear();
        for (let index = 0; index < this.#usedSamples; index++) {
            const slot = this.#samplePool[index];
            if (!slot) continue;
            slot.table.clear();
            for (const elements of slot.arrays) elements.length = 0;
        }
        this.#usedSamples = 0;
        this.lights.reset();
        clearDirectionalCascadeState(this.lights);
        this.lights.directionalInfo = null;
        this.lights.spotInfo = null;
        this.lights.pointInfo = null;
        this.lights.areaInfo = null;
    }
}

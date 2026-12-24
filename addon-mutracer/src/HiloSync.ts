import type { MuTracerAdapter } from './advanced.js';
import * as H from 'hilo3d';
import * as Mu from '@meimu/mutracer';
import { GeometryCache } from './geometry.js';
import { PoseCache } from './pose.js';
import { MaterialCache, copyRGB } from './material.js';

function setWorld(target: Mu.SceneNode, source: H.Node): void {
    const elements = source.worldMatrix.elements;
    if (target.transform instanceof Float32Array) target.transform.set(elements);
    else target.transform = Float32Array.from(elements);
}

type SceneRoot = H.Node & Partial<Pick<H.Stage, 'camera' | 'cameras'>>;

type Light = Mu.AmbientLight | Mu.DirectionalLight | Mu.SphereLight | Mu.SpotLight | Mu.RectLight;
function createLight(source: H.Light): Light {
    if (source instanceof H.AmbientLight) return new Mu.AmbientLight();
    if (source instanceof H.DirectionalLight) return new Mu.DirectionalLight();
    if (source instanceof H.PointLight) return new Mu.SphereLight({ radius: 0 });
    if (source instanceof H.SpotLight) return new Mu.SpotLight({ radius: 0 });
    if (source instanceof H.AreaLight) return new Mu.RectLight();
    throw new Error(`Unsupported MuTracer light ${source.className}`);
}

function syncLight(light: Light, source: H.Light): void {
    copyRGB(light.color, source.color);
    light.intensity = source.amount;
    if (light instanceof Mu.AmbientLight) return;
    setWorld(light, source);
    if (light instanceof Mu.RectLight && source instanceof H.AreaLight) {
        light.size[0] = source.width;
        light.size[1] = source.height;
    }
    if (light instanceof Mu.SpotLight && source instanceof H.SpotLight) {
        light.innerAngle = source.cutoff;
        light.outerAngle = source.outerCutoff;
    }
    if (source instanceof H.SpotLight || source instanceof H.DirectionalLight) {
        const d = source.getWorldDirection();
        const t = source.worldMatrix.elements;
        light.lookAt([t[12] + d.x, t[13] + d.y, t[14] + d.z]);
    }
}

/** Snapshot the full visible layer set, including off-camera reflectors and shadow casters. */
export class HiloSync extends Mu.Sync {
    readonly #geometry = new GeometryCache();
    readonly #poses = new PoseCache();
    readonly #materials = new MaterialCache();
    readonly #meshes = new WeakMap<H.Mesh, Mu.Mesh>();
    readonly #lights = new WeakMap<H.Light, Light>();
    readonly #view = new Mu.Camera({ projection: 'perspective' });
    readonly #scene: Mu.Scene = { meshes: [], lights: [] };
    readonly #stage: SceneRoot;
    readonly #camera: H.Camera | undefined;
    adapter: MuTracerAdapter | undefined;
    environment?: Mu.EnvironmentLight;
    #visibility = 0;
    #meshCount = 0;
    #lightCount = 0;

    constructor(
        engine: Mu.Engine,
        stage: SceneRoot,
        background?: H.Color,
        camera?: H.Camera,
        adapter?: MuTracerAdapter
    ) {
        super(engine);
        this.#stage = stage;
        this.#camera = camera;
        this.adapter = adapter;
        if (background)
            this.#scene.background = [background.r, background.g, background.b, background.a];
        engine.scene = this.#scene;
        engine.camera = this.#view;
    }

    override update(): void {
        const camera = this.#camera ?? this.#stage.camera;
        if (!this.#camera && this.#stage.cameras?.length !== 1)
            throw new Error('MuTracer requires one active camera');
        if (camera instanceof H.PerspectiveCamera) {
            this.#view.projection = 'perspective';
            this.#view.fov = camera.fov;
            this.#view.aspect = camera.aspect;
        } else if (camera instanceof H.OrthographicCamera) {
            this.#view.projection = 'orthographic';
            this.#view.left = camera.left;
            this.#view.right = camera.right;
            this.#view.top = camera.top;
            this.#view.bottom = camera.bottom;
        } else throw new Error('MuTracer requires a perspective or orthographic camera');
        this.#view.near = camera.near;
        this.#view.far = camera.far ?? Infinity;
        setWorld(this.#view, camera);
        this.#visibility = camera.visibility;
        this.#meshCount = this.#lightCount = 0;
        this.#stage.traverse(this.#collect);
        this.#scene.meshes.length = this.#meshCount;
        if (this.environment) this.#scene.lights[this.#lightCount++] = this.environment;
        this.#scene.lights.length = this.#lightCount;
        this.adapter?.afterSync?.(this.#scene, this.#view);
    }

    get meshCount(): number {
        return this.#scene.meshes.length;
    }

    readonly #collect = (node: H.Node): 0 | 1 => {
        if (!node.visible) return H.Node.TRAVERSE_STOP_CHILDREN;
        if ((node.layer & this.#visibility) === 0) return H.Node.TRAVERSE_STOP_NONE;
        if (node instanceof H.Mesh && node.geometry && node.material) {
            const custom = this.adapter?.mesh?.(node);
            if (custom === null) return H.Node.TRAVERSE_STOP_NONE;
            if (custom) {
                setWorld(custom, node);
                this.#scene.meshes[this.#meshCount++] = custom;
                return H.Node.TRAVERSE_STOP_NONE;
            }
            const substitute = this.adapter?.material?.(node);
            if (substitute === null) return H.Node.TRAVERSE_STOP_NONE;
            if (node.instanceCount !== 1)
                throw new Error(
                    `MuTracer requires a mesh adapter for direct instance streams at ${node.name || node.id}`
                );
            const pbr =
                !substitute && node.material instanceof H.PBRMaterial ? node.material : undefined;
            const tangentSet =
                pbr?.getTextureSlot('normal')?.uvSet ??
                pbr?.getTextureSlot('anisotropy')?.uvSet ??
                pbr?.getTextureSlot('clearcoatNormal')?.uvSet;
            const base = this.#geometry.get(node.geometry, tangentSet);
            const geometry = this.#poses.get(node, base);
            const material = substitute ?? (pbr && this.#materials.get(pbr, geometry));
            if (!material)
                throw new Error(
                    `MuTracer needs a PBR material or adapter at ${node.name || node.id}`
                );
            let mesh = this.#meshes.get(node);
            if (!mesh) {
                mesh = new Mu.Mesh(geometry, material);
                this.#meshes.set(node, mesh);
            }
            mesh.geometry = geometry;
            mesh.materials[0] = material;
            setWorld(mesh, node);
            this.#scene.meshes[this.#meshCount++] = mesh;
        } else if (node instanceof H.Light && node.enabled) {
            const custom = this.adapter?.light?.(node);
            if (custom === null) return H.Node.TRAVERSE_STOP_NONE;
            if (custom) {
                this.#scene.lights[this.#lightCount++] = custom;
                return H.Node.TRAVERSE_STOP_NONE;
            }
            let light = this.#lights.get(node);
            if (!light) {
                light = createLight(node);
                this.#lights.set(node, light);
            }
            syncLight(light, node);
            this.#scene.lights[this.#lightCount++] = light;
        }
        return H.Node.TRAVERSE_STOP_NONE;
    };
}

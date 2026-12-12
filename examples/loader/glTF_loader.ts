import * as Hilo3d from '../../src/Hilo3d';
import { createExampleContext, loadEnvironmentMaps, parseQuery } from '../shared/init';
import { environmentMaterialDefaults } from '../shared/environment';

const context = await createExampleContext({
    stage: { antialias: true, clearColor: new Hilo3d.Color(0.045, 0.093, 0.155) }
});
const { camera, stage, ambientLight, lifecycle } = context;
const isDisposed = (): boolean => lifecycle.disposed;
if (parseQuery()['axes'] === '1') new Hilo3d.AxisHelper({ size: 1 }).addTo(stage);

interface ModelInfo extends Hilo3d.GLTFLoadRequest {
    name: string;
    src: string;
    scale: number;
    ambient?: number;
    camera?: number;
}

const models: Readonly<Record<string, ModelInfo>> = {
    BoomBox: {
        name: 'BoomBox',
        scale: 1,
        src: '../models/BoomBox/BoomBox.gltf',
        ambient: 0.8
    },
    Tmall: {
        name: 'Tmall',
        scale: 0.002,
        src: '../models/Tmall/Tmall.gltf',
        ambient: 0.8
    },
    VC: {
        name: 'VC',
        scale: 0.01,
        src: '../models/VC/VC.gltf',
        camera: 6,
        ambient: 0.8
    },
    DamagedHelmet: {
        name: 'DamagedHelmet',
        src: '../models/DamagedHelmet/DamagedHelmet.glb',
        scale: 0.5,
        ambient: 0.8
    },
    MultiUVTest: {
        name: 'MultiUVTest',
        scale: 0.5,
        src: '../models/MultiUVTest/MultiUVTest.gltf',
        ambient: 0.8
    },
    Suzanne: {
        name: 'Suzanne',
        scale: 0.5,
        src: '../models/Suzanne/Suzanne.gltf',
        ambient: 0.8
    },
    PunctualLights: {
        name: 'PunctualLights',
        scale: 1,
        src: '../models/light.gltf',
        ambient: 0.14
    },
    AlphaBlendModeTest: {
        name: 'AlphaBlendModeTest',
        scale: 0.3,
        src: '../models/AlphaBlendModeTest/AlphaBlendModeTest.gltf',
        ambient: 0.8
    }
};

function requireSelect(id: string): HTMLSelectElement {
    const select = document.querySelector<HTMLSelectElement>(`#${id}`);
    if (!select) throw new Error(`glTF loader example requires #${id}.`);
    return select;
}

function positiveQueryNumber(value: string | undefined, fallback: number, name: string): number {
    if (value === undefined) return fallback;
    const number = Number(value);
    if (!Number.isFinite(number) || number <= 0) {
        throw new RangeError(`${name} must be a positive number; received ${value}.`);
    }
    return number;
}

const progress = document.querySelector<HTMLOutputElement>('#progress');
if (!progress) throw new Error('Missing glTF progress output.');
const modelSelect = requireSelect('modelSelect');
const cameraSelect = requireSelect('cameraSelect');
const query = parseQuery();
let currentModel: Hilo3d.GLTFModel | null = null;

function addEnvironmentSkybox(environment: Awaited<ReturnType<typeof loadEnvironmentMaps>>): void {
    const skybox = new Hilo3d.Mesh({
        geometry: new Hilo3d.BoxGeometry(),
        material: new Hilo3d.BasicMaterial({
            lightType: 'NONE',
            cullMode: 'front',
            diffuse: environment.skyboxMap
        })
    }).addTo(stage);
    skybox.setScale(20);
}

function populateCameras(model: Hilo3d.GLTFModel, preferredCamera?: number): void {
    cameraSelect.replaceChildren(new Option('default', '-1'));
    model.cameras.forEach((modelCamera, index) => {
        cameraSelect.append(new Option(modelCamera.name, String(index)));
    });
    if (preferredCamera !== undefined) {
        const modelCamera = model.cameras[preferredCamera];
        if (!modelCamera) throw new RangeError(`Unknown model camera ${String(preferredCamera)}.`);
        stage.camera = modelCamera;
        cameraSelect.value = String(preferredCamera);
    }
}

function addDebugBounds(model: Hilo3d.GLTFModel): void {
    model.meshes.forEach(mesh => {
        const geometry = mesh.geometry;
        if (!geometry) return;
        const sphere = geometry.getLocalSphereBounds();
        new Hilo3d.Mesh({
            material: new Hilo3d.BasicMaterial({
                lightType: 'NONE',
                diffuse: new Hilo3d.Color(1, 0, 0),
                state: { wireframe: true }
            }),
            geometry: new Hilo3d.SphereGeometry({ radius: sphere.radius })
        })
            .setPosition(sphere.center.x, sphere.center.y, sphere.center.z)
            .addTo(mesh);
    });
}

async function showModel(modelInfo: ModelInfo): Promise<void> {
    const loader = new Hilo3d.GLTFLoader();
    const environment = await loadEnvironmentMaps();
    context.onDispose(() => {
        environment.brdfLUT.destroy();
        environment.diffuseEnvMap.destroy();
        environment.specularEnvMap.destroy();
        environment.skyboxMap.destroy();
    });
    if (isDisposed()) return;
    // Each external buffer may report its own byte total. Only model.ready
    // confirms that all the dependencies have finished decoding.
    loader.on('progress', event => {
        const data = event.detail;
        if (
            isDisposed() ||
            currentModel ||
            !progress ||
            !data ||
            typeof data !== 'object' ||
            !('loaded' in data) ||
            typeof data.loaded !== 'number'
        )
            return;
        progress.value =
            'total' in data && typeof data.total === 'number' && data.total > 0
                ? `${String(Math.round((100 * data.loaded) / data.total))}%`
                : `${String(Math.ceil(data.loaded / 1024))} KB`;
    });
    context.onDispose(() => {
        loader.off();
    });
    const model = await loader.load({
        ...modelInfo,
        pbrMaterialDefaults: environmentMaterialDefaults(environment)
    });
    context.onDispose(() => {
        model.anim?.destroy();
        model.node.destroy(stage.renderer);
        for (const texture of model.textures) texture.destroy();
    });
    if (isDisposed()) return;
    await model.ready;
    if (isDisposed()) return;
    currentModel = model;
    stage.addChild(model.node);
    model.node.setScale(modelInfo.scale);
    if (modelInfo.name === 'PunctualLights') {
        // This glTF contains KHR_lights_punctual nodes only. A matte
        // ground plane and porcelain spheres make the imported light cones visible.
        context.directionLight.amount = 0;
        const porcelain = new Hilo3d.PBRMaterial({ metallic: 0.12, roughness: 0.42 });
        new Hilo3d.Mesh({ geometry: new Hilo3d.BoxGeometry(), y: -0.52, material: porcelain })
            .setScale(5, 0.1, 5)
            .addTo(stage);
        const sphere = new Hilo3d.SphereGeometry();
        for (let i = -2; i <= 2; i++) {
            new Hilo3d.Mesh({
                geometry: sphere,
                x: i * 0.5,
                y: -0.23,
                z: 0.12 * Math.sin(i),
                material: porcelain
            })
                .setScale(0.24)
                .addTo(stage);
        }
    } else if (modelInfo.name === 'Tmall') {
        new Hilo3d.PointLight({
            x: 0.7,
            y: 1.4,
            z: 1.1,
            range: 5,
            amount: 12,
            color: new Hilo3d.Color(0.8, 0.95, 1)
        }).addTo(stage);
    }
    if (progress) progress.value = 'Ready';
    if (query['skybox'] === '1') addEnvironmentSkybox(environment);
    populateCameras(model, modelInfo.camera);
    if (query['showSphere'] !== undefined) addDebugBounds(model);
}

function reportAsyncError(error: unknown): void {
    if (isDisposed()) return;
    if (progress) progress.value = 'Load failed';
    queueMicrotask(() => {
        throw error;
    });
}

function selectedModelInfo(): ModelInfo {
    const selectedName = query['model'] ?? 'Tmall';
    const configured = models[selectedName];
    const source = query['url'];
    if (!configured && !source) throw new RangeError(`Unknown model: ${selectedName}.`);
    const base: ModelInfo = configured ?? {
        name: 'url',
        scale: 1,
        src: source ?? '',
        ambient: 0.5
    };
    return {
        ...base,
        ...(source ? { name: 'url', src: source } : {}),
        scale: positiveQueryNumber(query['scale'], base.scale, 'scale'),
        ambient: positiveQueryNumber(query['ambient'], base.ambient ?? 0.5, 'ambient')
    };
}

function initialize(): void {
    const modelInfo = selectedModelInfo();
    Object.keys(models).forEach(name => {
        modelSelect.append(new Option(name, name));
    });
    if (modelInfo.name === 'url') modelSelect.append(new Option('url', 'url'));
    modelSelect.value = modelInfo.name;
    ambientLight.amount = modelInfo.ambient ?? 0.5;

    modelSelect.addEventListener('change', () => {
        const next = new URL(location.href);
        next.searchParams.set('model', modelSelect.value);
        next.searchParams.delete('url');
        location.assign(next);
    });
    cameraSelect.addEventListener('change', () => {
        const cameraIndex = Number(cameraSelect.value);
        stage.camera = currentModel?.cameras[cameraIndex] ?? camera;
    });
    showModel(modelInfo).catch(reportAsyncError);
}

initialize();

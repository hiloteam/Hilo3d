import {
    createMuTracerStageSystem,
    MUTRACER_STAGE_SERVICE,
    type MuTracerPreview
} from '@hilo/addon-mutracer';
import { AreaLight, Color, DirectionalLight, GLTFLoader, Node, Vector3 } from '../src/Hilo3d';
import { createExampleContext, loadEnvironmentMaps, resolveExampleBackend } from './shared/init';
import { environmentMaterialDefaults } from './shared/environment';

const helmet = {
    name: 'Damaged Helmet',
    source: 'models/KhronosPBR/DamagedHelmet.glb',
    format: 'GLB',
    credit: 'theblueturtle_ · ctxwing',
    link: 'DamagedHelmet',
    angle: -24
};
const boomBox = {
    name: 'Boom Box',
    source: 'models/BoomBox/BoomBox.gltf',
    format: 'glTF',
    credit: 'Microsoft · CC0',
    link: 'BoomBox',
    angle: 158
};

const dragon = {
    name: 'Glass Dragon',
    source: 'models/KhronosPBR/DragonAttenuation.glb',
    format: 'GLB',
    credit: 'Stanford University · Adobe',
    link: 'DragonAttenuation',
    angle: -12
};
const assets = [helmet, boomBox, dragon];
const caustics = { lightTracing: true, photonMapping: { initialRadius: 0.035 } };

function get<T extends HTMLElement>(id: string, type: new () => T): T {
    const element = document.getElementById(id);
    if (!(element instanceof type)) throw new Error(`Missing ${id}`);
    return element;
}
const query = new URLSearchParams(location.search);
const test = query.get('test') === '1' && query.get('quality') !== 'production';
const trace = get('trace', HTMLCanvasElement);
const notice = get('notice', HTMLElement);
const phase = get('phase', HTMLElement);
const sampleText = get('samples', HTMLElement);
const bar = get('bar', HTMLProgressElement);
const save = get('save', HTMLButtonElement);
const next = get('next', HTMLButtonElement);
const auto = get('auto', HTMLButtonElement);
const raster = get('raster', HTMLButtonElement);
const credit = get('credit', HTMLAnchorElement);
const settings = get('settings', HTMLButtonElement);
const channel = get('channel', HTMLSelectElement);
const curve = get('curve', HTMLSelectElement);
const exposure = get('exposure', HTMLInputElement);
const bloom = get('bloom', HTMLInputElement);
const focusLight = get('caustics', HTMLInputElement);
const channels = ['final', 'albedo', 'normal', 'roughness', 'centerDepth'] as const;
const curves = ['agx', 'aces', 'cineon', 'reinhard', 'linear'] as const;

async function start(): Promise<void> {
    if (resolveExampleBackend() !== 'webgpu') throw new Error('MuTracer requires WebGPU');
    const { stage, ticker, orbitControls, ambientLight, directionLight, onDispose, stats } =
        await createExampleContext({
            backend: 'webgpu',
            camera: { fov: 34, near: 0.05, far: 100, z: 5 },
            stage: {
                canvas: get('live', HTMLCanvasElement),
                clearColor: new Color(0, 0, 0, 0),
                alpha: true,
                pixelRatio: Math.min(devicePixelRatio, 1.5)
            },
            controls: { minDistance: 2, maxDistance: 14, enablePan: true },
            autoStart: false
        });
    stats.container.hidden = true;
    const events = new AbortController();
    const { signal } = events;
    const disposed = (): boolean => signal.aborted;
    onDispose(() => {
        events.abort();
    });
    const backend = stage.renderer.backend;
    get('backend', HTMLElement).textContent = backend;
    const denoiser = test ? 'none' : 'oidn';
    let active = helmet;
    let preview: MuTracerPreview | undefined;
    let automatic = true;
    let depthFocus = 0;
    let exporting = false;
    let model: Node | undefined;
    const cache = new Map<string, Node>();
    const loader = new GLTFLoader();
    const environment = await loadEnvironmentMaps();
    if (disposed()) return;
    ambientLight.amount = 0.24;
    ambientLight.color.set(0.68, 0.79, 1, 1);
    directionLight.amount = 2.2;
    directionLight.direction.set(0.62, -1, -0.8);
    new DirectionalLight({
        amount: 3.8,
        color: new Color(0.45, 0.78, 1),
        direction: new Vector3(-0.6, -0.5, 0.85)
    }).addTo(stage);
    new AreaLight({
        x: -4.1,
        y: 2.3,
        z: 0.6,
        rotationY: -80,
        rotationX: -25,
        width: 1.1,
        height: 3.5,
        amount: 4.8,
        color: new Color(1, 0.86, 0.66)
    }).addTo(stage);
    new AreaLight({
        x: 3,
        y: 0.5,
        z: 1.4,
        rotationY: 65,
        width: 1.2,
        height: 4.5,
        amount: 4,
        color: new Color(0.51, 0.85, 1)
    }).addTo(stage);

    const framing = (): number => Math.min(1, (innerWidth / innerHeight) * 1.27);
    let framingScale = framing();
    window.addEventListener(
        'resize',
        () => {
            const nextScale = framing();
            orbitControls.dolly(nextScale / framingScale);
            framingScale = nextScale;
        },
        { signal }
    );
    function reset(): void {
        framingScale = framing();
        const distance = (active === dragon ? 4.25 : active === helmet ? 5.1 : 5.55) / framingScale;
        orbitControls.setView(
            new Vector3(0, 0.15 * distance, distance),
            new Vector3(0, innerWidth <= 730 ? 0.14 : 0, 0)
        );
    }
    function report(error: unknown): void {
        if (disposed()) return;
        notice.textContent = error instanceof Error ? error.message : String(error);
        console.error(error);
    }
    async function select(asset: typeof helmet): Promise<void> {
        next.disabled = true;
        notice.textContent = `Loading ${asset.name}…`;
        try {
            let root = cache.get(asset.source);
            if (!root) {
                const gltf = await loader.load({
                    src: new URL(asset.source, document.baseURI).href,
                    pbrMaterialDefaults: {
                        ...environmentMaterialDefaults(environment),
                        diffuseEnvIntensity: 0.62,
                        specularEnvIntensity: 0.8
                    }
                });
                await gltf.ready;
                if (disposed()) return;
                if (gltf.resourceErrors.length)
                    throw new AggregateError(gltf.resourceErrors, 'Model textures failed');
                // Retain the cloth as a caustic receiver, but frame the dragon itself.
                const subject = asset === dragon ? gltf.node.getChildByName('Dragon') : gltf.node;
                const bounds = subject?.getBounds();
                if (!bounds) throw new Error('Empty glTF scene');
                const scale = 2 / Math.max(bounds.width, bounds.height, bounds.depth);
                root = new Node({ rotationY: asset.angle });
                const centered = new Node().addTo(root);
                centered.setScale(scale);
                centered.setPosition(-bounds.x * scale, -bounds.y * scale, -bounds.z * scale);
                centered.addChild(gltf.node);
                cache.set(asset.source, root);
            }
            if (model) stage.removeChild(model);
            model = root;
            stage.addChild(root);
            active = asset;
            reset();
            get('name', HTMLElement).textContent = asset.name;
            get('number', HTMLElement).textContent =
                `0${String(assets.indexOf(asset) + 1)} / 0${String(assets.length)}`;
            focusLight.checked = asset === dragon;
            applyCaustics();
            get('format', HTMLElement).textContent = asset.format;
            credit.textContent = asset.credit;
            credit.href = `https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/${asset.link}`;
            notice.textContent = '';
        } finally {
            next.disabled = false;
        }
    }

    function choose(value: boolean): void {
        automatic = value;
        auto.setAttribute('aria-pressed', String(value));
        raster.setAttribute('aria-pressed', String(!value));
        if (preview && !preview.error) preview.enabled = value;
        update();
    }
    function applyCaustics(): void {
        get('filter', HTMLElement).textContent = focusLight.checked
            ? 'Caustics · 10 bounces'
            : denoiser === 'none'
              ? '10 bounces'
              : denoiser;
        if (preview && !preview.error)
            preview.setCaustics(focusLight.checked ? caustics : undefined);
        // Scene changes hide the overlay immediately, before the next animation tick.
        update();
    }
    function display(): void {
        if (!preview || preview.error) return;
        choose(true);
        const ev = exposure.valueAsNumber;
        get('ev', HTMLOutputElement).value = `${ev.toFixed(1)} EV`;
        get('glow', HTMLOutputElement).value = `${String(Math.round(bloom.valueAsNumber * 100))}%`;
        preview.setDisplay({
            channel: channels.find(name => name === channel.value) ?? 'final',
            toneMapping: curves.find(name => name === curve.value) ?? 'agx',
            toneMappingExposure: 2 ** ev,
            bloomIntensity: bloom.valueAsNumber
        });
    }
    for (const control of [channel, curve, exposure, bloom])
        control.addEventListener('input', display, { signal });
    focusLight.addEventListener(
        'change',
        () => {
            choose(true);
            applyCaustics();
        },
        { signal }
    );
    function update(): void {
        if (preview?.enabled && !preview.error && channel.value === 'centerDepth') {
            // The models are normalized to two world units. Keep depth contrast when dollying.
            const distance = orbitControls.camera.position.distance(orbitControls.target);
            if (Math.abs(depthFocus - distance) > 0.0001) {
                preview.setDisplay({
                    aovDepthRange: [Math.max(0, distance - 1.25), distance + 1.25]
                });
                depthFocus = distance;
            }
        }
        const state = preview?.status ?? 'realtime';
        const samples = preview?.samples ?? 0;
        const label = {
            realtime: 'Real-time',
            preparing: 'Preparing',
            tracing: 'Path tracing',
            denoising: 'Denoising',
            finished: 'Converged',
            error: 'Trace failed',
            disposed: 'Stopped'
        }[state];
        if (phase.textContent !== label) phase.textContent = label;
        if (phase.dataset['state'] !== state) phase.dataset['state'] = state;
        if (bar.value !== samples || !sampleText.dataset['ready']) {
            bar.value = samples;
            sampleText.dataset['ready'] = '1';
            sampleText.textContent = `${String(samples)} / ${String(bar.max)} spp`;
        }
        save.disabled = exporting || !samples || state === 'preparing' || state === 'denoising';
    }
    async function download(): Promise<void> {
        if (!preview || exporting) return;
        exporting = true;
        try {
            const blob = await preview.exportPNG();
            if (disposed()) return;
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = `${active.link}-MuTracer.png`;
            link.click();
            setTimeout(() => {
                URL.revokeObjectURL(link.href);
            }, 1000);
        } finally {
            exporting = false;
        }
    }
    get('reset', HTMLButtonElement).addEventListener('click', reset, { signal });
    auto.addEventListener(
        'click',
        () => {
            choose(true);
        },
        { signal }
    );
    raster.addEventListener(
        'click',
        () => {
            choose(false);
        },
        { signal }
    );
    next.addEventListener(
        'click',
        () => {
            void select(assets[assets.indexOf(active) + 1] ?? helmet).catch(report);
        },
        { signal }
    );
    save.addEventListener(
        'click',
        () => {
            void download().catch(report);
        },
        { signal }
    );
    await select(query.get('model') === 'dragon' ? dragon : helmet);
    if (disposed()) return;
    ticker.addTick({ tick: update });
    ticker.start();
    try {
        await stage.installSystem(
            createMuTracerStageSystem({
                canvas: trace,
                background: new Color(0, 0, 0, 0),
                maxSamples: test ? 4 : 64,
                bounces: 10,
                aovs: ['centerDepth', 'roughness'],
                ...(active === dragon ? { caustics } : {}),
                resolutionScale: test ? 0.25 : Math.min(1, 1440 / stage.canvas.width),
                idleDelayMs: 350,
                denoiser,
                onError: report
            })
        );
        if (disposed()) return;
        preview = stage.systems.get(MUTRACER_STAGE_SERVICE);
        settings.disabled = false;
        bar.max = preview.maxSamples;
        sampleText.removeAttribute('data-ready');
        choose(automatic);
    } catch (error) {
        report(error);
    }
}

void start().catch((error: unknown) => {
    if (error instanceof DOMException && error.name === 'AbortError') return;
    notice.textContent = error instanceof Error ? error.message : String(error);
    console.error(error);
});

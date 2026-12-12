import { GaussianSplat, loadGaussianSplat } from '@hilo/addon-gaussian-splatting';
import {
    Color,
    ForwardRenderPipelineFactory,
    OrbitControls,
    PerspectiveCamera,
    Vector3
} from '../src/Hilo3d';
import { createPelagia, type Pelagia, type Water } from './scenes/pelagia';
import { PelagiaWater, pelagiaBloom } from './scenes/pelagiaWater';
import { createTestFrameControl, type TestFrameControl } from './shared/test-frame-control';
import {
    createExampleStage,
    ExampleInitializationCancelledError
} from './shared/createExampleStage';

function element<T extends HTMLElement = HTMLElement>(id: string, type?: new () => T): T {
    const value = document.getElementById(id);
    if (!value || (type && !(value instanceof type))) throw new Error(`Missing #${id}`);
    return value as T;
}

const query = new URLSearchParams(location.search);
const notice = element('notice');
const glow = element('glow', HTMLInputElement);
let sculpture: Pelagia | undefined;
let points = false;
const camera = new PerspectiveCamera({
    fov: 36,
    near: 0.005,
    far: 100,
    aspect: innerWidth / innerHeight,
    z: 5.05
});
const runtime = await createExampleStage({
    backend: 'webgpu',
    renderPipeline: new ForwardRenderPipelineFactory({
        sceneColorFormat: 'rgba16float',
        features: [pelagiaBloom(() => sculpture !== undefined && glow.checked && !points)]
    }),
    failIfMajorPerformanceCaveat: query.get('native') === '1',
    container: element('container'),
    camera,
    width: innerWidth,
    height: innerHeight,
    pixelRatio: Math.min(devicePixelRatio, 2),
    clearColor: new Color(0.003, 0.0075, 0.012, 1),
    antialias: false,
    alpha: false
}).catch((error: unknown) => {
    if (error instanceof ExampleInitializationCancelledError) return null;
    notice.textContent = 'A WebGPU-capable browser and adapter are required.';
    throw error;
});

if (runtime) {
    const { stage, ticker, lifecycle } = runtime;
    const controls = new OrbitControls(stage, { camera, minDistance: 0.08, maxDistance: 30 });
    const axis = element('axis', HTMLSelectElement);
    const sh = element('sh', HTMLInputElement);
    const size = element('size', HTMLInputElement);
    const file = element('file', HTMLInputElement);
    const motion = element('motion');
    const panel = element('settings');
    const adjust = element('adjust');
    const events = new AbortController();
    const options = { signal: events.signal };
    const water = new PelagiaWater();
    water.mesh.visible = false;
    stage.addChild(water.mesh);
    const palettes = new Map<Water, HTMLElement>();
    let palette: Water = 'aurora';
    let cloud: GaussianSplat | undefined;
    let loading: AbortController | undefined;
    let pending = 0;
    let seconds = 0;
    let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    let fitted = true;
    let running = false;
    let sample = false;
    let capture: TestFrameControl | undefined;
    const host = window as Window & {
        __HILO3D_TEST_CAPTURE__?: Pick<TestFrameControl, 'waitForFrames' | 'pause' | 'resume'>;
    };

    let upAxis = 0;
    let scale = 1;
    function updatePose(): void {
        if (sculpture) {
            sculpture.root.rotationX = upAxis;
            sculpture.update(seconds, camera.aspect, scale, points);
            water.update(seconds, camera.aspect, palette, points);
        }
        if (cloud) {
            cloud.rotationX = upAxis;
            cloud.splatScale = scale * (points ? 0.25 : 1);
            cloud.shDegree = sh.checked ? cloud.data.shDegree : 0;
        }
    }
    stage.onUpdate = dt => {
        if (running) seconds += capture ? 1 / 30 : Math.min(50, dt) / 1000;
        updatePose();
    };
    function cancelDraw(): void {
        if (pending) cancelAnimationFrame(pending);
        pending = 0;
    }
    function redraw(): void {
        if (!lifecycle.active || running || pending || (!cloud && !sculpture)) return;
        pending = requestAnimationFrame(() => {
            pending = 0;
            if (lifecycle.active && !running) stage.tick(0);
        });
    }
    function stopMotion(): void {
        running = false;
        ticker.stop();
        capture?.dispose();
        capture = undefined;
        delete host.__HILO3D_TEST_CAPTURE__;
    }
    function syncMotion(): void {
        const label = playing ? 'Pause motion' : 'Play motion';
        motion.title = label;
        motion.setAttribute('aria-label', label);
        motion.setAttribute('aria-pressed', String(playing));
        if (!playing || !sculpture || !lifecycle.active || document.hidden) {
            stopMotion();
            redraw();
            return;
        }
        if (running) return;
        cancelDraw();
        running = true;
        if (query.get('test') === '1') {
            capture = createTestFrameControl(ticker, () => stage.renderer.waitForIdle());
            host.__HILO3D_TEST_CAPTURE__ = capture;
        }
        ticker.start();
    }
    function reset(): void {
        if (sculpture) {
            const aspect = camera.aspect;
            const target = new Vector3(0, aspect < 1.12 ? 0.34 : 0, 0);
            const distance = 5.05 / Math.min(1, aspect * 1.28);
            controls.setView(new Vector3(0, target.y, distance), target);
        } else {
            const distance = 3.22 / Math.min(1, camera.aspect * 0.81);
            const position = sample ? new Vector3(-0.91, 0.12, 0.4) : new Vector3(0, 0, 1);
            const target = new Vector3(0, sample ? -0.11 : 0, 0);
            position.scale(distance).add(target);
            controls.setView(position, target);
        }
        fitted = true;
    }
    function setPanel(open: boolean): void {
        panel.hidden = !open;
        adjust.setAttribute('aria-expanded', String(open));
    }
    function setMode(showPoints: boolean): void {
        points = showPoints;
        element('form').setAttribute('aria-pressed', String(!showPoints));
        element('points').setAttribute('aria-pressed', String(showPoints));
        glow.disabled = points;
        redraw();
    }
    function configure(): void {
        axis.value = sample ? '-90' : '0';
        upAxis = Number(axis.value);
        size.value = '100';
        scale = 1;
        element('value').textContent = '100%';
        sh.disabled = !cloud?.data.shDegree;
        sh.checked = !sh.disabled;
        element('shRow').hidden = !!sculpture;
        element('glowRow').hidden = !sculpture;
        document.body.dataset['scene'] = sculpture ? 'pelagia' : 'capture';
        element('nextName').textContent = sculpture ? 'Seashell' : 'Pelagia';
        setPanel(false);
        setMode(false);
        reset();
    }
    function showPelagia(nextPalette: Water): void {
        loading?.abort();
        const replace = !!sculpture;
        const next = createPelagia(nextPalette);
        stopMotion();
        cloud?.destroy(stage.renderer);
        cloud = undefined;
        sculpture?.root.destroy(stage.renderer);
        sculpture = next;
        stage.addChild(next.root);
        sample = false;
        water.mesh.visible = true;
        palette = nextPalette;
        for (const [value, button] of palettes)
            button.setAttribute('aria-pressed', String(value === palette));
        document.body.dataset['palette'] = palette;
        element('paletteName').textContent = palettes.get(palette)?.title ?? '';
        if (!replace) {
            seconds = 0;
            configure();
        }
        element('title').textContent = 'Pelagia';
        element('info').textContent = `${next.count.toLocaleString('en-US')} splats`;
        notice.textContent = '';
        syncMotion();
    }

    async function openCapture(source: File | string): Promise<void> {
        loading?.abort();
        const request = new AbortController();
        loading = request;
        notice.textContent = 'Loading capture…';
        try {
            if (typeof source !== 'string' && !/\.(ply|splat|spz)$/iu.test(source.name)) {
                throw new Error('Choose a PLY, SPLAT or SPZ file.');
            }
            const data = await loadGaussianSplat(source, { signal: request.signal });
            if (request.signal.aborted) return;
            const next = new GaussianSplat(data, { cacheView: false });
            const { min, max } = data;
            const x = (max[0] + min[0]) / 2,
                y = (max[1] + min[1]) / 2,
                z = (max[2] + min[2]) / 2;
            next.setPivot(x, y, z);
            next.setPosition(-x, -y, -z);
            const span = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
            next.setScale(span > 0 ? 2 / span : 1);
            next.prepare(stage.renderer);
            const previous = cloud;
            const exhibit = sculpture;
            const oldSample = sample;
            stopMotion();
            if (previous) previous.visible = false;
            if (exhibit) exhibit.root.visible = false;
            sculpture = undefined;
            water.mesh.visible = false;
            cloud = next;
            stage.addChild(next);
            sample = typeof source === 'string';
            configure();
            cancelDraw();
            try {
                if (lifecycle.active) stage.tick(0);
            } catch (error) {
                next.destroy(stage.renderer);
                cloud = previous;
                sculpture = exhibit;
                sample = oldSample;
                if (previous) previous.visible = true;
                if (exhibit) exhibit.root.visible = true;
                water.mesh.visible = !!exhibit;
                configure();
                syncMotion();
                throw error;
            }
            previous?.destroy(stage.renderer);
            exhibit?.root.destroy(stage.renderer);
            element('title').textContent = typeof source === 'string' ? 'Seashell' : source.name;
            element('info').textContent =
                `${data.count.toLocaleString('en-US')} splats · SH ${String(data.shDegree)} · ${data.format.toUpperCase()}`;
            await stage.renderer.waitForIdle();
            if (loading === request && !lifecycle.disposed) notice.textContent = '';
        } catch (error) {
            if (request.signal.aborted) return;
            notice.textContent = error instanceof Error ? error.message : 'Unable to load capture.';
            if (typeof source === 'string') throw error;
        }
    }
    function resize(): void {
        camera.aspect = innerWidth / innerHeight;
        stage.resize(innerWidth, innerHeight, Math.min(devicePixelRatio, 2));
        if (fitted) reset();
        redraw();
    }

    controls.onChange = () => {
        fitted = false;
        redraw();
    };
    stage.renderer.on('webgpuDeviceRestored', redraw);
    window.addEventListener('resize', resize, options);
    window.addEventListener(
        'pageshow',
        () => {
            capture?.setSuspended(false);
            syncMotion();
        },
        options
    );
    window.addEventListener(
        'pagehide',
        () => {
            capture?.setSuspended(true);
            cancelDraw();
        },
        options
    );
    document.addEventListener('visibilitychange', syncMotion, options);
    for (const name of ['aurora', 'coral', 'lagoon'] as const) {
        const button = document.querySelector<HTMLButtonElement>(`[data-water="${name}"]`);
        if (!button) throw new Error('Missing palette control');
        palettes.set(name, button);
        button.addEventListener(
            'click',
            () => {
                if (name !== palette) showPelagia(name);
            },
            options
        );
    }
    element('open').addEventListener(
        'click',
        () => {
            file.click();
        },
        options
    );
    element('sample').addEventListener(
        'click',
        () => {
            if (sculpture) void openCapture('./models/Seashell/seashell.spz');
            else showPelagia(palette);
        },
        options
    );
    element('form').addEventListener(
        'click',
        () => {
            setMode(false);
        },
        options
    );
    element('points').addEventListener(
        'click',
        () => {
            setMode(true);
        },
        options
    );
    motion.addEventListener(
        'click',
        () => {
            playing = !playing;
            syncMotion();
        },
        options
    );
    adjust.addEventListener(
        'click',
        () => {
            setPanel(Boolean(panel.hidden));
        },
        options
    );
    stage.canvas.addEventListener(
        'click',
        () => {
            setPanel(false);
        },
        options
    );
    document.addEventListener(
        'keydown',
        event => {
            if (event.key === 'Escape' && !panel.hidden) {
                setPanel(false);
                adjust.focus();
            }
        },
        options
    );
    const expand = element('expand');
    expand.hidden = !document.fullscreenEnabled;
    expand.addEventListener(
        'click',
        () => {
            const action = document.fullscreenElement
                ? document.exitFullscreen()
                : document.documentElement.requestFullscreen();
            void action.catch(() => {
                notice.textContent = 'Full screen is unavailable.';
            });
        },
        options
    );
    document.addEventListener(
        'fullscreenchange',
        () => {
            const full = !!document.fullscreenElement;
            expand.setAttribute('aria-pressed', String(full));
            expand.title = full ? 'Exit full screen' : 'Full screen';
            expand.setAttribute('aria-label', expand.title);
        },
        options
    );
    element('reset').addEventListener('click', reset, options);
    file.addEventListener(
        'change',
        () => {
            const asset = file.files?.[0];
            file.value = '';
            if (asset) void openCapture(asset);
        },
        options
    );
    window.addEventListener(
        'dragover',
        event => {
            event.preventDefault();
            document.body.classList.add('drop');
        },
        options
    );
    window.addEventListener(
        'dragleave',
        event => {
            if (!event.relatedTarget) document.body.classList.remove('drop');
        },
        options
    );
    window.addEventListener(
        'drop',
        event => {
            event.preventDefault();
            document.body.classList.remove('drop');
            const asset = event.dataTransfer?.files[0];
            if (asset) void openCapture(asset);
        },
        options
    );
    for (const control of [axis, sh, size, glow])
        control.addEventListener(
            'input',
            () => {
                upAxis = Number(axis.value);
                scale = size.valueAsNumber / 100;
                element('value').textContent = `${size.value}%`;
                redraw();
            },
            options
        );
    lifecycle.onDispose(() => {
        loading?.abort();
        events.abort();
        cancelDraw();
        stopMotion();
        stage.renderer.off('webgpuDeviceRestored', redraw);
        controls.dispose();
    });
    if (query.get('scene') === 'seashell') await openCapture('./models/Seashell/seashell.spz');
    else showPelagia('aurora');
}

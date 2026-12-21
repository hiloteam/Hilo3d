import * as H from '../src/Hilo3d';
import { createExampleContext } from './shared/init';
import { buildWindmere } from './scenes/windmere';

const params = new URLSearchParams(location.search);
const test = params.get('test') === '1' && params.get('quality') !== 'production';
const compact = test || matchMedia('(max-width: 700px)').matches;
const rgb = new Float32Array(16 ** 3 * 3);
for (let i = 0; i < 16 ** 3; i++) {
    const r = (i & 15) / 15,
        g = ((i >> 4) & 15) / 15,
        b = (i >> 8) / 15;
    rgb.set([Math.min(1, 0.006 + 1.02 * r), 0.016 + g * 0.966, 0.037 + b * 0.925], i * 3);
}
const lut = H.createColorLUT(16, rgb);
const water = new H.WaterSurface({
    reflectionSize: compact ? 384 : 768,
    reflectionLayers: 1,
    absorption: 0.78,
    reflectivity: 1.26,
    shallow: [0.09, 0.61, 0.51],
    deep: [0.002, 0.145, 0.19],
    sun: [-0.39, 0.25, -0.89, 2.35],
    amplitude: 0.032,
    caustics: 2.6,
    distortion: 0.042
});
const lens = new H.CinematicLens({
    lut,
    haze: 0.115,
    atmosphere: [0.35, 0.61, 0.82, 19, 46],
    lutStrength: 0.68,
    aperture: 1.6,
    focusDistance: 16,
    focusRange: 8,
    shutter: 0.28,
    outline: 0.39,
    ink: [0.12, 0.105, 0.12],
    aberration: 0.16,
    flare: 0.009,
    grain: 0.012,
    samples: compact ? 8 : 12,
    volumes: [
        {
            min: [-11, 1.5, 11],
            max: [-6, 4.3, 16],
            fade: 0.56,
            settings: {
                aperture: 1.98,
                focusDistance: 4.1,
                focusRange: 2.84,
                shutter: 0.22,
                outline: 0
            }
        },
        {
            min: [-11, 0, 9],
            max: [-3.8, 4.3, 15.9],
            fade: 0.8,
            settings: { aperture: 0.98, focusDistance: 4.3, focusRange: 3.85, shutter: 0.33 }
        },
        {
            min: [-6, 0.65, 9.85],
            max: [1, 4.5, 14.35],
            fade: 1.5,
            settings: {
                focusDistance: 3.92,
                focusRange: 0.86,
                aperture: 7,
                outline: 0.32,
                exposure: 0.12
            }
        },
        {
            min: [-36, -6, -36],
            max: [36, 0, 36],
            fade: 0.4,
            settings: {
                aperture: 4,
                exposure: 0.43,
                focusDistance: 2.81,
                focusRange: 0.75,
                outline: 0
            }
        },
        {
            min: [2, 1, -3],
            max: [15, 10, 8],
            fade: 2,
            settings: { focusDistance: 9, focusRange: 3, aperture: 4 }
        }
    ]
});
const views = {
    lake: [0, 3.69, 19.6, 0, 2.85, -4, 39.7],
    mill: [5.25, 4.87, 6.78, 3.635, 5.36, -4, 50],
    fox: [-2.16, 2.26, 12.59, -3.35, 1.45, 8.18, 37],
    meadow: [-8.53, 2.43, 13.46, 2.45, 2.17, -3.23, 48],
    dive: [0, -1.1, 5.32, -0.05, -1.17, 1.31, 52]
} as const;
type View = keyof typeof views;
const ratio = (): number =>
    Math.min(
        devicePixelRatio,
        1.5,
        (test ? 640 : 1920) / innerWidth,
        (test ? 390 : 1080) / innerHeight
    );
const context = await createExampleContext({
    autoStart: false,
    camera: { near: 0.08, far: 180, fov: 39, z: 17, y: 4.05 },
    stage: {
        pixelRatio: ratio(),
        renderPipeline: new H.PostProcessRenderPipelineFactory({
            water,
            lens,
            temporalAA: { sharpness: 0.16 },
            bloom: { threshold: 0.82, intensity: 0.125 },
            opaqueTexture: false,
            colorUber: {
                toneMapping: 'pbr-neutral',
                saturation: 0.014,
                contrast: -0.023,
                lift: new H.Color(0.006, 0.003, 0.007),
                vignetteIntensity: 0.32
            }
        })
    },
    controls: { minDistance: 1, maxDistance: 30, rotateSpeed: 0.32, enablePan: false }
});
const { stage, camera, orbitControls, renderer, ticker, onDispose } = context;
context.stats.dispose();
onDispose(() => {
    ticker.stop();
    document.body.dataset['disposed'] = 'true';
});
onDispose(() => lut.destroy());
context.directionLight.amount = 1.18;
context.directionLight.color.set(1, 0.852, 0.66, 1);
context.directionLight.direction.set(0.84, -0.78, -0.51);
context.directionLight.shadow = {
    width: compact ? 768 : 1280,
    height: compact ? 768 : 1280,
    cascadeCount: 2,
    cascadeMaxDistance: 40,
    minBias: 0.00135,
    maxBias: 0.0055
};
context.ambientLight.amount = 0.68;
context.ambientLight.color.set(0.79, 0.84, 1, 1);
async function initializeWindmere(): Promise<void> {
    const sky = await new H.TextureLoader().load({
        src: new URL('./assets/windmere/alpine-sky.webp', import.meta.url).href,
        wrapS: H.constants.webgl.CLAMP_TO_EDGE,
        wrapT: H.constants.webgl.CLAMP_TO_EDGE
    });
    onDispose(() => {
        sky.destroy();
    });
    if (context.lifecycle.disposed) return;
    const world = buildWindmere(stage, sky);
    onDispose(() => {
        world.destroy();
    });
    const controller = new AbortController();
    const { signal } = controller;
    onDispose(() => {
        controller.abort();
    });
    const buttons = document.querySelectorAll<HTMLButtonElement>('[data-view]');
    let view: View = 'lake';
    function resize(): void {
        const framing = { lake: 1.18, fox: 0.86, mill: 0.91, meadow: 1.03, dive: 1.075 };
        camera.fov = Math.min(
            85,
            (2 *
                Math.atan(
                    Math.tan((views[view][6] * Math.PI) / 360) *
                        Math.max(1, framing[view] / camera.aspect)
                ) *
                180) /
                Math.PI
        );
        stage.resize(innerWidth, innerHeight, ratio());
    }
    function change(next: View): void {
        view = next;
        const [x, y, z, tx, ty, tz] = views[next];
        orbitControls.setView(new H.Vector3(x, y, z), new H.Vector3(tx, ty, tz));
        camera.invalidateTransformHistory();
        resize();
        buttons.forEach(b => {
            b.setAttribute('aria-pressed', String(b.dataset['view'] === next));
        });
    }
    window.addEventListener('resize', resize, { signal });
    buttons.forEach(b => {
        b.addEventListener(
            'click',
            () => {
                change(b.dataset['view'] as View);
            },
            { signal }
        );
    });
    change('lake');
    function get(id: string): HTMLInputElement {
        return document.querySelector<HTMLInputElement>(`#${id}`) ?? fail(id);
    }
    function fail(id: string): never {
        throw new Error(`Missing Windmere control ${id}`);
    }
    const play = document.getElementById('play') ?? fail('play');
    const focus = get('focus'),
        meters = document.getElementById('meters') ?? fail('meters');
    const metrics = document.getElementById('metrics') ?? fail('metrics');
    const wind = get('wind'),
        clouds = get('clouds'),
        breeze = document.getElementById('breeze') ?? fail('breeze');
    function weather(): void {
        world.weather(wind.valueAsNumber, clouds.checked);
        breeze.textContent = `${wind.valueAsNumber.toFixed(1)} ×`;
    }
    wind.addEventListener('input', weather, { signal });
    clouds.addEventListener('change', weather, { signal });
    function features(): void {
        water.enabled = get('water').checked;
        lens.enabled = get('lens').checked;
        world.style(get('toon').checked, get('grass').checked, water.enabled);
    }
    for (const name of ['water', 'grass', 'lens', 'toon'])
        get(name).addEventListener('change', features, { signal });
    focus.addEventListener(
        'input',
        () => {
            lens.focusDistance = focus.valueAsNumber || null;
            meters.textContent = lens.focusDistance === null ? '自动' : `${focus.value} m`;
        },
        { signal }
    );
    let paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
    function updatePlay(): void {
        play.title = paused ? '播放动画' : '暂停动画';
        play.setAttribute('aria-label', play.title);
        play.querySelector('path')?.setAttribute(
            'd',
            paused ? 'M5 3l11 7-11 7z' : 'M5 4h3v12H5zm7 0h3v12h-3z'
        );
    }
    updatePlay();
    play.addEventListener(
        'click',
        () => {
            paused = !paused;
            updatePlay();
        },
        { signal }
    );
    let last = 0,
        time = 0,
        elapsed = 500;
    const measure = params.get('measure') === '1' && !params.has('test');
    const intervals: number[] = [];
    const cpu: number[] = [];
    let start = 0;
    let frame = 0;
    stage.onUpdate = (dt): void => {
        if (measure && frame < 180) start = performance.now();
        if (!paused) time += Math.min(dt, 67) * 0.001;
        world.tick(time, last);
        water.time = time;
        last = time;
        const visible = world.terrain.updateLOD(camera);
        elapsed += dt;
        if (elapsed > 400) {
            metrics.textContent = `${renderer.backend.toUpperCase()} · ${ticker.getMeasuredFPS() ? `${String(ticker.getMeasuredFPS())} FPS` : `${String(stage.canvas.width)} px`} · ${String(visible)} 块 · ${world.plants.toLocaleString()} 株`;
            elapsed = 0;
        }
    };
    if (measure)
        ticker.addTick({
            tick(dt: number): void {
                if (frame >= 180) return;
                if (frame >= 60) {
                    intervals.push(dt);
                    cpu.push(performance.now() - start);
                }
                if (++frame === 180) {
                    const summary = (values: number[]): number[] => {
                        values.sort((a, b) => a - b);
                        return [values[59] ?? 0, values[113] ?? 0];
                    };
                    const result = {
                        backend: renderer.backend,
                        canvas: [stage.canvas.width, stage.canvas.height],
                        samples: intervals.length,
                        intervalMs: summary(intervals),
                        updateThroughSubmitMs: summary(cpu),
                        draws: renderer.renderInfo.drawCount,
                        triangles: renderer.renderInfo.faceCount
                    };
                    document.body.dataset['measurement'] = JSON.stringify(result);
                    console.info('Windmere P50/P95', result);
                }
            }
        });
    stage.tick(0);
    await renderer.waitForIdle();
    if (!signal.aborted) {
        document.body.dataset['ready'] = 'true';
        ticker.start();
    }
}

await initializeWindmere().catch((error: unknown) => {
    if (context.lifecycle.disposed) return;
    context.dispose();
    throw error;
});

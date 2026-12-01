import { WorldCellStreamer, fetchWorldCellDetail, type WorldCellSource } from '@hilo/addon-assets';
import * as H from '../src/Hilo3d';
import type { TidepostRoof, TidepostRoofDiagnostics } from './shared/tidepost-roof';
import { resolveExampleBackend } from './shared/backend';
import { createTestFrameControl, type TestFrameControl } from './shared/test-frame-control';

const districts = ['west', 'beacon', 'east'] as const;
type District = (typeof districts)[number];
type View = District | 'overview';
const views = {
    overview: {
        position: new H.Vector3(29.5, 38, 129.2),
        target: new H.Vector3(-0.15, 8.6, 0),
        fov: 13.65,
        fitAspect: 1.62
    },
    west: {
        position: new H.Vector3(-17.7, 7.8, 18.8),
        target: new H.Vector3(-16, 4.1, 0.4),
        fov: 43,
        fitAspect: 1.28
    },
    beacon: {
        position: new H.Vector3(2.4, 11.35, 22.5),
        target: new H.Vector3(-1.65, 9.8, 0.45),
        fov: 51,
        fitAspect: 1.28
    },
    east: {
        position: new H.Vector3(18.8, 8.1, 20),
        target: new H.Vector3(14.3, 4.7, 0.4),
        fov: 43,
        fitAspect: 1.28
    }
};
const waterfrontRoute = ['overview', ...districts, 'overview'] as const;
interface TourLeg {
    index: number;
    destination: View;
    fromEye: H.Vector3;
    fromTarget: H.Vector3;
    fromHalfHeight: number;
    fromFitAspect: number;
    elapsed: number;
}
const tourEye = new H.Vector3();
const tourTarget = new H.Vector3();
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let tour: TourLeg | null = null;
let nominalFov = views.overview.fov;
let fitAspect = views.overview.fitAspect;
const assetRoot = new URL('./assets/tidepost/', document.baseURI);
const query = new URLSearchParams(location.search);
const testMode = query.get('test') === '1';
const meshletMode = query.get('meshlets') === '1';
const backend = query.has('backend') ? resolveExampleBackend() : meshletMode ? 'webgpu' : 'auto';
const events = new AbortController();
const ticker = new H.Ticker(60);
const camera = new H.PerspectiveCamera({ near: 0.3, far: 650 });
const coarse = new Map<string, H.GLTFModel>();
const pending = new Set<Promise<H.GLTFModel>>();
const loader = new H.GLTFLoader();
let stage: H.Stage | undefined;
let orbit: H.OrbitControls | undefined;
let stream: WorldCellStreamer<H.GLTFModel> | undefined;
let roof: TidepostRoof | undefined;
let capture: TestFrameControl | undefined;
let selected: View | null = 'overview';
let suspended = false;
let ready = false;
let cleanup: Promise<void> | undefined;
let cameraChanged = true;
let westRoofBytes = 0;

function element<T extends HTMLElement>(id: string, type: new () => T): T {
    const node = document.getElementById(id);
    if (!(node instanceof type)) throw new Error(`Missing harbor element #${id}`);
    return node;
}

const status = element('stream-status', HTMLParagraphElement);
const retry = element('retry', HTMLButtonElement);
const ledger = element('ledger', HTMLDetailsElement);

const tourButton = element('tour', HTMLButtonElement);
const viewButtons = document.querySelectorAll<HTMLButtonElement>('[data-view]');

function updateLens(): void {
    const halfAngle = (nominalFov * Math.PI) / 360;
    camera.fov =
        (360 / Math.PI) * Math.atan(Math.tan(halfAngle) * Math.max(1, fitAspect / camera.aspect));
}

function resize(): void {
    camera.aspect = innerWidth / innerHeight;
    updateLens();
    const ratio = Math.min(devicePixelRatio, 1920 / innerWidth, 1080 / innerHeight);
    stage?.resize(innerWidth, innerHeight, ratio);
    cameraChanged = true;
}

function markView(view: View | null): void {
    selected = view;
    for (const button of viewButtons) {
        button.setAttribute('aria-pressed', String(button.dataset['view'] === view));
    }
}

function tourLabel(): void {
    tourButton.setAttribute('aria-pressed', String(tour !== null));
    tourButton.title = tour
        ? 'Stop waterfront tour'
        : reducedMotion.matches
          ? 'Start slow waterfront tour'
          : 'Start waterfront tour';
    tourButton.setAttribute(
        'aria-label',
        reducedMotion.matches ? 'Slow waterfront tour' : 'Waterfront tour'
    );
}

function stopTour(): void {
    tour = null;
    tourLabel();
}

function setView(view: View): void {
    stopTour();
    const pose = views[view];
    nominalFov = pose.fov;
    fitAspect = pose.fitAspect;
    updateLens();
    orbit?.setView(pose.position, pose.target);
    markView(view);
}

function startLeg(index: number): void {
    const destination = waterfrontRoute[index];
    if (!orbit || !destination) {
        stopTour();
        return;
    }
    const fromEye = camera.position.clone();
    const fromTarget = orbit.target.clone();
    tour = {
        index,
        destination,
        fromEye,
        fromTarget,
        fromHalfHeight: fromEye.distance(fromTarget) * Math.tan((nominalFov * Math.PI) / 360),
        fromFitAspect: fitAspect,
        elapsed: 0
    };
    markView(null);
    tourLabel();
}

function tickTour(delta: number): void {
    const leg = tour;
    if (!leg || !orbit) return;
    // A delayed browser frame cannot skip over a district or its dwell period.
    leg.elapsed += Math.min(delta, 180);
    const travel = reducedMotion.matches ? 6000 : 3300;
    const dwell = reducedMotion.matches ? 4000 : 2000;
    const pose = views[leg.destination];
    if (selected !== leg.destination) {
        const t = Math.min(1, leg.elapsed / travel);
        const blend = t * t * (3 - 2 * t);
        tourEye.copy(leg.fromEye).lerp(pose.position, blend);
        tourTarget.copy(leg.fromTarget).lerp(pose.target, blend);
        // Interpolate visible height to avoid a zoom-out midway through the long-lens approach.
        const halfHeight =
            pose.position.distance(pose.target) * Math.tan((pose.fov * Math.PI) / 360);
        const framedHeight = leg.fromHalfHeight + (halfHeight - leg.fromHalfHeight) * blend;
        nominalFov =
            (360 / Math.PI) *
            Math.atan(framedHeight / Math.max(orbit.minDistance, tourEye.distance(tourTarget)));
        fitAspect = leg.fromFitAspect + (pose.fitAspect - leg.fromFitAspect) * blend;
        updateLens();
        orbit.setView(tourEye, tourTarget);
        if (t < 1) return;
        markView(leg.destination);
        if (leg.index === waterfrontRoute.length - 1) {
            stopTour();
            return;
        }
    }
    if (leg.elapsed < travel + dwell) return;
    // Keep the view steady a little longer on a slow transfer. Coarse geometry stays visible.
    if (leg.elapsed < travel + dwell + 4000 && stream && stream.getDiagnostics().loadingCells > 0)
        return;
    startLeg(leg.index + 1);
}

async function readCells(): Promise<WorldCellSource[]> {
    const response = await fetch(new URL('cells.json', assetRoot), { signal: events.signal });
    if (!response.ok) throw new Error(`Harbor manifest HTTP ${String(response.status)}`);
    const manifest: unknown = await response.json();
    if (!manifest || typeof manifest !== 'object') throw new Error('Invalid harbor manifest');
    const roofBytes: unknown = Reflect.get(manifest, 'westRoof');
    if (typeof roofBytes !== 'number' || !Number.isSafeInteger(roofBytes) || roofBytes <= 0)
        throw new Error('Invalid west roof payload length');
    westRoofBytes = meshletMode ? 0 : roofBytes;
    return districts.map(id => {
        const value: unknown = Reflect.get(manifest, id);
        if (!value || typeof value !== 'object') throw new Error(`Missing harbor cell ${id}`);
        const center: unknown = Reflect.get(value, 'center');
        const radius: unknown = Reflect.get(value, 'radius');
        const bytes: unknown = Reflect.get(value, 'detailBytes');
        if (
            !Array.isArray(center) ||
            center.length !== 3 ||
            !center.every(
                component => typeof component === 'number' && Number.isFinite(component)
            ) ||
            typeof radius !== 'number' ||
            !Number.isFinite(radius) ||
            radius <= 0 ||
            typeof bytes !== 'number' ||
            !Number.isSafeInteger(bytes) ||
            bytes <= 0
        )
            throw new Error(`Invalid authored payload or bounds for ${id}`);
        return {
            id,
            center: [Number(center[0]), Number(center[1]), Number(center[2])],
            radius,
            geometricError: id === 'beacon' ? 0.275 : 0.22,
            detailUrl: new URL(`${id}-detail.glb`, assetRoot).href,
            detailBytes: bytes + (id === 'west' ? westRoofBytes : 0)
        };
    });
}

async function parseModel(
    id: string,
    data: ArrayBuffer,
    url: string,
    renderer: H.Renderer,
    signal: AbortSignal
): Promise<H.GLTFModel> {
    signal.throwIfAborted();
    const model = await new H.GLTFParser(data, { src: url }).parse(loader);
    try {
        await model.ready;
        signal.throwIfAborted();
        if (model.resourceErrors.length)
            throw new AggregateError(model.resourceErrors, `Unable to decode ${url}`);
        roof?.prepareModel(id, model);
        return model;
    } catch (error) {
        model.node.destroy(renderer, true);
        throw error;
    }
}

async function loadDistrict(
    cell: WorldCellSource,
    renderer: H.Renderer,
    signal: AbortSignal
): Promise<H.GLTFModel> {
    const extraBytes = cell.id === 'west' ? westRoofBytes : 0;
    const body = await fetchWorldCellDetail(
        { ...cell, detailBytes: cell.detailBytes - extraBytes },
        signal
    );
    const model = await parseModel(cell.id, body, cell.detailUrl, renderer, signal);
    if (extraBytes === 0) return model;
    try {
        const detailUrl = new URL('west-roof-detail.glb', assetRoot).href;
        const tiles = await fetchWorldCellDetail(
            { ...cell, detailUrl, detailBytes: extraBytes },
            signal
        );
        const roofModel = await parseModel(cell.id, tiles, detailUrl, renderer, signal);
        roofModel.node.addTo(model.node);
        return model;
    } catch (error) {
        model.node.destroy(renderer, true);
        throw error;
    }
}

function loadDetail(cell: WorldCellSource, signal: AbortSignal): Promise<H.GLTFModel> {
    if (!stage) return Promise.reject(new Error('Harbor renderer is unavailable'));
    const task = loadDistrict(cell, stage.renderer, signal);
    pending.add(task);
    return task.finally(() => pending.delete(task));
}

function setLevel(id: string, level: 'coarse' | 'detail'): void {
    const row = document.querySelector<HTMLElement>(`[data-cell="${id}"]`);
    if (!row) throw new Error(`Missing harbor district ${id}`);
    row.dataset['lod'] = level;
    row.textContent = level === 'detail' ? 'Detailed' : 'Proxy';
}

function showDetail(cell: WorldCellSource, detail: H.GLTFModel | null): void {
    const proxy = coarse.get(cell.id);
    if (!proxy || !stage) throw new Error(`Missing harbor proxy ${cell.id}`);
    if (detail !== null) detail.node.addTo(stage);
    proxy.node.visible = detail === null;
    setLevel(cell.id, detail === null ? 'coarse' : 'detail');
}

function updateStatus(): void {
    if (!stream) return;
    const stats = stream.getDiagnostics();
    const text =
        stats.failedCells > 0
            ? stats.errors.map(error => `${error.id}: ${error.message}`).join(' · ')
            : `${(stats.residentBytes / (1024 * 1024)).toFixed(1)} MiB detail · ${String(stats.loadingCells)} loading`;
    if (status.textContent !== text) status.textContent = text;
    status.dataset['resident'] = String(stats.residentCells);
    status.dataset['loading'] = String(stats.loadingCells);
    status.dataset['failed'] = String(stats.failedCells);
    retry.hidden = stats.failedCells === 0;
}

function addLighting(owner: H.Stage): void {
    new H.DirectionalLight({
        x: -28,
        y: 53,
        z: 32,
        direction: new H.Vector3(28, -50, -32),
        color: new H.Color(1, 0.95, 0.89),
        amount: 1.9,
        shadow: {
            width: 2048,
            height: 2048,
            shadowStrength: 0.72,
            minBias: 0.00025,
            maxBias: 0.0015,
            cameraInfo: { left: -34, right: 34, bottom: -29, top: 29, near: 0.5, far: 130 }
        }
    }).addTo(owner);
    new H.DirectionalLight({
        direction: new H.Vector3(-0.9, -0.9, 0.65),
        color: new H.Color(0.78, 0.89, 1),
        amount: 0.85
    }).addTo(owner);
    new H.AmbientLight({ color: new H.Color(0.96, 0.983, 1), amount: 2.05 }).addTo(owner);
    new H.Mesh({
        name: 'Studio floor',
        y: -0.555,
        rotationX: -90,
        castShadows: false,
        geometry: new H.PlaneGeometry({ width: 1400, height: 1400 }),
        material: new H.PBRMaterial({
            baseColor: new H.Color(0.51, 0.51, 0.48),
            ior: 1.02,
            metallic: 0,
            roughness: 1
        })
    }).addTo(owner);
}

async function start(): Promise<void> {
    resize();
    if (meshletMode) {
        if (backend !== 'webgpu') throw new Error('Meshlet roof rendering requires WebGPU.');
        const { createTidepostRoof } = await import('./shared/tidepost-roof');
        roof = await createTidepostRoof(assetRoot, events.signal);
        events.signal.throwIfAborted();
        camera.depthMode = 'reversed';
    }
    const created = await H.Stage.create({
        container: element('harbor', HTMLElement),
        backend,
        camera,
        width: innerWidth,
        height: innerHeight,
        pixelRatio: 1,
        clearColor: new H.Color(0.697, 0.682, 0.635),
        antialias: !meshletMode,
        ...(roof ? { renderPipeline: roof.pipeline, renderingProfile: 'high-end' as const } : {})
    });
    stage = created;
    if (events.signal.aborted) return;
    orbit = new H.OrbitControls(created, {
        camera,
        minDistance: 4,
        maxDistance: 190,
        target: views.overview.target,
        minPolarAngle: 0.18,
        maxPolarAngle: Math.PI * 0.493,
        rotateSpeed: 0.55,
        panSpeed: 0.7,
        zoomSpeed: 0.8
    });
    orbit.onChange = (): void => {
        cameraChanged = true;
    };
    // These observers relinquish scripted travel. OrbitControls handles the actual gestures.
    const intentOptions = { capture: true, passive: true, signal: events.signal };
    created.canvas.addEventListener('pointerdown', stopTour, intentOptions);
    created.canvas.addEventListener('wheel', stopTour, intentOptions);
    resize();
    setView(selected ?? 'overview');
    addLighting(created);
    roof?.mesh.addTo(created);
    const cells = await readCells();
    // Proxies stay resident independently of the bounded detail stream.
    for (const cell of cells) {
        const url = new URL(`${cell.id}-coarse.glb`, assetRoot).href;
        const response = await fetch(url, { signal: events.signal });
        if (!response.ok)
            throw new Error(`Harbor proxy HTTP ${String(response.status)} for ${cell.id}`);
        const model = await parseModel(
            cell.id,
            await response.arrayBuffer(),
            url,
            created.renderer,
            events.signal
        );
        coarse.set(cell.id, model);
        model.node.addTo(created);
        setLevel(cell.id, 'coarse');
    }
    stream = new WorldCellStreamer(cells, {
        enterPixels: 12.3,
        exitPixels: 10.8,
        maxConcurrentLoads: 1,
        maxDetailBytes: Math.max(...cells.map(cell => cell.detailBytes)),
        load: loadDetail,
        show: showDetail,
        dispose: model => {
            model.node.destroy(created.renderer, true);
        }
    });
    ticker.addTick({
        tick(delta: number): void {
            if (events.signal.aborted || suspended || !stream) return;
            tickTour(delta);
            stream.update({
                position: camera.position,
                verticalFovRadians: (camera.fov * Math.PI) / 180,
                viewportHeight: created.canvas.height
            });
            roof?.update(camera, created.canvas.height);
            created.tick(delta);
            // Diagnostics are sampled when moving, loading or showing the ledger.
            if (cameraChanged || status.dataset['loading'] !== '0' || ledger.open || testMode)
                updateStatus();
            cameraChanged = false;
        }
    });
    if (testMode) {
        capture = createTestFrameControl(ticker, () => created.renderer.waitForIdle());
        capture.setSuspended(suspended);
        window.__HILO3D_TEST_CAPTURE__ = capture;
    }
    ready = true;
    tourButton.disabled = false;
    document.body.dataset['ready'] = 'true';
    element('loading', HTMLParagraphElement).hidden = true;
    if (!suspended) ticker.start();
}

async function dispose(): Promise<void> {
    if (cleanup) return cleanup;
    ready = false;
    tourButton.disabled = true;
    stopTour();
    ticker.stop();
    capture?.dispose();
    delete window.__HILO3D_TEST_CAPTURE__;
    events.abort();
    orbit?.dispose();
    stream?.destroy();
    cleanup = (async (): Promise<void> => {
        await initialization;
        await Promise.allSettled(pending);
        try {
            await stage?.renderer.waitForIdle();
        } finally {
            for (const model of coarse.values()) model.node.destroy(stage?.renderer, true);
            coarse.clear();
            roof?.destroy();
            stage?.destroy();
            stage = undefined;
            delete document.body.dataset['ready'];
            document.body.dataset['disposed'] = 'true';
        }
    })();
    return cleanup;
}

tourLabel();
tourButton.addEventListener(
    'click',
    () => {
        if (tour) {
            stopTour();
            return;
        }
        if (!ready || !orbit || suspended) return;
        const home = views.overview;
        const atHome =
            camera.position.distance(home.position) < 0.01 &&
            orbit.target.distance(home.target) < 0.01;
        startLeg(atHome ? 1 : 0);
    },
    { signal: events.signal }
);
reducedMotion.addEventListener('change', stopTour, { signal: events.signal });

for (const view of ['overview', ...districts] as const) {
    element(`view-${view}`, HTMLButtonElement).addEventListener(
        'click',
        () => {
            setView(view);
        },
        {
            signal: events.signal
        }
    );
}
retry.addEventListener(
    'click',
    () => {
        for (const error of stream?.getDiagnostics().errors ?? []) stream?.retry(error.id);
    },
    { signal: events.signal }
);
window.addEventListener('resize', resize, { signal: events.signal });
window.addEventListener(
    'pagehide',
    event => {
        if (event.persisted) {
            suspended = true;
            ticker.stop();
            capture?.setSuspended(true);
        } else void dispose();
    },
    { signal: events.signal }
);
window.addEventListener(
    'pageshow',
    event => {
        if (!event.persisted || events.signal.aborted) return;
        suspended = false;
        capture?.setSuspended(false);
        if (ready) ticker.start();
    },
    { signal: events.signal }
);

declare global {
    interface Window {
        __HILO3D_TIDEPOST__?: {
            cameraPosition(): readonly number[];
            readRoofDiagnostics(): Promise<TidepostRoofDiagnostics | null>;
        };
    }
}
const roofModeLink = element('roof-mode', HTMLAnchorElement);
const alternate = new URL(location.href);
if (meshletMode) {
    alternate.searchParams.delete('meshlets');
    roofModeLink.textContent = 'Use portable rendering';
} else {
    alternate.searchParams.set('backend', 'webgpu');
    alternate.searchParams.set('meshlets', '1');
}
roofModeLink.href = alternate.href;
if (testMode) {
    window.__HILO3D_TIDEPOST__ = {
        cameraPosition: () => [camera.x, camera.y, camera.z],
        readRoofDiagnostics: () => roof?.readDiagnostics() ?? Promise.resolve(null)
    };
}
const initialization = start().catch((error: unknown) => {
    if (events.signal.aborted) return;
    const failure = element('failure', HTMLParagraphElement);
    failure.textContent = error instanceof Error ? error.message : String(error);
    failure.hidden = false;
    element('loading', HTMLParagraphElement).hidden = true;
    console.error(error);
    void dispose();
});

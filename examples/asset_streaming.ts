import { ASSET_STAGE_SERVICE, createAssetStageSystem } from '@hilo/addon-assets';
import {
    BasicMaterial,
    BoxGeometry,
    AmbientLight,
    DirectionalLight,
    Geometry,
    Node,
    PointLight,
    SphereGeometry,
    GeometryData,
    Color,
    Mesh,
    OrbitControls,
    PerspectiveCamera,
    Stage,
    Ticker,
    Vector3
} from '../src/Hilo3d';
import { resolveExampleBackend } from './shared/backend';

const container = document.querySelector<HTMLElement>('#container');
const diagnostics = document.querySelector<HTMLElement>('#diagnostics');
const errorElement = document.querySelector<HTMLElement>('#error');
const switchButton = document.querySelector<HTMLButtonElement>('#switch');
const qualityButton = document.querySelector<HTMLButtonElement>('#quality');
if (!container || !diagnostics || !errorElement || !switchButton || !qualityButton)
    throw new Error('Asset lab markup is incomplete.');
const camera = new PerspectiveCamera({ x: 0.8, y: 1.25, z: 4.2, aspect: innerWidth / innerHeight });
const stage = await Stage.create({
    backend: resolveExampleBackend(),
    container,
    camera,
    antialias: true,
    clearColor: new Color(0.006, 0.012, 0.038)
});
const compressed = ['bc', 'etc2', 'astc-4x4'].some(format =>
    stage.renderer.supportsTextureCompression(format as 'bc' | 'etc2' | 'astc-4x4')
);
await stage.installSystem(
    createAssetStageSystem({
        budgets: { residentBytes: compressed ? 3000 : 10000, uploadsPerFrame: 1 }
    })
);
const assets = stage.systems.get(ASSET_STAGE_SERVICE);
const controls = new OrbitControls(stage, {
    target: new Vector3(0, 0, 0),
    minDistance: 2,
    maxDistance: 8
});
const urls = [
    new URL('../test/asset/ktx2/etc1s.ktx2', import.meta.url).href,
    new URL('../test/asset/ktx2/uastc.ktx2', import.meta.url).href
];
const leases = urls.map((url, index) =>
    assets.acquireTexture(
        {
            id: index === 0 ? 'ETC1S study' : 'UASTC study',
            version: 'fixture-1',
            url,
            byteLength: index === 0 ? 966 : 2560,
            width: 40,
            height: 40,
            mipLevelCount: 6
        },
        { visible: index === 0 }
    )
);
// The streamed 40 × 40 test images are nearly solid colors. Let them
// coat a faceted core so the two encodings can be compared under light.
new AmbientLight({ amount: 0.35 }).addTo(stage);
new DirectionalLight({ direction: new Vector3(-0.4, -1, -0.6), amount: 2.8 }).addTo(stage);
new PointLight({
    x: -1.5,
    y: 0.4,
    z: -1.1,
    color: new Color(0.02, 0.52, 1),
    amount: 34,
    range: 4
}).addTo(stage);
new PointLight({
    x: 0.62,
    y: 0.5,
    z: 1.8,
    color: new Color(1, 0.67, 0.33),
    amount: 6,
    range: 4
}).addTo(stage);
const core = new SphereGeometry({ radius: 0.78, widthSegments: 16, heightSegments: 10 });
const meshes = leases.map((lease, index) =>
    new Mesh({
        geometry: core,
        material: new BasicMaterial({
            diffuse: lease.texture,
            specular: new Color(0.88, 0.7, 0.42),
            shininess: 48
        }),
        visible: index === 0,
        rotationY: 28
    }).addTo(stage)
);
// Tilt the rings when the active lease changes. A smaller marker
// indicates the coarse mip request.
function dial(radius: number, count: number, color: Color): Mesh {
    const geometry = new Geometry({
        vertices: new GeometryData(new Float32Array(0), 3),
        indices: new GeometryData(new Uint16Array(0), 1)
    });
    const tick = new BoxGeometry({ width: (radius * 4.8) / count, height: 0.024, depth: 0.046 });
    for (let i = 0; i < count; i++) {
        const angle = (i * Math.PI * 2) / count;
        const mark = new Node({
            x: Math.sin(angle) * radius,
            z: Math.cos(angle) * radius,
            rotationY: (angle * 180) / Math.PI
        });
        if (i % 8 === 0) mark.scaleZ = 3.8;
        geometry.merge(tick, mark.matrix);
    }
    return new Mesh({
        geometry,
        material: new BasicMaterial({ lightType: 'NONE', diffuse: color })
    }).addTo(stage);
}
const outer = dial(1.38, 128, new Color(0.08, 0.52, 0.95));
const inner = dial(1.08, 64, new Color(1, 0.56, 0.18));
outer.rotationZ = -22;
inner.rotationZ = 28;
const signal = new Mesh({
    geometry: new SphereGeometry({ radius: 0.085 }),
    material: new BasicMaterial({ lightType: 'NONE', diffuse: new Color(0.44, 0.95, 1) }),
    x: 1.38
}).addTo(outer);
let selected = 0,
    coarse = false,
    destroyed = false;
function report(reason: unknown): void {
    if (reason instanceof DOMException && reason.name === 'AbortError') return;
    if (errorElement)
        errorElement.textContent = reason instanceof Error ? reason.message : String(reason);
}
function updateDemand(): void {
    outer.rotationZ = selected === 0 ? -22 : 22;
    inner.rotationZ = selected === 0 ? 28 : -28;
    signal.setScale(coarse ? 0.6 : 1);
    leases.forEach((lease, index) => {
        const mesh = meshes[index];
        if (mesh) mesh.visible = index === selected;
        void lease
            .setDemand({ visible: index === selected, mipLevel: coarse ? 3 : 0, priority: 10 })
            .catch(report);
    });
}
switchButton.onclick = () => {
    selected = 1 - selected;
    updateDemand();
};
qualityButton.onclick = () => {
    coarse = !coarse;
    qualityButton.textContent = coarse ? 'Use full detail' : 'Use coarse detail';
    updateDemand();
};
for (const lease of leases) void lease.ready.catch(report);
stage.onUpdate = dt => {
    outer.rotationY += dt * 0.009;
    inner.rotationY -= dt * 0.015;
    for (const mesh of meshes) mesh.rotationY += dt * 0.022;
};
const ticker = new Ticker();
ticker.addTick(stage);
let diagnosticElapsed = 250;
ticker.addTick({
    tick(deltaTime): void {
        diagnosticElapsed += deltaTime;
        if (diagnosticElapsed < 250) return;
        diagnosticElapsed %= 250;
        const info = assets.getDiagnostics();
        diagnostics.textContent = `${stage.renderer.backend.toUpperCase()} · ${compressed ? 'GPU compressed' : 'RGBA fallback'}\nResident: ${String(info.residentBytes)} B · evictions: ${String(info.evictions)}\nIn flight: ${String(info.inFlightBytes)} B\n${info.assets.map(asset => `${asset.id}: ${asset.state} / mip ${asset.residentMip === null ? '—' : String(asset.residentMip)}${asset.stall === 'none' ? '' : ` (${asset.stall})`}`).join('\n')}`;
    }
});
const resize = (): void => {
    const { clientWidth: width, clientHeight: height } = container;
    camera.aspect = width / height;
    camera.fov = (360 / Math.PI) * Math.atan(Math.max(0.41, 0.42 / camera.aspect));
    stage.resize(width, height);
};
function destroy(): void {
    if (destroyed) return;
    destroyed = true;
    ticker.stop();
    controls.dispose();
    window.removeEventListener('resize', resize);
    window.removeEventListener('pagehide', onHide);
    window.removeEventListener('pageshow', onShow);
    stage.destroy();
}
function onHide(event: PageTransitionEvent): void {
    if (event.persisted) ticker.stop();
    else destroy();
}
function onShow(event: PageTransitionEvent): void {
    if (event.persisted && !destroyed) {
        resize();
        ticker.start();
    }
}
window.addEventListener('resize', resize);
window.addEventListener('pagehide', onHide);
window.addEventListener('pageshow', onShow);
resize();
ticker.start();

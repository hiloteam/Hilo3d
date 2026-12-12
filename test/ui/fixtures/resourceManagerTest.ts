import * as Hilo3d from '../../../src/Hilo3d';

// Exercise shared-geometry destruction and image release in the browser suite.
// These assertions must also run when no public showcase needs a diagnostics panel.
const backend = new URL(location.href).searchParams.get('backend');
if (backend !== 'webgl2' && backend !== 'webgpu') throw new Error('Missing graphics backend');
const stage = await Hilo3d.Stage.create({
    backend,
    width: 480,
    height: 320,
    container: document.body,
    camera: new Hilo3d.PerspectiveCamera({ aspect: 1.5, near: 0.1, far: 10, z: 3.7 }),
    clearColor: new Hilo3d.Color(0.025, 0.048, 0.08)
});
const { renderer } = stage;
Hilo3d.BasicLoader.disableCache();
const log = document.createElement('pre');
log.id = 'resource-diagnostics';
document.body.append(log);
function render(label: string): void {
    stage.tick(16);
    log.append(`${label} ${JSON.stringify(renderer.resourceManager.getDiagnostics(stage))}\n`);
}
const boxGeometry = new Hilo3d.BoxGeometry();
const colorBox = new Hilo3d.Mesh({
    geometry: boxGeometry,
    material: new Hilo3d.BasicMaterial({ lightType: 'NONE', diffuse: new Hilo3d.Color(0.8, 0, 0) }),
    x: -1
}).addTo(stage);
const colorBox2 = new Hilo3d.Mesh({
    geometry: boxGeometry,
    material: new Hilo3d.BasicMaterial({ lightType: 'NONE', diffuse: new Hilo3d.Color(0, 0.6, 1) })
})
    .setScale(0.5)
    .addTo(stage);
const texture = new Hilo3d.LazyTexture({
    autoLoad: false,
    isImageCanRelease: true,
    src: '/examples/image/UV_Grid_Sm.jpg'
});
await texture.load();
const textureBox = new Hilo3d.Mesh({
    geometry: boxGeometry,
    material: new Hilo3d.BasicMaterial({ lightType: 'NONE', diffuse: texture }),
    x: 1
}).addTo(stage);
render('initial');
for (const [label, mesh] of [
    ['colorBox', colorBox],
    ['colorBox2', colorBox2],
    ['textureBox', textureBox]
] as const) {
    mesh.destroy(renderer, true);
    render(`${label} destroyed`);
}
new Hilo3d.Mesh({
    geometry: new Hilo3d.BoxGeometry(),
    material: new Hilo3d.BasicMaterial({
        lightType: 'NONE',
        diffuse: new Hilo3d.Color(0.1, 0.8, 0.3)
    }),
    rotationX: 25,
    rotationY: 35
}).addTo(stage);
render('post-destroy mesh rendered');
document.body.dataset['resourceDiagnosticsComplete'] = 'true';
window.addEventListener('pagehide', event => {
    if (!event.persisted) stage.destroy();
});

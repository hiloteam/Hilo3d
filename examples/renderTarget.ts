import * as H from '../src/Hilo3d';
import { createExampleContext } from './shared/init';
import { createTexturePreview } from './shared/ScreenMesh';

const { stage, renderer, camera, stats, onDispose } = await createExampleContext({
    camera: { z: 3 },
    controls: { minDistance: 1.6, maxDistance: 6 },
    stage: { renderPipeline: new H.ForwardRenderPipelineFactory() }
});
stats.dispose();

// The same thin, slanted edges hit different sample locations in the two passes.
// Bake the fins once so that only four meshes need drawing in each target.
const wheel = new H.Node();
const fin = new H.BoxGeometry({ width: 0.075, height: 0.62, depth: 0.14 });
const palette = [
    new H.Color(0.12, 0.87, 1),
    new H.Color(0.31, 0.39, 1),
    new H.Color(1, 0.33, 0.3),
    new H.Color(1, 0.82, 0.46)
];
palette.forEach((color, index) => {
    const ring = new H.Geometry({
        vertices: new H.GeometryData(new Float32Array(0), 3),
        indices: new H.GeometryData(new Uint16Array(0), 1)
    });
    for (let j = 0; j < 10; j++) {
        const a = ((index * 10 + j) * Math.PI) / 20;
        const radius = 0.64 + 0.12 * Math.sin(3 * a);
        const blade = new H.Node({
            x: radius * Math.cos(a),
            y: radius * Math.sin(a),
            rotationZ: (a * 180) / Math.PI - 63,
            rotationX: 22
        });
        ring.merge(fin, blade.matrix);
    }
    new H.Mesh({
        geometry: ring,
        material: new H.BasicMaterial({ lightType: 'NONE', diffuse: color })
    }).addTo(wheel);
});

const samples = [1, 4] as const;
const targets = samples.map((sampleCount, index) => {
    const label = `Iris.${String(sampleCount)}`;
    const target = renderer.createRenderTarget({
        width: 1,
        height: 1,
        sampleCount,
        colorAttachments: [{ clearValue: { r: 0.014, g: 0.023, b: 0.057, a: 1 } }],
        depthStencilAttachment: { format: 'depth24plus' },
        label
    });
    createTexturePreview(
        () => target.getColorTexture(),
        { x: index * 0.5, y: 0, width: 0.5, height: 1 },
        label
    ).addTo(stage);
    return target;
});

const magnification = document.querySelector<HTMLInputElement>('#magnification');
if (!magnification) throw new Error('Missing pixel scale control');
const resize = (): void => {
    const zoom = Number(magnification.value);
    const width = Math.max(1, Math.round(renderer.width / (2 * zoom)));
    const height = Math.max(1, Math.round(renderer.height / zoom));
    camera.aspect = width / height;
    camera.fov = (360 / Math.PI) * Math.atan(0.42 / Math.min(1, camera.aspect));
    for (const target of targets) target.resize(width, height);
};
resize();
magnification.addEventListener('input', resize);
window.addEventListener('resize', resize);
stage.onUpdate = dt => {
    wheel.rotationZ += dt * 0.008;
    for (const target of targets) renderer.renderToTarget(target, wheel, camera, false);
};
onDispose(() => {
    magnification.removeEventListener('input', resize);
    window.removeEventListener('resize', resize);
    for (const target of targets) target.destroy();
    wheel.destroy(renderer);
});

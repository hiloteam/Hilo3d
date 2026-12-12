import * as H from '../src/Hilo3d';
import { createExampleContext } from './shared/init';
import { createTexturePreview } from './shared/ScreenMesh';

const { stage, renderer, camera, onDispose, stats } = await createExampleContext({
    stage: {
        clearColor: new H.Color(0.01, 0.02, 0.055),
        renderPipeline: new H.ForwardRenderPipelineFactory()
    },
    camera: { x: 1.8, y: 2.1, z: 5.5 },
    controls: { minDistance: 2, maxDistance: 12 }
});
stats.dispose();
const probe = new H.PerspectiveCamera({ aspect: 1.42, far: 3.7, near: 0.3, x: 2, rotationY: 90 });
const guide = new H.CameraHelper({ camera: probe, color: new H.Color(0.22, 0.74, 1) }).addTo(stage);
const marker = new H.SphereGeometry({ widthSegments: 20, heightSegments: 16 });
const markers = new H.Node().addTo(stage);
for (let i = 0; i < 40; i++) {
    const angle = (i * Math.PI) / 20;
    const color =
        i % 5 === 0
            ? new H.Color(1, 0.85, 0.36)
            : new H.Color(0.98, 0.28 + 0.16 * Math.cos(angle), 0.18 + 0.4 * Math.sin(angle) ** 2);
    new H.Mesh({
        geometry: marker,
        material: new H.BasicMaterial({ diffuse: color, lightType: 'NONE' }),
        frustumTest: true,
        x: 0.68 * Math.sin(2 * angle),
        y: 0.84 * Math.sin(angle),
        z: 1.3 * Math.cos(angle)
    })
        .setScale(i % 5 === 0 ? 0.092 : 0.058)
        .addTo(markers);
}
const target = renderer.createRenderTarget({
    width: 512,
    height: 360,
    colorAttachments: [{ clearValue: { r: 0.027, g: 0.061, b: 0.112, a: 1 } }],
    depthStencilAttachment: { format: 'depth24plus' },
    label: 'Frustum.view'
});
const preview = createTexturePreview(
    () => target.getColorTexture(),
    { x: 0.68, y: 0.68, width: 0.32, height: 0.32 },
    'Frustum.preview'
).addTo(stage);
const fit = (): void => {
    camera.fov = (360 / Math.PI) * Math.atan(Math.max(0.41, 0.5 / camera.aspect));
    probe.aspect = camera.aspect;
};
fit();
window.addEventListener('resize', fit);
onDispose(() => {
    window.removeEventListener('resize', fit);
    target.destroy();
});
let clock = 0;
stage.onUpdate = dt => {
    clock += dt / 1000;
    probe.fov = 47 + 23 * Math.cos(clock * 0.82);
    markers.rotationY = clock * 13;
    preview.visible = guide.visible = false;
    try {
        renderer.renderToTarget(target, stage, probe, false);
    } finally {
        preview.visible = guide.visible = true;
    }
};

import * as Hilo3d from '../src/Hilo3d';
import { createExampleContext } from './shared/init';

const { stage, camera, lifecycle, stats, ticker } = await createExampleContext({
    camera: { z: 3, near: 0.1, far: 30 },
    controls: { minDistance: 1.8, maxDistance: 7 },
    stage: {
        antialias: true,
        clearColor: new Hilo3d.Color(0.004, 0.01, 0.032),
        renderPipeline: new Hilo3d.PostProcessRenderPipelineFactory({
            bloom: { threshold: 0.7, intensity: 0.18 },
            colorUber: { toneMapping: 'aces', exposure: -0.35, vignetteIntensity: 0.45 },
            opaqueTexture: false
        })
    },
    autoStart: false
});
stats.dispose();

async function inspectWireframe(): Promise<void> {
    const model = await new Hilo3d.GLTFLoader().load({ src: './models/Tmall/Tmall.gltf' });
    lifecycle.onDispose(() => {
        model.anim?.destroy();
        model.node.destroy(stage.renderer);
        for (const texture of model.textures) texture.destroy();
    });
    await model.ready;
    if (lifecycle.disposed) return;

    // Preserve the original animated skin; only the material changes. Unlit
    // edges stay legible even on the black regions of the original atlas.
    const edges = new Hilo3d.BasicMaterial({
        lightType: 'NONE',
        diffuse: new Hilo3d.Color(0.06, 1.24, 1.6),
        state: { wireframe: true }
    });
    for (const mesh of model.meshes) mesh.material = edges;
    model.node.setScale(0.0022);
    model.node.addTo(stage);

    const resize = (): void => {
        camera.fov = (Math.atan(0.39 * Math.max(1, innerHeight / innerWidth)) * 360) / Math.PI;
    };
    resize();
    window.addEventListener('resize', resize);
    lifecycle.onDispose(() => {
        window.removeEventListener('resize', resize);
    });
    ticker.start();
}
await inspectWireframe().catch((error: unknown) => {
    if (lifecycle.disposed) return;
    lifecycle.dispose();
    throw error;
});

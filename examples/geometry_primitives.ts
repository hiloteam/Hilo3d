import * as Hilo3d from '../src/Hilo3d';
import { createExampleContext, loadEnvironmentMaps } from './shared/init';
import { environmentMaterialDefaults } from './shared/environment';

const night = new Hilo3d.Color(0.002, 0.007, 0.018);
const { stage, camera, directionLight, ambientLight, onDispose, lifecycle, ticker } =
    await createExampleContext({
        camera: { far: 60, near: 0.1, x: 1.85, y: 2.6, z: 8.9 },
        autoStart: false,
        stage: {
            antialias: true,
            clearColor: night,
            fog: new Hilo3d.Fog({ mode: 'LINEAR', start: 12, end: 25, color: night }),
            renderPipeline: new Hilo3d.PostProcessRenderPipelineFactory({
                bloom: { threshold: 1.6, intensity: 0.13 },
                colorUber: { toneMapping: 'aces', exposure: -0.4, vignetteIntensity: 0.42 },
                opaqueTexture: false
            })
        },
        controls: { enablePan: true, minDistance: 2, maxDistance: 20, maxPolarAngle: Math.PI / 2 }
    });

const fit = (): void => {
    camera.fov = (360 / Math.PI) * Math.atan(Math.max(0.26, 0.39 / camera.aspect));
};
fit();
window.addEventListener('resize', fit);
onDispose(() => {
    window.removeEventListener('resize', fit);
});

async function buildStudy(): Promise<void> {
    const maps = await loadEnvironmentMaps();
    onDispose(() => {
        maps.brdfLUT.destroy();
        maps.diffuseEnvMap.destroy();
        maps.specularEnvMap.destroy();
        maps.skyboxMap.destroy();
    });
    if (lifecycle.disposed) return;

    const reflections = environmentMaterialDefaults(maps);
    function surface(baseColor: Hilo3d.Color, roughness: number, metallic = 0): Hilo3d.PBRMaterial {
        return new Hilo3d.PBRMaterial({
            baseColor,
            roughness,
            metallic,
            ...reflections,
            diffuseEnvIntensity: 0.25,
            specularEnvIntensity: 0.38
        });
    }
    const porcelain = surface(new Hilo3d.Color(0.015, 0.044, 0.088), 0.26, 0.54);
    const blue = surface(new Hilo3d.Color(0.025, 0.037, 0.065), 0.56);
    const jade = surface(new Hilo3d.Color(0.02, 0.65, 0.68), 0.18, 0.81);
    const gold = surface(new Hilo3d.Color(0.89, 0.34, 0.114), 0.24, 0.91);

    // Reuse the box primitive for a stepped display, as well as the suspended cube.
    const box = new Hilo3d.BoxGeometry();
    function block(
        x: number,
        y: number,
        z: number,
        width: number,
        height: number,
        depth: number,
        material: Hilo3d.PBRMaterial
    ): Hilo3d.Mesh {
        const mesh = new Hilo3d.Mesh({ geometry: box, x, y, z, material }).addTo(stage);
        mesh.setScale(width, height, depth);
        return mesh;
    }
    new Hilo3d.Mesh({
        geometry: new Hilo3d.PlaneGeometry({
            width: 70,
            height: 70,
            widthSegments: 28,
            heightSegments: 28
        }),
        material: blue,
        rotationX: -90,
        y: -1.5,
        castShadows: false
    }).addTo(stage);
    block(-1.1, -0.968, 0, 1.8, 1.064, 1.8, porcelain);
    block(-1.1, -0.512, 0, 1.809, 0.031, 1.809, gold);
    block(0.99, -1.28, 0, 2.18, 0.44, 2.16, porcelain);
    block(0.99, -0.96, 0, 1.86, 0.2, 1.84, porcelain);
    block(0.99, -1.124, 0, 2.186, 0.026, 2.166, gold);
    const cube = block(0.99, 0.16, 0, 1.24, 1.24, 1.24, jade);
    cube.rotationZ = 36;

    const sphere = new Hilo3d.SphereGeometry({ radius: 1, widthSegments: 56, heightSegments: 36 });
    new Hilo3d.Mesh({
        geometry: sphere,
        x: -1.1,
        y: 0.29,
        material: gold
    })
        .addTo(stage)
        .setScale(0.73);

    // A wire orbit uses the line topology directly. Each segment references two
    // adjacent vertices, including the final segment back to the first vertex.
    const orbit = new Hilo3d.Geometry({ mode: Hilo3d.constants.LINES });
    const segments = 128;
    for (let i = 0; i < segments; i++) {
        const theta = (2 * Math.PI * i) / segments;
        orbit.addPoints([Math.cos(theta), Math.sin(theta), 0]);
        orbit.addIndices(i, (i + 1) % segments);
    }
    const wire = new Hilo3d.BasicMaterial({
        diffuse: new Hilo3d.Color(1.4, 0.96, 0.37),
        lightType: 'NONE'
    });
    for (const [rotationX, rotationY] of [
        [0, 0],
        [0, 90],
        [0, 180],
        [0, 270],
        [90, 0],
        [-90, 0]
    ] as const) {
        const face = new Hilo3d.Node({ rotationX, rotationY }).addTo(cube);
        for (const radius of [0.26, 0.284]) {
            new Hilo3d.Mesh({ geometry: orbit, material: wire, z: 0.502, castShadows: false })
                .addTo(face)
                .setScale(radius);
        }
        new Hilo3d.Mesh({ geometry: sphere, material: gold, z: 0.5 }).addTo(face).setScale(0.089);
    }
    const halo = new Hilo3d.Node({ x: -1.1, y: 0.29, rotationZ: 18 }).addTo(stage);
    for (const radius of [1.03, 1.08, 1.15]) {
        new Hilo3d.Mesh({ geometry: orbit, material: wire, rotationX: 68, castShadows: false })
            .addTo(halo)
            .setScale(radius);
    }
    new Hilo3d.Mesh({ geometry: sphere, material: jade, x: 1.15 }).addTo(halo).setScale(0.125);
    let elapsed = 0;
    cube.onUpdate = dt => {
        elapsed += dt * 0.001;
        cube.rotationY = 27 + elapsed * 16;
        cube.rotationX = 21 + Math.sin(elapsed) * 8;
        cube.y = 0.35 + Math.sin(elapsed * 1.4) * 0.075;
        halo.rotationY = elapsed * 23 + 197;
    };

    ambientLight.amount = 0.1;
    directionLight.amount = 1.4;
    directionLight.direction.set(-0.8, -1, -0.65);
    directionLight.shadow = {
        width: 1024,
        height: 1024,
        cameraInfo: {
            left: -4,
            right: 4,
            bottom: -4,
            top: 4,
            near: 0.1,
            far: 25,
            x: 8,
            y: 10,
            z: 6.5
        }
    };
    new Hilo3d.PointLight({
        x: -2,
        y: 2,
        z: -2,
        amount: 50,
        range: 10,
        color: new Hilo3d.Color(0.05, 0.4, 1)
    }).addTo(stage);
    new Hilo3d.PointLight({
        x: 2.6,
        y: 2.8,
        z: 3,
        amount: 32,
        range: 10,
        color: new Hilo3d.Color(1, 0.65, 0.34)
    }).addTo(stage);
    new Hilo3d.PointLight({
        x: -2.5,
        y: 1.5,
        z: 2,
        amount: 20,
        range: 8,
        color: new Hilo3d.Color(1, 0.5, 0.27)
    }).addTo(stage);
    ticker.start();
}
await buildStudy().catch((error: unknown) => {
    lifecycle.dispose();
    throw error;
});

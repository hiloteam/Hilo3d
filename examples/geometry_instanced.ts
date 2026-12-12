import * as Hilo3d from '../src/Hilo3d';
import { createExampleContext } from './shared/init';

const { camera, stage, ambientLight, directionLight, onDispose } = await createExampleContext({
    camera: { far: 50, near: 0.1, x: 2.6, y: 3.55, z: 8.5 },
    stage: {
        useInstanced: true,
        clearColor: new Hilo3d.Color(0.004, 0.007, 0.023),
        renderPipeline: new Hilo3d.PostProcessRenderPipelineFactory({
            bloom: { threshold: 0.65, intensity: 0.46 },
            colorUber: { toneMapping: 'aces', exposure: -0.35, vignetteIntensity: 0.33 },
            opaqueTexture: false
        })
    },
    controls: { enablePan: true, minDistance: 2, maxDistance: 20 }
});

const fit = (): void => {
    camera.fov = (360 / Math.PI) * Math.atan(Math.max(0.29, 0.51 / camera.aspect));
};
fit();
window.addEventListener('resize', fit);
onDispose(() => {
    window.removeEventListener('resize', fit);
});

ambientLight.amount = 0.1;
directionLight.amount = 0.76;
directionLight.direction.set(0.6, -1, -0.8);
new Hilo3d.PointLight({
    x: -2,
    y: 2.6,
    z: 0,
    amount: 35,
    range: 8,
    color: new Hilo3d.Color(0.27, 0.94, 1)
}).addTo(stage);
new Hilo3d.PointLight({
    x: 2,
    y: 2.7,
    z: -0.4,
    amount: 30,
    range: 8,
    color: new Hilo3d.Color(1, 0.32, 0.6)
}).addTo(stage);

// Each color band shares a material. All bands share one sphere and vertex buffer.
const geometry = new Hilo3d.SphereGeometry({
    radius: 0.087,
    heightSegments: 10,
    widthSegments: 14
});
const palette = [
    [0.01, 0.78, 0.95],
    [0.005, 0.35, 1],
    [0.047, 0.11, 0.91],
    [0.41, 0.1, 0.94],
    [0.93, 0.11, 0.56],
    [1, 0.29, 0.12],
    [1, 0.72, 0.23]
] as const;
const materials = palette.map(
    ([r, g, b]) =>
        new Hilo3d.PBRMaterial({
            baseColor: new Hilo3d.Color(r, g, b),
            emissionFactor: new Hilo3d.Color(r * 0.12, g * 0.12, b * 0.12),
            metallic: 0.5,
            roughness: 0.23
        })
);
const columns = 37;
const rows = 23;
const wave = new Hilo3d.Node().addTo(stage);
const points: Hilo3d.Mesh[] = [];
for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
        const x = (column - (columns - 1) / 2) * 0.185;
        const z = (row - (rows - 1) / 2) * 0.185;
        const across = column / (columns - 1);
        const depth = row / (rows - 1);
        const band = Math.round((across * 0.78 + depth * 0.22) * (materials.length - 1));
        const material = materials[band];
        if (!material) throw new RangeError('Missing wave band');
        points.push(new Hilo3d.Mesh({ geometry, material, x, z, useInstanced: true }).addTo(wave));
    }
}

// Animate only instance transforms, keeping the geometry and material identities stable.
let time = 0;
wave.onUpdate = deltaTime => {
    time += deltaTime * 0.001;
    for (const point of points) {
        const crest = Math.sin(point.x * 1.35 + point.z * 1.24 - time * 1.3);
        const swell = Math.cos(point.z * 1.78 - point.x * 0.56 + time);
        point.y = crest * 0.65 + swell * 0.39;
        point.setScale(0.79 + crest * 0.17 + swell * 0.08);
    }
};

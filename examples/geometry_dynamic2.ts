import * as Hilo3d from '../src/Hilo3d';
import { createExampleContext } from './shared/init';

const { stage, camera, ambientLight, directionLight, onDispose } = await createExampleContext({
    camera: { y: 0.8, z: 5 },
    stage: {
        antialias: true,
        clearColor: new Hilo3d.Color(0.006, 0.003, 0.029),
        renderPipeline: new Hilo3d.PostProcessRenderPipelineFactory({
            bloom: { threshold: 0.8, intensity: 0.32 },
            colorUber: { toneMapping: 'aces', vignetteIntensity: 0.49 }
        })
    },
    controls: { minDistance: 1.8, maxDistance: 11 }
});
const fit = (): void => {
    camera.fov = (360 / Math.PI) * Math.atan(0.345 / Math.min(1, camera.aspect));
};
fit();
window.addEventListener('resize', fit);
onDispose(() => {
    window.removeEventListener('resize', fit);
});

// Build two faceted crystals from independent triangles. Each face gets a flat normal.
function crystal(sides: number, height: number): Hilo3d.Geometry {
    const geometry = new Hilo3d.Geometry();
    const rim = (i: number): [number, number, number] => {
        const angle = (i * 2 * Math.PI) / sides;
        return [Math.cos(angle), 0, Math.sin(angle)];
    };
    for (let i = 0; i < sides; i++) {
        geometry.addFace([0, height, 0], rim(i + 1), rim(i));
        geometry.addFace([0, -height, 0], rim(i), rim(i + 1));
    }
    return geometry;
}

const forms = [
    { shape: crystal(8, 1.28), color: new Hilo3d.Color(0.22, 0.045, 0.96) },
    {
        shape: new Hilo3d.BoxGeometry({ width: 1.44, height: 1.44, depth: 1.44 }),
        color: new Hilo3d.Color(0.06, 0.64, 1)
    },
    { shape: crystal(4, 1.08), color: new Hilo3d.Color(1, 0.13, 0.32) },
    {
        shape: new Hilo3d.SphereGeometry({ widthSegments: 12, heightSegments: 8 }),
        color: new Hilo3d.Color(0.02, 0.89, 0.48)
    }
];
const material = new Hilo3d.PBRMaterial({ metallic: 0.28, roughness: 0.33 });
const dynamic = new Hilo3d.BoxGeometry({ isStatic: false });
const gem = new Hilo3d.Mesh({ geometry: dynamic, material }).addTo(stage);
// A second rendering of the same buffers makes the change of topology visible.
new Hilo3d.Mesh({
    geometry: dynamic,
    material: new Hilo3d.BasicMaterial({
        lightType: 'NONE',
        diffuse: new Hilo3d.Color(0.44, 1.28, 2.4),
        state: { wireframe: true }
    })
})
    .addTo(gem)
    .setScale(1.004);

function replaceBuffers(index: number): void {
    const form = forms[index];
    const source = form?.shape;
    if (
        !form ||
        !source?.vertices ||
        !source.indices ||
        !source.normals ||
        !dynamic.vertices ||
        !dynamic.indices ||
        !dynamic.normals
    )
        throw new Error('Dynamic geometry requires complete vertex, index and normal buffers');
    dynamic.vertices.data = source.vertices.data;
    dynamic.indices.data = source.indices.data;
    dynamic.normals.data = source.normals.data;
    material.baseColor.copy(form.color);
}
let elapsed = 0;
let index = 0;
replaceBuffers(index);
gem.onUpdate = dt => {
    elapsed += dt;
    if (elapsed >= 1800) {
        elapsed %= 1800;
        index = (index + 1) % forms.length;
        replaceBuffers(index);
    }
    gem.rotationY += dt * 0.025;
    gem.rotationZ = 15 * Math.sin((elapsed / 1800) * Math.PI);
};
ambientLight.amount = 0.42;
directionLight.amount = 2.8;
new Hilo3d.PointLight({
    x: -2.4,
    y: 1,
    z: 0.4,
    amount: 24,
    range: 8,
    color: new Hilo3d.Color(0.12, 0.32, 1)
}).addTo(stage);
new Hilo3d.PointLight({
    x: 2,
    y: -1.1,
    z: 0,
    amount: 26,
    range: 8,
    color: new Hilo3d.Color(1, 0.18, 0.4)
}).addTo(stage);

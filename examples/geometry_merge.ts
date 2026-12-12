import * as Hilo3d from '../src/Hilo3d';
import { createExampleContext } from './shared/init';

const { stage, camera, directionLight, renderer, ticker, onDispose } = await createExampleContext({
    camera: { x: 0, y: 0.45, z: 7 },
    stage: { clearColor: new Hilo3d.Color(0.002, 0.006, 0.018), antialias: true },
    controls: { minDistance: 2, maxDistance: 14 }
});
const fit = (): void => {
    camera.fov = (360 / Math.PI) * Math.atan(0.445 / Math.min(1, camera.aspect));
};
fit();
window.addEventListener('resize', fit);
onDispose(() => {
    window.removeEventListener('resize', fit);
});

// Vertex colors survive the merge, so the finished sculpture only needs one material.
function tint(geometry: Hilo3d.Geometry, r: number, g: number, b: number): Hilo3d.Geometry {
    if (!geometry.vertices) throw new Error('A petal must have vertices');
    const colors = new Float32Array(geometry.vertices.count * 3);
    for (let i = 0; i < colors.length; i += 3) {
        const shade = 0.64 + (geometry.vertices.data[i + 1] ?? 0);
        colors[i] = r * shade;
        colors[i + 1] = g * shade;
        colors[i + 2] = b * shade;
    }
    geometry.colors = new Hilo3d.GeometryData(colors, 3);
    return geometry;
}
const blade = tint(
    new Hilo3d.BoxGeometry({ width: 0.12, height: 0.82, depth: 0.11 }),
    0.03,
    0.63,
    1.0
);
const bead = tint(
    new Hilo3d.SphereGeometry({ radius: 0.085, heightSegments: 10, widthSegments: 14 }),
    1,
    0.59,
    0.12
);
const leaf = tint(new Hilo3d.PlaneGeometry({ width: 0.26, height: 0.65 }), 0.96, 0.2, 0.43);
const combined = tint(new Hilo3d.SphereGeometry({ radius: 0.4 }), 1, 0.36, 0.07);
const metal = new Hilo3d.PBRMaterial({ metallic: 0.4, roughness: 0.29, cullMode: 'none' });
const flower = new Hilo3d.Mesh({ geometry: combined, material: metal, rotationX: -16 }).addTo(
    stage
);

const count = 36;
for (let i = 0; i < count; i++) {
    const theta = (i / count) * Math.PI * 2;
    const length = 1.1 + Math.cos(6 * theta) * 0.33;
    const z = Math.sin(6 * theta) * 0.16;
    function place(
        geometry: Hilo3d.Geometry,
        radius: number,
        depth: number,
        tilt: number
    ): Hilo3d.Mesh {
        return new Hilo3d.Mesh({
            geometry,
            material: metal,
            x: -Math.sin(theta) * radius,
            y: Math.cos(theta) * radius,
            z: depth,
            rotationZ: (theta * 180) / Math.PI,
            rotationY: tilt
        }).addTo(flower);
    }
    const stem = place(blade, 0.4 + length / 2, z, 28);
    stem.scaleY = length / 0.82;
    const tip = place(bead, 0.54 + length, z, 0);
    const petal = place(leaf, 0.98 + length, z - 0.07, 27);
    // The child matrices already map into flower space. Watch drawCount fall
    // as successive petals are baked, without changing the parent's pose.
    ticker.timeout(
        () => {
            for (const child of [stem, tip, petal]) {
                if (!child.geometry) throw new Error('A petal lost its geometry');
                combined.merge(child.geometry, child.matrix);
                child.destroy(renderer);
            }
        },
        850 + i * 90
    );
}

flower.onUpdate = deltaTime => {
    flower.rotationZ += deltaTime * 0.008;
};
directionLight.direction.set(0.2, -0.45, -1);
directionLight.amount = 2.7;
new Hilo3d.PointLight({
    x: -1.1,
    y: 1.15,
    z: 0.9,
    amount: 12,
    range: 6,
    color: new Hilo3d.Color(0.3, 0.8, 1)
}).addTo(stage);
new Hilo3d.PointLight({
    x: 1.4,
    y: -1.1,
    z: 1.2,
    amount: 14,
    range: 6,
    color: new Hilo3d.Color(1, 0.38, 0.32)
}).addTo(stage);

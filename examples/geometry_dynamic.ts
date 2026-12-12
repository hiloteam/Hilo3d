import * as Hilo3d from '../src/Hilo3d';
import { createExampleContext } from './shared/init';

const { stage, camera, directionLight, ambientLight, onDispose } = await createExampleContext({
    camera: { x: 0.95, y: 4.75, z: 3.65 },
    stage: { clearColor: new Hilo3d.Color(0.003, 0.002, 0.018), antialias: true },
    controls: { minDistance: 2.5, maxDistance: 12, target: new Hilo3d.Vector3(0, -0.2, 0) }
});
function fit(): void {
    camera.fov = (360 / Math.PI) * Math.atan(Math.max(0.36, 0.415 / camera.aspect));
}
fit();
window.addEventListener('resize', fit);
onDispose(() => {
    window.removeEventListener('resize', fit);
});

// All triangles meet at vertex zero. Each fold owns its two outer vertices
// so the ridges stay sharp while the center of the star moves.
const paper = new Hilo3d.Geometry({ isStatic: false });
paper.addPoints([0, 1, 0]);
const divisions = 16;
function corner(i: number): [number, number, number] {
    const theta = (i * 2 * Math.PI) / divisions;
    const radius = i % 2 === 0 ? 1.88 : 1.15;
    return [radius * Math.cos(theta), i % 2 === 0 ? -0.27 : 0.14, radius * Math.sin(theta)];
}
for (let i = 0; i < divisions; i++) {
    const edge = paper.addPoints(corner(i + 1), corner(i));
    paper.addIndices(0, edge, edge + 1);
}
const star = new Hilo3d.Mesh({
    geometry: paper,
    material: new Hilo3d.PBRMaterial({
        baseColor: new Hilo3d.Color(1, 0.56, 0.32),
        metallic: 0.36,
        roughness: 0.39,
        cullMode: 'none'
    })
}).addTo(stage);

// Show the edited topology over the lit surface.
new Hilo3d.Mesh({
    geometry: paper,
    material: new Hilo3d.BasicMaterial({
        diffuse: new Hilo3d.Color(1, 0.68, 0.31),
        lightType: 'NONE',
        state: { wireframe: true },
        cullMode: 'none'
    }),
    y: 0.006
}).addTo(star);

const vertices = paper.vertices;
const normals = paper.normals;
if (!vertices || !normals) throw new Error('Missing star attributes');
const center = new Hilo3d.Vector3();
let time = 0;
star.onUpdate = dt => {
    time += dt * 0.001;
    center.set(Math.sin(time) * 0.44, 0.36 + Math.cos(time * 1.65) * 0.82, 0);
    vertices.set(0, center);
    vertices.isDirty = true;
    paper.calculateNormals();
    normals.isDirty = true;
};
ambientLight.amount = 0.28;
directionLight.amount = 2.2;
directionLight.direction.set(0.8, -1, -0.65);
new Hilo3d.PointLight({
    x: -1.7,
    y: 1.1,
    z: 0.65,
    amount: 12,
    range: 6,
    color: new Hilo3d.Color(1, 0.035, 0.19)
}).addTo(stage);
new Hilo3d.PointLight({
    x: 1.45,
    y: 0.8,
    z: -0.4,
    amount: 22,
    range: 6,
    color: new Hilo3d.Color(0.08, 0.14, 1)
}).addTo(stage);

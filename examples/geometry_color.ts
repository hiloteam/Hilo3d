import * as Hilo3d from '../src/Hilo3d';
import { createExampleContext } from './shared/init';

const { stage, camera, onDispose } = await createExampleContext({
    camera: { z: 6 },
    stage: { antialias: true, clearColor: new Hilo3d.Color(0.002, 0.002, 0.014) },
    controls: { minDistance: 2.3, maxDistance: 14 }
});
function fit(): void {
    camera.fov = (360 / Math.PI) * Math.atan(0.37 / Math.min(1, camera.aspect));
}
fit();
window.addEventListener('resize', fit);
onDispose(() => {
    window.removeEventListener('resize', fit);
});

// Bend a subdivided plane into a Möbius ribbon. Three half-turns bring
// each endpoint back to the opposite edge with a matching color.
const segments = 180,
    strips = 18;
const geometry = new Hilo3d.PlaneGeometry({ widthSegments: segments, heightSegments: strips });
const positions = geometry.vertices;
if (!positions) throw new Error('Missing ribbon vertices');
const colors = new Float32Array(positions.count * 3);
const point = new Hilo3d.Vector3();
for (let row = 0; row <= strips; row++) {
    const v = (row / strips) * 2 - 1;
    for (let column = 0; column <= segments; column++) {
        const index = row * (segments + 1) + column;
        const angle = (column / segments) * Math.PI * 2;
        const twist = angle * 1.5;
        const radius = 1.23 + 0.56 * v * Math.cos(twist) + 0.14 * Math.cos(angle * 3);
        point.set(
            radius * Math.cos(angle),
            radius * Math.sin(angle),
            0.56 * v * Math.sin(twist) + 0.36 * Math.sin(angle * 3)
        );
        positions.set(index, point);

        // Only the vertices store color. Each triangle interpolates its three
        // RGB values, with no texture or lighting to obscure the gradient.
        const hue = angle + 0.93 * v * Math.sin(twist);
        const brightness = 0.52 + 0.3 * Math.sin(angle * 3 + v * Math.cos(twist)) + 0.16 * v * v;
        const edge = Math.abs(v) === 1 ? 0.36 : 0;
        colors[3 * index] = edge + brightness * (0.51 + 0.49 * Math.cos(hue));
        colors[3 * index + 1] = edge + brightness * (0.5 + 0.48 * Math.cos(hue - 2.1));
        colors[3 * index + 2] = edge + brightness * (0.69 + 0.64 * Math.cos(hue + 2.1));
    }
}
geometry.colors = new Hilo3d.GeometryData(colors, 3);
const ribbon = new Hilo3d.Mesh({
    geometry,
    rotationX: 31,
    rotationZ: 15,
    material: new Hilo3d.BasicMaterial({ lightType: 'NONE', cullMode: 'none' })
}).addTo(stage);
ribbon.onUpdate = dt => {
    ribbon.rotationZ += dt * 0.012;
};

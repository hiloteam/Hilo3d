import * as Hilo3d from '../src/Hilo3d';
import { createExampleContext } from './shared/init';

const layout = document.querySelector<HTMLSelectElement>('#layout');
const surface = document.querySelector<HTMLSelectElement>('#surface');
if (!layout || !surface) throw new Error('Missing geometry comparison controls.');
const { stage, camera, onDispose } = await createExampleContext({
    camera: { z: 6 },
    stage: { antialias: true, clearColor: new Hilo3d.Color(0.003, 0.004, 0.018) },
    controls: { minDistance: 2, maxDistance: 14 }
});

// Each triangular face selects a horizontal gradient from an eight-row palette.
type Point = [number, number, number];
const positions: number[] = [];
const uvs: number[] = [];
function facet(row: number, a: Point, b: Point, c: Point): void {
    const v = (row + 0.5) / 8;
    for (const side of [-1, 1]) {
        for (const [x, y, z] of [a, b, c]) positions.push(side * x, y, z);
        uvs.push(0.25, v, 0.75, v, 0.55, v);
    }
}
buildFox();
// Palette seams require independent corners. Both layouts share the same triangle order.
const indices = new Hilo3d.GeometryData(
    Uint16Array.from({ length: positions.length / 3 }, (_, i) => i),
    1
);

// Left: each attribute has its own tightly packed array.
const separate = new Hilo3d.Geometry({
    indices,
    vertices: new Hilo3d.GeometryData(new Float32Array(positions), 3),
    uvs: new Hilo3d.GeometryData(new Float32Array(uvs), 2)
});

// Right: one shared buffer, each record is [x, y, z, u, v].
// Stride and attribute offsets are measured in bytes.
const packed = new Float32Array((positions.length / 3) * 5);
for (let i = 0; i < positions.length / 3; i++) {
    packed.set(positions.slice(3 * i, 3 * i + 3), 5 * i);
    packed.set(uvs.slice(2 * i, 2 * i + 2), 5 * i + 3);
}
const view = {
    bufferViewId: Hilo3d.math.generateUUID('fox'),
    stride: 5 * packed.BYTES_PER_ELEMENT
};
const interleaved = new Hilo3d.Geometry({
    indices,
    vertices: new Hilo3d.GeometryData(packed, 3, view),
    uvs: new Hilo3d.GeometryData(packed, 2, { ...view, offset: 3 * packed.BYTES_PER_ELEMENT })
});

function palette(...rows: [string, string][]): Hilo3d.BasicMaterial {
    const swatch = document.createElement('canvas');
    swatch.width = 2;
    swatch.height = 8;
    const ctx = swatch.getContext('2d');
    if (!ctx) throw new Error('Missing palette canvas context.');
    rows.flat().forEach((color, i) => {
        ctx.fillStyle = color;
        ctx.fillRect(i % 2, Math.floor(i / 2), 1, 1);
    });
    const texture = new Hilo3d.Texture({ image: swatch });
    onDispose(() => {
        texture.destroy();
    });
    return new Hilo3d.BasicMaterial({ diffuse: texture, lightType: 'NONE', cullMode: 'none' });
}
const ember = palette(
    ['#ffdf80', '#ff792e'],
    ['#ff9752', '#fb3246'],
    ['#eb543b', '#8c1960'],
    ['#5d1a52', '#ff647c'],
    ['#fff9de', '#f6ac98'],
    ['#ec8da4', '#844368'],
    ['#140820', '#482048'],
    ['#fffbb7', '#ffae1c']
);
const frost = palette(
    ['#aafffa', '#33c5ff'],
    ['#49defc', '#135fee'],
    ['#357ef2', '#5126b6'],
    ['#28227b', '#c481ff'],
    ['#f2fff7', '#94dcff'],
    ['#7fa8ec', '#4653aa'],
    ['#0a092f', '#373079'],
    ['#efffff', '#30ffe0']
);
const edges = new Hilo3d.BasicMaterial({
    lightType: 'NONE',
    cullMode: 'none',
    state: { wireframe: true }
});
const left = new Hilo3d.Mesh({ geometry: separate, material: ember }).addTo(stage);
const right = new Hilo3d.Mesh({ geometry: interleaved, material: frost }).addTo(stage);
const update = (): void => {
    const both = layout.value === 'both';
    const stacked = both && camera.aspect < 1;
    const lines = surface.value === 'wireframe';
    left.visible = layout.value !== 'interleaved';
    right.visible = layout.value !== 'separate';
    left.material = lines ? edges : ember;
    right.material = lines ? edges : frost;
    left.x = both && !stacked ? -1.34 : 0;
    right.x = -left.x;
    left.y = stacked ? 1.31 : 0;
    right.y = stacked ? -1.31 : 0;
    const span = Math.max(stacked ? 0.58 : 0.31, (both && !stacked ? 0.51 : 0.28) / camera.aspect);
    camera.fov = (360 / Math.PI) * Math.atan(span);
};
update();
window.addEventListener('resize', update);
layout.addEventListener('change', update);
surface.addEventListener('change', update);
onDispose(() => {
    window.removeEventListener('resize', update);
    layout.removeEventListener('change', update);
    surface.removeEventListener('change', update);
});
let time = 0;
stage.onUpdate = dt => {
    time += dt * 0.001;
    const angle = Math.sin(time * 0.65) * 16;
    left.rotationY = angle + 8;
    right.rotationY = -angle - 8;
};

// Model half the mask. Mirroring each facet completes both sides.
function buildFox(): void {
    const crown: Point = [0, 0.78, 0.12];
    const ear: Point = [0.36, 0.69, -0.16];
    const tip: Point = [1.04, 1.28, -0.44];
    const side: Point = [0.97, 0.4, -0.28];
    const temple: Point = [0.92, 0.05, -0.13];
    const tuft: Point = [1.12, -0.33, -0.32];
    const jaw: Point = [0.52, -0.74, 0.03];
    const chin: Point = [0, -1.02, 0.33];
    const brow: Point = [0.47, 0.33, 0.53];
    const bridge: Point = [0, 0.13, 0.68];
    const inner: Point = [0.2, -0.13, 0.63];
    const outer: Point = [0.67, 0.12, 0.4];
    const lid: Point = [0.45, -0.16, 0.58];
    const cheek: Point = [0.72, -0.25, 0.41];
    const lip: Point = [0.33, -0.71, 0.61];
    const nose: Point = [0, -0.59, 1.12];
    const snout: Point = [0.16, -0.44, 0.99];
    const muzzle: Point = [0, -0.37, 0.95];
    const back: Point = [0, 0, -0.84];

    facet(3, ear, tip, side);
    facet(6, [0.51, 0.71, -0.14], [0.95, 1.12, -0.32], [0.9, 0.49, -0.19]);
    facet(0, crown, ear, brow);
    facet(1, ear, side, brow);
    facet(2, side, temple, brow);
    facet(1, temple, outer, brow);
    facet(0, crown, bridge, brow);
    facet(1, bridge, brow, inner);
    facet(2, brow, outer, inner);
    facet(6, inner, outer, lid);
    facet(7, [0.32, -0.08, 0.63], [0.51, 0.015, 0.54], [0.43, -0.12, 0.61]);
    facet(2, outer, temple, cheek);
    facet(1, outer, cheek, lid);
    facet(4, cheek, temple, tuft);
    facet(5, cheek, tuft, jaw);
    facet(1, bridge, muzzle, inner);
    facet(2, muzzle, inner, lid);
    facet(4, muzzle, lid, cheek);
    facet(4, muzzle, cheek, snout);
    facet(4, snout, cheek, lip);
    facet(5, lip, cheek, jaw);
    facet(5, lip, jaw, chin);
    facet(4, snout, lip, chin);
    facet(5, nose, snout, chin);
    facet(6, muzzle, snout, nose);
    facet(1, crown, ear, back);
    facet(2, ear, side, back);
    facet(1, side, temple, back);
    facet(2, temple, tuft, back);
    facet(3, tuft, jaw, back);
    facet(5, jaw, chin, back);
}

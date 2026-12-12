import * as Hilo3d from '../src/Hilo3d';
import { createExampleContext } from './shared/init';

const size = 1024;
const tau = 2 * Math.PI;
function surface(): CanvasRenderingContext2D {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not draw the compass');
    return context;
}

// The red channel doubles as height. Brass stands proud of the dark enamel.
function paintCompass(): HTMLCanvasElement {
    const pen = surface();
    pen.translate(size / 2, size / 2);
    pen.scale(1, -1);
    const gold = '#f6b756';
    const ivory = '#ffe7b2';
    const ink = '#03273b';
    function ring(radius: number, width: number, color: string, dashes: number[] = []): void {
        pen.strokeStyle = color;
        pen.lineWidth = width;
        pen.setLineDash(dashes);
        pen.beginPath();
        pen.arc(0, 0, radius, 0, tau);
        pen.stroke();
    }
    function disc(x: number, y: number, radius: number, color: string): void {
        pen.fillStyle = color;
        pen.beginPath();
        pen.arc(x, y, radius, 0, tau);
        pen.fill();
    }
    disc(0, 0, 510, ink);
    ring(492, 31, gold);
    ring(499, 6, ivory);
    ring(461, 13, '#43b9b5');
    ring(460, 14, ivory, [4, (tau * 460) / 144 - 4]);
    ring(439, 5, gold);
    ring(370, 7, gold);
    ring(345, 23, gold, [4, (tau * 345) / 120 - 4]);
    ring(320, 4, gold);
    ring(264, 5, '#42aaaa');
    ring(177, 28, '#228687');
    for (let i = 0; i < 24; i++) {
        pen.rotate(tau / 24);
        disc(0, -405, 11, gold);
        disc(0, -405, 6, ivory);
        for (const side of [-1, 1]) {
            pen.fillStyle = '#73d9c5';
            pen.beginPath();
            pen.ellipse(side * 33, -404, 16, 7, side * 0.6, 0, tau);
            pen.fill();
        }
        pen.strokeStyle = '#4b8a8b';
        pen.lineWidth = 2;
        pen.beginPath();
        pen.moveTo(0, -164);
        pen.lineTo(0, -320);
        pen.stroke();
    }
    // Four long and four short compass points, each split into contrasting facets.
    for (const diagonal of [true, false]) {
        pen.save();
        if (diagonal) pen.rotate(tau / 8);
        for (let i = 0; i < 4; i++) {
            pen.rotate(tau / 4);
            const tip = diagonal ? 272 : 384;
            for (const side of [-1, 1]) {
                pen.fillStyle = diagonal
                    ? side < 0
                        ? '#52e4c9'
                        : '#168585'
                    : side < 0
                      ? ivory
                      : gold;
                pen.beginPath();
                pen.moveTo(0, -tip);
                pen.lineTo(side * 79, -78);
                pen.lineTo(0, 0);
                pen.closePath();
                pen.fill();
                pen.strokeStyle = ink;
                pen.lineWidth = 5;
                pen.stroke();
            }
        }
        pen.restore();
    }
    disc(0, 0, 89, ink);
    ring(76, 12, gold);
    ring(56, 8, ivory);
    disc(0, 0, 41, '#45ffeb');
    disc(-9, -10, 17, '#b8fff9');
    return pen.canvas;
}

// Central differences give the slopes along the two tangent axes, in UV order.
function normalFromHeight(source: HTMLCanvasElement): HTMLCanvasElement {
    const pen = surface();
    pen.filter = 'blur(3px)';
    pen.drawImage(source, 0, 0);
    const heights = pen.getImageData(0, 0, size, size).data;
    const result = pen.createImageData(size, size);
    const row = 4 * size;
    for (let i = 0; i < heights.length; i += 4) {
        const dx = ((heights[i - 4] ?? 0) - (heights[i + 4] ?? 0)) / 54;
        const dy = ((heights[i - row] ?? 0) - (heights[i + row] ?? 0)) / 54;
        const scale = 127.5 / Math.sqrt(dx * dx + dy * dy + 1);
        result.data[i] = 127.5 + dx * scale;
        result.data[i + 1] = 127.5 + dy * scale;
        result.data[i + 2] = 127.5 + scale;
        result.data[i + 3] = 255;
    }
    pen.putImageData(result, 0, 0);
    return pen.canvas;
}

// A shallow brass rim joins the two engraved faces.
function rim(): Hilo3d.Geometry {
    const positions: number[] = [];
    const indices: number[] = [];
    const profile = [
        [0.99, -0.043],
        [1.012, -0.025],
        [1.012, 0.025],
        [0.99, 0.043]
    ] as const;
    for (let i = 0; i <= 128; i++) {
        const angle = (tau * i) / 128;
        for (const [j, [r, z]] of profile.entries()) {
            const n = positions.length / 3;
            positions.push(Math.cos(angle) * r, Math.sin(angle) * r, z);
            if (i && j) indices.push(n - 5, n - 1, n, n - 5, n, n - 4);
        }
    }
    return new Hilo3d.Geometry({
        vertices: new Hilo3d.GeometryData(new Float32Array(positions), 3),
        indices: new Hilo3d.GeometryData(new Uint16Array(indices), 1)
    });
}

const { stage, stats, camera, ambientLight, directionLight, onDispose } =
    await createExampleContext({
        stage: {
            antialias: true,
            clearColor: new Hilo3d.Color(0.004, 0.019, 0.03),
            renderPipeline: new Hilo3d.ForwardRenderPipelineFactory({
                sceneColorFormat: 'rgba16float',
                features: [
                    new Hilo3d.ColorUber({ toneMapping: 'pbr-neutral', vignetteIntensity: 0.34 })
                ]
            })
        },
        camera: { x: 1.16, y: 0.48, z: 3.5 },
        controls: { minDistance: 2, maxDistance: 7, rotateSpeed: 0.48 }
    });
stats.dispose();
const strength = document.querySelector<HTMLInputElement>('#strength');
const readout = document.querySelector<HTMLOutputElement>('#value');
if (!strength || !readout) throw new Error('Missing normal map controls');
const color = paintCompass();
const settings = { minFilter: Hilo3d.constants.LINEAR_MIPMAP_LINEAR };
const baseColorMap = new Hilo3d.Texture({ ...settings, image: color });
const normalMap = new Hilo3d.Texture({ ...settings, image: normalFromHeight(color) });
const face = new Hilo3d.PBRMaterial({
    baseColorMap,
    normalMap,
    metallic: 0.54,
    roughness: 0.32,
    coverage: { mode: 'mask', cutoff: 0.5 }
});
const changeStrength = (): void => {
    face.normalScale = strength.valueAsNumber;
    readout.textContent = `${face.normalScale.toFixed(2)}×`;
};
const fit = (): void => {
    camera.fov = (360 / Math.PI) * Math.atan(Math.max(0.36, 0.328 / camera.aspect));
};
fit();
changeStrength();
strength.addEventListener('input', changeStrength);
window.addEventListener('resize', fit);
onDispose(() => {
    strength.removeEventListener('input', changeStrength);
    window.removeEventListener('resize', fit);
    baseColorMap.destroy();
    normalMap.destroy();
});

// All engraving comes from the sampled normals on two flat, two-triangle faces.
const compass = new Hilo3d.Node({ y: 0.09, rotationZ: -9 }).addTo(stage);
const plane = new Hilo3d.PlaneGeometry({ width: 2, height: 2 });
for (const side of [-1, 1]) {
    new Hilo3d.Mesh({
        geometry: plane,
        material: face,
        z: 0.043 * side,
        rotationY: side < 0 ? 180 : 0
    }).addTo(compass);
}
new Hilo3d.Mesh({
    geometry: rim(),
    material: new Hilo3d.PBRMaterial({
        baseColor: new Hilo3d.Color(0.85, 0.44, 0.11),
        metallic: 0.7,
        roughness: 0.31
    })
}).addTo(compass);
ambientLight.amount = 0.85;
directionLight.amount = 2.8;
const light = new Hilo3d.PointLight({
    range: 5,
    amount: 8,
    color: new Hilo3d.Color(1, 0.84, 0.63),
    z: 0.63
}).addTo(stage);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let angle = 1.3;
light.onUpdate = dt => {
    if (!reduced.matches) angle += dt * 0.00065;
    light.x = Math.cos(angle) * 1.31;
    light.y = Math.sin(angle) * 1.31;
};

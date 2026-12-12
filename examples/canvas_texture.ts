import * as Hilo3d from '../src/Hilo3d';
import { createExampleContext } from './shared/init';

const canvas = document.createElement('canvas');
canvas.width = 960;
canvas.height = 600;
const palette = document.querySelector<HTMLSelectElement>('#palette');
const upload = document.querySelector<HTMLSelectElement>('#upload');
const area = document.querySelector<HTMLOutputElement>('#area');
const context = canvas.getContext('2d', { willReadFrequently: true });
if (!context || !palette || !upload || !area) throw new Error('Missing texture controls.');
const ctx = context;
const { width, height } = canvas;
const horizon = height * 0.8;
const { stage, camera, onDispose } = await createExampleContext({
    camera: { z: 5 },
    stage: { antialias: true, clearColor: new Hilo3d.Color(0.003, 0.002, 0.016) },
    controls: { minDistance: 2, maxDistance: 10, enablePan: true }
});
function fit(): void {
    camera.fov = (360 / Math.PI) * Math.atan(Math.max(0.39, 0.55 / camera.aspect));
}
fit();
window.addEventListener('resize', fit);

// The back of the postcard shows the raw, low-resolution sky on its own.
const { LINEAR, UNSIGNED_BYTE, RGBA8, CLAMP_TO_EDGE } = Hilo3d.constants;
const pixels = new Uint8Array(64 * 64 * 4);
const sky = new Hilo3d.DataTexture({
    data: pixels,
    type: UNSIGNED_BYTE,
    internalFormat: RGBA8,
    minFilter: LINEAR,
    magFilter: LINEAR
});
const landscape = new Hilo3d.Texture({ image: canvas, wrapS: CLAMP_TO_EDGE, wrapT: CLAMP_TO_EDGE });
const geometry = new Hilo3d.PlaneGeometry({ width: 4.8, height: 3 });
// Match the top-left origin of both pixel sources, including subregion uploads.
geometry.uvs = new Hilo3d.GeometryData(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), 2);
const card = new Hilo3d.Mesh({
    geometry,
    y: 0.18,
    material: new Hilo3d.BasicMaterial({ diffuse: sky, lightType: 'NONE', cullMode: 'none' })
}).addTo(stage);
new Hilo3d.Mesh({
    geometry,
    z: 0.003,
    material: new Hilo3d.BasicMaterial({
        diffuse: landscape,
        lightType: 'NONE',
        compositing: { mode: 'alpha-blend', premultiplied: false }
    })
}).addTo(card);

function drawSky(ice: boolean): void {
    for (let y = 0; y < sky.height; y++) {
        for (let x = 0; x < sky.width; x++) {
            const i = (y * sky.width + x) * 4;
            const glow = Math.max(0, 1 - Math.hypot(x - 34, (y - 45) * 0.8) / 45);
            pixels[i] = 9 + (ice ? 38 : 246) * glow ** 2;
            pixels[i + 1] = 8 + (ice ? 238 : 72) * glow ** 2;
            pixels[i + 2] = 40 + 176 * glow;
            pixels[i + 3] = 255;
        }
    }
    sky.needUpdate = true;
}

function gradient(y: number, end: number, ...colors: string[]): CanvasGradient {
    const fill = ctx.createLinearGradient(0, y, 0, end);
    colors.forEach((color, i) => {
        fill.addColorStop(i / (colors.length - 1), color);
    });
    return fill;
}

function drawLandscape(ice: boolean): void {
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#ffffffce';
    for (let i = 1; i < 210; i++) {
        const x = (i * i * 353.71) % width;
        const y = (i * 199.93) % 353;
        const r = i % 13 ? 1 : 4;
        ctx.fillRect(x - r, y, r * 2, 1.5);
        ctx.fillRect(x, y - r, 1.5, r * 2);
    }
    ctx.fillStyle = ice
        ? gradient(88, 148, '#faf7df', '#3176dc')
        : gradient(88, 148, '#ffb890', '#a02c81');
    ctx.beginPath();
    ctx.arc(204, 118, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(504, 270);
    ctx.rotate(-0.32);
    ctx.strokeStyle = ice ? '#b2fff9' : '#ffba9a';
    ctx.lineWidth = 2;
    function rings(angle: number): void {
        for (const r of [0.72, 0.78, 0.79, 0.8, 0.89, 0.9, 0.91, 1]) {
            ctx.beginPath();
            ctx.ellipse(0, 0, 339 * r, 54 * r, 0, angle, angle + Math.PI);
            ctx.stroke();
        }
    }
    rings(Math.PI);
    ctx.fillStyle = ice
        ? gradient(-148, 148, '#fffde5', '#7bfbff', '#3651ef')
        : gradient(-148, 148, '#fffbcf', '#ff986b', '#ff2974');
    ctx.shadowColor = ice ? '#67faff' : '#ff6864';
    ctx.shadowBlur = 60;
    ctx.beginPath();
    ctx.arc(0, 0, 148, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = '#ffffff30';
    for (const y of [-115, -97, -92, -65, -26, -21, 34, 55, 63, 72, 105]) {
        ctx.beginPath();
        ctx.ellipse(0, y, 158, 22, 0, 0, Math.PI);
        ctx.lineWidth = 4 + 3 * Math.sin(y);
        ctx.stroke();
    }
    ctx.restore();
    rings(0);
    ctx.restore();

    // Layer ridges from the distant peaks to the waterline.
    const ridges = ice
        ? ['#419dd1', '#2962a8', '#173b72', '#081431']
        : ['#cf467f', '#8a3398', '#43227d', '#180f43'];
    ridges.forEach((color, layer) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, horizon);
        for (let x = 0; x <= width; x += 3) {
            const t = x / 48 + layer * 1.7;
            const roughness =
                30 * Math.sin(t) +
                12 * Math.cos(t * 2.7) +
                6 * Math.sin(t * 7) +
                2 * Math.sin(t * 22);
            const y = 388 + layer * 32 - 165 * Math.abs(x / 480 - 1) + roughness;
            const tree = layer === 3 && x % 12 === 0 ? 17 + 11 * Math.sin(x * x) : 0;
            ctx.lineTo(x, y - tree);
        }
        ctx.lineTo(width, horizon);
        ctx.fill();
    });
}

function drawWater(time: number, ice: boolean): void {
    ctx.fillStyle = ice
        ? gradient(horizon, height, '#134285', '#050832')
        : gradient(horizon, height, '#622689', '#100839');
    ctx.fillRect(0, horizon, width, height - horizon);
    ctx.fillStyle = ice ? '#5df8ff77' : '#b877ff77';
    for (let i = 0; i < 230; i++) {
        const depth = ((i * 31) % 233) / 233;
        const y = horizon + depth * (height - horizon);
        const x = ((i * i * 571.7) % width) + Math.sin(time * 2 + i) * 12;

        ctx.fillRect(x, y, 5 + 18 * depth, 1.8);
    }
    ctx.fillStyle = ice
        ? gradient(horizon, height, '#fffffa', '#1ce6ff')
        : gradient(horizon, height, '#ffe9b5', '#ff3895');
    for (let i = 0; i < 65; i++) {
        const span = (100 - i * 1.1) * (0.8 + 0.3 * Math.sin(i * i * 2.4 + time * 3));
        const x = 504 + Math.sin(i * 3.4 - time * 2) * 22;
        ctx.fillRect(x - span, horizon + i * 1.85, span * 2, 1.4);
    }
}

let elapsed = 0;
let nextCanvasUpdate = 1000 / 30;
let theme = '';
const refresh = (): void => {
    const ice = palette.value === 'glacier';
    const changed = theme !== palette.value;
    if (changed) {
        theme = palette.value;
        drawSky(ice);
        drawLandscape(ice);
    }
    drawWater(elapsed / 1000, ice);
    if (changed || upload.value === 'full') {
        landscape.needUpdate = true;
    } else {
        // Canvas and texture use the same top-left origin, so only the water needs uploading.
        const image = ctx.getImageData(0, horizon, width, height - horizon);
        landscape.updateSubTexture({
            mipLevel: 0,
            x: 0,
            y: horizon,
            width,
            height: image.height,
            image
        });
    }
    const percent = upload.value === 'full' ? '100%' : '20%';
    if (area.value !== percent) area.value = percent;
};
refresh();
card.onUpdate = dt => {
    elapsed += dt;
    if (elapsed >= nextCanvasUpdate) {
        refresh();
        nextCanvasUpdate = elapsed + 1000 / 30;
    }
    card.rotationY = Math.sin(elapsed * 0.00045) * 10;
};
onDispose(() => {
    window.removeEventListener('resize', fit);
    sky.destroy();
    landscape.destroy();
});

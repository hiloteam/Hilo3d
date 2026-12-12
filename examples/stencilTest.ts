import * as Hilo3d from '../src/Hilo3d';
import { createExampleContext } from './shared/init';

const { stage, stats, onDispose, camera } = await createExampleContext({
    stage: { stencil: true, antialias: true },
    controls: { enabled: false },
    camera: { z: 3, fov: 37 }
});
stats.dispose();

// Draw the same landscape twice, keeping every ridge in register across the boundary.
function landscape(day: boolean): Hilo3d.Texture<HTMLCanvasElement> {
    const canvas = document.createElement('canvas');
    canvas.width = 2048;
    canvas.height = 1024;
    const p = canvas.getContext('2d');
    if (!p) throw new Error('Missing landscape canvas');
    p.translate(1024, 512);
    p.scale(1, -1);
    const gradient = p.createLinearGradient(0, -512, 0, 512);
    gradient.addColorStop(0, day ? '#563776' : '#061029');
    gradient.addColorStop(0.36, day ? '#ff7866' : '#23548b');
    gradient.addColorStop(0.56, day ? '#ffd995' : '#70ccda');
    gradient.addColorStop(0.57, day ? '#ff9c62' : '#246996');
    gradient.addColorStop(1, day ? '#5e214b' : '#05122f');
    p.fillStyle = gradient;
    p.fillRect(-1024, -512, 2048, 1024);

    if (day) {
        const glow = p.createRadialGradient(0, -103, 80, 0, -103, 300);
        glow.addColorStop(0, '#ffdd85');
        glow.addColorStop(1, '#ff983300');
        p.fillStyle = glow;
        p.fillRect(-310, -410, 620, 620);
        p.fillStyle = '#fff9cc';
        p.beginPath();
        p.arc(0, -103, 106, 0, Math.PI * 2);
        p.fill();
    } else {
        for (let i = 0; i < 850; i++) {
            const x = Math.sin(i * 1.782) * 1024;
            const y = -512 + ((i * 113.3) % 538);
            const r = i % 27 === 0 ? 3 : 1;
            p.fillStyle = i % 27 === 0 ? '#ffe5aa' : '#a8dcff';
            p.fillRect(x - r, y, r * 2, 1.4);
            p.fillRect(x, y - r * 1.5, 1.4, r * 3);
        }
    }

    const layers = day ? ['#e57a53', '#bc4355', '#762654'] : ['#507eae', '#235a80', '#113965'];
    layers.forEach((fill, index) => {
        const step = 48 + index * 13;
        p.beginPath();
        p.moveTo(-1024, 72);
        for (let x = -1024; x <= 1120; x += step) {
            const ridge =
                0.5 + Math.abs(Math.sin(x * 0.009 + index * 1.7)) * 0.74 + 0.2 * Math.cos(x * 0.63);
            const valley = Math.min(1, Math.abs(x) / 390);
            p.lineTo(x, -26 + index * 34 - ridge * valley * (206 - index * 41));
        }
        p.lineTo(1120, 72);
        p.closePath();
        p.fillStyle = fill;
        p.fill();
    });
    // Broken horizontal highlights trace the light across the water.
    for (let i = 0; i < 390; i++) {
        const y = 74 + ((i * 33.7) % 435);
        const x = Math.sin(i * i * 0.078) * Math.sqrt(y) * 4;
        p.fillStyle = day ? '#ffedb4bb' : '#76e9ff88';
        p.fillRect(x, y, 3 + 30 * Math.cos(i), 1 + (i % 3));
        p.fillStyle = day ? '#73184455' : '#68c8f34a';
        p.fillRect(910 * Math.sin(i), y, 34 + 24 * Math.sin(i * 2.3), 1.5);
    }

    // Pine silhouettes on the near shore.
    for (const side of [-1, 1]) {
        p.save();
        p.scale(side, 1);
        p.fillStyle = day ? '#361935' : '#071932';
        p.beginPath();
        p.moveTo(110, 338);
        p.lineTo(1024, -4);
        p.lineTo(1024, 512);
        p.lineTo(-85, 512);
        p.fill();
        for (let i = 0; i < 100; i++) {
            const x = 112 + i * 9.3;
            const foot = 350 - 0.375 * (x - 110);
            const height = (0.12 + 0.32 * Math.abs(Math.cos(i * 0.941 + side)) ** 8) * x;
            for (let j = 0; j < 4; j++) {
                const y = foot - height * (1 - j * 0.195);
                const width = height * (0.069 + j * 0.041);
                p.beginPath();
                p.moveTo(x, y);
                p.lineTo(x - width, y + height * 0.36);
                p.lineTo(x + width, y + height * 0.36);
                p.fill();
            }
        }
        p.restore();
    }
    p.strokeStyle = day ? '#48223c' : '#afdaf1';
    p.lineWidth = 3;
    for (let i = 0; i < 7; i++) {
        const x = -170 + i * 32;
        const y = -175 - 50 * Math.sin(i * 0.81);
        p.beginPath();
        p.moveTo(x - 11, y - 6);
        p.quadraticCurveTo(x - 1, y - 5, x, y + 2);
        p.quadraticCurveTo(x + 3, y - 6, x + 11, y - 8);
        p.stroke();
    }
    const texture = new Hilo3d.Texture({
        image: canvas,
        minFilter: Hilo3d.constants.LINEAR_MIPMAP_LINEAR
    });
    onDispose(() => texture.destroy());
    return texture;
}

// Pass 1 stamps a circular area into the stencil attachment. The two full-size
// landscape planes then read complementary values without modifying the stencil.
function stencil(reference: number, write = false): Hilo3d.MaterialStencilState {
    const face: Hilo3d.MaterialStencilFaceState = {
        compare: write ? 'always' : 'equal',
        failOp: 'keep',
        depthFailOp: 'keep',
        passOp: write ? 'replace' : 'keep'
    };
    return { front: face, back: face, reference, readMask: 0xff, writeMask: write ? 0xff : 0 };
}
const aperture = new Hilo3d.Mesh({
    geometry: new Hilo3d.SphereGeometry({ widthSegments: 84, heightSegments: 64 }),
    material: new Hilo3d.BasicMaterial({
        lightType: 'NONE',
        diffuse: new Hilo3d.Color(1, 0.6, 0.3),
        state: { depthTest: false, depthWrite: false, stencil: stencil(1, true) }
    }),
    scaleZ: 0.001,
    renderOrder: 0
}).addTo(stage);

const plane = new Hilo3d.PlaneGeometry({ width: 4, height: 2 });
for (const reference of [0, 1]) {
    new Hilo3d.Mesh({
        geometry: plane,
        renderOrder: 1 + reference,
        material: new Hilo3d.BasicMaterial({
            lightType: 'NONE',
            diffuse: landscape(reference === 1),
            state: { depthTest: false, depthWrite: false, stencil: stencil(reference) }
        })
    }).addTo(stage);
}

const opening = document.querySelector<HTMLInputElement>('#opening');
if (!opening) throw new Error('Missing aperture control');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let elapsed = 0;
aperture.onUpdate = dt => {
    if (!reduced.matches) elapsed += dt;
    const radius = Math.max(0.0001, opening.valueAsNumber);
    aperture.scaleX = radius;
    aperture.scaleY = radius;
    aperture.x = Math.sin(elapsed * 0.00048) * 0.13 * Math.min(1, camera.aspect);
};
const fit = (): void => {
    camera.fov = (360 / Math.PI) * Math.atan(Math.min(1, 2 / camera.aspect) / 3);
};
fit();
window.addEventListener('resize', fit);
onDispose(() => {
    window.removeEventListener('resize', fit);
});

import * as H from '../src/Hilo3d';
import { createExampleContext } from './shared/init';

const { stage, camera, onDispose } = await createExampleContext({
    camera: { z: 3 },
    controls: { enableRotate: false, minDistance: 2, maxDistance: 3.5 },
    stage: {
        renderPipeline: new H.ForwardRenderPipelineFactory({ sceneColorFormat: 'rgba16float' })
    }
});

const turn = Math.PI * 2;
function surface(size: number): CanvasRenderingContext2D {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const pen = canvas.getContext('2d');
    if (!pen) throw new Error('A 2D canvas is required to draw the atlas.');
    return pen;
}

function glow(
    pen: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    color: string
): void {
    const circle = pen.createRadialGradient(x, y, 0, x, y, radius);
    circle.addColorStop(0, color);
    circle.addColorStop(1, 'transparent');
    pen.fillStyle = circle;
    pen.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

// Water, ripples and flowers are drawn once, separately from the animation atlas.
const pond = surface(2048);
pond.translate(1024, 1024);
pond.fillStyle = '#030e25';
pond.fillRect(-1024, -1024, 2048, 2048);
glow(pond, 0, 0, 1040, '#065785');
glow(pond, -260, -260, 700, '#008697');
glow(pond, 210, 250, 570, '#026a76');
for (let i = 0; i < 440; i++) {
    const x = Math.cos(i * 39) * 966;
    const y = Math.sin(i * 86) * 905;
    const r = 1 + (i % 4);
    if (i % 4 === 0) glow(pond, x, y, 22, '#53f4ff5e');
    pond.fillStyle = i % 5 === 0 ? '#ffd485bf' : '#74e7f579';
    pond.beginPath();
    pond.arc(x, y, r / 2, 0, turn);
    pond.fill();
}
for (let i = 0; i < 70; i++) {
    const a = i * 2.47;
    pond.beginPath();
    pond.arc(0, 0, 157 + i * 4.3, a, a + 0.38 + (i % 6) * 0.14);
    pond.lineWidth = i % 5 === 0 ? 2.8 : 1.1;
    pond.strokeStyle = i % 9 === 0 ? '#eecb8299' : '#79f6ff50';
    pond.stroke();
}
function waterLily(x: number, y: number, size: number, flower: boolean): void {
    pond.save();
    pond.translate(x, y);
    pond.scale(size, size);
    pond.rotate(x);
    glow(pond, 4, 12, 148, '#001334');
    const leaf = pond.createLinearGradient(-52, -64, 50, 69);
    leaf.addColorStop(0, '#20a491');
    leaf.addColorStop(1, '#094763');
    pond.fillStyle = leaf;
    pond.strokeStyle = '#6ffacf70';
    pond.beginPath();
    pond.moveTo(0, 0);
    pond.arc(0, 0, 80, 0.18, turn - 0.18);
    pond.closePath();
    pond.fill();
    pond.stroke();
    pond.strokeStyle = '#7effdb38';
    for (let i = 1; i <= 15; i++) {
        pond.rotate(turn / 16);
        pond.beginPath();
        pond.moveTo(0, 0);
        pond.quadraticCurveTo(56, -5, 77, 2);
        pond.stroke();
    }
    if (flower) {
        glow(pond, 0, 0, 135, '#ff93bf99');
        for (let i = 0; i < 18; i++) {
            pond.rotate(2.4);
            const length = 89 - 2.6 * i;
            const petal = pond.createLinearGradient(0, 0, length, 0);
            petal.addColorStop(0, '#c63277');
            petal.addColorStop(0.52, '#ff96be');
            petal.addColorStop(1, '#fff6e0');
            pond.fillStyle = petal;
            pond.beginPath();
            pond.moveTo(0, 0);
            pond.bezierCurveTo(14, -25, length * 0.72, -19, length, 0);
            pond.bezierCurveTo(length * 0.72, 19, 14, 25, 0, 0);
            pond.fill();
        }
        glow(pond, 0, 0, 30, '#ffbf57');
        pond.fillStyle = '#ffec8e';
        pond.beginPath();
        pond.arc(0, 0, 12, 0, turn);
        pond.fill();
    }
    pond.restore();
}
for (const side of [-1, 1]) {
    waterLily(626 * side, -173 * side, 1.66, false);
    waterLily(673 * side, -382 * side, 1.22, true);
    waterLily(374 * side, -448 * side, 0.6, false);
    waterLily(477 * side, -314 * side, 1.14, true);
    waterLily(553 * side, 270 * side, 1.5, false);
    waterLily(436 * side, 343 * side, 0.7, false);
    waterLily(673 * side, 173 * side, 0.67, true);
    waterLily(118 * side, 594 * side, 1.48, true);
    waterLily(280 * side, 563 * side, 0.84, false);
}

const cells = 4;
const tile = 512;
const atlas = surface(cells * tile);
function koi(phase: number, warm: boolean): void {
    const sway = Math.sin(phase);
    const wave = Math.sin(phase + 1.4);
    const accent = warm ? '#e93412' : '#114e98';
    const edge = warm ? '#ffbd59' : '#86eeff';
    const ink = warm ? '#aa1d19' : '#07396b';
    atlas.save();
    atlas.translate(-86 + 4 * wave, -40 + 6 * sway);
    atlas.rotate(0.42 + wave * 0.05);
    function fin(path: Path2D, x: number, y: number): void {
        const silk = atlas.createLinearGradient(0, 0, x, y);
        silk.addColorStop(0, accent);
        silk.addColorStop(0.57, edge);
        silk.addColorStop(1, '#fffffad6');
        atlas.fillStyle = silk;
        atlas.fill(path);
        atlas.strokeStyle = '#fffacfbb';
        atlas.lineWidth = 1.25;
        atlas.stroke(path);
    }
    // Long caudal lobes undulate out of phase with the pectoral fins.
    atlas.save();
    atlas.translate(-10 + sway * 12, 124);
    atlas.rotate(-0.82 + wave * 0.29);
    fin(new Path2D('M-9 -12 Q-55 21 -25 116 Q-7 80 4 46 Q25 92 55 102 Q28 18 11 -10Z'), -7, 106);
    for (const side of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
            atlas.beginPath();
            atlas.moveTo(0, 0);
            atlas.quadraticCurveTo(
                side * (12 + i * 7),
                37,
                side * (side === 1 ? 40 : 24),
                81 + i * 5
            );
            atlas.stroke();
        }
    }
    atlas.restore();
    for (const side of [-1, 1]) {
        atlas.save();
        atlas.scale(side, 1);
        atlas.translate(30, 2);
        atlas.rotate(-0.1 + sway * 0.22);
        fin(new Path2D('M-9 -20 C24 -14 56 5 57 67 C30 48 -3 47 -9 14Z'), 36, 58);
        for (let i = 0; i < 5; i++) {
            atlas.beginPath();
            atlas.moveTo(0, 0);
            atlas.quadraticCurveTo(24 + i * 4, 8 - i, 44 + i * 3, 50 + i * 3);
            atlas.stroke();
        }
        atlas.restore();
    }
    const tail = -13 + sway * 12;
    const body = new Path2D();
    body.moveTo(0, -98);
    body.bezierCurveTo(46, -98, 64, -10, 31, 48);
    body.quadraticCurveTo(tail + 6, 101, tail + 12, 131);
    body.quadraticCurveTo(tail, 138, tail - 10, 131);
    body.quadraticCurveTo(tail - 1, 100, -36, 51);
    body.bezierCurveTo(-62, -5, -48, -98, 0, -98);
    const pearl = atlas.createLinearGradient(-47, 0, 49, 0);
    pearl.addColorStop(0, edge);
    pearl.addColorStop(0.32, '#fffdf2');
    pearl.addColorStop(0.76, warm ? '#fff1c7' : '#d0f7ff');
    pearl.addColorStop(1, edge);
    atlas.fillStyle = pearl;
    atlas.fill(body);
    atlas.save();
    atlas.clip(body);
    const lacquer = atlas.createLinearGradient(-41, 0, 45, 0);
    lacquer.addColorStop(0, ink);
    lacquer.addColorStop(0.55, warm ? '#ff702a' : '#1aaacc');
    lacquer.addColorStop(1, accent);
    atlas.fillStyle = lacquer;
    atlas.fill(
        new Path2D(
            'M-40 -95 Q36 -122 21 -56 Q17 -39 -15 -45 Q-41 -42 -40 -95 M10 -29 Q50 -60 57 15 Q24 40 2 12 Q-15 -6 10 -29 M-59 -22 Q14 -14 4 33 Q2 62 -32 44Z M0 62 Q37 37 33 88 L-13 94 Q-35 63 0 62 M-25 116 Q-2 103 22 113 L22 136 H-28Z'
        )
    );
    atlas.strokeStyle = '#fffce456';
    atlas.lineWidth = 1;
    for (let row = 0; row < 14; row++) {
        for (let col = -4; col < 4; col++) {
            atlas.beginPath();
            atlas.arc(12 * col + 6 * (row % 2), row * 8 - 18, 7, 0.36, 2.78);
            atlas.stroke();
        }
    }
    atlas.restore();
    for (const side of [-1, 1]) {
        atlas.fillStyle = ink;
        atlas.beginPath();
        atlas.ellipse(side * 35, -57, 5, 9, -side * 0.39, 0, turn);
        atlas.fill();
        atlas.fillStyle = 'white';
        atlas.beginPath();
        atlas.arc(side * 35, -60, 2.5, 0, turn);
        atlas.fill();
        atlas.strokeStyle = edge;
        atlas.beginPath();
        atlas.moveTo(side * 14, -93);
        atlas.quadraticCurveTo(side * 66, -111, side * 60, -45);
        atlas.stroke();
    }
    atlas.restore();
}

for (let i = 0; i < cells * cells; i++) {
    atlas.save();
    atlas.translate(((i % cells) + 0.5) * tile, (Math.floor(i / cells) + 0.5) * tile);
    const phase = (turn * i) / (cells * cells);
    koi(phase, true);
    atlas.rotate(Math.PI);
    koi(phase + 1.1, false);
    atlas.restore();
}

const geometry = new H.PlaneGeometry();
geometry.uvs = new H.GeometryData(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), 2);
const waters = new H.Texture({ image: pond.canvas });
const sheet = new H.Texture({ image: atlas.canvas });
const backdrop = new H.Mesh({
    geometry,
    material: new H.BasicMaterial({ lightType: 'NONE', diffuse: waters }),
    z: -0.08
}).addTo(stage);
const mat = new H.BasicMaterial({
    lightType: 'NONE',
    diffuse: {
        texture: sheet,
        transform: new H.Matrix3().set(1 / cells, 0, 0, 0, 1 / cells, 0, 0, 0, 1)
    },
    compositing: { mode: 'alpha-blend', premultiplied: false }
});
const rect = new H.Mesh({ geometry, material: mat }).setScale(2.05).addTo(stage);
function fit(): void {
    const span = Math.max(2, 1.88 / camera.aspect);
    camera.fov = (360 / Math.PI) * Math.atan(span / 6);
    backdrop.setScale(Math.max(4.1, 1.23 * span * Math.max(1, camera.aspect)));
}
fit();
window.addEventListener('resize', fit);

// Close the cycle on frame zero so every tile gets the same exposure.
const keyTime: number[] = [];
const states: number[] = [];
const cellSize = 1 / cells;
for (let i = 0; i <= cells * cells; i++) {
    const frame = i % (cells * cells);
    keyTime.push(i / 12);
    states.push(
        (frame % cells) * cellSize,
        Math.floor(frame / cells) * cellSize,
        cellSize,
        cellSize
    );
}

const anim = new H.Animation({
    rootNode: rect,
    resolveBinding(node, property) {
        if (node !== rect || property !== 'custom:uv') throw new Error('Unknown sprite binding');
        const slot = mat.getTextureSlot('diffuse');
        const transform = slot?.transform;
        if (!transform) throw new Error('UV transform missing');
        return {
            reference: [0, 0, cellSize, cellSize],
            write(value) {
                transform.set(
                    value[2] ?? 1,
                    0,
                    0,
                    0,
                    value[3] ?? 1,
                    0,
                    value[0] ?? 0,
                    value[1] ?? 0,
                    1
                );
                mat.invalidateData();
            }
        };
    },
    clips: [
        new H.AnimationClip({
            name: 'swim',
            tracks: [
                new H.AnimationTrack({
                    interpolation: 'STEP',
                    target: rect.animationId,
                    times: keyTime,
                    values: states,
                    components: 4,
                    property: 'custom:uv'
                })
            ]
        })
    ]
});
rect.setAnim(anim);
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    anim.play();
    rect.onUpdate = dt => {
        rect.rotationZ -= dt * 0.009;
    };
}
onDispose(() => {
    window.removeEventListener('resize', fit);
    anim.destroy();
    waters.destroy();
    sheet.destroy();
});

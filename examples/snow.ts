import * as Hilo3d from '../src/Hilo3d';
import { createExampleContext } from './shared/init';

const { stage, camera, orbitControls, onDispose } = await createExampleContext({
    camera: { far: 6000, near: 1, z: 1000, fov: 42 },
    stage: {
        useInstanced: true,
        renderPipeline: new Hilo3d.ForwardRenderPipelineFactory({ sceneColorFormat: 'rgba16float' })
    },
    controls: { minDistance: 850, maxDistance: 1100, rotateSpeed: 0.28 }
});

let seed = 74138;
function sample(): number {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
}

// Paint one distant, moonlit valley. Only the instanced snow moves each frame.
const scene = document.createElement('canvas');
scene.width = 2560;
scene.height = 1440;
const drawing = scene.getContext('2d');
if (!drawing) throw new Error('The valley requires a 2D canvas.');
const pen = drawing;
const { width, height } = scene;
const turn = Math.PI * 2;
function gradient(y: number, end: number, ...colors: string[]): CanvasGradient {
    const paint = pen.createLinearGradient(0, y, 0, end);
    colors.forEach((color, i) => {
        paint.addColorStop(i / (colors.length - 1), color);
    });
    return paint;
}
function light(x: number, y: number, r: number, color: string): void {
    const paint = pen.createRadialGradient(x, y, 0, x, y, r);
    paint.addColorStop(0, color);
    paint.addColorStop(1, `${color.slice(0, 7)}00`);
    pen.fillStyle = paint;
    pen.fillRect(x - r, y - r, r * 2, r * 2);
}
function shape(fill: string | CanvasGradient, path: string): void {
    pen.fillStyle = fill;
    pen.fill(new Path2D(path));
}
function oval(x: number, y: number, w: number, h: number, fill: string): void {
    pen.fillStyle = fill;
    pen.beginPath();
    pen.ellipse(x, y, w, h, 0, 0, turn);
    pen.fill();
}

pen.fillStyle = gradient(0, 890, '#020a2b', '#182368', '#37559f', '#93d5fb');
pen.fillRect(0, 0, width, height);
light(1170, 370, 650, '#087dd0');
pen.globalCompositeOperation = 'lighter';
// Transparent vertical brush strokes trace the folds of two aurora curtains.
for (const side of [-1, 1]) {
    const ribbon = gradient(-330, 0, '#5939ff00', '#9c69ff29', '#20ffbb8c', '#62ffe300');
    for (let x = 0; x < width; x += 2) {
        const t = (x - 1280) / 380;
        const y = 364 + side * (192 * Math.sin(t + 0.53) + 55 * Math.cos(t * 2.3) + 65 * t);
        pen.save();
        pen.translate(x, y);
        pen.transform(1, 0, 0.19 * side, 0.86 + sample() * 0.31, 0, 0);
        pen.globalAlpha = 0.065 + 0.091 * sample();
        pen.fillStyle = ribbon;
        pen.fillRect(0, -330, 9, 331);
        pen.restore();
    }
}
for (let i = 0; i < 680; i++) {
    const x = sample() * width;
    const y = sample() * 725;
    const r = 0.45 + sample() * 1.65;
    oval(x, y, r, r, '#b5d8ffa2');
    if (i % 15 === 0) {
        light(x, y, 17, '#48baff');
        oval(x, y, 1, 7, '#d5faff');
        oval(x, y, 5, 1, '#d5faff');
    }
}
light(1370, 380, 360, '#99dcffae');
light(1370, 380, 153, '#fef6d8bf');
pen.globalCompositeOperation = 'source-over';
oval(1370, 380, 109, 109, '#fffbe5');
for (let i = 0; i < 27; i++) {
    const angle = sample() * turn;
    const radius = sample() * 94;
    const r = 4 + sample() * 11;
    oval(1370 + Math.cos(angle) * radius, 380 + Math.sin(angle) * radius, r, r, '#7dc2f714');
}

function pine(x: number, y: number, size: number, distant = false): void {
    pen.save();
    pen.translate(x, y);
    pen.scale(size, size);
    if (!distant) oval(0, 0, 51, 6, '#19376e8f');
    pen.fillStyle = '#0c214a';
    pen.fillRect(-4, -38, 8, 38);
    for (let i = 0; i < 6; i++) {
        pen.save();
        pen.translate(0, -24 - i * 22);
        pen.scale(1 - i * 0.117, 1 - i * 0.052);
        shape(
            distant ? '#234886' : '#061d4c',
            'M0 -63 Q15 -24 51 3 Q17 11 0 4 Q-9 11 -47 5 Q-16 -22 0 -63'
        );
        shape(
            distant ? '#598adb' : '#3666ac',
            'M0 -66 Q8 -33 50 0 Q25 -3 18 -9 Q22 -2 17 1 L-3 -5 L-21 1 L-14 -6 Q-22 2 -49 1 Q-13 -27 0 -66'
        );
        if (!distant)
            shape(
                '#9edef5',
                'M0 -65 Q-13 -25 -48 0 Q-29 -7 -21 -15 Q-19 -8 -5 -17 L3 -33 L18 -22Z'
            );
        pen.restore();
    }
    pen.restore();
}
for (let layer = 0; layer < 3; layer++) {
    pen.fillStyle = gradient(
        480,
        900,
        ['#628ede', '#295798', '#112955'][layer] ?? '#112955',
        '#7fb9ed'
    );
    pen.beginPath();
    pen.moveTo(0, 970);
    for (let x = 0; x <= width; x += 4) {
        const t = x / 135 + layer * 2;
        const y =
            650 +
            layer * 113 +
            Math.sin(t) * 64 +
            Math.cos(t * 2.35) * 35 +
            sample() * 16 -
            Math.abs(x - 1280) * 0.15;
        pen.lineTo(x, y);
    }
    pen.lineTo(width, 970);
    pen.fill();
}
for (let row = 0; row < 2; row++) {
    for (let x = 0; x < width; x += 11 + sample() * 20) {
        pine(
            x,
            910 + row * 55 - Math.abs(x - 1280) * 0.061,
            0.54 + sample() * 0.53 + 0.24 * row,
            true
        );
    }
}

shape(
    gradient(875, 1440, '#9dcaf9', '#6282d7', '#1d407e'),
    'M0 875 Q710 833 1119 912 T2560 816 V1440 H0Z'
);
shape(
    gradient(984, 1470, '#8eafff', '#365aab', '#0b1a41'),
    'M0 1050 Q1119 861 1560 1045 T2560 863 V1440 H0Z'
);
shape(
    gradient(950, 1440, '#eff8ff', '#739fe5', '#1f4481'),
    'M1240 918 Q906 1000 1325 1095 Q1699 1208 763 1440 H1521 Q1935 1186 1330 1058 Q977 977 1277 918Z'
);

function cabin(x: number, y: number, s: number): void {
    pen.save();
    pen.translate(x, y);
    pen.scale(s, s);
    oval(30, 10, 294, 33, '#29447888');
    pen.fillStyle = '#382440';
    pen.fillRect(106, -302, 40, 130);
    pen.fillStyle = '#e1f6ff';
    pen.fillRect(99, -311, 55, 16);
    for (let i = 0; i < 11; i++) {
        light(122 - Math.sin(i * 0.5) * 21, -330 - i * 17, 20 + 4 * i, '#d4efff38');
    }
    shape('#43243d', 'M-176 0 V-132 L-67 -286 L49 -139 V0Z');
    pen.fillStyle = '#211a3d';
    pen.fillRect(45, -141, 153, 141);
    for (let line = 0; line < 8; line++) {
        pen.fillStyle = '#120e373d';
        pen.fillRect(-176, -16 * line, 374, 5);
    }
    shape('#1d214d', 'M-210 -117 L-66 -308 H102 L232 -117 H45 L-67 -248 L-161 -117Z');
    shape(
        gradient(-314, -128, '#e2fbff', '#7496d9'),
        'M-213 -134 L-67 -320 L105 -320 L237 -137 Q219 -117 174 -132 Q125 -108 76 -134 Q37 -115 18 -136 L-68 -278 L-171 -128Z'
    );
    shape(
        '#f3faff',
        'M-220 -130 L-75 -314 Q-69 -327 -57 -312 L46 -148 Q58 -118 22 -135 L-67 -273 L-193 -123Z'
    );
    shape(
        '#d4e8ff',
        'M-177 0 Q-138 -14 -96 -3 L-96 4 H-177Z M-31 5 Q-3 -19 49 -8 Q140 -14 201 0 L201 8Z'
    );
    pen.fillStyle = '#1d1737';
    pen.fillRect(-97, -107, 63, 110);
    for (const [wx, wy] of [
        [-65, -158],
        [-132, -67],
        [4, -67],
        [91, -68],
        [155, -68]
    ] as const) {
        light(wx, wy, 101, '#ffa537b5');
        pen.fillStyle = '#ffe38f';
        pen.fillRect(wx - 18, wy - 25, 36, 50);
        pen.fillStyle = '#d36839';
        pen.fillRect(wx - 2, wy - 25, 4, 50);
        pen.fillRect(wx - 18, wy - 3, 36, 4);
        pen.fillStyle = '#c0d9ff';
        pen.fillRect(wx - 24, wy + 25, 48, 6);
        light(wx, wy, 55, '#ffba5778');
    }
    pen.fillStyle = '#f59d43';
    pen.fillRect(-88, -92, 45, 84);
    light(-66, -48, 130, '#ff9b3da3');
    light(-66, -23, 55, '#ffe290cb');
    for (let i = 0; i < 18; i++) {
        const lx = 41 + i * 10;
        const ly = -126 + 8 * Math.sin((i / 17) * Math.PI);
        light(lx, ly, 20, '#ff9152');
        oval(lx, ly, 3.3, 4.3, '#fff1ab');
    }
    pen.restore();
}
cabin(809, 914, 0.46);
cabin(1670, 914, 0.42);
cabin(1280, 943, 1.02);
for (const side of [-1, 1]) {
    for (let i = 0; i < 13; i++) {
        const x = 1280 + side * (287 + i * 89);
        const y = 966 + i * 33 + sample() * 62;
        pine(x, y, 0.82 + sample() * 1.46 + i * 0.176);
    }
}
for (const [x, y, s] of [
    [1096, 1032, 0.8],
    [1453, 1100, 1],
    [1182, 1230, 1.4],
    [1571, 1268, 1.67]
] as const) {
    pen.save();
    pen.translate(x, y);
    pen.scale(s, s);
    oval(0, 0, 42, 8, '#24306a6e');
    light(0, -3, 94, '#ffb2708a');
    pen.fillStyle = '#12183d';
    pen.fillRect(-5, -103, 10, 104);
    pen.fillStyle = '#ffcf70';
    pen.fillRect(-12, -109, 24, 32);
    shape('#08153a', 'M-23 -107 L0 -127 L23 -107Z');
    light(0, -91, 85, '#ffa329c4');
    light(0, -91, 27, '#fff8bc');
    pen.restore();
}

const valley = new Hilo3d.Texture({ image: scene });
const screen = new Hilo3d.PlaneGeometry();
screen.uvs = new Hilo3d.GeometryData(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), 2);
const backdrop = new Hilo3d.Mesh({
    geometry: screen,
    material: new Hilo3d.BasicMaterial({ lightType: 'NONE', diffuse: valley })
}).addTo(stage);
function fit(): void {
    backdrop.quaternion.copy(camera.quaternion);
    backdrop.position.copy(camera.position).scale(-2);
    backdrop.setScale(Math.max(4693, camera.aspect * 2640), 2640, 1);
}
fit();
orbitControls.onChange = fit;
window.addEventListener('resize', fit);

function createSnowflakeTexture(size = 32): Hilo3d.Texture<Uint8Array> {
    const pixels = new Uint8Array(size * size * 4);
    const center = (size - 1) / 2;
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const distance = Math.hypot(x - center, y - center) / center;
            const alpha = Math.max(0, Math.min(175, Math.round((1 - distance) ** 3 * 210)));
            const offset = (y * size + x) * 4;
            pixels[offset] = 255;
            pixels[offset + 1] = 255;
            pixels[offset + 2] = 255;
            pixels[offset + 3] = alpha;
        }
    }
    return new Hilo3d.Texture({
        image: pixels,
        width: size,
        height: size,
        internalFormat: Hilo3d.constants.RGBA8,
        format: Hilo3d.constants.RGBA,
        type: Hilo3d.constants.UNSIGNED_BYTE,
        wrapS: Hilo3d.constants.CLAMP_TO_EDGE,
        wrapT: Hilo3d.constants.CLAMP_TO_EDGE
    });
}

const geometry = new Hilo3d.Geometry({
    mode: Hilo3d.constants.TRIANGLES,
    vertices: new Hilo3d.GeometryData(
        new Float32Array([-0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5]),
        2
    ),
    uvs: new Hilo3d.GeometryData(new Float32Array([0, 1, 1, 1, 1, 0, 0, 0]), 2),
    indices: new Hilo3d.GeometryData(new Uint16Array([0, 1, 2, 0, 2, 3]), 1)
});
const snowflakeTexture = createSnowflakeTexture();
const fragmentShader = `#version 300 es
    precision highp float;
    in vec2 v_uv;
    uniform sampler2D u_diffuse;
    layout(location = 0) out vec4 fragmentColor;
    void main(void) {
        vec4 color = texture(u_diffuse, v_uv);
        if (color.a < 0.01) discard;
        fragmentColor = color;
    }
`;
const vertexShader = `#version 300 es
    precision highp float;
    in vec2 a_corner;
    in vec2 a_uv;
    in vec4 u_particleData;
    in vec3 u_particleMotion;
    out vec2 v_uv;

    layout(std140) uniform FrameBlock {
        vec2 u_rendererSize;
        float u_time;
        float u_frameIndex;
    };

    layout(std140) uniform CameraBlock {
        mat4 u_viewMatrix;
        mat4 u_projectionMatrix;
        mat4 u_viewProjectionMatrix;
    };

    void main(void) {
        float angle = u_particleMotion.y + u_time * u_particleMotion.x;
        float sine = sin(angle);
        float cosine = cos(angle);
        vec2 rotatedXZ = mat2(cosine, sine, -sine, cosine) * u_particleData.xz;
        float wrappedY = mod(
            u_particleData.y + 1000.0 - u_time * u_particleMotion.z,
            2000.0
        ) - 1000.0;
        vec3 center = vec3(rotatedXZ.x, wrappedY, rotatedXZ.y);
        vec4 clipPosition = u_viewProjectionMatrix * vec4(center, 1.0);

        float depth = max(abs(clipPosition.z), 1.0);
        float pixelSize = clamp(u_particleData.w * 400.0 / depth, 1.0, 128.0);
        clipPosition.xy += a_corner * pixelSize * (2.0 * clipPosition.w / u_rendererSize);

        v_uv = a_uv;
        gl_Position = clipPosition;
    }
`;

class SnowParticle {
    readonly data: Float32Array;
    readonly motion: Float32Array;

    constructor(
        x: number,
        y: number,
        z: number,
        size: number,
        angularVelocity: number,
        phase: number,
        fallSpeed: number
    ) {
        this.data = new Float32Array([x, y, z, size]);
        this.motion = new Float32Array([angularVelocity, phase, fallSpeed]);
    }
}

function particleOf(mesh: Hilo3d.Mesh): SnowParticle {
    if (!(mesh.userData instanceof SnowParticle)) {
        throw new TypeError(`Snow particle ${mesh.id} has invalid instance data`);
    }
    return mesh.userData;
}

const material = new Hilo3d.ShaderMaterial({
    uniforms: {
        u_diffuse: {
            get: () => snowflakeTexture
        },
        u_particleData: {
            isDependMesh: true,
            get: mesh => particleOf(mesh).data
        },
        u_particleMotion: {
            isDependMesh: true,
            get: mesh => particleOf(mesh).motion
        }
    },
    attributes: {
        a_corner: Hilo3d.MaterialAttributeSemantic.POSITION,
        a_uv: Hilo3d.MaterialAttributeSemantic.TEXCOORD_0
    },
    compositing: { mode: 'alpha-blend', premultiplied: false },
    cullMode: 'none',
    fs: fragmentShader,
    vs: vertexShader
});

const layers = [
    { size: 8, angularVelocity: 0.015, fallSpeed: 26 },
    { size: 11, angularVelocity: 0.008, fallSpeed: 32 },
    { size: 6, angularVelocity: -0.012, fallSpeed: 43 },
    { size: 5, angularVelocity: 0.022, fallSpeed: 50 },
    { size: 16, angularVelocity: -0.017, fallSpeed: 35 }
] as const;
const particleCount = 10_000;
for (let index = 0; index < particleCount; index++) {
    const layer = layers[index % layers.length];
    if (!layer) throw new Error('Snow particle layer configuration is empty');
    new Hilo3d.Mesh({
        name: `snow-${String(index)}`,
        geometry,
        material,
        useInstanced: true,
        frustumTest: false,
        pointerEnabled: false,
        autoUpdateWorldMatrix: false,
        castShadows: false,
        receiveShadows: false,
        userData: new SnowParticle(
            sample() * 2000 - 1000,
            sample() * 2000 - 1000,
            sample() * 2000 - 1000,
            layer.size,
            layer.angularVelocity,
            sample() * Math.PI * 2,
            layer.fallSpeed + sample() * 12
        )
    }).addTo(stage);
}

onDispose(() => {
    window.removeEventListener('resize', fit);
    valley.destroy();
    snowflakeTexture.destroy();
});

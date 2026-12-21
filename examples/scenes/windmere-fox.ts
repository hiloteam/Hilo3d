import * as H from '../../src/Hilo3d';
import { Forms, linear, gold, tau, type V } from './windmere-forms';

const cream = 0xffedd3,
    ginger = 0xf67425,
    rust = 0xc8411d,
    chocolate = 0x512638;
function portrait(face: Forms): void {
    // The mask follows the cheeks all the way around the head. Bake its feathered
    // edge, blush and fur gradient into a single continuous surface.
    const around = 112,
        rows = 68;
    const base = face.xyz.length / 3;
    const warm = linear(0xff942c),
        copper = linear(0xe34718),
        vanilla = linear(0xfff2dc);
    for (let j = 0; j <= rows; j++) {
        const a = Math.PI * (j / rows - 0.5),
            v = Math.sin(a),
            r = Math.cos(a);
        for (let i = 0; i < around; i++) {
            const t = (tau * i) / around;
            const u = r * Math.sin(t),
                w = r * Math.cos(t);
            const cheek = Math.exp(-((v + 0.27) ** 2) * 10);
            const x = u * (0.61 + cheek * 0.038),
                y = 0.377 + 0.493 * v;
            const z = w * 0.5 + 0.05 * Math.max(w, 0) ** 5 * cheek;
            face.xyz.push(x, y, z);
            const nx = u * 0.86,
                ny = v + 0.092 * cheek,
                nz = w;
            const len = Math.hypot(nx, ny, nz);
            face.normals.push(nx / len, ny / len, nz / len);
            const border =
                0.21 +
                0.163 * Math.sin(Math.min(1, Math.abs(x) * 1.72) ** 1.65 * Math.PI * 0.58) -
                Math.max(0, 0.35 - w) * 0.27;
            const mask = Math.min(1, Math.max(0, (border - y) * 57 + 0.5));
            const goldLight = 0.53 + 0.36 * v + 0.13 * w;
            const blush =
                Math.exp(-((Math.abs(x) - 0.368) ** 2 * 140 + (y - 0.263) ** 2 * 450)) *
                Math.max(w, 0);
            for (let channel = 0; channel < 3; channel++) {
                const c =
                    (warm[channel] ?? 0) * goldLight + (copper[channel] ?? 0) * (1 - goldLight);
                const tint = (1 - mask) * c + mask * (vanilla[channel] ?? 0) * (0.94 + 0.12 * v);
                face.rgb.push(tint * (1 - blush * (channel === 0 ? 0 : 0.68)));
            }
            const k = base + j * around + i,
                next = i === around - 1 ? k - around + 1 : k + 1;
            if (j > 0) face.indices.push(k - around, next, k);
            if (j > 1) face.indices.push(k - around, next - around, next);
        }
    }
}
function ear(b: Forms, s: number): void {
    const rings = 32,
        sides = 40;
    for (let j = 0; j <= rings; j++) {
        const t = j / rings;
        const rad = (1 - t) ** 0.76 * (0.26 + 0.12 * Math.sin(Math.PI * t));
        const cx = (0.347 + 0.19 * t + Math.sin(t * Math.PI) * 0.042) * s;
        const y = 0.534 + 0.625 * t;
        for (let i = 0; i < sides; i++) {
            const a = (tau * i) / sides;
            const u = Math.sin(a),
                v = Math.cos(a);
            const p = rad * 0.64 * v;
            const interior = Math.exp(-((t - 0.45) ** 2) * 12) * Math.max(v, 0) ** 5;
            const tone = t > 0.827 + 0.026 * Math.cos(a * 7) ? 0x73362b : 0xf67923;
            const k = b.xyz.length / 3,
                n = i === sides - 1 ? k - sides + 1 : k + 1;
            b.xyz.push(cx + rad * u, y, 0.039 + p - interior * 0.078 - 0.022 * t);
            b.normals.push(u * (0.74 - 1.93 * interior), 0.37, v);
            const [r, g, blue] = linear(tone);
            b.rgb.push(r - 0.41 * interior, g - 0.139 * interior, blue + 0.081 * interior);
            if (j > 0) b.indices.push(k - sides, n, k, k - sides, n - sides, n);
        }
    }
}
function tail(b: Forms): void {
    b.sweep(
        [
            [-0.2, 0.25, -0.17, 0.06, 0.1, rust],
            [-0.38, 0.235, -0.215, 0.15, 0.155, rust],
            [-0.62, 0.255, -0.19, 0.224, 0.21, ginger],
            [-0.85, 0.36, -0.135, 0.265, 0.25, ginger],
            [-1.016, 0.512, -0.073, 0.249, 0.218, 0xff9128],
            [-1.071, 0.599, -0.06, 0.229, 0.2, 0xff9728],
            [-1.1, 0.644, -0.043, 0.207, 0.185, cream],
            [-1.14, 0.76, -0.015, 0.16, 0.15, cream],
            [-1.152, 0.9, 0.02, 0.087, 0.086, 0xfff5d6],
            [-1.108, 1.024, 0.04, 0.005, 0.004, cream]
        ],
        30
    );
}

function scarf(b: Forms): void {
    for (let i = 0; i < 2; i++) {
        const x = -0.411;
        const pt = (t: number): V => [
            x - 0.109 * t - 0.089 * t * t - i * 0.201 * t,
            0.896 - (0.43 - 0.133 * i) * t,
            0.23 + Math.sin(t * 3.13) * 0.086 - i * 0.088
        ];
        const bands = [0, 0.16, 0.55, 0.71, 0.77, 0.83, 0.89, 1];
        for (let k = 1; k < bands.length; k++) {
            const from = pt(bands[k - 1] ?? 0),
                to = pt(bands[k] ?? 1);
            const at = (p: V, f: number): V => [p[0] + 0.086 * f, p[1] - 0.057 * f, p[2]];
            b.tri(
                at(from, -1),
                at(to, -1),
                at(to, 1),
                k === 4 || k === 6 ? 0xffc568 : 0xc6252b,
                at(from, 1)
            );
        }
        for (let j = 0; j <= 5; j++) {
            const p = pt(1);
            b.rod(
                [p[0] + 0.033 * j - 0.083, p[1] - 0.022 * j + 0.057, p[2]],
                [p[0] + 0.033 * j - 0.138, p[1] - 0.022 * j - 0.018, p[2]],
                0.011,
                0.007,
                0xbd2d2c
            );
        }
    }
    b.oval(-0.003, 0.879, 0.013, 0.488, 0.137, 0.421, 0xb42131, 32, -0.1);
    b.oval(0, 0.931, 0.014, 0.516, 0.105, 0.433, 0xff3832, 32, 0.035);
    b.oval(-0.406, 0.908, 0.242, 0.115, 0.137, 0.113, 0xe82b28, 16);
    for (let i = 0; i < 17; i++) {
        const a = i * 0.131 - 1.04;
        b.oval(
            0.481 * Math.sin(a),
            0.922 + 0.017 * Math.sin(a),
            0.438 * Math.cos(a),
            0.012,
            0.006,
            0.009,
            0xffcb8c,
            7
        );
    }
    b.oval(0, 0.829, 0.436, 0.072, 0.044, 0.035, 0xa85429, 12);
    b.oval(0, 0.76, 0.45, 0.097, 0.089, 0.087, 0xffc04b, 20);
    b.oval(0, 0.76, 0.45, 0.101, 0.016, 0.092, 0xffdc68, 20);
    b.oval(-0.026, 0.8, 0.525, 0.019, 0.014, 0.01, 0xfff6cf, 9);
    b.oval(0, 0.716, 0.527, 0.012, 0.029, 0.011, 0x894220, 9);
}
export function createFox(stage: H.Stage): {
    tick(time: number): void;
    style(toon: boolean): void;
} {
    const coat = new H.BasicMaterial({
        toon: {
            bands: 6,
            softness: 0.29,
            shade: new H.Color(1, 0.94, 0.98),
            rim: new H.Color(0.15, 0.076, 0.04),
            rimPower: 3
        },
        specular: new H.Color(0.015, 0.012, 0.005),
        cullMode: 'none'
    });
    const matte = new H.BasicMaterial({ lightType: 'LAMBERT', cullMode: 'none' });
    const facePaint = new H.BasicMaterial({ lightType: 'NONE', cullMode: 'none' });
    const body = new Forms();
    body.oval(0, 0.514, -0.02, 0.414, 0.529, 0.346, ginger, 30);
    body.oval(0, 0.478, 0.174, 0.282, 0.393, 0.186, cream, 32);
    for (const s of [-1, 1]) {
        body.oval(0.29 * s, 0.23, -0.006, 0.215, 0.213, 0.244, 0xd9551f, 20);
        body.oval(0.182 * s, 0.128, 0.333, 0.145, 0.124, 0.205, chocolate, 23);
        body.oval(0.275 * s, 0.463, 0.199, 0.108, 0.275, 0.12, ginger, 24, 0.23 * s);
        body.oval(0.23 * s, 0.289, 0.244, 0.103, 0.135, 0.112, 0x783826, 18, 0.23 * s);
        for (const offset of [-1, 0, 1]) {
            body.oval(
                0.182 * s + offset * 0.068,
                0.102,
                0.484 - 0.019 * Math.abs(offset),
                0.052,
                0.054,
                0.051,
                0x8a4839,
                14
            );
        }
    }
    // A leather strap follows the chest and closes on a small teal satchel.
    body.line(
        [
            [-0.246, 0.84, 0.252],
            [-0.109, 0.652, 0.362],
            [0, 0.548, 0.366],
            [0.125, 0.441, 0.34],
            [0.239, 0.366, 0.299]
        ],
        0.029,
        0x8c4833,
        9
    );
    body.oval(0.405, 0.387, 0.159, 0.19, 0.171, 0.142, 0x254457, 22, 0.14);
    body.oval(0.405, 0.453, 0.212, 0.206, 0.117, 0.104, 0x357678, 22, 0.14);
    body.oval(0.406, 0.385, 0.299, 0.039, 0.046, 0.026, 0xffbb58, 12);
    for (let j = 0; j < 7; j++) {
        const u = -0.7 + j * 0.232;
        body.oval(
            0.397 + 0.19 * u,
            0.36 + u * u * 0.065 + u * 0.026,
            0.273 - 0.026 * u * u,
            0.011,
            0.006,
            0.007,
            0xffcb77,
            7
        );
    }
    scarf(body);
    const base = body.place(stage, coat);
    base.setPosition(-3.21, 0.517, 8.15);
    base.rotationY = 18;
    base.receiveShadows = false;
    const plume = new Forms();
    tail(plume);
    const brush = plume.place(base, coat, false);
    const face = new Forms();
    portrait(face);
    for (const s of [-1, 1]) {
        ear(face, s);
        for (const i of [0, 1, 2]) {
            face.oval(
                s * (0.508 - 0.036 * i),
                0.305 - 0.062 * i,
                0.173,
                0.173 - i * 0.01,
                0.064,
                0.106,
                cream,
                17,
                s * (0.27 + 0.14 * i)
            );
        }
        face.oval(0.093 * s, 0.169, 0.497, 0.145, 0.094, 0.082, 0xfff2d6, 21);
        face.oval(0.234 * s, 0.552, 0.437, 0.06, 0.022, 0.021, 0xffedbe, 17, -0.21 * s);
        for (const [x, y, z] of [
            [0.349, 0.25, 0.422],
            [0.387, 0.274, 0.406],
            [0.402, 0.233, 0.393]
        ] as const)
            face.oval(s * x, y, z, 0.012, 0.012, 0.011, 0xfff5cb, 9);
    }
    // A small meadow flower tucked behind the right ear.
    for (let i = 0; i < 6; i++) {
        const a = (tau * i) / 6;
        face.oval(
            0.468 + 0.068 * Math.cos(a),
            0.703 + 0.068 * Math.sin(a),
            0.298,
            0.066,
            0.045,
            0.038,
            0xfffbca,
            14,
            a
        );
    }
    face.oval(0.468, 0.703, 0.326, 0.048, 0.047, 0.041, gold, 12);
    for (let i = 0; i < 3; i++) {
        face.oval(0.32 + 0.052 * i, 0.817 + 0.05 * i, 0.213, 0.025, 0.078, 0.043, cream, 11, -0.37);
        face.oval(-0.32 - 0.052 * i, 0.817 + 0.05 * i, 0.213, 0.025, 0.078, 0.043, cream, 11, 0.37);
    }
    const head = face.place(base, coat).setPosition(0, 0.949, 0.028);
    head.receiveShadows = false;
    const expression = new Forms();
    expression.oval(0, 0.241, 0.562, 0.079, 0.049, 0.041, 0x361e2a, 24);
    expression.oval(-0.017, 0.262, 0.598, 0.024, 0.009, 0.006, 0xad7c74, 9);
    for (const s of [-1, 1]) {
        expression.line(
            [
                [0, 0.21, 0.564],
                [0, 0.167, 0.562],
                [0.024 * s, 0.143, 0.573],
                [0.057 * s, 0.137, 0.576],
                [0.088 * s, 0.149, 0.581]
            ],
            0.0061,
            0x5a252f
        );
    }
    expression.place(head, facePaint, false);
    const eyes = new Forms();
    for (const s of [-1, 1]) {
        eyes.oval(s * 0.233, 0, 0, 0.083, 0.103, 0.055, 0x40222a, 23);
        eyes.oval(s * 0.233, -0.032, 0.021, 0.065, 0.063, 0.035, 0xb45e2f, 20);
        eyes.oval(s * 0.233, 0.009, 0.037, 0.061, 0.073, 0.027, 0x291e2b, 18);
        eyes.oval(s * 0.233 - 0.019, 0.046, 0.064, 0.024, 0.025, 0.012, 0xfffff0, 14);
        eyes.oval(s * 0.233 + 0.031, -0.04, 0.055, 0.011, 0.011, 0.007, 0xffdeac, 10);
    }
    const gaze = eyes.place(head, facePaint, false).setPosition(0, 0.385, 0.454);
    return {
        tick(t) {
            head.rotationZ = -4 + Math.sin(t * 1.51) * 3.6;
            head.rotationY = 3 + Math.sin(t * 0.82) * 11;
            brush.rotationZ = 0.5 + Math.sin(t * 2.4) * 2.75;
            const blink = (t + 1.6) % 4.2;
            gaze.scaleY = blink < 0.19 ? Math.max(0.05, Math.abs(blink - 0.095) / 0.095) : 1;
        },
        style(toon) {
            base.material = head.material = brush.material = toon ? coat : matte;
        }
    };
}

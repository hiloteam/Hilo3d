import type * as H from '../../src/Hilo3d';
import { Forms, ivory, terracotta, ink, wood, gold, bronze, tau, type V } from './windmere-forms';

const eaves = 0x63333a,
    slate = 0x265263,
    timber = 0x985036;
function flowerBox(b: Forms, x: number, y: number, z: number, s: number): void {
    b.box(x, y, z, 0.54 * s, 0.09 * s, 0.14 * s, wood);
    b.box(x, y + 0.03 * s, z, 0.56 * s, 0.033 * s, 0.17 * s, bronze);
    for (let i = -2; i <= 2; i++) {
        const px = x + 0.093 * i * s;
        b.oval(
            px,
            y + 0.109 * s,
            z,
            0.094 * s,
            0.074 * s,
            0.096 * s,
            i % 2 ? 0x487d3e : 0x758f24,
            6
        );
        b.oval(
            px,
            y + (i % 2 ? 0.146 : 0.128) * s,
            z + 0.064 * s,
            0.051 * s,
            0.05 * s,
            0.04 * s,
            i % 3 === 0 ? 0xffd137 : 0xff5443,
            5
        );
    }
}

/** A plaster cottage with a timber front, overlapping roof courses and shutters. */
export function cottage(b: Forms, x: number, y: number, z: number, s: number, shade: number): void {
    function timberBox(
        px: number,
        py: number,
        pz: number,
        w: number,
        h: number,
        d: number,
        c: number,
        a = 0
    ): void {
        b.box(x + px * s, y + py * s, z + pz * s, w * s, h * s, d * s, c, a);
    }
    const paint = shade === ink ? 0xf4deaf : 0xffebc9;
    timberBox(0, 0.21, 0, 1.69, 1.72, 1.36, paint);
    timberBox(0, -0.165, 0, 1.74, 0.71, 1.4, 0x9d8172);
    for (const sign of [-1, 1]) {
        const front = z + sign * 0.675 * s;
        b.tri(
            [x - 0.85 * s, y + 1.03 * s, front],
            [x + 0.85 * s, y + 1.03 * s, front],
            [x, y + 1.8 * s, front],
            paint
        );
        timberBox(sign * 0.5, 1.348, 0, 1.45, 0.16, 1.86, shade, -sign * 0.744);
        for (let i = 0; i < 7; i++) {
            const offset = (i + 0.5) / 7;
            const c = shade === ink ? 0x3c6273 : shade === terracotta ? 0xd85732 : shade;
            timberBox(
                sign * offset,
                1.895 - offset * 0.923,
                0,
                0.237,
                0.09,
                1.89,
                i % 2 ? c : shade,
                -sign * 0.714
            );
        }
        timberBox(sign * 0.517, 1.36, 0.947, 1.48, 0.109, 0.075, eaves, -sign * 0.744);
        timberBox(sign * 0.517, 1.41, 0.986, 1.48, 0.036, 0.036, bronze, -sign * 0.744);
        timberBox(sign * 0.824, 0.52, 0.685, 0.078, 1.12, 0.09, timber);
        timberBox(sign * 0.536, 0.655, 0.715, 0.335, 0.503, 0.073, slate);
        timberBox(sign * 0.536, 0.655, 0.761, 0.253, 0.4, 0.02, 0xffc755);
        timberBox(sign * 0.536, 0.65, 0.786, 0.027, 0.45, 0.029, eaves);
        timberBox(sign * 0.536, 0.66, 0.786, 0.335, 0.03, 0.029, eaves);
        for (const side of [-1, 1]) {
            timberBox(sign * 0.536 + side * 0.204, 0.651, 0.71, 0.071, 0.456, 0.078, 0x397987);
            timberBox(sign * 0.85, 0.658, side * 0.32, 0.06, 0.42, 0.27, slate);
            timberBox(sign * 0.887, 0.62, side * 0.32, 0.026, 0.19, 0.216, 0xffbf53);
        }
        flowerBox(b, x + sign * 0.536 * s, y + 0.385 * s, z + 0.802 * s, s * 0.91);
        timberBox(sign * 0.352, 1.18, 0.71, 0.06, 0.49, 0.07, wood, sign * 0.9);
    }
    timberBox(0, 1.85, 0, 0.135, 0.136, 2, eaves);
    timberBox(0.57, 1.41, -0.3, 0.225, 1.06, 0.241, 0xf0c197);
    timberBox(0.57, 1.865, -0.3, 0.299, 0.114, 0.295, wood);
    timberBox(0.57, 1.96, -0.3, 0.274, 0.108, 0.27, terracotta);
    timberBox(0, 1.026, 0.71, 1.74, 0.076, 0.088, wood);
    timberBox(0, 1.3, 0.71, 0.077, 0.58, 0.08, wood);
    b.oval(x, y + 1.297 * s, z + 0.747 * s, 0.137 * s, 0.137 * s, 0.045 * s, slate, 13);
    b.oval(x, y + 1.297 * s, z + 0.781 * s, 0.095 * s, 0.095 * s, 0.038 * s, gold, 12);
    timberBox(0, 0.43, 0.715, 0.447, 0.908, 0.1, eaves);
    timberBox(0, 0.43, 0.774, 0.332, 0.82, 0.037, 0x397382);
    timberBox(0, 0.904, 0.858, 0.63, 0.077, 0.42, shade);
    timberBox(0, 0.649, 0.813, 0.127, 0.136, 0.03, gold, Math.PI / 4);
    for (let step = 0; step < 4; step++) {
        const top = 0.18 - 0.144 * step;
        const run = 0.882 + 0.15 * step;
        timberBox(0, top - 0.408, run, 0.563, 0.794, 0.168, 0x986b51);
        timberBox(0, top, run, 0.604, 0.046, 0.187, 0xe5b586);
    }
}

function windowArch(
    b: Forms,
    center: V,
    angle: number,
    size: number,
    radius: number,
    door = false
): void {
    const c = Math.cos(angle),
        s = Math.sin(angle);
    const at = (x: number, y: number, offset = 0): V => [
        center[0] + (radius + offset - 0.119 * y) * s + x * c,
        center[1] + y,
        center[2] + (radius + offset - 0.119 * y) * c - x * s
    ];
    const w = 0.184 * size,
        h = 0.417 * size;
    const p = (x: number, y: number, offset: number): V => at(w * x, h * y, offset);
    const fill = door ? 0x216175 : 0xffc865;
    b.tri(p(-1, 0, 0), p(1, 0, 0), p(1, 1, 0), fill, p(-1, 1, 0));
    for (let i = 0; i <= 9; i++) {
        const a = (i * Math.PI) / 10,
            d = a + Math.PI / 10;
        const arc = (t: number, k: number): V =>
            at(w * Math.cos(t) * k, h + w * Math.sin(t) * k, 0.012);
        b.tri(at(0, h, 0.012), arc(a, 1), arc(d, 1), door ? 0x295669 : 0xffda86);
        b.tri(arc(a, 1), arc(a, 1.34), arc(d, 1.34), i % 2 ? 0xb98256 : 0x90583c, arc(d, 1));
    }
    for (const f of [-1, 1]) {
        b.rod(p(f * 1.11, 0, 0), p(f * 1.11, 1, 0), w * 0.165, w * 0.165, wood, 6);
        if (!door)
            b.rod(p(f * 1.51, 0.03, 0), p(f * 1.51, 1.04, 0), w * 0.324, w * 0.324, slate, 6);
    }
    b.rod(p(-1.52, 0, 0.01), p(1.52, 0, 0.01), 0.058 * size, 0.058 * size, timber, 7);
    for (const k of door ? [-0.68, -0.34, 0, 0.34, 0.68] : [0])
        b.rod(
            p(k, 0, 0.023),
            p(k, door ? 1 : 1.415, 0.023),
            0.013 * size,
            0.013 * size,
            door ? slate : wood,
            5
        );
    for (const k of [0.56, 1])
        b.rod(p(-1, k, 0.027), p(1, k, 0.027), 0.014 * size, 0.014 * size, door ? bronze : eaves);
    if (door) {
        const [x, y, z] = p(0.57, 0.44, 0.097);
        b.oval(x, y, z, 0.056, 0.056, 0.057, gold, 12);
        b.oval(x - 0.21, y + 0.31, z - 0.035, 0.101, 0.101, 0.037, bronze, 13);
        b.oval(x - 0.21, y + 0.31, z - 0.005, 0.075, 0.075, 0.027, gold, 13);
    }
}

export function windmill(
    stage: H.Stage,
    material: H.MaterialInstance,
    x: number,
    y: number,
    z: number
): H.Mesh {
    const b = new Forms();
    const at = (a: number, r: number, h: number): V => [
        x + r * Math.sin(a),
        y + h,
        z + r * Math.cos(a)
    ];
    const drum = (
        h: number,
        r0: number,
        r1: number,
        height: number,
        tone: number,
        n = 40
    ): void => {
        b.rod([x, y + h, z], [x, y + h + height, z], r0, r1, tone, n);
    };
    drum(-1.15, 1.73, 1.508, 1.41, 0x947567);
    drum(0.18, 1.5, 1.008, 3.92, ivory, 56);
    for (let i = 0; i < 76; i++) {
        const a = i * 2.4,
            h = 0.29 + (i % 17) * 0.193;
        const r = 1.532 - h * 0.126;
        b.rod(at(a, r, h), at(a + 0.12, r, h), 0.037, 0.037, i % 3 === 0 ? 0xf4c798 : 0xe8b181, 6);
    }
    for (let i = 0; i < 30; i++) {
        const a = (tau * i) / 30;
        b.rod(
            at(a, 1.631, -0.48),
            at(a, 1.527, 0.14),
            0.151,
            0.145,
            [0x947c71, 0xb1937c, 0xd1ab82][i % 3] ?? bronze,
            7
        );
    }
    for (const [base, r, h, c] of [
        [0.151, 1.59, 0.101, wood],
        [0.252, 1.557, 0.066, bronze],
        [1.91, 1.355, 0.13, wood],
        [2.03, 1.632, 0.16, eaves],
        [2.192, 1.679, 0.072, bronze],
        [3.72, 1.125, 0.109, wood],
        [3.84, 1.186, 0.084, gold],
        [3.925, 1.42, 0.136, slate]
    ] as const)
        drum(base, r, r, h, c);
    // Circular balcony with individual turned rails and triangular braces.
    for (let i = 0; i < 36; i++) {
        const a = (tau * i) / 36,
            next = (tau * (i + 1)) / 36;
        b.rod(at(a, 1.578, 2.26), at(a, 1.578, 2.706), 0.031, 0.026, wood);
        for (const h of [2.404, 2.714])
            b.rod(at(a, 1.578, h), at(next, 1.578, h), 0.035, 0.035, h < 2.6 ? timber : bronze, 6);
        if (i % 3 === 0) {
            b.rod(at(a, 1.347, 1.58), at(a, 1.608, 2.061), 0.05, 0.06, wood);
            b.rod(at(a, 1.56, 2.76), at(a, 1.56, 2.79), 0.057, 0.048, gold, 7);
        }
        if (i % 9 < 4) {
            b.rod(at(a, 1.63, 2.42), at(next, 1.63, 2.42), 0.063, 0.063, terracotta);
            for (let j = 0; j < 3; j++) {
                const pos = at(a + j * 0.05, 1.651, 2.485 + 0.039 * Math.cos(j));
                b.oval(...pos, 0.104, 0.079, 0.085, j === 1 ? 0xf56544 : 0x34804f, 6);
            }
        }
    }
    windowArch(b, [x, y + 0.245, z], 0, 1.85, 1.548, true);
    for (let i = 1; i < 8; i++) windowArch(b, [x, y + 0.677, z], (i * tau) / 8, 1.03, 1.488);
    for (let i = 0; i < 7; i++) windowArch(b, [x, y + 2.73, z], ((i + 0.5) * tau) / 7, 0.94, 1.199);
    // Copper scale roof with dark lips, radial ribs, a brass finial and a split pennant.
    for (let k = 0; k < 7; k++) {
        const r = 1.48 * (1 - k / 8) ** 1.4 + 0.08;
        const top = 1.48 * (1 - (k + 1) / 8) ** 1.4 + 0.08;
        drum(4.06 + k * 0.21, r, top - 0.063, 0.224, k % 2 ? 0xca4931 : 0xe15737);
        drum(4.05 + k * 0.21, r + 0.01, r, 0.039, k === 0 ? wood : 0x9d3930);
    }
    drum(5.5, 0.202, 0.158, 0.127, bronze);
    drum(5.58, 0.041, 0.025, 1.136, wood, 9);
    b.oval(x, y + 5.69, z, 0.134, 0.138, 0.134, gold, 12);
    b.oval(x, y + 6.723, z, 0.067, 0.08, 0.067, gold, 10);
    for (let i = 0; i < 12; i++) {
        const p = (j: number, t: number): V => [
            x + j * 0.1,
            y + 6.616 - 0.062 * Math.sin(0.59 * j) - 0.364 * t + 0.023 * j * t,
            z + 0.06 * Math.sin(j * 0.7)
        ];
        b.tri(p(i, 1), p(i + 1, 1), p(i + 1, 0), i === 1 ? gold : 0xed3a26, p(i, 0));
    }
    // Small porch and cut stone steps down to the meadow.
    for (let i = 0; i < 10; i++) {
        const py = y + 0.251 - i * 0.156,
            pz = z + 1.65 + i * 0.18;
        b.box(x, py - 0.516, pz, 1.026, 1.008, 0.208, 0xad7758);
        b.box(x, py, pz, 1.052, 0.052, 0.204, i % 2 ? 0xe6b47b : 0xf3d094);
        for (const side of [-1, 1]) {
            if (i % 3 === 0) {
                const px = x + side * 0.57;
                b.rod([px, py - 0.33, pz], [px, py + 0.39, pz], 0.048, 0.045, wood);
                b.oval(px, py + 0.411, pz, 0.056, 0.053, 0.056, gold, 9);
                if (i > 0)
                    b.rod([px, py + 0.357, pz], [px, py + 0.825, pz - 0.54], 0.037, 0.037, wood);
            }
        }
    }
    b.rod([x, y + 4.028, z + 0.62], [x, y + 4.028, z + 1.968], 0.185, 0.135, wood, 12);
    b.place(stage, material);

    const wheel = new Forms();
    for (let i = 0; i < 4; i++) {
        const a = (i * tau) / 4,
            cs = Math.cos(a),
            sn = Math.sin(a);
        const p = (u: number, v: number, w: number): V => [cs * u - sn * v, cs * v + sn * u, w];
        const panel = (
            u: number,
            v: number,
            w: number,
            h: number,
            depth: number,
            tone: number
        ): void => {
            const pos = p(u, v, depth);
            wheel.box(...pos, w, h, 0.051, tone, a);
        };
        panel(0, 1.732, 0.093, 3.53, 0, wood);
        panel(0, 1.732, 0.031, 3.53, 0.028, bronze);
        panel(-0.693, 2.093, 0.044, 2.84, -0.035, wood);
        for (let k = 0; k < 10; k++) {
            const v = 0.745 + k * 0.292;
            panel(-0.334, v, 0.784, 0.034, 0.095, wood);
            if (k < 9) {
                const col =
                    k === 8 || k === 2
                        ? 0xe44427
                        : k === 7
                          ? 0xffb244
                          : k % 2
                            ? 0xffdf9e
                            : 0xffefcb;
                for (let f = 0; f < 5; f++) {
                    const point = (j: number, h: number): V =>
                        p(-0.047 - j * 0.125, v + h, -0.018 + 0.084 * Math.sin((j / 5) * Math.PI));
                    wheel.tri(
                        point(f, 0),
                        point(f + 1, 0),
                        point(f + 1, 0.291),
                        col,
                        point(f, 0.291)
                    );
                }
            }
        }
        panel(-0.355, 2.07, 0.026, 2.64, 0.105, 0xa56644);
        wheel.rod(p(0, 0.24, 0), p(-0.702, 0.798, -0.014), 0.019, 0.019, wood);
        wheel.rod(p(0, 0.42, 0.182), p(0, 3.45, 0.041), 0.009, 0.009, 0xe9be8d);
        panel(0, 0.49, 0.127, 0.087, 0.03, gold);
    }
    wheel.rod([0, 0, -0.21], [0, 0, 0.178], 0.37, 0.345, ink, 28);
    wheel.rod([0, 0, 0.16], [0, 0, 0.226], 0.276, 0.276, bronze, 28);
    wheel.oval(0, 0, 0.225, 0.21, 0.21, 0.127, gold, 18);
    for (let j = 0; j < 8; j++)
        wheel.oval(
            0.306 * Math.cos((j * tau) / 8),
            0.306 * Math.sin((j * tau) / 8),
            0.17,
            0.026,
            0.026,
            0.039,
            gold,
            7
        );
    return wheel.place(stage, material).setPosition(x, y + 4.028, z + 1.98);
}

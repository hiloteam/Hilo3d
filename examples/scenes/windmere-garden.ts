import type * as H from '../../src/Hilo3d';
import { Forms, ivory, wood, bronze, gold, tau, type V } from './windmere-forms';

type Random = () => number;
export function fir(): H.Geometry {
    const tree = new Forms();
    tree.cone(0, -0.32, 0, 0.078, 0.046, 1.69, 0x564339, 5);
    const colors = [0x234d56, 0x295e61, 0x35776b, 0x529376, 0x80ac72];
    for (let level = 0; level < 5; level++) {
        const y = 0.21 + level * 0.369;
        const radius = 0.721 - level * 0.098;
        const point = (i: number): V => {
            const angle = (i * tau) / 14 + level * 1.15;
            const r = radius * (i % 2 === 0 ? 1 : 0.624) * (1 + 0.159 * Math.cos(i * 3 + level));
            return [
                Math.cos(angle) * r,
                y + ((i % 2) + Math.sin(i * 5 + level)) * 0.105,
                Math.sin(angle) * r
            ];
        };
        for (let i = 0; i < 14; i++) {
            const a = point(i),
                b = point((i + 1) % 14),
                tip: V = [0.051 * level, y + 1.06 - level * 0.051, -0.036 * level];
            tree.tri(a, tip, b, colors[level] ?? 0x296766);
        }
    }
    return tree.geometry();
}
function leaf(b: Forms, center: V, a: number, s: number, c: number, hang: number): void {
    const [x, y, z] = center;
    const cs = Math.cos(a),
        sn = Math.sin(a);
    const tip: V = [x + cs * s, y + hang * s, z + sn * s];
    const edge = (k: number): V => [
        x + (cs * 0.48 - sn * 0.22 * k) * s,
        y + 0.5 * hang * s,
        z + (sn * 0.48 + cs * 0.22 * k) * s
    ];
    const mid: V = [x + cs * s * 0.48, y + 0.5 * hang * s + 0.11 * s, z + sn * s * 0.48];
    for (const side of [-1, 1]) b.tri(center, edge(side), tip, c, mid);
}
function crown(
    b: Forms,
    x: number,
    y: number,
    z: number,
    radius: number,
    random: Random,
    palette: readonly number[]
): void {
    for (let i = 0; i < 17; i++) {
        const a = i * 2.4,
            radiusFactor = Math.sqrt(i / 17);
        const px = x + Math.cos(a) * radius * radiusFactor * 0.843,
            pz = z + Math.sin(a) * radius * radiusFactor * 0.843;
        const py = y + radius * ((1 - radiusFactor) * 1.12 + random() * 0.274);
        const r = (0.33 + random() * 0.196) * radius;
        const tone = palette[Math.floor(random() * palette.length)] ?? 0x7a9945;
        b.oval(px, py, pz, r, r * 0.89, r, tone, 7);
        // The leaf clusters catch a strip of light beyond the solid canopy.
        for (let k = 0; k < 8; k++) {
            const v = k * 2.411;
            const pos: V = [
                px + Math.cos(v) * r * 0.83,
                py + random() * r * 0.59,
                pz + Math.sin(v) * r * 0.83
            ];
            leaf(
                b,
                pos,
                v,
                r * (0.35 + random() * 0.376),
                palette[k % palette.length] ?? tone,
                0.78 - random() * 1.69
            );
        }
    }
}

function bloom(b: Forms, x: number, y: number, z: number, s: number, color: number): void {
    for (let i = 0; i < 6; i++) {
        const a = (i * tau) / 6;
        const p = (k: number, r: number): V => [
            x + s * Math.cos(a + k) * r,
            y + s * Math.sin(a + k) * r,
            z + s * (0.08 + r * 0.14)
        ];
        b.tri([x, y, z], p(-0.392, 0.66), p(-0.198, 0.951), color, p(0, 0.985));
        b.tri([x, y, z], p(0, 0.985), p(0.198, 0.951), color, p(0.392, 0.66));
    }
    b.oval(x, y, z + 0.27 * s, 0.32 * s, 0.32 * s, 0.18 * s, gold, 5);
}

export function garden(
    terrain: H.HeightfieldTerrain,
    town: Forms,
    plants: Forms,
    random: Random
): void {
    const land = (x: number, z: number): number => terrain.heightAt(x, z);
    const sets = [
        [0x386938, 0x76a433, 0x699532, 0xb0bd3c, 0x8cba47],
        [0xc4532a, 0xff9842, 0xe7892d, 0xf9b943, 0xfdcf51],
        [0xd64c54, 0xff8b73, 0xf67b67, 0xffb390, 0xffcf9e]
    ];
    for (const [x, z, h, k] of [
        [-12, -2, 1.5, 0],
        [-8.6, -2.7, 0.8, 1],
        [-5.86, -6, 1.12, 2],
        [-3.69, -7.65, 0.91, 0],
        [-1.29, -4.49, 0.735, 0],
        [1.35, -5.2, 0.72, 1],
        [0.46, -6.4, 0.87, 0],
        [5.91, -7.5, 1.12, 0],
        [9.7, -3, 0.99, 2],
        [8.54, -1.85, 0.66, 0],
        [12, 1.3, 1.72, 0],
        [-10.3, 2.7, 0.98, 2],
        [5.86, 8.94, 1.2, 1],
        [-8.55, 6.84, 1.24, 0],
        [11.89, 4.3, 1.44, 0]
    ] as const) {
        const y = land(x, z);
        const top: V = [x + 0.136 * h, y + 1.589 * h, z];
        town.rod([x, y - 0.26, z], top, 0.16 * h, 0.067 * h, wood);
        for (const side of [-1, 1]) {
            const at: V = [x + 0.57 * h * side, y + 1.516 * h, z + 0.22 * h];
            town.rod([x + 0.073 * h, y + 0.736 * h, z], at, 0.094 * h, 0.045 * h, wood);
        }
        crown(plants, ...top, h * 0.947, random, sets[k] ?? []);
    }
    // Low hedges, speckled with blossoms, anchor the houses on the hillside.
    for (let i = 0; i < 95; i++) {
        const x = -13 + 26 * random(),
            z = -8 + random() * 12.5;
        const y = land(x, z);
        if (y < 0.186 || y > 2.64 || Math.abs(x - 3.75) < 1.42 || Math.abs(z + 3.69) < 0.55)
            continue;
        const r = 0.17 + 0.25 * random();
        for (const side of [-1, 0, 1]) {
            const px = x + side * r * 0.82,
                py = land(px, z) + 0.1;
            plants.oval(
                px,
                py,
                z,
                r * 1.24,
                r * (side === 0 ? 1 : 0.72),
                r,
                side ? 0x578032 : 0x99ad3c,
                7
            );
            for (let k = 0; k < 5; k++)
                leaf(plants, [px, py + r * 0.66, z], (k * tau) / 5, r, 0xaab632, 0.2);
            if (i % 2 === 1)
                bloom(
                    plants,
                    px,
                    py + r * 0.74,
                    z + r * 0.74,
                    r * 0.26,
                    i % 3 === 0 ? 0xff6041 : 0xffedc9
                );
        }
    }
    // Scalloped edges for the path down to the lake.
    for (let i = 0; i < 17; i++) {
        const z = -2.46 + i * 0.18,
            x = 3.91 - Math.sin(i * 0.179) * 0.76;
        for (const side of [-1, 1]) {
            const px = x + side * 0.185 + 0.06 * Math.sin(i * 4);
            const y = land(px, z);
            if (y > 0.025)
                town.oval(
                    px,
                    y + 0.027,
                    z,
                    0.25 + random() * 0.063,
                    0.086,
                    0.158,
                    i % 3 === 0 ? 0xd0a06b : 0xe4bd8a,
                    7
                );
        }
    }
    for (const [cx, z, rise] of [
        [5.34, -1.9, 0.27],
        [0.26, -2.2, -0.03],
        [-10.39, -1.96, 0.05]
    ] as const) {
        for (let k = 0; k < 9; k++) {
            const x = cx + k * 0.32,
                v = z + rise * k;
            const y = land(x, v);
            town.rod([x, y - 0.17, v], [x, y + 0.45, v], 0.037, 0.044, wood);
            for (const h of [0.21, 0.365])
                town.rod(
                    [x, y + h, v],
                    [x + 0.333, land(x + 0.32, v + rise) + h, v + rise],
                    0.03,
                    0.03,
                    0xab6e48
                );
        }
    }
    const thread = (u: number): V => [
        -4.768 + 6.14 * u,
        2.49 - 0.64 * Math.sin(Math.PI * u) + 0.83 * u,
        -3.877 + 0.388 * u
    ];
    for (const x of [0, 1]) {
        const top = thread(x);
        town.rod([top[0], land(top[0], top[2]) - 0.1, top[2]], top, 0.041, 0.038, wood);
        town.oval(...top, 0.071, 0.073, 0.071, gold, 8);
    }
    const flags = [0xf64c31, 0xffd044, 0x38bea4, 0xf9ecbb];
    for (let i = 0; i < 20; i++) {
        const start = thread(i / 20),
            end = thread((i + 1) / 20),
            mid = thread((i + 0.49) / 20);
        if (mid[1] < land(mid[0], mid[2]) + 0.36) continue;
        town.rod(start, end, 0.01, 0.01, wood, 4);
        town.tri(
            start,
            [mid[0] + 0.035, mid[1] - 0.265, mid[2] + 0.065],
            thread((i + 0.85) / 20),
            flags[i % 4] ?? ivory
        );
    }
    // Foreground wildflowers are grouped into swathes rather than individual draws.
    for (let i = 0; i < 1400; i++) {
        const x = 28 * random() - 14,
            z = 20 * random() - 8,
            h = land(x, z);
        if (h < 0.148 || h > 2.86) continue;
        const radius = 0.022 + random() * 0.045;
        const y = h + 0.14 + random() * 0.17;
        const c = i % 4 === 0 ? 0xff5b4b : i % 3 ? 0xfff9dd : 0xffbf24;
        if (z > 4) {
            plants.rod([x, h - 0.03, z], [x, y, z], 0.009, 0.005, 0x5c913c, 3);
            leaf(plants, [x, y - 0.145, z], i, 0.146, 0x8ac53b, 0.295);
            bloom(plants, x, y, z, radius * 1.045, c);
        } else plants.oval(x, y, z, radius, radius * 0.89, radius, c, 5);
    }
    // Flowering reeds frame the foreground banks.
    for (const side of [-1, 1]) {
        for (let i = 0; i < 26; i++) {
            const z = 8.65 + random() * 3;
            const x = side * (9.72 - z * 0.63 + random() * 0.875);
            const y = land(x, z);
            if (y > 0.67) continue;
            const length = 0.48 + random() * 0.36;
            const tip: V = [x + side * 0.11, y + length, z];
            plants.rod([x, y - 0.12, z], tip, 0.015, 0.011, 0x5b853d, 4);
            for (let k = 0; k < 6; k++)
                leaf(
                    plants,
                    [x, y + 0.05, z],
                    k * 2.5,
                    0.272 + random() * 0.12,
                    k % 2 ? 0x41915e : 0x779e36,
                    1.2
                );
            bloom(plants, ...tip, 0.102, i % 2 === 0 ? 0xff9753 : ivory);
        }
    }
}
export function landing(stage: H.Stage, material: H.MaterialInstance): void {
    const b = new Forms();
    for (let i = 0; i < 18; i++) {
        const x = -6.952 + i * 0.264;
        b.box(
            x,
            0.446,
            8.725,
            0.258,
            0.155,
            1.9 + 0.058 * Math.sin(1.32 * i),
            [0xb77343, 0xcb8b5d, 0xdf995f, 0xc58351][i % 4] ?? bronze
        );
        for (const z of [7.94, 9.48]) {
            for (const k of [-1, 1]) b.oval(x + 0.072 * k, 0.527, z, 0.013, 0.007, 0.013, wood, 6);
        }
        for (let k = 0; k < 3; k++) {
            const px = x + 0.079 * Math.cos(i * 4 + k);
            const z = 7.915 + 0.58 * k + 0.245 * Math.sin(i + k);
            b.oval(
                px,
                0.524,
                z,
                0.009,
                0.003,
                0.114 + 0.089 * Math.sin(i * 4 + k),
                k % 2 ? 0x995930 : 0xeeaf6b,
                7
            );
        }
    }
    for (const z of [7.99, 9.52]) {
        b.box(-4.73, 0.315, z, 4.71, 0.16, 0.18, wood);
        for (let i = 0; i < 4; i++) {
            const x = -6.81 + i * 1.393;
            b.rod([x, -1.6, z], [x, 0.921, z], 0.09, 0.096, 0x99512c, 10);
            b.cone(x, 0.905, z, 0.092, 0.098, 0.043, 0xe9ae6d, 12);
            for (const h of [0.785, 0.818, 0.851]) b.cone(x, h, z, 0.11, 0.11, 0.027, 0xeac487, 11);
            if (i > 0 && i < 3) {
                const points: V[] = [];
                for (let j = 0; j < 13; j++) {
                    const f = j / 12;
                    points.push([
                        x + (f - 1) * 1.393,
                        0.803 - 0.158 * Math.sin(Math.PI * f),
                        z + 0.058 * Math.sin(Math.PI * f)
                    ]);
                }
                b.line(points, 0.019, 0xd6a166);
            }
        }
    }
    // Coiled mooring rope and copper travel lantern.
    for (let j = 0; j < 3; j++) {
        const points: V[] = [];
        for (let k = 0; k <= 32; k++) {
            const a = (k * tau) / 32,
                r = 0.128 + 0.036 * j;
            points.push([-3.932 + r * Math.cos(a), 0.544 + j * 0.006, 9.134 + r * Math.sin(a)]);
        }
        b.line(points, 0.018, 0xf5bf7e);
    }
    for (const [h, r, t, dy, c] of [
        [0, 0.216, 0.21, 0.068, wood],
        [0.068, 0.18, 0.136, 0.09, bronze],
        [0.158, 0.133, 0.144, 0.265, 0xffca51],
        [0.427, 0.218, 0.056, 0.172, 0x347678],
        [0.59, 0.055, 0.052, 0.059, gold]
    ] as const)
        b.cone(-4.6, 0.53 + h, 8.85, r, t, dy, c, 12);
    for (const i of [-1, 1])
        b.rod([-4.6 + 0.12 * i, 0.658, 8.92], [-4.6 + 0.12 * i, 0.955, 8.92], 0.018, 0.018, wood);
    b.place(stage, material);
}

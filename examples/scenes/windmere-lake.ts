import * as H from '../../src/Hilo3d';
import { Forms, ivory, gold, ink, wood, tau, type V } from './windmere-forms';

function skiff(stage: H.Stage, material: H.MaterialInstance): H.Mesh {
    const boat = new Forms();
    const colors = [0x73252d, 0xc34b33, 0xf8c06a, 0x2b5261, 0xdf9b59];
    const heights = [-0.1, 0.02, 0.102, 0.126, 0.218, 0.241];
    const station = (i: number, j: number): V => {
        const u = i / 14,
            c = Math.cos(tau * u),
            s = Math.sin(tau * u);
        return [
            c * (0.637 + j * 0.056),
            0.116 * c ** 4 + (heights[j] ?? 0),
            s * (0.196 + j * 0.027)
        ];
    };
    for (let i = 0; i < 14; i++)
        for (const [j, c] of colors.entries()) {
            boat.tri(station(i, j), station(i, j + 1), station(i + 1, j + 1), c, station(i + 1, j));
            if (j === 4) boat.tri([0, 0.22, 0], station(i + 1, 5), station(i, 5), wood);
        }
    for (let i = 0; i < 5; i++)
        boat.oval((i - 2) * 0.24, 0.174, 0.3 - (i % 2) * 0.02, 0.031, 0.031, 0.017, gold, 8);
    boat.rod([0, 0.21, 0], [0, 1.829, 0], 0.034, 0.018, wood);
    boat.oval(0, 1.82, 0, 0.051, 0.052, 0.051, gold, 10);
    boat.tri([0, 1.648, 0], [0.452, 1.73, 0.01], [0, 1.783, 0], 0xf33e12);
    for (const s of [-1, 1]) {
        const panel = (i: number, j: number): V => {
            const h = i / 10,
                t = j / 5;
            return [
                s * (0.047 + (1 - h) * t * 0.66),
                0.389 + h * (s < 0 ? 1.223 : 1.015) + 0.051 * t * t,
                0.12 * Math.sin(t * Math.PI) * (1 - h)
            ];
        };
        for (let i = 0; i < 10; i++)
            for (let j = 0; j < 5; j++) {
                const c =
                    s < 0 ? (i === 2 ? 0xf78332 : 0xfff2c9) : i === 1 || i === 7 ? ivory : 0xf3592e;
                boat.tri(panel(i, j), panel(i + 1, j), panel(i + 1, j + 1), c, panel(i, j + 1));
            }
        boat.rod([0, 0.36, 0], [s * 0.748, 0.4, 0], 0.018, 0.012, wood);
        boat.rod([0, 1.606, -0.02], [s * 0.827, 0.302, 0], 0.005, 0.005, 0x8f654f, 4);
    }
    return boat.place(stage, material).setPosition(-1.53, 0, 3.85);
}

function lilyPond(stage: H.Stage, material: H.MaterialInstance, random: () => number): H.Mesh {
    const lilies = new Forms();
    for (const [x, z] of [
        [2.75, 8.45],
        [3.46, 8.85],
        [2.85, 9.26],
        [1.99, 8.75],
        [-1.8, 6.1],
        [-2.35, 5.94],
        [0.34, 10.5],
        [1.08, 10.83],
        [2.037, 9.93],
        [3.87, 7.89],
        [4.32, 8.09],
        [-1.4, 6.64]
    ] as const) {
        const size = random() * 0.19 + 0.235;
        for (const k of [-1, 0, 1]) {
            const px = x + 0.232 * k,
                pz = z - k * 0.338,
                r = size * (k ? 0.58 : 1);
            const edge = (i: number): V => [
                px + r * Math.cos(i * 0.341),
                0.047 + Math.sin(3 * i + x) * 0.011,
                pz + r * Math.sin(i * 0.341)
            ];
            for (let j = 1; j < 18; j++) {
                lilies.tri(
                    [px, 0.032, pz],
                    edge(j + 1),
                    edge(j),
                    k ? 0x53873d : j % 3 === 0 ? 0x81ab4e : 0x78a74c
                );
            }
        }
        if (size < 0.286) continue;
        for (let k = 0; k < 13; k++) {
            const a = 2.4 * k;
            const tip = k < 8 ? 0.192 : 0.124;
            const p = (d: number, side: number, y: number): V => [
                x + Math.cos(a) * d + Math.sin(a) * side,
                y,
                z + Math.sin(a) * d - Math.cos(a) * side
            ];
            const end = p(tip, 0, k < 8 ? 0.169 : 0.237);
            const c = k < 8 ? 0xff7893 : 0xffdfce;
            for (const sign of [-1, 1]) {
                lilies.tri(
                    [x, 0.054, z],
                    p(tip * 0.64, 0.054 * sign, 0.138),
                    end,
                    c,
                    p(tip * 0.59, 0, 0.106)
                );
            }
        }
        lilies.oval(x, 0.127, z, 0.064, 0.059, 0.064, gold, 11);
    }
    return lilies.place(stage, material, false);
}

function koi(scale: number, accent: number): H.Geometry {
    const b = new Forms();
    const tail = 0xfa812d,
        pearl = 0xfff6da;
    b.sweep(
        [
            [-0.36, 0.022, 0, 0.016, 0.024, tail],
            [-0.231, 0.017, 0, 0.059, 0.05, accent],
            [-0.121, 0.025, 0, 0.112, 0.071, accent],
            [-0.06, 0.02, 0, 0.127, 0.088, pearl],
            [0.024, 0.013, 0, 0.144, 0.098, pearl],
            [0.07, 0.008, 0, 0.145, 0.098, accent],
            [0.164, 0, 0, 0.12, 0.079, accent],
            [0.232, -0.006, 0, 0.078, 0.064, pearl],
            [0.269, -0.019, 0, 0.018, 0.018, pearl]
        ],
        18
    );
    // A bright lateral line, paired fins and ray markings on the split tail.
    for (const side of [-1, 1]) {
        for (let j = 0; j < 6; j++) {
            const x = -0.159 + j * 0.043;
            b.oval(
                x,
                0.022 + 0.015 * Math.sin(j * 0.6),
                side * (0.069 + 0.0052 * j),
                0.0102,
                0.01,
                0.008,
                j % 2 ? gold : pearl,
                7
            );
        }
        b.oval(0.152, 0.021, side * 0.084, 0.023, 0.024, 0.017, ink, 11);
        b.oval(0.16, 0.03, side * 0.098, 0.007, 0.007, 0.005, 0xffffff, 7);
        b.tri(
            [0.092, -0.036, side * 0.102],
            [-0.115, -0.154, side * 0.209],
            [-0.077, -0.044, side * 0.103],
            gold
        );
        const fin = (u: number, v: number): V => [
            -0.304 - 0.176 * u - 0.075 * u * v,
            0.021 + side * ((0.02 + 0.148 * u) * v),
            0.04 * Math.sin(u * 3.12)
        ];
        for (let j = 0; j < 6; j++) {
            const v = j / 6,
                next = (j + 1) / 6;
            b.tri(
                fin(0, v),
                fin(0.75, v),
                fin(0.75, next),
                j % 2 === 0 ? tail : accent,
                fin(0, next)
            );
            b.tri(fin(0.75, v), fin(1, v), fin(1, next), pearl, fin(0.75, next));
        }
    }
    b.tri([-0.21, 0.064, 0], [-0.088, 0.221, 0], [0.08, 0.141, 0], tail);
    for (let j = 0; j < b.xyz.length; j++) b.xyz[j] = (b.xyz[j] ?? 0) * scale;
    return b.geometry();
}

/** Sunlit underside of the lake. A grid and feathered shafts share the underwater camera's depth. */
function underwaterLight(stage: H.Stage, random: () => number): H.Node {
    const light = new H.Node().addTo(stage);
    const ceiling = new Forms(),
        cells = 88;
    for (let i = 0; i <= cells; i++)
        for (let j = 0; j <= cells; j++) {
            const x = (i - cells / 2) * 0.31,
                z = (j - cells / 2) * 0.31,
                k = ceiling.xyz.length / 3;
            const caustic = 0.5 + 0.5 * Math.sin(x * 3.67 + z * 4.13 + Math.sin(z * 4.88));
            const v = 0.31 + caustic ** 4 * 0.24 + 0.32 * random();
            ceiling.xyz.push(x, -0.028 + 0.016 * caustic, z);
            ceiling.rgb.push(v ** 3 * 0.53, 0.34 + v * 0.84, 0.54 + v * 0.86);
            ceiling.normals.push(0, -1, 0);
            if (i < cells && j < cells)
                ceiling.indices.push(k, k + 1, k + cells + 1, k + 1, k + cells + 2, k + cells + 1);
        }
    ceiling.place(light, new H.BasicMaterial({ lightType: 'NONE', cullMode: 'none' }), false);
    const vertices: number[] = [],
        rgba: number[] = [],
        indices: number[] = [];
    for (let i = 0; i < 20; i++) {
        const x = random() * 9 - 4.91,
            z = 3.95 - random() * 4.22,
            radius = 0.115 + 0.46 * random() ** 2;
        for (let j = 0; j <= 5; j++)
            for (const side of [-1, 0, 1]) {
                const t = j / 5,
                    index = vertices.length / 3;
                vertices.push(
                    x + t * 1.34 + side * radius * (1 + t * 0.56),
                    -t * 2.45 - 0.09,
                    z + t * 0.283
                );
                const fade = Math.min(1, 5 * t) * (1 - t) ** 2;
                rgba.push(0.65, 0.94, 0.87, side === 0 ? 0.152 * fade : 0);
                if (side < 1 && j < 5)
                    indices.push(index, index + 1, index + 3, index + 1, index + 4, index + 3);
            }
    }
    const geometry = new H.Geometry({
        vertices: new H.GeometryData(new Float32Array(vertices), 3),
        colors: new H.GeometryData(new Float32Array(rgba), 4),
        indices: new H.GeometryData(new Uint16Array(indices), 1)
    });
    const material = new H.BasicMaterial({
        lightType: 'NONE',
        cullMode: 'none',
        compositing: { mode: 'additive', premultiplied: false }
    });
    new H.Mesh({ geometry, material, castShadows: false, receiveShadows: false }).addTo(light);
    return light;
}

/** Near-bank shallows. Rock and water-grass positions follow the same height samples as the beach. */
function shallows(
    root: H.Node,
    terrain: H.HeightfieldTerrain,
    random: () => number,
    stone: H.MaterialInstance
): void {
    const bed = new Forms();
    for (let i = 0; i < 560; i++) {
        const x = random() * 10 - 5,
            z = random() * 7 - 1.48,
            y = terrain.heightAt(x, z);
        if (y > -0.34) continue;
        const fringe = Math.abs(x) > 1.8 || z < 1.45;
        const radius = 0.035 + random() ** 3 * (fringe ? 0.32 : 0.037);
        const c = [0x869893, 0xa5a47a, 0x60878e, 0x598480, 0xb6bcb1][i % 5] ?? ivory;
        bed.oval(x, y - 0.012, z, radius * 1.35, radius * 0.73, radius, c, 7);
        if (!fringe || i % 5 !== 0) continue;
        for (let k = 0; k < 10; k++) {
            const h = 0.25 + random() * Math.min(-y - 0.24, 1.05);
            const a = k * 2.4;
            const point = (f: number, s: number): V => [
                x + 0.247 * Math.cos(a) * f + Math.sin(f * 5 + k) * 0.088 * f + s * Math.sin(a),
                y + h * f,
                z + 0.22 * Math.sin(a) * f - s * Math.cos(a)
            ];
            for (let j = 0; j < 5; j++) {
                const first = j / 5,
                    last = (j + 1) / 5;
                const width = (t: number): number => 0.038 * (1 - t ** 3);
                bed.tri(
                    point(first, -width(first)),
                    point(first, width(first)),
                    point(last, width(last)),
                    k % 3 === 0 ? 0x4ba778 : k % 2 ? 0x54ae73 : 0x9ab953,
                    point(last, -width(last))
                );
            }
        }
    }
    bed.place(root, stone, false).layer = 2;
}

export function lakeLife(
    stage: H.Stage,
    material: H.MaterialInstance,
    terrain: H.HeightfieldTerrain,
    random: () => number
): { tick(t: number): void; water(value: boolean): void } {
    const sail = skiff(stage, material);
    const pads = lilyPond(stage, material, random);
    const submergedDetail = new H.Node().addTo(stage);
    shallows(submergedDetail, terrain, random, material);
    const fishPaint = new H.BasicMaterial({ cullMode: 'none', lightType: 'NONE' });
    const scales = new H.BasicMaterial({
        cullMode: 'none',
        specular: new H.Color(0.38, 0.35, 0.21),
        shininess: 14
    });
    const school = new H.Node().addTo(submergedDetail);
    const species = [koi(0.965, 0xff4917), koi(0.79, 0xffae19), koi(0.51, 0xf96a2a)];
    const swimmers = (
        [
            [-0.545, -1.137, 2.78, 0],
            [0.23, -0.8, 2.2, 1],
            [1.01, -1.44, 2.39, 0],
            [-1.07, -1.46, 1.57, 2],
            [0.22, -1.161, 1.91, 2],
            [-1.58, -0.644, 1.385, 1],
            [0.72, -1.36, 1.49, 2],
            [1.55, -0.82, 2.1, 2],
            [-1.36, -0.955, 2.68, 2],
            [-0.24, -1.53, 2.14, 1],
            [0.68, -0.535, 1.205, 2]
        ] as const
    ).map(([x, y, z, id], i) => {
        const mesh = new H.Mesh({
            geometry: species[id] ?? null,
            material: scales,
            layer: 2,
            castShadows: false,
            receiveShadows: false
        }).addTo(school);
        const phase = i * 0.227;
        return { mesh, x, y, z, phase, side: z > 2.49 ? 1 : -1 };
    });
    const bubbles = new Forms();
    for (let i = 0; i < 92; i++) {
        const x = random() * 5 - 2.5,
            y = random() * 1.8 - 2.09,
            z = random() * 2.74 + 1.13,
            r = 0.01 + random() ** 3 * 0.041;
        const arc: V[] = [];
        for (let j = 0; j < 8; j++) {
            const a = (j * tau) / 10 + 0.31;
            arc.push([x + Math.cos(a) * r, y + Math.sin(a) * r, z]);
        }
        bubbles.line(arc, 0.0028, 0x95e6e5, 3);
        bubbles.oval(x - r * 0.48, y + r * 0.61, z, r * 0.217, r * 0.174, r * 0.129, 0xffffff, 6);
    }
    const air = bubbles.place(school, fishPaint, false);
    air.layer = 2;
    const stars = new Forms();
    for (let i = 0; i < 130; i++) {
        const x = random() * 12 - 6,
            z = 1.02 + random() * 9.34;
        if (terrain.heightAt(x, z) > -0.29) continue;
        const r = 0.014 + 0.121 * random() ** 3;
        stars.tri([x - r, 0.055, z], [x, 0.055, z + 0.034], [x + r, 0.055, z], 0xfff8cd, [
            x,
            0.055,
            z - 0.034
        ]);
        if (i % 8 === 0) {
            const p = (a: number): V => [x + Math.cos(a) * 0.047, 0.066 + Math.sin(a) * 0.083, z];
            for (const n of [1, 3])
                stars.tri([x - 0.012, 0.066, z], [x + 0.012, 0.066, z], p((n * tau) / 4), 0xfffdec);
        }
    }
    const shimmer = stars.place(stage, fishPaint, false);
    shimmer.layer = 2;
    const shafts = underwaterLight(stage, random);
    return {
        tick(t) {
            const eye = stage.camera;
            const submerged = (eye?.y ?? 1) < 0;
            // Water absorption obscures the deep bed on long, grazing rays.
            // Retain it when the water is disabled for inspection or the camera dives.
            const distance = eye ? Math.hypot(eye.x, eye.y + 1.2, eye.z - 2.5) : 0;
            submergedDetail.visible =
                submerged || !school.visible || distance < (submergedDetail.visible ? 12 : 11);
            shafts.visible = school.visible && submerged;
            shimmer.visible = school.visible && !submerged;
            shafts.x = 0.213 * Math.sin(t * 0.55);
            sail.x = -1.38 + Math.sin(t * 0.22) * 1.12;
            sail.y = Math.sin(t * 2.16) * 0.023;
            sail.rotationZ = Math.sin(t * 2.2) * 3;
            pads.y = 0.009 * Math.sin(2.1 * t);
            shimmer.x = Math.sin(t * 0.57) * 0.155;
            shimmer.y = Math.cos(t * 2.09) * 0.046 - 0.026;
            if (!submergedDetail.visible || !school.visible) return;
            air.y = Math.sin(t * 0.63) * 0.169;
            for (const { mesh, x, y, z, phase, side } of swimmers) {
                const p = 0.58 * t + phase * 0.24;
                mesh.x = x + side * Math.sin(p) * 0.812;
                mesh.z = z + 0.252 * Math.cos(p);
                mesh.y = y + Math.sin(t * 1.56 + phase * 5.3) * 0.058;
                mesh.rotationY =
                    (side === 1 ? 0 : 180) +
                    ((Math.atan2(0.252 * Math.sin(p), 0.812 * Math.cos(p)) * 180) / Math.PI) *
                        side +
                    Math.sin(t * 4.8 + phase) * 5.4;
                mesh.rotationZ = Math.sin(t * 1.66 + phase) * 5;
            }
        },
        water(value) {
            pads.visible = school.visible = shimmer.visible = sail.visible = value;
        }
    };
}

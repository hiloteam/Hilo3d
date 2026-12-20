import * as H from '../../src/Hilo3d';

type V = [number, number, number];
const tau = Math.PI * 2;
const white = 0xffefcc,
    roof = 0xcb4333,
    wood = 0x66362e,
    navy = 0x203752;
const channel = (v: number): number => ((v & 255) / 255) ** 2.2;
function linear(c: number): V {
    return [channel(c >> 16), channel(c >> 8), channel(c)];
}
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
function normal(a: V, b: V, c: V): V {
    const [x, y, z] = sub(b, a),
        [u, v, w] = sub(c, a);
    const i = y * w - z * v,
        j = z * u - x * w,
        k = x * v - y * u;
    const len = Math.hypot(i, j, k) || 1;
    return [i / len, j / len, k / len];
}

/** Bake static details together. Normals split at hard edges and colors are linear. */
class Forms {
    readonly xyz: number[] = [];
    readonly normals: number[] = [];
    readonly rgb: number[] = [];
    readonly indices: number[] = [];
    tri(a: V, b: V, c: V, tone: number, d?: V): void {
        const n = normal(a, b, c),
            col = linear(tone),
            i = this.xyz.length / 3;
        this.xyz.push(...a, ...b, ...c);
        this.normals.push(...n, ...n, ...n);
        this.rgb.push(...col, ...col, ...col);
        this.indices.push(i, i + 1, i + 2);
        if (d) {
            this.xyz.push(...d);
            this.normals.push(...n);
            this.rgb.push(...col);
            this.indices.push(i, i + 2, i + 3);
        }
    }
    box(
        x: number,
        y: number,
        z: number,
        w: number,
        h: number,
        l: number,
        color: number,
        roll = 0
    ): void {
        const co = Math.cos(roll),
            si = Math.sin(roll);
        const p = (a: number, b: number, c: number): V => [
            x + (co * a * w - si * b * h) * 0.5,
            y + (si * a * w + co * b * h) * 0.5,
            z + c * l * 0.5
        ];
        for (const s of [-1, 1]) {
            this.tri(p(-s, -1, s), p(s, -1, s), p(s, 1, s), color, p(-s, 1, s));
            this.tri(p(s, -1, s), p(s, -1, -s), p(s, 1, -s), color, p(s, 1, s));
            this.tri(p(-1, s, s), p(1, s, s), p(1, s, -s), color, p(-1, s, -s));
        }
    }
    cone(
        x: number,
        y: number,
        z: number,
        r: number,
        top: number,
        h: number,
        color: number,
        n = 10
    ): void {
        const p = (k: number, a: number, b: number): V => [
            x + Math.cos((k * tau) / n) * a,
            y + b,
            z + Math.sin((k * tau) / n) * a
        ];
        for (let i = 0; i < n; i++) {
            const a = p(i, r, 0),
                b = p(i, top, h),
                c = p(i + 1, top, h),
                d = p(i + 1, r, 0);
            if (top === 0) this.tri(a, b, d, color);
            else {
                this.tri(a, b, c, color, d);
                this.tri([x, y + h, z], c, b, color);
            }
            this.tri([x, y, z], a, d, color);
        }
    }
    oval(
        x: number,
        y: number,
        z: number,
        w: number,
        h: number,
        d: number,
        color: number,
        n = 9,
        roll = 0
    ): void {
        const co = Math.cos(roll),
            si = Math.sin(roll),
            rows = Math.ceil(n * 0.55);
        const p = (i: number, j: number): V => {
            const lat = Math.PI * (j / rows - 0.5),
                ang = (i * tau) / n + j * 0.21;
            const a = w * Math.cos(lat) * Math.cos(ang),
                b = h * Math.sin(lat);
            return [
                x + co * a - si * b,
                y + co * b + si * a,
                z + d * Math.cos(lat) * Math.sin(ang)
            ];
        };
        for (let i = 0; i < n; i++)
            for (let j = 0; j < rows; j++) {
                const a = p(i, j),
                    b = p(i, j + 1),
                    c = p(i + 1, j + 1),
                    e = p(i + 1, j);
                if (j === 0) this.tri(a, b, c, color);
                else if (j === rows - 1) this.tri(a, b, e, color);
                else {
                    this.tri(a, b, c, color);
                    this.tri(a, c, e, color);
                }
            }
    }
    geometry(): H.Geometry {
        const Index = this.xyz.length / 3 > 65535 ? Uint32Array : Uint16Array;
        return new H.Geometry({
            vertices: new H.GeometryData(new Float32Array(this.xyz), 3),
            normals: new H.GeometryData(new Float32Array(this.normals), 3),
            colors: new H.GeometryData(new Float32Array(this.rgb), 3),
            indices: new H.GeometryData(new Index(this.indices), 1)
        });
    }
    place(root: H.Node, material: H.MaterialInstance, shadow = true): H.Mesh {
        return new H.Mesh({
            geometry: this.geometry(),
            material,
            castShadows: shadow,
            receiveShadows: shadow
        }).addTo(root);
    }
}

function cottage(b: Forms, x: number, y: number, z: number, s: number, shade: number): void {
    b.box(x, y + 0.44 * s, z, 1.63 * s, 1.12 * s, 1.41 * s, white);
    const gable = y + 1.0 * s;
    b.box(x, y + 0.07 * s, z, 1.72 * s, 0.28 * s, 1.5 * s, 0x98837a);
    b.tri(
        [x - 0.82 * s, gable, z + 0.7 * s],
        [x + 0.82 * s, gable, z + 0.7 * s],
        [x, gable + 0.7 * s, z + 0.7 * s],
        white
    );
    for (const sign of [-1, 1]) {
        b.box(
            x + sign * 0.5 * s,
            gable + 0.29 * s,
            z,
            1.33 * s,
            0.175 * s,
            1.78 * s,
            shade,
            -sign * 0.67
        );
        b.box(x + sign * 0.53 * s, y + 0.59 * s, z + 0.72 * s, 0.29 * s, 0.43 * s, 0.065 * s, navy);
        b.box(
            x + sign * 0.53 * s,
            y + 0.62 * s,
            z + 0.76 * s,
            0.2 * s,
            0.24 * s,
            0.07 * s,
            0xffaf4b
        );
        b.box(x + sign * 0.81 * s, y + 0.59 * s, z, 0.08 * s, 0.43 * s, 0.3 * s, wood);
    }
    b.box(x + 0.52 * s, y + 1.51 * s, z - 0.2 * s, 0.22 * s, 0.83 * s, 0.22 * s, white);
    b.box(x + 0.52 * s, y + 1.91 * s, z - 0.2 * s, 0.28 * s, 0.09 * s, 0.28 * s, shade);
    b.box(x, y + 0.46 * s, z + 0.73 * s, 0.35 * s, 0.89 * s, 0.07 * s, 0x246177);
    b.box(x, gable, z + 0.73 * s, 1.7 * s, 0.09 * s, 0.1 * s, wood);
}

function windmill(
    stage: H.Stage,
    material: H.MaterialInstance,
    x: number,
    y: number,
    z: number
): H.Mesh {
    const b = new Forms();
    b.cone(x, y - 0.7, z, 1.58, 0.93, 4.76, white, 16);
    for (const [base, r, h, c] of [
        [-0.35, 1.6, 0.52, 0x9a7660],
        [0.18, 1.46, 0.13, 0xf3bb76],
        [2, 1.28, 0.13, wood],
        [3.78, 1.06, 0.15, 0xe69a48],
        [3.91, 1.32, 0.24, navy]
    ] as const)
        b.cone(x, y + base, z, r, r, h, c, 16);
    b.cone(x, y + 4.12, z, 1.43, 0.44, 1.09, roof, 16);
    b.cone(x, y + 5.21, z, 0.46, 0.11, 0.36, 0x822e2b, 16);
    b.cone(x, y + 5.5, z, 0.048, 0.025, 1.15, wood);
    b.oval(x, y + 5.63, z, 0.115, 0.115, 0.115, 0xf7af36);
    b.tri([x, y + 6.14, z], [x + 1.2, y + 6.48, z], [x, y + 6.64, z], roof);
    for (let i = 0; i < 14; i++) {
        const a = (i * tau) / 14;
        for (const h of [0.85, 2.7]) {
            if (i % 2 === 0) continue;
            const radius = h === 0.85 ? 1.34 : 1.12;
            const px = x + Math.cos(a) * radius,
                pz = z + Math.sin(a) * radius;
            b.box(px, y + h, pz, 0.29, 0.57, 0.29, navy);
            b.box(px, y + h - 0.305, pz, 0.42, 0.08, 0.42, 0xda6441);
        }
    }
    b.box(x, y + 0.57, z + 1.43, 0.59, 1.16, 0.1, 0x226278);
    b.oval(x, y + 1.13, z + 1.42, 0.31, 0.28, 0.08, 0x226278);
    b.oval(x + 0.18, y + 0.65, z + 1.51, 0.06, 0.06, 0.05, 0xffb749);
    b.place(stage, material);
    const wheel = new Forms();
    for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        const panel = (
            dx: number,
            dist: number,
            w: number,
            h: number,
            depth: number,
            col: number
        ): void => {
            wheel.box(
                Math.cos(a) * dx - Math.sin(a) * dist,
                Math.cos(a) * dist + Math.sin(a) * dx,
                depth,
                w,
                h,
                0.068,
                col,
                a
            );
        };
        panel(0, 1.74, 0.095, 3.5, 0, wood);
        panel(-0.315, 2.25, 0.59, 2.34, 0.02, 0xfff3cc);
        panel(-0.315, 3.25, 0.59, 0.35, 0.064, 0xe3472e);
        panel(-0.315, 2.93, 0.59, 0.08, 0.064, 0xe3472e);
        panel(-0.64, 2.25, 0.045, 2.49, 0.042, wood);
        for (let k = 0; k < 7; k++) panel(-0.315, 1.05 + 0.4 * k, 0.78, 0.038, 0.115, 0xa65c36);
    }
    wheel.oval(0, 0, 0.05, 0.33, 0.33, 0.24, navy, 12);
    wheel.oval(0, 0, 0.22, 0.2, 0.2, 0.18, 0xffac32, 12);
    return wheel.place(stage, material).setPosition(x, y + 3.95, z + 1.72);
}

function fox(stage: H.Stage, material: H.MaterialInstance): H.Node {
    const b = new Forms(),
        ginger = 0xf07624;
    b.oval(-0.69, 0.47, 0, 0.56, 0.25, 0.24, ginger, 11, 0.5);
    b.oval(-1.04, 0.29, 0, 0.23, 0.18, 0.2, white, 10, 0.5);
    b.oval(0, 0.5, 0, 0.43, 0.52, 0.35, ginger, 12);
    b.oval(0, 0.51, 0.19, 0.31, 0.43, 0.23, white, 11);
    for (const sign of [-1, 1]) {
        b.oval(sign * 0.23, 0.16, 0.28, 0.14, 0.18, 0.14, wood);
        b.oval(sign * 0.18, 0.08, 0.37, 0.12, 0.097, 0.14, navy);
    }
    b.oval(0, 0.89, 0, 0.53, 0.154, 0.51, 0xd82a28, 15);
    b.box(-0.42, 0.64, 0.32, 0.18, 0.46, 0.09, 0xe13127, -0.52);
    b.box(-0.49, 0.5, 0.33, 0.19, 0.08, 0.1, 0xffc048, -0.52);
    const base = b.place(stage, material);
    const face = new Forms();
    face.oval(0, 0.31, 0, 0.588, 0.48, 0.49, ginger, 16);
    for (const s of [-1, 1]) {
        face.oval(s * 0.39, 0.62, 0, 0.22, 0.42, 0.185, ginger, 9, -s * 0.38);
        face.oval(s * 0.425, 0.69, 0.105, 0.147, 0.275, 0.085, wood, 9, -s * 0.38);
        face.oval(s * 0.205, 0.18, 0.299, 0.337, 0.205, 0.181, white, 11, s * 0.21);
        face.oval(s * 0.236, 0.33, 0.452, 0.052, 0.072, 0.05, navy);
        face.oval(s * 0.244, 0.356, 0.499, 0.017, 0.018, 0.012, 0xffffff, 6);
    }
    face.oval(0, 0.184, 0.52, 0.086, 0.056, 0.052, navy);
    const head = face.place(base, material).setPosition(0, 0.92, 0.065);
    base.setPosition(-3.17, 0.53, 8.15);
    base.rotationY = 24;
    return head;
}

function horizon(stage: H.Stage, random: () => number): void {
    // A continuous vertex-painted skydome keeps the reflected horizon aligned in every view.
    const dome = new Forms();
    const columns = 72,
        rows = 36;
    for (let j = 0; j <= rows; j++)
        for (let i = 0; i <= columns; i++) {
            const lat = Math.PI * (j / rows - 0.5),
                az = (tau * i) / columns;
            const x = Math.cos(lat) * Math.cos(az),
                y = Math.sin(lat),
                z = Math.cos(lat) * Math.sin(az);
            dome.xyz.push(x * 125, y * 125, z * 125);
            dome.normals.push(-x, -y, -z);
            const g = Math.min(1, Math.max(0, y) * 2.6) ** 0.8;
            const glow = Math.max(0, -x * 0.33 + y * 0.23 - z * 0.915) ** 33;
            dome.rgb.push(
                0.61 - 0.565 * g + 0.9 * glow,
                0.86 - 0.49 * g + 0.42 * glow,
                1 - 0.23 * g + 0.06 * glow
            );
            if (i < columns && j < rows) {
                const k = j * (columns + 1) + i;
                dome.indices.push(
                    k,
                    k + 1,
                    k + columns + 1,
                    k + 1,
                    k + columns + 2,
                    k + columns + 1
                );
            }
        }
    const unlit = new H.BasicMaterial({ lightType: 'NONE', cullMode: 'none' });
    dome.place(stage, unlit, false);
    const clouds = new Forms();
    for (let i = 0; i < 28; i++) {
        const a = (i * tau) / 28;
        const x = 87 * Math.cos(a),
            z = 87 * Math.sin(a),
            y = 13 + random() * 20;
        for (let j = 0; j < 9; j++) {
            const b = (j - 4) * 2.05;
            const radius = (1 - Math.abs(b) / 13) * (3 + random() * 3.7);
            clouds.oval(
                x - b * Math.sin(a),
                y + radius * 0.42,
                z + b * Math.cos(a),
                radius * 1.46,
                radius,
                radius * 1.4,
                0xfffaed,
                9
            );
        }
        clouds.oval(x, y - 0.7, z, 8, 0.79, 6, 0xfffcf1, 10);
    }
    for (let i = 0; i < clouds.rgb.length; i += 3) {
        const y = clouds.normals[i + 1] ?? 0;
        const lum = 0.5 + 0.5 * y;
        clouds.rgb[i] = 0.56 + lum * 0.78;
        clouds.rgb[i + 1] = 0.73 + lum * 0.53;
        clouds.rgb[i + 2] = 0.91 + lum * 0.2;
    }
    clouds.place(stage, unlit, false);
    const ranges = new Forms();
    for (let ring = 0; ring < 3; ring++) {
        const r = [72, 51, 35][ring] ?? 40;
        const levels = [0x9dc2d6, 0x70a3ba, 0x4f8d95];
        const base = linear(levels[ring] ?? 0x719099);
        const steps = 128;
        const point = (i: number): V => {
            const a = (tau * i) / steps;
            const elevation =
                0.092 +
                0.075 * Math.sin(a * 6 + 1.37 * ring) +
                0.048 * Math.cos(a * 11 + 3.7 * ring) +
                0.021 * Math.sin(a * 25) +
                0.009 * Math.cos(a * 49);
            return [r * Math.cos(a), r * (elevation + (2 - ring) * 0.031), r * Math.sin(a)];
        };
        for (let i = 0; i < steps; i++) {
            const [x, y, z] = point(i);
            const lift = 0.025 * Math.sin(9 * i + ring);
            for (const h of [-6, y * 0.54, y * 0.82, y]) {
                const snow = ring === 0 && h > 12 ? 0.5 : 0;
                const haze = 0.14 * (1 - Math.max(h, 0) / y);
                ranges.xyz.push(x, h, z);
                ranges.normals.push(0, 1, 0);
                ranges.rgb.push(
                    base[0] + haze + lift + snow,
                    base[1] + haze + lift + snow,
                    base[2] + haze + lift + snow
                );
            }
            for (let j = 0; j < 3; j++) {
                const a = (ring * steps + i) * 4 + j,
                    b = (ring * steps + ((i + 1) % steps)) * 4 + j;
                ranges.indices.push(a, b, a + 1, b, b + 1, a + 1);
            }
        }
    }
    ranges.place(stage, unlit, false);
}

function grass(): H.Geometry {
    const b = new Forms();
    for (let i = 0; i < 7; i++) {
        const a = (i * tau) / 7,
            x = Math.cos(a) * 0.14,
            z = Math.sin(a) * 0.14;
        const c = [0x81bb42, 0xb2cf36, 0x4b9d51, 0xcddb49][i % 4] ?? 0x98b64a;
        b.tri(
            [x - 0.037, 0, z - 0.033],
            [x + 0.037, 0, z + 0.033],
            [x * 1.54, 0.19 + (i % 3) * 0.08, z * 1.7],
            c
        );
    }
    return b.geometry();
}
function pine(): H.Geometry {
    const tree = new Forms();
    tree.cone(0, -0.2, 0, 0.11, 0.053, 1.5, wood, 5);
    tree.cone(0, 0.38, 0, 0.65, 0, 1.42, 0x165469, 7);
    tree.cone(0, 0.94, 0, 0.54, 0, 1.36, 0x277568, 7);
    tree.cone(0, 1.52, 0, 0.39, 0, 1.24, 0x469578, 7);
    return tree.geometry();
}

export interface Windmere {
    readonly terrain: H.HeightfieldTerrain;
    readonly plants: number;
    style(toon: boolean, grass: boolean): void;
    tick(seconds: number, previous: number): void;
}

export function buildWindmere(stage: H.Stage): Windmere {
    let seed = 481516;
    const random = (): number => {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
        return seed / 4294967296;
    };
    horizon(stage, random);
    const stone = new H.BasicMaterial({
        toon: { bands: 4, softness: 0.16, rim: new H.Color(0.069, 0.051, 0.022) },
        specular: new H.Color(0.042, 0.034, 0.015),
        cullMode: 'none'
    });
    const flora = new H.BasicMaterial({
        lightType: 'LAMBERT',
        toon: { bands: 3, rim: new H.Color(0.045, 0.05, 0) },
        cullMode: 'none',
        wind: { amplitude: 0.112, direction: 0.23 }
    });
    const heights = new Float32Array(193 * 193);
    const hill = (x: number, z: number, cx: number, cz: number, r: number, d: number): number =>
        Math.exp(-(((x - cx) / r) ** 2 + ((z - cz) / d) ** 2));
    for (let i = 0; i < heights.length; i++) {
        const x = ((i % 193) - 96) / 3,
            z = (Math.floor(i / 193) - 96) / 3;
        const bank = Math.min(1, Math.max(0, (Math.abs(x) + 0.63 * z - 9.5) / 3));
        const shore = Math.min(1, Math.max(0, (-z - 10) / 8));
        const rough =
            0.096 * Math.sin(x * 1.43 + z * 1.9) +
            0.067 * Math.sin(z * 3.1 - x * 0.43) +
            0.035 * random();
        heights[i] =
            -1.39 +
            3.72 * hill(x, z, 3.9, -5.4, 5.9, 5.6) +
            3.16 * hill(x, z, -10, -4.1, 5.8, 6.2) +
            3.05 * bank +
            shore * (3.9 + 2 * Math.cos(x * 0.52) + Math.sin(x * 0.6 + z * 0.38)) +
            rough;
    }
    const terrain = new H.HeightfieldTerrain({
        heights,
        size: 64,
        tileCells: 48,
        lodDistances: [16, 31],
        layers: [
            { color: linear(0xe2bf7b), weight: (_x, _z, h) => (h < 0.36 ? 1 : 0) },
            {
                color: linear(0x8fba58),
                weight: (x, z, h) => (h < 0.31 ? 0 : 0.72 + Math.sin(x * 2 + z) ** 2)
            },
            {
                color: linear(0xf8d976),
                weight: (x, z, h) => (h < 0.3 ? 0 : Math.max(0, Math.sin(x * 0.72 - z * 0.43)) ** 3)
            },
            {
                color: linear(0x526c5d),
                weight: (_x, _z, _h, slope) => Math.max(0, slope - 0.58) * 4
            }
        ]
    });
    terrain.root.addTo(stage);
    const island = terrain.heightAt(3.8, -5.5);
    const wheel = windmill(stage, stone, 3.8, island, -5.5);
    const town = new Forms();
    for (const [x, z, s, color] of [
        [-0.5, -5.2, 1.15, roof],
        [1, -7, 0.88, 0x285073],
        [7.1, -4.25, 1.22, roof],
        [8.5, -6.15, 1.17, 0xd86632],
        [-6.7, -4.35, 1.26, 0xb33d2b],
        [-9.22, -5.4, 1.21, navy],
        [-10.4, -3.3, 0.96, roof]
    ] as const)
        cottage(town, x, terrain.heightAt(x, z) - 0.12, z, s, color);
    // Stone quay, timber bridge and painted rails.
    for (let i = 0; i <= 26; i++) {
        const x = -7 + i * 0.32,
            y = 0.69 + Math.sin((i * Math.PI) / 26) * 0.46,
            z = -3.7;
        town.box(x, y, z, 0.327, 0.16, 1.05, 0x955239);
        for (const side of [-1, 1]) {
            town.box(x, y + 0.47, z + side * 0.48, 0.345, 0.067, 0.07, 0xcc5133);
            if (i % 3 === 0) town.box(x, y + 0.25, z + side * 0.48, 0.065, 0.62, 0.08, wood);
            if (i % 6 === 0) town.cone(x, -1, z + side * 0.41, 0.092, 0.077, y + 1, wood, 6);
        }
    }
    for (let i = 0; i < 130; i++) {
        const x = random() * 28 - 14,
            z = random() * 12 - 10,
            y = terrain.heightAt(x, z);
        if (y < -0.65 || y > 0.61) continue;
        const r = 0.13 + random() * 0.45;
        town.oval(x, y, z, r * 1.52, r, r * 1.32, i % 2 ? 0x858171 : 0x707371, 6);
    }
    const dock = new Forms();
    for (let i = 0; i < 19; i++) {
        dock.box(-5.51 + i * 0.18, 0.43, 8.74, 0.176, 0.14, 1.9, i % 3 === 0 ? 0xb5764a : 0xd4995f);
    }
    dock.box(-3.34, 0.445, 8.74, 1.27, 0.16, 1.9, 0xbf8051);
    for (let i = 0; i < 4; i++)
        for (const z of [7.96, 9.52]) {
            const x = -6.7 + i * 1.27;
            dock.cone(x, -1.5, z, 0.093, 0.082, 2.26, wood, 9);
            dock.cone(x, 0.65, z, 0.094, 0.094, 0.057, 0xf0ba70, 9);
        }
    dock.place(stage, stone);
    for (let i = 0; i < 110; i++) {
        const x = random() * 31 - 15,
            z = random() * 20 - 14,
            y = terrain.heightAt(x, z);
        if (y < 0.25 || z > 3 || (x > -2.2 && x < 8 && z > -8.7) || (x < -5 && z > -7)) continue;
        const scale = 0.51 + random() * 0.87;
        town.cone(x, y - 0.22, z, 0.12, 0.095, 1.45 * scale, wood, 7);
        for (let j = 0; j < 4; j++) {
            const a = (j * tau) / 4;
            town.oval(
                x + 0.38 * Math.cos(a) * scale,
                y + (j === 0 ? 1.96 : 1.55) * scale,
                z + 0.38 * Math.sin(a) * scale,
                0.73 * scale,
                0.81 * scale,
                0.73 * scale,
                i % 3 ? 0x73ab37 : 0xe69c32,
                7
            );
        }
    }
    town.place(stage, stone);
    const plants = terrain.scatter({
        seed: 310,
        count: 32000,
        geometry: grass(),
        material: flora,
        scale: [0.58, 1.55],
        maxDistance: 25,
        thinDistance: 13,
        density: (x, z, y) => (y > 0.18 && z < 15 && z > -12 && Math.abs(x) < 16 ? 1 : 0)
    });
    // Fine grass is subpixel in the mirror. Keep the trees and buildings in both views.
    for (const child of terrain.root.children)
        if (child instanceof H.Mesh && child.material === flora) child.layer = 2;
    const pines = terrain.scatter({
        seed: 2003,
        count: 2650,
        geometry: pine(),
        material: flora,
        scale: [0.41, 1.19],
        thinDistance: 39,
        density: (x, z, h) => (h > 0.61 && (z < -10 || Math.abs(x) > 13) ? 0.78 : 0)
    });
    const blossoms = new Forms();
    for (let i = 0; i < 1400; i++) {
        const x = 28 * random() - 14,
            z = 20 * random() - 8,
            h = terrain.heightAt(x, z);
        if (h < 0.18 || h > 2.82) continue;
        const r = 0.022 + random() * 0.051;
        blossoms.oval(
            x,
            h + 0.18 + random() * 0.19,
            z,
            r,
            r * 0.87,
            r,
            i % 4 === 0 ? 0xff6f48 : i % 3 ? 0xfff9dd : 0xffc42a,
            5
        );
    }
    blossoms.place(stage, stone, false);
    const head = fox(stage, stone);
    const boat = new Forms();
    boat.oval(0, 0.08, 0, 0.77, 0.18, 0.32, 0x8a3725, 9);
    boat.box(0, 0.85, 0, 0.034, 1.63, 0.035, wood);
    boat.tri([-0.59, 0.33, 0], [-0.04, 0.33, 0], [-0.04, 1.53, 0], white);
    boat.tri([0.05, 0.39, 0], [0.62, 0.39, 0], [0.05, 1.34, 0], 0xf46838);
    const sail = boat.place(stage, stone).setPosition(-1.72, 0, 3.85);
    const birds = new Forms();
    for (let i = 0; i < 12; i++) {
        const x = random() * 11 - 6,
            y = 7.4 + random() * 2.75,
            z = -6 - random() * 12;
        for (const sign of [-1, 1])
            birds.tri(
                [x, y, z],
                [x + sign * 0.29, y + 0.14, z],
                [x + sign * 0.13, y + 0.12, z - 0.08],
                navy
            );
    }
    const flock = birds.place(
        stage,
        new H.BasicMaterial({ lightType: 'NONE', cullMode: 'none' }),
        false
    );
    // Floating lily pads form a second scale cue at the near edge of the lake.
    const lilies = new Forms();
    for (const [x, z] of [
        [2.75, 8.45],
        [3.46, 8.85],
        [2.85, 9.26],
        [1.99, 8.75],
        [-1.8, 6.1],
        [-2.35, 5.94],
        [0.34, 10.5],
        [1.08, 10.83]
    ] as const) {
        const size = random() * 0.18 + 0.22;
        lilies.oval(x, 0.044, z, size, 0.022, size * 0.86, 0x4c9954, 9);
        if (size > 0.29) {
            for (let k = 0; k < 7; k++) {
                const a = (k * tau) / 7;
                lilies.oval(
                    x + Math.cos(a) * 0.078,
                    0.096,
                    z + Math.sin(a) * 0.078,
                    0.066,
                    0.073,
                    0.064,
                    k % 2 ? 0xff8aa7 : 0xffd4d3,
                    5
                );
            }
            lilies.oval(x, 0.13, z, 0.066, 0.062, 0.066, 0xffc557, 7);
        }
    }
    const pads = lilies.place(stage, stone, false);
    const shoal = new Forms();
    for (let i = 0; i < 11; i++) {
        const x = random() * 4.1 - 2.15,
            y = -0.34 - random() * 0.57,
            z = random() * 2.7;
        const c = i % 3 === 0 ? 0xffb436 : 0xf76729;
        shoal.oval(x, y, z, 0.21, 0.098, 0.075, c, 9);
        shoal.oval(x + 0.04, y - 0.026, z, 0.051, 0.074, 0.081, white, 7);
        shoal.oval(x + 0.124, y + 0.029, z + 0.054, 0.023, 0.023, 0.021, navy, 6);
        shoal.tri([x - 0.13, y, z], [x - 0.33, y + 0.113, z], [x - 0.32, y - 0.11, z], c);
        shoal.tri(
            [x - 0.066, y, z + 0.035],
            [x - 0.132, y - 0.045, z + 0.157],
            [x - 0.014, y - 0.037, z + 0.068],
            white
        );
    }
    const school = shoal.place(stage, stone, false);
    school.layer = 2;
    const plain = new H.BasicMaterial({ lightType: 'LAMBERT', cullMode: 'none' });
    const plainGrass = new H.BasicMaterial({
        lightType: 'LAMBERT',
        cullMode: 'none',
        wind: { amplitude: 0.112, direction: 0.23 }
    });
    const vegetation = new H.Node().addTo(terrain.root);
    for (const child of [...terrain.root.children])
        if (child instanceof H.Mesh && child.material === flora) child.addTo(vegetation);
    let wind = flora;
    return {
        terrain,
        plants: plants + pines,
        style(toon, showGrass) {
            vegetation.visible = showGrass;
            wind = toon ? flora : plainGrass;
            stage.traverse(node => {
                if (node instanceof H.Mesh) {
                    if (node.material === plain || node.material === stone)
                        node.material = toon ? stone : plain;
                    if (node.material === plainGrass || node.material === flora)
                        node.material = wind;
                }
                return H.Node.TRAVERSE_STOP_NONE;
            });
        },
        tick(t, previous) {
            wheel.rotationZ = 25 - t * 13;
            head.rotationZ = Math.sin(t * 1.6) * 5;
            head.rotationY = 4 + Math.sin(t * 0.72) * 14;
            sail.x = -1.72 + Math.sin(t * 0.22) * 1.38;
            sail.y = Math.sin(t * 2.16) * 0.036;
            sail.rotationZ = Math.sin(t * 2.2) * 3;
            flock.x = Math.sin(t * 0.16) * 6;
            pads.y = 0.014 * Math.sin(2.1 * t);
            school.y = 0.045 * Math.sin(2.8 * t);
            school.x = Math.sin(t * 0.32) * 1.18;
            school.rotationY = Math.sin(t * 0.32) * 78;
            wind.setWindTime(t, previous);
        }
    };
}

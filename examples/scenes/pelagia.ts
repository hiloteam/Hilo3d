import { GaussianSplat, parseGaussianSplat } from '@hilo/addon-gaussian-splatting';
import { Node } from '../../src/Hilo3d';

export const waters = {
    aurora: {
        veil: 0x1836b8,
        light: 0x21d9fa,
        edge: 0xd6ffff,
        thread: 0x8455e9,
        core: 0xff5689,
        fire: 0xffd8b5
    },
    coral: {
        veil: 0xb03868,
        light: 0xff8248,
        edge: 0xffebbc,
        thread: 0xe73273,
        core: 0xff9c44,
        fire: 0xffe7a5
    },
    lagoon: {
        veil: 0x057785,
        light: 0x00ffc5,
        edge: 0xe9ffcd,
        thread: 0x42baff,
        core: 0xb0d854,
        fire: 0xd2ffd2
    }
};
export type Water = keyof typeof waters;
type Pigment = (typeof waters)[Water];
type Point = readonly [number, number, number];
const { sin, cos, PI } = Math;
const tau = PI * 2;

function mix(a: number, b: number, amount: number): number {
    const t = Math.min(1, Math.max(0, amount));
    const channel = (shift: number): number =>
        Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t);
    return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}

function sequence(seed: number): () => number {
    let state = seed;
    return () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

// Build the standard 32-byte SPLAT representation once. Each fiber sample is a real
// ellipsoid, with its major axis rotated from +X into the local curve tangent.
class Cloud {
    readonly #bytes: Uint8Array;
    readonly #values: Float32Array;
    count = 0;
    constructor(capacity: number) {
        this.#bytes = new Uint8Array(capacity * 32);
        this.#values = new Float32Array(this.#bytes.buffer);
    }
    put(p: Point, radius: number, color: number, opacity: number, previous?: Point): void {
        if (this.count * 32 >= this.#bytes.length)
            throw new Error('Pelagia cloud capacity exceeded');
        const [x, y, z] = p;
        const dx = previous ? x - previous[0] : 0,
            dy = previous ? y - previous[1] : 0,
            dz = previous ? z - previous[2] : 0;
        const length = Math.hypot(dx, dy, dz);
        const index = this.count++ * 8;
        this.#values[index] = x - dx * 0.5;
        this.#values[index + 1] = y - dy * 0.5;
        this.#values[index + 2] = z - dz * 0.5;
        this.#values[index + 3] = Math.max(radius, length * 0.68);
        this.#values[index + 4] = radius;
        this.#values[index + 5] = radius;
        const offset = index * 4 + 24;
        this.#bytes[offset] = color >>> 16;
        this.#bytes[offset + 1] = color >>> 8;
        this.#bytes[offset + 2] = color;
        this.#bytes[offset + 3] = Math.round(opacity * 255);
        // The two tangent directions describe the same ellipsoid. Choose the nearer one.
        const w = length + Math.abs(dx);
        const scale = length > 0 ? (dx < 0 ? -127 : 127) / Math.hypot(w, dy, dz) : 0;
        this.#bytes[offset + 4] = length > 0 ? 128 + Math.round(w * Math.abs(scale)) : 255;
        this.#bytes[offset + 5] = 128;
        this.#bytes[offset + 6] = 128 - Math.round(dz * scale);
        this.#bytes[offset + 7] = 128 + Math.round(dy * scale);
    }
    node(parent: Node): GaussianSplat {
        const data = parseGaussianSplat(this.#bytes.subarray(0, this.count * 32), {
            format: 'splat'
        });
        const node = new GaussianSplat(data, { cacheView: false, alphaCutoff: 0.004 });
        parent.addChild(node);
        return node;
    }
}

function bellPoint(t: number, angle: number, offset = 0): Point {
    const fold = cos(16 * angle + 0.55 * sin(6 * t));
    const skirt = t ** 7;
    const r =
        sin(1.68 * t) *
            (1 + 0.012 * t * fold + skirt * (0.036 * cos(16 * angle) + 0.012 * sin(48 * angle))) +
        offset;
    const y =
        0.34 +
        0.79 * cos(1.68 * t) +
        skirt * (0.065 * cos(16 * angle) + 0.017 * sin(48 * angle)) +
        0.017 * t * sin(5 * angle + 3 * t);
    return [r * cos(angle), y, r * sin(angle)];
}

function bell(color: Pigment, random: () => number): Cloud {
    const cloud = new Cloud(70000);
    // The membrane is translucent on both sides. Soft pools of color sit under a
    // thin, speckled skin and the radiating network of canals.
    for (let i = 0; i < 35500; i++) {
        const t = Math.acos(1 - random() * 1.108) / 1.68;
        const a = tau * random();
        const stripe = 0.5 + 0.5 * cos(16 * a + 0.8 * sin(t * 4));
        const shimmer = 0.5 + 0.5 * sin(t * 26 + sin(7 * a) * 2 + sin(3 * a + t * 4) * 4);
        const body = mix(color.veil, color.light, 0.08 + 0.4 * stripe + 0.24 * shimmer);
        const glint = random() > 0.948;
        const tint = mix(body, color.thread, 0.65 * t * t);
        const luminous = 0.35 + 0.6 * stripe ** 6 + 0.27 * cos(8 * a + t * 7);
        cloud.put(
            bellPoint(t, a, glint ? 0.005 : random() * 0.033 - 0.021),
            glint ? 0.0017 + random() ** 3 * 0.007 : 0.008 + random() * 0.012,
            glint ? color.edge : tint,
            glint ? 0.88 : 0.038 + 0.062 * luminous
        );
    }
    // Fine bright radial channels fork before they reach the scalloped margin.
    for (let rib = 0; rib < 32; rib++) {
        const origin = (tau * rib) / 32;
        for (let branch = -1; branch <= 1; branch++) {
            const start = branch === 0 ? 0.055 : 0.38 + random() * 0.3;
            const steps = Math.ceil((1 - start) * 140);
            let last: Point | undefined;
            for (let i = 0; i <= steps; i++) {
                const t = start + ((1 - start) * i) / steps;
                const a =
                    origin +
                    0.052 * sin(5 * t + rib * 0.39) +
                    0.009 * sin(27 * t + rib) +
                    0.003 * sin(69 * t + rib * 1.4) +
                    branch * (t - start) * 0.148;
                const p = bellPoint(t, a, 0.012);
                cloud.put(
                    p,
                    branch === 0 ? 0.0042 : 0.0018,
                    mix(color.edge, color.light, t * 0.83),
                    branch === 0 ? 0.54 : 0.29,
                    last
                );
                last = p;
            }
        }
    }
    for (let band = 0; band < 10; band++) {
        let last: Point | undefined;
        for (let n = 0; n <= 1180; n++) {
            const a = (tau * n) / 1180;
            const p = bellPoint(
                1 - band * 0.007 + 0.007 * sin(64 * a + band * 0.3),
                a,
                0.022 * sin(32 * a + band * 0.45)
            );
            const fringe = band < 3;
            cloud.put(
                p,
                fringe ? 0.0048 : 0.0036,
                fringe
                    ? mix(color.fire, color.core, sin(a * 24) ** 2)
                    : mix(color.thread, color.edge, cos(32 * a + band) ** 2),
                fringe ? 0.62 : 0.28,
                last
            );
            if (fringe && n % 12 === 0) cloud.put(p, 0.013, color.fire, 0.84);
            last = p;
        }
    }
    for (let i = 0; i < 5200; i++) {
        const a = random() * tau;
        const r = Math.sqrt(random()) * (0.45 + 0.11 * cos(4 * a));
        const y = 0.51 + 0.39 * (1 - r * 1.65) + 0.035 * sin(28 * a) + random() * 0.04;
        cloud.put(
            [r * cos(a), y, r * sin(a)],
            0.006 + 0.01 * random(),
            mix(color.core, color.fire, random() ** 4),
            0.185
        );
    }
    return cloud;
}

// Voluted ribbons around four independent oral arms. A twist around the local spine
// and oscillating edge folds keep their silhouette distinct from every viewpoint.
function ribbons(group: number, color: Pigment, random: () => number): Cloud {
    const cloud = new Cloud(24000);
    for (let arm = group; arm < 6; arm += 2) {
        const phase = (tau * arm) / 6;
        const reach = 1.65 + 0.7 * random();
        for (let row = 0; row < 32; row++) {
            const v = row / 15.5 - 1;
            let last: Point | undefined;
            for (let n = 0; n <= 217; n++) {
                const u = n / 217;
                const twist = phase + u * 9 + 0.8 * sin(11 * u + phase);
                const frill =
                    sin(42 * u + v * 4.8 + phase + sin(22 * u)) + 0.38 * sin(111 * u + v * 8);
                const spread = (0.145 + 0.07 * sin(6 * u + phase)) * (1 - u ** 2);
                const width = spread * v * (1 + 0.24 * frill);
                const radius = 0.22 + 0.106 * sin(10 * u + phase);
                const x =
                    radius * cos(phase + u * 2.8) +
                    width * cos(twist) -
                    0.08 * u -
                    0.2 * sin(8 * u) * u;
                const y = 0.55 - reach * u + frill * 0.05 * v + 0.04 * sin(6 * twist + v) * u;
                const z =
                    radius * sin(phase + u * 2.8) +
                    width * sin(twist) +
                    0.18 * u * cos(6 * u + phase);
                const p: Point = [x, y, z];
                const edge = Math.abs(v) ** 5;
                const tint = mix(
                    color.thread,
                    color.core,
                    0.47 + 0.4 * sin(15 * u + phase + v * 2)
                );
                const hot = mix(color.light, color.fire, 0.45 + 0.39 * cos(twist));
                cloud.put(
                    p,
                    (0.004 + 0.003 * (1 - edge)) * (1 - 0.68 * u * u),
                    mix(tint, hot, edge),
                    (0.085 + 0.32 * edge) * (1 - 0.64 * u * u),
                    last
                );
                last = p;
            }
        }
    }
    return cloud;
}

function filaments(group: number, color: Pigment, random: () => number): Cloud {
    const cloud = new Cloud(9000);
    for (let strand = group; strand < 72; strand += 3) {
        const a = (tau * strand) / 72;
        const reach = 0.5 + 2.48 * random() ** 0.67;
        const wave = 0.06 + random() * 0.22;
        const curl = random() * tau;
        const start = bellPoint(1, a);
        const tone = strand % 4 === 0 ? color.core : strand % 4 === 1 ? color.edge : color.light;
        const thickness = 0.0014 + random() ** 2 * 0.0035;
        const steps = Math.ceil(reach * 87);
        let last: Point = start;
        for (let n = 1; n <= steps; n++) {
            const u = n / steps;
            const r = 1 - 0.5 * u + wave * sin(u * 10 + curl) * u;
            const x =
                start[0] * r - 0.25 * u + u * wave * sin(8 * u + curl) - 0.16 * u * sin(u * 8);
            const y = start[1] - u * reach;
            const z = start[2] * r + u * wave * cos(12 * u + curl);
            const p: Point = [x + 0.009 * sin(36 * u + curl), y, z + 0.018 * sin(31 * u + a)];
            cloud.put(
                p,
                thickness * (1 - 0.65 * u),
                mix(tone, color.thread, u),
                0.6 * (1 - u ** 3),
                last
            );
            if (strand % 4 === 0 && n % 13 === 0)
                cloud.put(p, thickness * 2.2, color.fire, 0.67 * (1 - u));
            last = p;
        }
    }
    return cloud;
}

function distant(color: Pigment, random: () => number): Cloud {
    const cloud = new Cloud(6000);
    for (let i = 0; i < 3100; i++) {
        const t = Math.sqrt(random());
        cloud.put(bellPoint(t, tau * random()), 0.037, t > 0.92 ? color.edge : color.light, 0.11);
    }
    for (let line = 0; line < 22; line++) {
        const a = tau * random(),
            reach = 1.2 + random() * 1.9;
        let last: Point | undefined;
        for (let i = 0; i < 65; i++) {
            const u = i / 65;
            const r = 0.9 - 0.64 * u + 0.12 * sin(10 * u + a);
            const p: Point = [r * cos(a) + 0.18 * sin(7 * u), 0.29 - reach * u, r * sin(a)];
            cloud.put(p, 0.018, color.light, 0.25 * (1 - u), last);
            last = p;
        }
    }
    return cloud;
}

export interface Pelagia {
    readonly root: Node;
    readonly count: number;
    update(seconds: number, aspect: number, scale: number, points: boolean): void;
}

/** A deterministic animated 3DGS sculpture, built once per palette change. */
export function createPelagia(water: Water): Pelagia {
    const random = sequence(0x2b3842);
    const color = waters[water];
    const root = new Node({ name: 'Pelagia' });
    const body = new Node({ name: 'Medusa' }).addTo(root);
    const crown = bell(color, random).node(body);
    const arms = [0, 1].map(i => ribbons(i, color, random).node(body));
    const threads = [0, 1, 2].map(i => filaments(i, color, random).node(body));
    crown.setPivot(0, 0.34, 0);
    for (const arm of arms) arm.setPivot(0, 0.5, 0);
    for (const thread of threads) thread.setPivot(0, 0.32, 0);
    const baby = distant(color, random).node(root);
    const swarm = [baby, baby.clone().addTo(root), baby.clone().addTo(root)];
    const plankton = new Cloud(3300);
    for (let i = 0; i < 2600; i++) {
        const r = random();
        const p: Point = [(random() - 0.5) * 12, (random() - 0.5) * 8, -7 + random() * 9.4];
        const size = r < 0.95 ? 0.001 + random() ** 2 * 0.006 : 0.01 + random() ** 3 * 0.043;
        plankton.put(
            p,
            size,
            mix(color.edge, color.light, random()),
            r < 0.95 ? 0.06 + 0.64 * random() ** 4 : 0.028 + 0.046 * random()
        );
    }
    const dust = plankton.node(root);
    const main = [crown, ...arms, ...threads];
    const count = [...main, ...swarm, dust].reduce((sum, node) => sum + node.data.count, 0);
    return {
        root,
        count,
        update(t, aspect, scale, points) {
            const narrow = aspect < 1.12;
            const pulse = sin(t * 2.25 - 0.5 * sin(t * 2.25));
            body.setPosition(
                narrow ? -0.09 : Math.min(0.64, (aspect - 0.85) * 0.56),
                -0.041 + 0.05 * sin(t * 1.11),
                0
            );
            body.setRotation(-17 + 3 * sin(t * 0.7), 9 * sin(t * 0.47), -23 + 3 * sin(t * 0.87));
            const flex = 1 + 0.045 * pulse;

            crown.setScale(flex, 1 - 0.078 * pulse, flex);
            arms.forEach((arm, i) => {
                arm.setScale(
                    1 + 0.033 * pulse,
                    1 + 0.04 * sin(t * 2.25 - i * 0.5 - 0.6),
                    1 + 0.033 * pulse
                );
                arm.setRotation(
                    5 * cos(t * 1.4 + i),
                    7 * sin(t * 0.91 + i),
                    6 * sin(t * 1.8 + i * 1.9)
                );
            });
            threads.forEach((thread, i) => {
                thread.setScale(flex, 1 + 0.045 * sin(t * 2.25 - i * 0.33 - 1), flex);
                thread.setRotation(
                    3 * sin(t * 1.11 + i),
                    1.6 * sin(t * 1.4),
                    5 * cos(t * 1.17 + i * 2)
                );
            });
            for (const part of main) part.splatScale = scale * (points ? 0.245 : 1);
            const spread = Math.max(0.6, aspect);
            swarm.forEach((node, i) => {
                const s = (i === 0 ? 0.31 : i === 1 ? 0.49 : 0.19) * (narrow ? 0.7 : 1);
                const x = i === 0 ? (narrow ? 1.62 : -1.18) : i === 1 ? 2.39 : -2.1;
                const y = narrow
                    ? i === 0
                        ? 2.83
                        : i === 1
                          ? -2.25
                          : -1.74
                    : i === 0
                      ? 1.98
                      : i === 1
                        ? -0.77
                        : -1.81;
                const phase = t * (0.83 + i * 0.13) + i * 2.5;
                node.setPosition(spread * x + 0.06 * cos(phase), y + 0.11 * sin(phase), -5);
                node.setScale(s * (1 + 0.07 * sin(phase * 2)), s, s);
                node.setRotation(6 * sin(phase), i * 47, (i === 1 ? 24 : -26) + 6 * sin(phase));
                node.opacity = points ? 0.012 : 0.161 + i * 0.023;
            });
            dust.setPosition(0.26 * sin(t * 0.11), 0.55 * sin(t * 0.18), 0);
            dust.rotationY = 3 * sin(t * 0.12);
            dust.opacity = points ? 0.15 : 0.85;
        }
    };
}

import * as H from '../../src/Hilo3d';

export type V = [number, number, number];
export const tau = Math.PI * 2;
export const ivory = 0xffedc7,
    terracotta = 0xc9543c,
    wood = 0x703e2d,
    bronze = 0xc37d3a,
    gold = 0xffbb58,
    ink = 0x273147;
const channel = (v: number): number => ((v & 255) / 255) ** 2.2;
export function linear(c: number): V {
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
export class Forms {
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
    // Smooth normals stay continuous across the longitude seam. Slightly darken
    // the lower hemisphere to suggest contact light without another screen pass.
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
            rows = Math.max(3, Math.ceil(n / 2)),
            col = linear(color);
        for (let j = 0; j <= rows; j++) {
            const latitude = Math.PI * (j / rows - 0.5),
                r = Math.cos(latitude),
                v = Math.sin(latitude);
            for (let i = 0; i < n; i++) {
                const angle = (i * tau) / n;
                const u = r * Math.cos(angle),
                    s = r * Math.sin(angle);
                const index = this.xyz.length / 3;
                this.xyz.push(x + co * w * u - si * h * v, y + si * w * u + co * h * v, z + d * s);
                const a = u / w,
                    b = v / h,
                    c = s / d;
                const len = 1 / Math.hypot(a, b, c);
                this.normals.push((a * co - b * si) * len, (a * si + b * co) * len, c * len);
                const bounce = 0.86 + 0.14 * v;
                this.rgb.push(col[0] * bounce, col[1] * bounce, col[2] * (0.92 + 0.08 * v));
                const next = i === n - 1 ? index + 1 - n : index + 1;
                if (j > 0 && j < rows) this.indices.push(index - n, index, next);
                if (j > 1) this.indices.push(index - n, next, next - n);
            }
        }
    }
    /** Smooth tapered segments for rope, stems, animated tails and carved trim. */
    rod(a: V, b: V, r: number, tip: number, tone: number, sides = 7): void {
        const [x, y, z] = sub(b, a);
        const length = Math.hypot(x, y, z);
        if (length < 1e-6) return;
        const up: V = [x / length, y / length, z / length];
        const [u, v, w] = normal([0, 0, 0], up, Math.abs(up[1]) < 0.92 ? [0, 1, 0] : [1, 0, 0]);
        const [h, j, k] = normal([0, 0, 0], [u, v, w], up);
        const col = linear(tone),
            base = this.xyz.length / 3;
        for (let i = 0; i < sides; i++) {
            const theta = (tau * i) / sides,
                cs = Math.cos(theta),
                sn = Math.sin(theta);
            const nx = u * cs + h * sn,
                ny = v * cs + j * sn,
                nz = w * cs + k * sn;
            this.xyz.push(
                a[0] + nx * r,
                a[1] + ny * r,
                a[2] + nz * r,
                b[0] + nx * tip,
                b[1] + ny * tip,
                b[2] + nz * tip
            );
            this.normals.push(nx, ny, nz, nx, ny, nz);
            this.rgb.push(...col, ...col);
            const start = base + i * 2,
                end = base + ((i + 1) % sides) * 2;
            this.indices.push(start, start + 1, end + 1, start, end + 1, end);
            if (i > 0 && i < sides - 1)
                this.indices.push(base, start, end, base + 1, end + 1, start + 1);
        }
    }
    line(points: V[], radius: number, tone: number, sides = 6): void {
        let previous: V | undefined;
        for (const point of points) {
            if (previous) this.rod(previous, point, radius, radius, tone, sides);
            previous = point;
        }
    }
    /** Sweep a tapered outline in the XY plane, with elliptic cross-sections. */
    sweep(profile: readonly [number, number, number, number, number, number][], sides = 20): void {
        for (let step = 0; step < profile.length; step++) {
            const current = profile[step];
            if (!current) continue;
            const [x, y, z, r, depth, tone] = current;
            const prev = profile[step - 1] ?? current,
                next = profile[step + 1] ?? current;
            const angle = Math.atan2(next[1] - prev[1], next[0] - prev[0]);
            const ux = Math.sin(angle),
                uy = -Math.cos(angle);
            const taper =
                (prev[3] - next[3]) /
                Math.max(0.001, Math.hypot(next[1] - prev[1], next[0] - prev[0]));
            const col = linear(tone);
            for (let i = 0; i < sides; i++) {
                const t = (i * tau) / sides,
                    a = Math.cos(t),
                    b = Math.sin(t),
                    index = this.xyz.length / 3;
                this.xyz.push(x + ux * r * a, y + uy * r * a, z + depth * b);
                const nx = ux * a - uy * taper,
                    ny = uy * a + ux * taper,
                    nz = (b * r) / depth;
                const l = Math.hypot(nx, ny, nz);
                this.normals.push(nx / l, ny / l, nz / l);
                this.rgb.push(...col);
                if (step > 0) {
                    const end = i === sides - 1 ? index + 1 - sides : index + 1;
                    this.indices.push(index - sides, index, end, index - sides, end, end - sides);
                }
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

import { buildSceneBVH } from '../gi/scene/SceneBVH';
import {
    RAY_BVH_LEAF_FLAG,
    RAY_BVH_NODE_FLOATS,
    RAY_TRIANGLE_FLOATS
} from '../gi/scene/SceneGeometry';
import type { CellLightingPointLight, CellLightingTriangle } from './BakeCellLighting';
import type { BakedLightingVec3 } from './BakedCellLighting';

type V = BakedLightingVec3;
const AXES = [0, 1, 2] as const;
const NO_EMISSION: V = [0, 0, 0];
const EPSILON = 1e-5;

function minus(a: V, b: V): V {
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function cross(a: V, b: V): V {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function dot(a: V, b: V): number {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function scale(a: V, s: number): V {
    return [a[0] * s, a[1] * s, a[2] * s];
}

// Mirrors HILO_USE_PHYSICS_LIGHT in getLightAttenuation.glsl for authored PBR lights.
// The ideal offline emitter keeps its original unbounded inverse-square near field.
function bounceAttenuation(distance: number, range: number | undefined): number {
    if (range === undefined) return 1 / (distance * distance);
    const inverseSquare = 1 / Math.max(distance * distance, 0.01);
    if (range === 0) return inverseSquare;
    if (distance >= range) return 0;
    const fade = 1 - (distance / range) ** 4;
    return inverseSquare * fade * fade;
}

interface Primitive {
    readonly a: V;
    readonly e1: V;
    readonly e2: V;
    readonly normal: V;
    readonly albedo: V;
    readonly emission: V;
}

function intersection(p: Primitive, origin: V, direction: V): number {
    // Two-sided Möller–Trumbore. Use scalars in the innermost triangle loop.
    const px = direction[1] * p.e2[2] - direction[2] * p.e2[1];
    const py = direction[2] * p.e2[0] - direction[0] * p.e2[2];
    const pz = direction[0] * p.e2[1] - direction[1] * p.e2[0];
    const det = p.e1[0] * px + p.e1[1] * py + p.e1[2] * pz;
    if (Math.abs(det) < 1e-12) return Infinity;
    const x = origin[0] - p.a[0],
        y = origin[1] - p.a[1],
        z = origin[2] - p.a[2];
    const u = (x * px + y * py + z * pz) / det;
    if (u < 0 || u > 1) return Infinity;
    const qx = y * p.e1[2] - z * p.e1[1],
        qy = z * p.e1[0] - x * p.e1[2],
        qz = x * p.e1[1] - y * p.e1[0];
    const v = (direction[0] * qx + direction[1] * qy + direction[2] * qz) / det;
    if (v < 0 || u + v > 1) return Infinity;
    const t = (p.e2[0] * qx + p.e2[1] * qy + p.e2[2] * qz) / det;
    return t > EPSILON ? t : Infinity;
}

/** Reuse the engine's deterministic median-split ray BVH and traverse it on the bake worker/CPU. */
export function createBakeScene(
    triangles: readonly CellLightingTriangle[],
    lights: readonly CellLightingPointLight[],
    maxDistance: number,
    sky: V
): {
    distance(origin: V, direction: V): number;
    radiance(origin: V, direction: V): V;
} {
    const packed = new Float32Array(triangles.length * RAY_TRIANGLE_FLOATS);
    triangles.forEach((t, i) => {
        const first = i * RAY_TRIANGLE_FLOATS;
        packed.set(t.a, first);
        packed.set(t.b, first + 4);
        packed.set(t.c, first + 8);
    });
    const bvh = buildSceneBVH(packed, triangles.length);
    const metadata = new Uint32Array(bvh.nodes.buffer, bvh.nodes.byteOffset, bvh.nodes.length);
    const primitives: Primitive[] = [];
    triangles.forEach((t, i) => {
        // Use the packed float32 coordinates for traversal and hit tests alike.
        const read = (corner: V): V => [
            Math.fround(corner[0]),
            Math.fround(corner[1]),
            Math.fround(corner[2])
        ];
        const a = read(t.a),
            e1 = minus(read(t.b), a),
            e2 = minus(read(t.c), a);
        const n = cross(e1, e2);
        if (Math.hypot(...n) < 1e-12)
            throw new RangeError('triangle degenerates at baked geometry precision');
        const index = bvh.remap[i] ?? 0;
        primitives[index] = {
            a,
            e1,
            e2,
            normal: scale(n, 1 / Math.hypot(...n)),
            albedo: t.albedo,
            emission: t.emission ?? NO_EMISSION
        };
    });
    const stack: number[] = [];
    let nearestPrimitive: Primitive | null = null;
    function nearest(origin: V, direction: V, limit: number): number {
        nearestPrimitive = null;
        let closest = limit;
        if (bvh.nodeCount === 0) return closest;
        stack.length = 0;
        stack.push(0);
        while (stack.length) {
            const index = stack.pop();
            if (index === undefined) break;
            const first = index * RAY_BVH_NODE_FLOATS;
            let near = 0,
                far = closest;
            for (const a of AXES) {
                const lo = (bvh.nodes[first + a] ?? 0) - origin[a];
                const hi = (bvh.nodes[first + 4 + a] ?? 0) - origin[a];
                const d = direction[a];
                if (d === 0) {
                    if (lo > 0 || hi < 0) {
                        far = -1;
                        break;
                    }
                } else {
                    const t0 = lo / d,
                        t1 = hi / d;
                    near = Math.max(near, Math.min(t0, t1));
                    far = Math.min(far, Math.max(t0, t1));
                }
            }
            if (far < near) continue;
            const left = metadata[first + 3] ?? 0,
                right = metadata[first + 7] ?? 0;
            if ((right & RAY_BVH_LEAF_FLAG) === 0) {
                stack.push(right, left);
                continue;
            }
            const end = left + (right & ~RAY_BVH_LEAF_FLAG);
            for (let i = left; i < end; i++) {
                const p = primitives[i];
                if (!p) continue;
                const distance = intersection(p, origin, direction);
                if (distance < closest) {
                    closest = distance;
                    nearestPrimitive = p;
                }
            }
        }
        return closest;
    }
    return {
        distance: (origin, direction) => nearest(origin, direction, maxDistance),
        radiance(origin, direction) {
            const distance = nearest(origin, direction, maxDistance);
            const hit = nearestPrimitive;
            if (!hit) return sky;
            const normal = dot(hit.normal, direction) > 0 ? scale(hit.normal, -1) : hit.normal;
            const point: V = [
                origin[0] + distance * direction[0] + 4 * EPSILON * normal[0],
                origin[1] + distance * direction[1] + 4 * EPSILON * normal[1],
                origin[2] + distance * direction[2] + 4 * EPSILON * normal[2]
            ];
            const result = [...hit.emission];
            for (const light of lights) {
                const delta = minus(light.position, point);
                const r = Math.hypot(...delta);
                if (r <= EPSILON || r > maxDistance) continue;
                const attenuation = bounceAttenuation(r, light.range);
                if (attenuation === 0) continue;
                const toLight = scale(delta, 1 / r);
                const cosine = dot(normal, toLight);
                if (cosine <= 0 || nearest(point, toLight, r) < r - EPSILON) continue;
                for (const channel of AXES) {
                    result[channel] =
                        (result[channel] ?? 0) +
                        (hit.albedo[channel] * light.intensity[channel] * cosine * attenuation) /
                            Math.PI;
                }
            }
            return [result[0] ?? 0, result[1] ?? 0, result[2] ?? 0];
        }
    };
}

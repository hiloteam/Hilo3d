import { Geometry, GeometryAttribute, generateVertexNormals } from '@meimu/mutracer';
import { MorphGeometry, SkinnedMesh, type GeometryData, type Mesh } from 'hilo3d';
import { attribute, matches, stamp } from './geometry.js';

const kinds = ['vertices', 'normals', 'tangents'] as const;
type Kind = (typeof kinds)[number];
interface Stream {
    stamp: ReturnType<typeof stamp>;
    values: Float32Array;
}
interface Delta {
    kind: Kind;
    values: Float32Array;
    weight: number;
}

function component(values: Float32Array, index: number): number {
    const value = values[index];
    if (value === undefined || !Number.isFinite(value))
        throw new RangeError('MuTracer pose needs finite, complete attributes');
    return value;
}

function copyAttribute(source: GeometryAttribute<Float32Array>): GeometryAttribute<Float32Array> {
    return new GeometryAttribute(source.array.slice(), source.itemSize);
}

function addDelta(output: GeometryAttribute<Float32Array>, delta: Delta): void {
    for (let offset = 0, i = 0; offset < output.array.length; offset += output.itemSize) {
        for (let axis = 0; axis < 3; axis++) {
            const target = offset + axis;
            output.array[target] =
                component(output.array, target) + delta.weight * component(delta.values, i++);
        }
    }
}

function transform(
    values: Float32Array,
    offset: number,
    matrix: Float32Array,
    point: boolean
): void {
    const x = component(values, offset),
        y = component(values, offset + 1),
        z = component(values, offset + 2);
    for (let axis = 0; axis < 3; axis++) {
        values[offset + axis] =
            x * component(matrix, axis) +
            y * component(matrix, 4 + axis) +
            z * component(matrix, 8 + axis) +
            (point ? component(matrix, 12 + axis) : 0);
    }
}

function skin(
    target: Geometry,
    joints: Float32Array,
    indices: Float32Array,
    weights: Float32Array
): void {
    const blend = new Float32Array(16);
    for (let i = 0; i < target.vertexCount; i++) {
        blend.fill(0);
        let total = 0;
        for (let lane = 4 * i; lane < 4 * i + 4; lane++) {
            const joint = component(indices, lane),
                weight = component(weights, lane);
            if (
                !Number.isInteger(joint) ||
                joint < 0 ||
                joint * 16 + 15 >= joints.length ||
                weight < 0
            )
                throw new RangeError('Invalid MuTracer joint or weight');
            if (weight === 0) continue;
            total += weight;
            for (let j = 0; j < 16; j++)
                blend[j] = component(blend, j) + weight * component(joints, joint * 16 + j);
        }
        if (!(total > 0)) throw new RangeError('MuTracer skin weights must have a positive sum');
        for (let j = 0; j < 16; j++) blend[j] = component(blend, j) / total;
        // Match Hilo's built-in joint shader. Tangents receive morph deltas only.
        transform(target.position.array, 3 * i, blend, true);
        transform(target.normal.array, 3 * i, blend, false);
    }
}

interface Pose {
    base: Geometry;
    result: Geometry;
    deltas: Delta[];
    joints?: Float32Array;
    indices?: Float32Array;
    weights?: Float32Array;
}

/** Posed vertices are mesh-local. Geometry identity and index buffers survive pose-only edits. */
export class PoseCache {
    readonly #poses = new WeakMap<Mesh, Pose>();
    readonly #streams = new WeakMap<GeometryData, Stream>();

    #read(input: GeometryData, size: number, count: number): Float32Array {
        const cached = this.#streams.get(input);
        if (cached?.values.length === size * count && matches(cached.stamp, input))
            return cached.values;
        const values = attribute(input, size, count).array;
        this.#streams.set(input, { stamp: stamp(input), values });
        return values;
    }

    get(mesh: Mesh, base: Geometry): Geometry {
        const source = mesh.geometry;
        if (!source || (!(source instanceof MorphGeometry) && !(mesh instanceof SkinnedMesh)))
            return base;
        const previous = this.#poses.get(mesh);
        const deltas: Delta[] = [];
        if (source instanceof MorphGeometry && source.targets) {
            const attributes = Object.keys(source.targets).length;
            const limit = attributes ? Math.floor(8 / attributes) : 0;
            for (const kind of kinds) {
                const targets = source.targets[kind];
                if (!targets || (kind === 'tangents' && !base.tangent)) continue;
                for (let slot = 0; slot < Math.min(limit, targets.length); slot++) {
                    const weight = source.weights[slot] ?? 0;
                    if (!Number.isFinite(weight))
                        throw new RangeError('Non-finite MuTracer morph weight');
                    if (!weight) continue;
                    const stream = source.getMorphTarget(kind, slot);
                    if (!stream) throw new Error('Active MuTracer morph target is missing');
                    deltas.push({ kind, weight, values: this.#read(stream, 3, base.vertexCount) });
                }
            }
        }
        let joints: Float32Array | undefined,
            indices: Float32Array | undefined,
            weights: Float32Array | undefined;
        if (mesh instanceof SkinnedMesh) {
            if (!source.skinIndices || source.skinIndices.normalized || !source.skinWeights)
                throw new Error('MuTracer skinning requires joint indices and weights');
            indices = this.#read(source.skinIndices, 4, base.vertexCount);
            weights = this.#read(source.skinWeights, 4, base.vertexCount);
            joints = mesh.getJointMat();
            if (joints.length > 128 * 16 || joints.some(value => !Number.isFinite(value)))
                throw new RangeError('Invalid MuTracer joint matrices');
        }
        if (
            previous?.base === base &&
            previous.indices === indices &&
            previous.weights === weights &&
            previous.joints?.length === joints?.length &&
            (!joints || joints.every((v, i) => v === previous.joints?.[i])) &&
            previous.deltas.length === deltas.length &&
            deltas.every(({ kind, values, weight }, i) => {
                const old = previous.deltas[i];
                return old?.kind === kind && old.values === values && old.weight === weight;
            })
        )
            return previous.result;

        const reused = previous?.base === base;
        const result = reused
            ? previous.result
            : new Geometry({
                  position: copyAttribute(base.position),
                  normal: copyAttribute(base.normal),
                  indices: base.indices,
                  ...(base.tangent ? { tangent: copyAttribute(base.tangent) } : {}),
                  ...(base.uv ? { uv: base.uv } : {}),
                  ...(base.uv1 ? { uv1: base.uv1 } : {}),
                  ...(base.color ? { color: base.color } : {})
              });
        result.dynamic = true;
        if (reused) {
            result.position.array.set(base.position.array);
            result.normal.array.set(base.normal.array);
            if (result.tangent && base.tangent) result.tangent.array.set(base.tangent.array);
        }
        for (const delta of deltas) {
            const output =
                delta.kind === 'vertices'
                    ? result.position
                    : delta.kind === 'normals'
                      ? result.normal
                      : result.tangent;
            if (output) addDelta(output, delta);
        }
        if (joints && indices && weights) skin(result, joints, indices, weights);
        if (!source.normals) generateVertexNormals(result);
        if (reused) result.markVerticesUpdated();
        this.#poses.set(mesh, {
            base,
            result,
            deltas,
            ...(joints && indices && weights ? { joints: joints.slice(), indices, weights } : {})
        });
        return result;
    }
}

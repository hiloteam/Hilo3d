import { Geometry, GeometryAttribute, type GeometryInit } from '@meimu/mutracer';
import { TRIANGLES, type Geometry as SourceGeometry, type GeometryData } from 'hilo3d';

function layout(
    stream: GeometryData,
    size: number
): { stride: number; offset: number; count: number } {
    const bytes = stream.data.BYTES_PER_ELEMENT;
    const stride = stream.stride === 0 ? size : stream.stride / bytes;
    const offset = stream.offset / bytes;
    if (
        stream.size !== size ||
        stream.stepMode !== 'vertex' ||
        !Number.isInteger(stride) ||
        stride < size ||
        !Number.isInteger(offset) ||
        offset < 0 ||
        offset + size > stream.data.length
    ) {
        throw new RangeError('MuTracer requires complete vertex or index streams');
    }
    return { stride, offset, count: 1 + Math.floor((stream.data.length - offset - size) / stride) };
}

export function attribute(
    stream: GeometryData,
    size: number,
    vertexCount?: number
): GeometryAttribute<Float32Array> {
    const { stride, offset, count } = layout(stream, size);
    if (vertexCount !== undefined && count !== vertexCount)
        throw new RangeError('Inconsistent MuTracer vertex counts');
    const data = stream.data;
    const signed =
        data instanceof Int8Array || data instanceof Int16Array || data instanceof Int32Array;
    const divisor =
        stream.normalized && !(data instanceof Float32Array) && !(data instanceof Float64Array)
            ? 2 ** (8 * data.BYTES_PER_ELEMENT - (signed ? 1 : 0)) - 1
            : 1;
    const values = new Float32Array(count * size);
    for (let i = 0; i < count; i++) {
        for (let j = 0; j < size; j++) {
            const raw = data[offset + i * stride + j];
            if (raw === undefined || !Number.isFinite(raw))
                throw new RangeError('Non-finite MuTracer vertex attribute');
            values[i * size + j] =
                signed && stream.normalized ? Math.max(-1, raw / divisor) : raw / divisor;
        }
    }
    return new GeometryAttribute(values, size);
}

function indices(stream: GeometryData, vertices: number): GeometryAttribute<Uint32Array> {
    const { stride, offset, count } = layout(stream, 1);
    const data = stream.data;
    if (
        count % 3 ||
        stream.normalized ||
        !(data instanceof Uint8Array || data instanceof Uint16Array || data instanceof Uint32Array)
    ) {
        throw new RangeError('MuTracer requires unsigned triangle indices');
    }
    const result = new Uint32Array(count);
    for (let i = 0; i < count; i++) {
        const index = data[offset + i * stride];
        if (index === undefined || index >= vertices)
            throw new RangeError('MuTracer index outside vertex range');
        result[i] = index;
    }
    return new GeometryAttribute(result, 1);
}

function colors(stream: GeometryData, count: number): GeometryAttribute<Float32Array> {
    if (stream.size !== 4) return attribute(stream, 3, count);
    const rgba = attribute(stream, 4, count).array;
    const rgb = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
        if (rgba[i * 4 + 3] !== 1) throw new Error('MuTracer does not support per-vertex opacity');
        rgb.set(rgba.subarray(i * 4, i * 4 + 3), i * 3);
    }
    return new GeometryAttribute(rgb, 3);
}

function convert(g: SourceGeometry, tangents: GeometryData | null): Geometry {
    if (
        !g.vertices ||
        g.mode !== TRIANGLES ||
        g.positionDecodeMat ||
        g.normalDecodeMat ||
        g.uvDecodeMat ||
        g.uv1DecodeMat
    ) {
        throw new Error('MuTracer requires triangle geometry without decode matrices');
    }
    const position = attribute(g.vertices, 3);
    const count = position.array.length / 3;
    const init: GeometryInit = { position };
    if (g.indices) init.indices = indices(g.indices, count);
    else if (count % 3) throw new RangeError('Incomplete MuTracer triangle list');
    if (g.normals) init.normal = attribute(g.normals, 3, count);
    if (g.uvs) init.uv = attribute(g.uvs, 2, count);
    if (g.uvs1) init.uv1 = attribute(g.uvs1, 2, count);
    if (tangents) init.tangent = attribute(tangents, 4, count);
    if (g.colors) init.color = colors(g.colors, count);
    return new Geometry(init);
}

const fields = ['vertices', 'indices', 'normals', 'uvs', 'uvs1', 'colors'] as const;
type StreamStamp = Pick<
    GeometryData,
    'revision' | 'data' | 'offset' | 'stride' | 'normalized' | 'size' | 'stepMode'
> & { stream: GeometryData };
export function stamp(stream: GeometryData | null): StreamStamp | null {
    if (!stream) return null;
    const { revision, data, offset, stride, normalized, size, stepMode } = stream;
    return { stream, revision, data, offset, stride, normalized, size, stepMode };
}
export function matches(
    old: ReturnType<typeof stamp> | undefined,
    stream: GeometryData | null
): boolean {
    if (!stream) return old === null;
    return (
        old?.stream === stream &&
        old.data === stream.data &&
        old.revision === stream.revision &&
        old.offset === stream.offset &&
        old.stride === stream.stride &&
        old.size === stream.size &&
        old.normalized === stream.normalized &&
        old.stepMode === stream.stepMode
    );
}
interface Entry {
    tangent: ReturnType<typeof stamp>;
    geometry: Geometry;
    revision: number;
    streams: ReturnType<typeof stamp>[];
}
function current(source: SourceGeometry, entry: Entry): boolean {
    if (
        source.revision !== entry.revision ||
        source.mode !== TRIANGLES ||
        source.positionDecodeMat ||
        source.normalDecodeMat ||
        source.uvDecodeMat ||
        source.uv1DecodeMat
    )
        return false;
    for (let i = 0; i < fields.length; i++) {
        const key = fields[i];
        if (!key) return false;
        const stream = source[key];
        const old = entry.streams[i];
        if (!matches(old, stream)) return false;
    }
    return true;
}

/** One local-space snapshot per source, shared by rigid instances. */
export class GeometryCache {
    readonly #entries = new WeakMap<SourceGeometry, Entry>();
    readonly #primary = new WeakMap<SourceGeometry, Entry>();
    readonly #secondary = new WeakMap<SourceGeometry, Entry>();
    get(source: SourceGeometry, tangentSet?: 0 | 1): Geometry {
        // Hilo lazily supplies a tangent stream. Read only the basis used by this material.
        const primary = tangentSet === 0 && source.uvs;
        const secondary = tangentSet === 1 && source.uvs1;
        const cache = primary ? this.#primary : secondary ? this.#secondary : this.#entries;
        const tangent = primary ? source.tangents : secondary ? source.tangents1 : null;
        const entry = cache.get(source);
        if (entry && matches(entry.tangent, tangent) && current(source, entry))
            return entry.geometry;
        const geometry = convert(source, tangent);
        cache.set(source, {
            tangent: stamp(tangent),
            geometry,
            revision: source.revision,
            streams: fields.map(key => stamp(source[key]))
        });
        return geometry;
    }
}

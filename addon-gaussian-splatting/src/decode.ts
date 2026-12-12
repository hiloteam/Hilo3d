import { DC, SplatWriter, type GaussianSplatOptions } from './data.js';

export interface Decoder {
    writer: SplatWriter;
    readonly read: (start: number, end: number) => void;
}

export function splat(view: DataView, options: GaussianSplatOptions): Decoder {
    if (view.byteLength % 32 !== 0) throw new RangeError('Expected complete 32-byte SPLAT records');
    const writer = new SplatWriter('splat', view.byteLength / 32, 0, options);
    return {
        writer,
        read(start, end) {
            for (let i = start; i < end; i++) {
                const p = i * 32;
                writer.put(
                    i,
                    view.getFloat32(p, true),
                    view.getFloat32(p + 4, true),
                    view.getFloat32(p + 8, true),
                    view.getFloat32(p + 12, true),
                    view.getFloat32(p + 16, true),
                    view.getFloat32(p + 20, true),
                    view.getUint8(p + 28) - 128,
                    view.getUint8(p + 29) - 128,
                    view.getUint8(p + 30) - 128,
                    view.getUint8(p + 31) - 128,
                    view.getUint8(p + 24) / 255,
                    view.getUint8(p + 25) / 255,
                    view.getUint8(p + 26) / 255,
                    view.getUint8(p + 27) / 255
                );
            }
        }
    };
}

const scalarSize = new Map([
    ['char', 1],
    ['int8', 1],
    ['uchar', 1],
    ['uint8', 1],
    ['short', 2],
    ['int16', 2],
    ['ushort', 2],
    ['uint16', 2],
    ['float', 4],
    ['float32', 4],
    ['int', 4],
    ['int32', 4],
    ['uint', 4],
    ['uint32', 4],
    ['double', 8],
    ['float64', 8]
]);

function readHalf(view: DataView, offset: number): number {
    const word = view.getUint16(offset, true);
    const exponent = (word >>> 10) & 31;
    const fraction = word & 1023;
    const sign = (word & 0x8000) === 0 ? 1 : -1;
    if (exponent === 31) return NaN;
    return sign * (exponent === 0 ? fraction * 2 ** -24 : (1024 + fraction) * 2 ** (exponent - 25));
}

export function ply(view: DataView, options: GaussianSplatOptions): Decoder {
    // One byte per character keeps CRLF payload offsets exact even when a comment isn't UTF-8.
    const prefix = new Uint8Array(view.buffer, view.byteOffset, Math.min(view.byteLength, 65536));
    const header = new TextDecoder('latin1').decode(prefix);
    const terminator = /^end_header[ \t]*\r?\n/mu.exec(header);
    if (!terminator) throw new Error('PLY header is incomplete or exceeds 64 KiB');
    const dataOffset = terminator.index + terminator[0].length;
    const lines = header.slice(0, terminator.index).trim().split(/\r?\n/u);
    if (lines[0] !== 'ply' || lines[1]?.trim() !== 'format binary_little_endian 1.0') {
        throw new Error('Expected binary_little_endian 1.0 Gaussian PLY');
    }
    const properties = new Map<string, { offset: number; type: string }>();
    let count = 0;
    let stride = 0;
    for (const line of lines.slice(2)) {
        const [kind, type, name, extra] = line.trim().split(/\s+/u);
        if (kind === 'comment' || kind === 'obj_info' || kind === '') continue;
        if (kind === 'element') {
            if (count > 0) break; // Later non-vertex metadata is outside the vertex table.
            if (type !== 'vertex' || !name || !/^\d+$/u.test(name) || Number(name) < 1) {
                throw new Error('Expected a nonempty PLY vertex element first');
            }
            count = Number(name);
            continue;
        }
        const size = type ? scalarSize.get(type) : undefined;
        if (
            kind !== 'property' ||
            count === 0 ||
            !name ||
            !type ||
            !size ||
            extra !== undefined ||
            properties.has(name)
        ) {
            throw new Error('Invalid, duplicate or unsupported PLY vertex property');
        }
        properties.set(name, { offset: stride, type });
        stride += size;
    }
    if (!count || !stride || dataOffset + count * stride > view.byteLength) {
        throw new RangeError('Truncated or missing PLY vertex table');
    }
    const neuralCG =
        lines.some(line => line.includes('Adobe NeuralCG')) &&
        properties.get('x')?.type === 'uint16';
    const offset = (name: string): number => {
        const field = properties.get(name);
        if (
            !field ||
            !(neuralCG
                ? field.type === 'uint16'
                : field.type === 'float' || field.type === 'float32')
        ) {
            throw new Error(`Missing or unsupported Gaussian PLY property ${name}`);
        }
        return field.offset;
    };
    const x = offset('x'),
        y = offset('y'),
        z = offset('z');
    const sx = offset('scale_0'),
        sy = offset('scale_1'),
        sz = offset('scale_2');
    const qw = offset('rot_0'),
        qx = offset('rot_1'),
        qy = offset('rot_2'),
        qz = offset('rot_3');
    const r = offset('f_dc_0'),
        g = offset('f_dc_1'),
        b = offset('f_dc_2');
    const opacity = offset('opacity');
    const rest = [...properties.keys()].filter(name => name.startsWith('f_rest_')).length;
    const degree = Math.sqrt(rest / 3 + 1) - 1;
    if (!Number.isInteger(degree) || degree > 3)
        throw new Error('Invalid or unsupported PLY SH degree');
    const sh = Array.from({ length: rest }, (_, i) => offset(`f_rest_${String(i)}`));
    const writer = new SplatWriter('ply', count, degree, options);
    const read = neuralCG
        ? (pos: number): number => readHalf(view, pos)
        : (pos: number): number => view.getFloat32(pos, true);
    return {
        writer,
        read(start, end) {
            for (let i = start; i < end; i++) {
                const p = dataOffset + i * stride;
                const logit = read(p + opacity);
                if (!Number.isFinite(logit)) throw new Error('Invalid PLY opacity');
                writer.put(
                    i,
                    read(p + x),
                    read(p + y),
                    read(p + z),
                    Math.exp(read(p + sx)),
                    Math.exp(read(p + sy)),
                    Math.exp(read(p + sz)),
                    read(p + qw),
                    read(p + qx),
                    read(p + qy),
                    read(p + qz),
                    0.5 + DC * read(p + r),
                    0.5 + DC * read(p + g),
                    0.5 + DC * read(p + b),
                    1 / (1 + Math.exp(-logit))
                );
                for (let channel = 0; channel < 3; channel++) {
                    for (let term = 0; term < writer.terms; term++) {
                        writer.coefficient(
                            i,
                            term * 3 + channel,
                            read(p + (sh[(channel * rest) / 3 + term] ?? 0))
                        );
                    }
                }
            }
        }
    };
}

function rotation(view: DataView, p: number, width: number, q: Float64Array): void {
    let code = width === 4 ? view.getUint32(p, true) : 0;
    const missing = width === 4 ? code >>> 30 : 3;
    let length = 0;
    for (let axis = 3; axis >= 0; axis--) {
        if (axis === missing) continue;
        const value =
            width === 3
                ? view.getUint8(p + axis) / 127.5 - 1
                : (((code & 512) === 0 ? 1 : -1) * (code & 511) * Math.SQRT1_2) / 511;
        q[axis] = value;
        length += value * value;
        code >>>= 10;
    }
    q[missing] = Math.sqrt(Math.max(0, 1 - length));
}

/** Legacy NGSP with signed, little-endian 24-bit coordinates. */
export function spz(view: DataView, options: GaussianSplatOptions): Decoder {
    if (view.byteLength < 16 || view.getUint32(0, true) !== 0x5053474e)
        throw new Error('Invalid NGSP signature');
    const version = view.getUint32(4, true);
    const count = view.getUint32(8, true);
    const degree = view.getUint8(12);
    const fraction = view.getUint8(13);
    const flags = view.getUint8(14);
    if (version < 2 || version > 4 || degree > 3 || fraction > 24 || (flags & ~3) !== 0) {
        throw new Error('Unsupported NGSP version, degree, flags or precision');
    }
    const width = version === 2 ? 3 : 4;
    const alpha = 16 + count * 9;
    const color = alpha + count;
    const scales = color + count * 3;
    const rotations = scales + count * 3;
    const sh = rotations + count * width;
    const channels = degree * (degree + 2) * 3;
    const bytes = sh + count * channels;
    if (bytes > view.byteLength || ((flags & 2) === 0 && bytes !== view.byteLength)) {
        throw new RangeError('Invalid NGSP payload length');
    }
    // Optional framed metadata follows the complete numeric payload. No coordinate conversion.
    let tail = bytes;
    while (tail < view.byteLength) {
        if (tail + 8 > view.byteLength) throw new RangeError('Truncated NGSP extension header');
        tail += 8 + view.getUint32(tail + 4, true);
        if (tail > view.byteLength) throw new RangeError('Truncated NGSP extension');
    }
    const writer = new SplatWriter('spz', count, degree, options, (flags & 1) !== 0);
    const q = new Float64Array(4);
    const step = 2 ** -fraction;
    const coord = (p: number): number => ((view.getInt32(p, true) << 8) >> 8) * step;
    const rgb = (p: number): number => 0.5 + (view.getUint8(p) / 255 - 0.5) * (DC / 0.15);
    const scale = (p: number): number => Math.exp(view.getUint8(p) / 16 - 10);
    return {
        writer,
        read(start, end) {
            for (let i = start; i < end; i++) {
                const p = 16 + i * 9;
                const s = scales + i * 3;
                const c = color + i * 3;
                rotation(view, rotations + i * width, width, q);
                writer.put(
                    i,
                    coord(p),
                    coord(p + 3),
                    coord(p + 6),
                    scale(s),
                    scale(s + 1),
                    scale(s + 2),
                    q[3] ?? 0,
                    q[0] ?? 0,
                    q[1] ?? 0,
                    q[2] ?? 0,
                    rgb(c),
                    rgb(c + 1),
                    rgb(c + 2),
                    view.getUint8(alpha + i) / 255
                );
                for (let j = 0; j < writer.terms * 3; j++) {
                    writer.coefficient(i, j, (view.getUint8(sh + i * channels + j) - 128) / 128);
                }
            }
        }
    };
}

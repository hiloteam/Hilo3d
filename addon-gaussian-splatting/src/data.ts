/** Source container, before conversion to the renderer's immutable local-space representation. */
export type GaussianSplatFormat = 'ply' | 'splat' | 'spz';

/** Number of spherical harmonic bands above the constant color term. */
export type GaussianSplatDegree = 0 | 1 | 2 | 3;

/** An immutable, shareable asset returned by parseGaussianSplat or loadGaussianSplat. */
export interface GaussianSplatData {
    /** Decoded container. */
    readonly format: GaussianSplatFormat;
    /** Number of ellipsoids, including transparent ones. */
    readonly count: number;
    /** Retained degree after applying the decode budget. */
    readonly shDegree: GaussianSplatDegree;
    /** Minimum center coordinates in the source coordinate system. Excludes Gaussian tails. */
    readonly min: readonly [number, number, number];
    /** Maximum center coordinates in the source coordinate system. Excludes Gaussian tails. */
    readonly max: readonly [number, number, number];
    /** Bytes occupied by decoded arrays, also the size of the immutable GPU inputs. */
    readonly byteLength: number;
    /** Whether the source requests antialiased resampling. */
    readonly antialiased: boolean;
}

/** Decoding and resource limits applied before allocation. */
export interface GaussianSplatOptions {
    /** Explicit file type. By default use the filename, then the binary signature. */
    readonly format?: GaussianSplatFormat;
    /** Maximum encoded and decompressed payload size, each independently. Default 512 MiB. */
    readonly maxBytes?: number;
    /** Maximum number of input records. Defaults to 2,000,000 with a hard ceiling of 2,097,152. */
    readonly maxSplats?: number;
    /** Highest SH degree to retain. Set to zero to load only the base color. Defaults to three. */
    readonly maxSHDegree?: GaussianSplatDegree;
    /** Cancel network, decompression or cooperative decode work. */
    readonly signal?: AbortSignal;
}

export function limit(value: number | undefined, fallback: number, name: string): number {
    const result = value ?? fallback;
    if (!Number.isSafeInteger(result) || result < 1) {
        throw new RangeError(`${name} must be a positive safe integer`);
    }
    return result;
}

export const DC = 0.28209479177387814;

// Pack adjacent SH values into a u32. Trained coefficients are usually small, but negative
// values and values outside [-1, 1] must survive. No optional shader-f16 adapter feature is used.
const float = new Float32Array(1);
const bits = new Uint32Array(float.buffer);
function half(value: number): number {
    if (!(Math.abs(value) <= 65504)) throw new RangeError('Invalid spherical harmonic coefficient');
    float[0] = value;
    const word = bits[0] ?? 0;
    const sign = (word >>> 16) & 0x8000;
    if (Math.abs(value) < 2 ** -14) return sign | Math.round(Math.abs(value) * 2 ** 24);
    return sign | ((((word & 0x7fffffff) + 0xfff + ((word >>> 13) & 1)) >>> 13) - 0x1c000);
}

interface Source {
    readonly maxScale: number;
    readonly axes: Float32Array;
    readonly harmonics: Uint32Array;
}
const sources = new WeakMap<GaussianSplatData, Source>();

export function sourceFor(data: GaussianSplatData): Source {
    const source = sources.get(data);
    if (!source)
        throw new TypeError('Expected an asset from parseGaussianSplat or loadGaussianSplat');
    return source;
}

export class SplatWriter {
    #maxScale = 0;
    readonly axes: Float32Array;
    readonly harmonics: Uint32Array;
    readonly degree: GaussianSplatDegree;
    readonly terms: number;
    readonly words: number;
    readonly min: [number, number, number] = [Infinity, Infinity, Infinity];
    readonly max: [number, number, number] = [-Infinity, -Infinity, -Infinity];

    constructor(
        readonly format: GaussianSplatFormat,
        readonly count: number,
        degree: number,
        options: GaussianSplatOptions,
        readonly antialiased = false
    ) {
        if (
            !Number.isSafeInteger(count) ||
            count < 1 ||
            count > limit(options.maxSplats, 2_000_000, 'maxSplats') ||
            count > 2_097_152
        ) {
            throw new RangeError(
                `Invalid Gaussian splat count or maxSplats exceeded (${String(count)})`
            );
        }
        const maxDegree = options.maxSHDegree ?? 3;
        if (![0, 1, 2, 3].includes(maxDegree)) throw new RangeError('Invalid maxSHDegree');
        this.degree = Math.min(maxDegree, degree) as GaussianSplatDegree;
        this.terms = this.degree * (this.degree + 2);
        this.words = Math.ceil((3 * this.terms) / 2);
        this.axes = new Float32Array(count * 16);
        this.harmonics = new Uint32Array(Math.max(count * this.words, 2));
    }

    coefficient(index: number, offset: number, value: number): void {
        const word = index * this.words + (offset >> 1);
        this.harmonics[word] = (this.harmonics[word] ?? 0) | (half(value) << (16 * (offset & 1)));
    }

    // Store the square root of the 3D covariance, R diag(s). Transforming each column by the
    // view Jacobian before forming the Gram matrix avoids cancellation for very thin splats.
    put(
        index: number,
        x: number,
        y: number,
        z: number,
        sx: number,
        sy: number,
        sz: number,
        w: number,
        i: number,
        j: number,
        k: number,
        r: number,
        g: number,
        b: number,
        a: number
    ): void {
        const norm = Math.hypot(w, i, j, k);
        if (!(
            norm > 0 &&
            Number.isFinite(norm) &&
            Number.isFinite(x + y + z + r + g + b + a) &&
            sx > 0 &&
            sy > 0 &&
            sz > 0 &&
            Math.max(sx, sy, sz) <= 1e15
        )) {
            throw new RangeError(`Invalid Gaussian splat at index ${String(index)}`);
        }
        this.#maxScale = Math.max(this.#maxScale, sx, sy, sz);
        w /= norm;
        i /= norm;
        j /= norm;
        k /= norm;
        const values = this.axes;
        const base = index * 16;
        values[base] = x;
        values[base + 1] = y;
        values[base + 2] = z;
        values[base + 3] = a;
        values[base + 4] = (1 - 2 * (j * j + k * k)) * sx;
        values[base + 5] = 2 * (i * j + w * k) * sx;
        values[base + 6] = 2 * (i * k - w * j) * sx;
        values[base + 7] = r;
        values[base + 8] = 2 * (i * j - w * k) * sy;
        values[base + 9] = (1 - 2 * (i * i + k * k)) * sy;
        values[base + 10] = 2 * (j * k + w * i) * sy;
        values[base + 11] = g;
        values[base + 12] = 2 * (i * k + w * j) * sz;
        values[base + 13] = 2 * (j * k - w * i) * sz;
        values[base + 14] = (1 - 2 * (i * i + j * j)) * sz;
        values[base + 15] = b;
        this.min[0] = Math.min(this.min[0], x);
        this.min[1] = Math.min(this.min[1], y);
        this.min[2] = Math.min(this.min[2], z);
        this.max[0] = Math.max(this.max[0], x);
        this.max[1] = Math.max(this.max[1], y);
        this.max[2] = Math.max(this.max[2], z);
    }

    finish(): GaussianSplatData {
        const data = Object.freeze({
            format: this.format,
            count: this.count,
            shDegree: this.degree,
            min: Object.freeze(this.min),
            max: Object.freeze(this.max),
            antialiased: this.antialiased,
            byteLength: this.axes.byteLength + this.harmonics.byteLength
        });
        sources.set(data, { maxScale: this.#maxScale, axes: this.axes, harmonics: this.harmonics });
        return data;
    }
}

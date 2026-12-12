import { limit, type GaussianSplatData, type GaussianSplatOptions } from './data.js';
import { ply, splat, spz, type Decoder } from './decode.js';

function byteLimit(options: GaussianSplatOptions): number {
    return limit(options.maxBytes, 512 * 1024 * 1024, 'maxBytes');
}

function fileFormat(name: string): string | undefined {
    return /\.(ply|splat|spz)$/iu.exec(name.split(/[?#]/u)[0] ?? '')?.[1]?.toLowerCase();
}

function decoder(
    input: ArrayBuffer | ArrayBufferView,
    options: GaussianSplatOptions,
    name = ''
): Decoder {
    options.signal?.throwIfAborted();
    if (input.byteLength > byteLimit(options))
        throw new RangeError('Gaussian splat maxBytes exceeded');
    const view = ArrayBuffer.isView(input)
        ? new DataView(input.buffer, input.byteOffset, input.byteLength)
        : new DataView(input);
    const magic = view.byteLength >= 4 ? view.getUint32(0, false) : 0;
    const format =
        options.format ??
        fileFormat(name) ??
        (magic >>> 8 === 0x706c79 ? 'ply' : magic === 0x4e475350 ? 'spz' : 'splat');
    switch (format) {
        case 'ply':
            return ply(view, options);
        case 'spz':
            return spz(view, options);
        case 'splat':
            return splat(view, options);
        default:
            throw new Error('Unsupported Gaussian splat format');
    }
}

/** Parse an uncompressed PLY, SPLAT or NGSP buffer synchronously, including subarray views. */
export function parseGaussianSplat(
    input: ArrayBuffer | ArrayBufferView,
    options: GaussianSplatOptions = {}
): GaussianSplatData {
    const { writer, read } = decoder(input, options);
    read(0, writer.count);
    return writer.finish();
}

async function readBounded(
    stream: ReadableStream<Uint8Array>,
    maxBytes: number,
    signal?: AbortSignal
): Promise<Uint8Array<ArrayBuffer>> {
    const reader = stream.getReader();
    const abort = (): void => {
        void reader.cancel().catch(() => undefined);
    };
    signal?.addEventListener('abort', abort, { once: true });
    try {
        let length = 0;
        const chunks: Uint8Array[] = [];
        for (;;) {
            signal?.throwIfAborted();
            const result = await reader.read();
            signal?.throwIfAborted();
            if (result.done) break;
            length += result.value.byteLength;
            if (length > maxBytes) throw new RangeError('Gaussian splat maxBytes exceeded');
            chunks.push(result.value);
        }
        const bytes = new Uint8Array(length);
        let offset = 0;
        for (const chunk of chunks) {
            bytes.set(chunk, offset);
            offset += chunk.byteLength;
        }
        return bytes;
    } catch (error) {
        abort();
        throw error;
    } finally {
        signal?.removeEventListener('abort', abort);
        reader.releaseLock();
    }
}

/** Fetch or open a local asset, transparently inflate gzip and yield between decode batches. */
export async function loadGaussianSplat(
    source: string | URL | Response | Blob,
    options: GaussianSplatOptions = {}
): Promise<GaussianSplatData> {
    const maxBytes = byteLimit(options);
    const signal = options.signal;
    signal?.throwIfAborted();
    let stream: ReadableStream<Uint8Array>;
    let name: string;
    if (source instanceof Blob) {
        if (source.size > maxBytes) throw new RangeError('Gaussian splat maxBytes exceeded');
        stream = source.stream();
        name = typeof File !== 'undefined' && source instanceof File ? source.name : '';
    } else {
        const response =
            source instanceof Response ? source : await fetch(source, signal ? { signal } : {});
        if (
            !response.ok ||
            !response.body ||
            Number(response.headers.get('content-length')) > maxBytes
        ) {
            await response.body?.cancel().catch(() => undefined);
            if (!response.ok)
                throw new Error(`Gaussian splat request failed (HTTP ${String(response.status)})`);
            if (!response.body) throw new Error('Missing Gaussian splat response body');
            throw new RangeError('Gaussian splat maxBytes exceeded');
        }
        name = response.url;
        stream = response.body;
    }
    let bytes = await readBounded(stream, maxBytes, signal);
    // A headerless SPLAT starts with an arbitrary float, which can contain the gzip signature.
    if (
        bytes[0] === 0x1f &&
        bytes[1] === 0x8b &&
        bytes[2] === 8 &&
        (options.format ?? fileFormat(name)) !== 'splat'
    ) {
        const inflated = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
        bytes = await readBounded(inflated, maxBytes, signal);
    }
    const { writer, read } = decoder(bytes, options, name);
    const batch = 8192;
    let last = performance.now();
    for (let start = 0; start < writer.count; start += batch) {
        signal?.throwIfAborted();
        read(start, Math.min(start + batch, writer.count));
        if (performance.now() - last >= 8 && start + batch < writer.count) {
            await new Promise<void>(resolve => {
                setTimeout(resolve, 0);
            });
            last = performance.now();
        }
    }
    return writer.finish();
}

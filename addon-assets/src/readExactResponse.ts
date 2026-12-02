/** Read one decoded HTTP representation into its declared allocation, including cancellation. */
export async function readExactResponse(
    response: Response,
    byteLength: number,
    signal: AbortSignal,
    label: string
): Promise<Uint8Array<ArrayBuffer>> {
    if (!response.body) throw new Error(`${label} transport must expose a readable response body.`);
    const reader = response.body.getReader();
    const cancelRead = (): void => {
        void reader.cancel(signal.reason).catch(() => {
            /* The owning job observes cancellation. */
        });
    };
    signal.addEventListener('abort', cancelRead, { once: true });
    try {
        signal.throwIfAborted();
        if (!response.ok) throw new Error(`${label} fetch failed (${String(response.status)}).`);
        const contentLength = response.headers.get('content-length');
        const contentEncoding = response.headers.get('content-encoding');
        if (
            contentLength !== null &&
            (contentEncoding === 'identity' || (!contentEncoding && response.type !== 'cors')) &&
            (!/^\d+$/.test(contentLength) || Number(contentLength) !== byteLength)
        )
            throw new RangeError(`${label} Content-Length differs from its declared byte length.`);
        const output = new Uint8Array(byteLength);
        let offset = 0;
        for (;;) {
            signal.throwIfAborted();
            const next = await reader.read();
            signal.throwIfAborted();
            if (next.done) break;
            if (offset + next.value.byteLength > output.byteLength)
                throw new RangeError(`${label} response exceeds its declared byte length.`);
            output.set(next.value, offset);
            offset += next.value.byteLength;
        }
        if (offset !== output.byteLength)
            throw new RangeError(`${label} response is shorter than its declared byte length.`);
        return output;
    } finally {
        signal.removeEventListener('abort', cancelRead);
        await reader.cancel().catch(() => {
            /* The original read failure remains observable. */
        });
        reader.releaseLock();
    }
}

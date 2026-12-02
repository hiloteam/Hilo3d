import type { SceneDocument } from './scene';

/** Cook a detached scene snapshot. Cancellation terminates the currently running CPU bake. */
export async function bakeLightingInWorker(
    scene: SceneDocument,
    signal?: AbortSignal
): Promise<SceneDocument> {
    signal?.throwIfAborted();
    const worker = new Worker(new URL('./cell-lighting-worker.ts', import.meta.url), {
        type: 'module'
    });
    let abort: (() => void) | undefined;
    try {
        return await new Promise<SceneDocument>((resolve, reject) => {
            abort = () => {
                reject(new DOMException('Cell lighting bake cancelled', 'AbortError'));
            };
            signal?.addEventListener('abort', abort, { once: true });
            worker.onerror = event => {
                reject(new Error(event.message));
            };
            worker.onmessage = (
                event: MessageEvent<{ scene: SceneDocument } | { error: string }>
            ) => {
                if ('error' in event.data) reject(new Error(event.data.error));
                else resolve(event.data.scene);
            };
            worker.postMessage(scene);
        });
    } finally {
        if (abort) signal?.removeEventListener('abort', abort);
        worker.terminate();
    }
}

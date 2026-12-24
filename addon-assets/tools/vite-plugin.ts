import { normalizePath, type Plugin } from 'vite';
import { fileURLToPath } from 'node:url';
import { prepareAssetRuntime } from './prepare-runtime.js';

/** Source-checkout worker/asset locations; published packages contain the same colocated files. */
export function assetRuntimePlugin(): Plugin {
    const worker = fileURLToPath(new URL('../src/worker.ts', import.meta.url));
    const runtime = new URL('../dist/runtime/basis.wasm', import.meta.url);
    let pending: Promise<void> | undefined;
    return {
        name: 'hilo3d-assets-runtime',
        enforce: 'pre',
        config() {
            // Generating the WASM on the first worker request must not reload the page mid-stream.
            return { server: { watch: { ignored: [normalizePath(fileURLToPath(runtime))] } } };
        },
        async transform(code, id): Promise<string | null> {
            if (id.split('?')[0] !== worker) return null;
            pending ??= prepareAssetRuntime(runtime);
            await pending;
            return code.replace("'./runtime/basis.wasm'", "'../dist/runtime/basis.wasm'");
        }
    };
}

import type { MuTracerRuntime } from './advanced.js';
import type { MuTracerPreview } from './index.js';

export const runtimes = new WeakMap<MuTracerPreview, MuTracerRuntime>();

export function runtimeFor(preview: MuTracerPreview): MuTracerRuntime {
    const runtime = runtimes.get(preview);
    if (!runtime) throw new Error('Expected a live MuTracer Stage preview');
    return runtime;
}

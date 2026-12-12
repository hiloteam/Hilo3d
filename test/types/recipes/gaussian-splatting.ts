import { GaussianSplat, loadGaussianSplat } from '@hilo/addon-gaussian-splatting';
import type { Stage } from 'hilo3d';

/** Use a WebGPU Stage with the camera aimed at the source coordinates. */
export async function addCapture(
    stage: Stage<'webgpu'>,
    source: string | File,
    signal: AbortSignal
): Promise<GaussianSplat> {
    const data = await loadGaussianSplat(source, { signal, maxSplats: 1_000_000 });
    signal.throwIfAborted();
    const capture = new GaussianSplat(data, { colorSpace: 'srgb' });
    stage.addChild(capture);
    return capture;
}

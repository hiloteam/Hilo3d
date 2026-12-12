# @hilo/addon-gaussian-splatting

WebGPU 3D Gaussian splatting for Hilo3D. This workspace is **unreleased**. Use the matching core and
addon from the same source build. The package is ESM and uses only the public engine API.

```ts
import { GaussianSplat, loadGaussianSplat } from '@hilo/addon-gaussian-splatting';
import type { Stage } from 'hilo3d';

export async function addShell(
    stage: Stage<'webgpu'>,
    signal: AbortSignal
): Promise<GaussianSplat> {
    const data = await loadGaussianSplat('./seashell.spz', { signal });
    signal.throwIfAborted();
    const shell = new GaussianSplat(data);
    shell.rotationX = -90;
    stage.addChild(shell);
    return shell;
}
```

Use `Stage.create({ backend: 'webgpu', ... })` with a camera facing the capture and tick normally.
Abort pending loads on disposal. Destroy a removed cloud with `shell.destroy(stage.renderer)`, or
leave it attached for Stage teardown. Call `shell.prepare(renderer)` before using a new node inside
an explicit `renderer.renderFrame()`.

Load a URL, Response or local File with `loadGaussianSplat`. Use `parseGaussianSplat` for an
uncompressed binary buffer. Supported inputs are binary little-endian Gaussian PLY, 32-byte SPLAT
and legacy NGSP v2–4 (gzip or raw), with degree 0–3 spherical harmonics. Visible clouds share one
GPU depth sort. With a single cloud, stable views reuse submitted projections by default. Set
`cacheView: false` to prefer transient storage. Check the source axes and color space when importing
a capture.

See the
[format and rendering contract](https://github.com/hiloteam/Hilo3d/blob/dev/documentation/GAUSSIAN_SPLATTING.md)
for limits, memory budgets and the interactive example.

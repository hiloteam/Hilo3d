# WebGPU 3D Gaussian splatting

**Unreleased source.** Build `@hilo/addon-gaussian-splatting` and its exact `hilo3d` peer together.
The core has no dependency on this workspace. See [versions](./VERSIONS.md) and the
[checked recipe](./RECIPES.md#webgpu-gaussian-splatting-unreleased).

![Pelagia rendered by the WebGPU Gaussian splatting addon](./assets/pelagia/pelagia.png)

## Inspect a capture

Run `npm run examples:dev` and open [Pelagia](../examples/gaussian_splatting.html). Its default
jellyfish is an original procedural sculpture. Seeded SPLAT records define a translucent bell,
branching canals, a scalloped rim, folded arms, filaments and drifting plankton. The bell and
appendages use independent group transforms. The three distant jellyfish share a decoded asset. All
ten clouds share one depth order and indexed draw. A procedural underwater background and optional
bloom complete the scene.

Switch between Aurora, Coral and Lagoon or select Points to inspect individual splats. Pause freezes
motion without disabling orbit, zoom or pan. Reduced-motion preferences start the sculpture paused.
A persisted navigation suspends rendering until the page returns.

Use the shell button or open the [scan directly](../examples/gaussian_splatting.html?scene=seashell)
to inspect the [CC0 seashell](../examples/models/Seashell/README.md) with 193,984 Gaussians. Open or
drop a PLY, SPLAT or SPZ file for local viewing. The capture view disables the water and bloom. Drag
to orbit, right-drag to pan and use the wheel or pinch to zoom. Settings control the up axis,
footprint size and directional color. Center bounds determine the framing, so isolated outliers can
make an imported subject appear small.

Compare [individual splats](./assets/pelagia/points.png), the
[seashell scan](./assets/pelagia/seashell.png) and the
[portrait layout](./assets/pelagia/mobile.png).

## Loading

`loadGaussianSplat` accepts a URL, Response or Blob. It reads a bounded stream, optionally
decompresses gzip with DecompressionStream, and yields between decode batches. Supply an AbortSignal
to cancel outstanding work. It buffers a whole file before decoding. Use `parseGaussianSplat` for an
uncompressed ArrayBuffer or view. Explicit `format` overrides the filename. Without either, the
decoder recognizes PLY and NGSP signatures and assumes headerless SPLAT otherwise.

| Input                                                                                                   | Contract                                                                                                                                                                                                                                                                              |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Gaussian PLY](https://github.com/graphdeco-inria/gaussian-splatting/blob/main/scene/gaussian_model.py) | Binary little-endian 1.0 with a vertex table first. Float32 position, log scales, WXYZ rotation, opacity logit, DC and optional channel-major SH fields are located by name. Adobe NeuralCG files tagged with uint16 half-float fields are also accepted. The header limit is 64 KiB. |
| [SPLAT](https://github.com/antimatter15/splat/blob/main/convert.py)                                     | 32 bytes per point. Little-endian float32 XYZ and three positive linear scales, RGBA8, then four WXYZ bytes biased by 128. DC only.                                                                                                                                                   |
| [SPZ](https://github.com/nianticlabs/spz)                                                               | Legacy NGSP v2–4 with 24-bit fixed-point XYZ, byte scales and colors, first-three or smallest-three rotation, and optional RGB-interleaved SH. Gzip is handled by the asynchronous loader. Framed metadata is skipped.                                                                |

Input coordinates are preserved. Apply transforms to the node to match the scene. These decoders
cover degrees zero through three. ASCII PLY, triangle meshes, packed SuperSplat PLY, KSPLAT, SOG,
Zstd containers and higher harmonic bands are outside this contract.

## Budgets

- The default `maxBytes` is 512 MiB for each of encoded and inflated data. `maxSplats` defaults to
  2,000,000 with an absolute limit of 2,097,152 per node. Use lower limits for constrained devices.
  Exceeding a limit fails the load. The viewer never silently drops a prefix or suffix.
- `GaussianSplatData.byteLength` measures the immutable decoded payload. Each splat uses 64 bytes
  for three scaled basis vectors, center, opacity and DC color. Packed binary16 SH adds 0, 20, 48 or
  92 bytes at degree 0, 1, 2 or 3 respectively, with two minimum binding words for DC-only data. The
  renderer shares CPU recovery shadows and device buffers across nodes using the same decoded asset.
  Input, inflate, decoding and upload scratch can coexist during loading.
- Both SH bindings stay below 128 MiB each. The combined set of clouds surviving whole-cloud
  rejection must fit one projected buffer of 48 bytes per input splat and one workgroup per 256
  input splats. A 128 MiB binding permits 2,796,202 combined splats. The renderer checks actual
  limits before recording. Exceeding them raises an error and preserves the previous submission.
- Sort scratch uses two 8-byte records per splat, 1024 bytes per 256 records and 2072 bytes for
  offsets, totals and indexed draw arguments before device padding. With default `cacheView: true`,
  one projection, one key array and the 20-byte draw command persist per asset (56 bytes per splat
  plus 20 bytes). Renderer storage also reserves CPU backing. Set `cacheView: false` on continuously
  moving or memory-constrained nodes for fully transient view data. Multiple clouds and secondary
  views use transient output so their keys never overwrite a cached projection. GPU allocation and
  residency limits still apply.
- Decode with `maxSHDegree` to reduce memory. Reducing `node.shDegree` later saves shading work
  while retaining the decoded coefficients. `minRadius`, `maxRadius` and `alphaCutoff` control
  visible detail and overdraw. Defaults are 0 and 2048 physical pixels and 1/255 opacity.

## Frame and ownership

Create a WebGPU Stage using the built-in Forward or Clustered Forward+ pipeline. The optional
render-node hook imports CPU-shadow inputs. Camera layers, ancestor visibility and transforms apply.
For a manual Renderer composition, call `node.prepare(renderer)` before entering the first
`renderFrame`. A node belongs to one renderer. Clones share immutable uploads with reference-counted
ownership and transform independently. Destroy detached nodes with the owning renderer. Attached
nodes follow Stage destruction. Cancel outstanding loads before tearing down the owner.

The scan and file viewer draws on demand and uses `cacheView: false` to avoid retaining a projection
between interactions. It uses
`new ForwardRenderPipelineFactory({ sceneColorFormat: 'rgba16float' })` so that faint contributions
survive repeated linear blends. Use that option for captures with many low-opacity layers. The addon
respects the application's chosen scene color format.

1. A conservative CPU interval test bounds the projection of the center box plus the largest
   filtered footprint. A cloud crossing the camera plane stays eligible for GPU culling. A compute
   invocation differentiates the current projection at each center. Applying this Jacobian to all
   three transformed basis vectors gives the screen covariance, including nonuniform transforms. A
   0.3 pixel² low-pass filter stabilizes subpixel footprints. `antialiased` enables
   determinant-based opacity compensation for captures trained with it. The ellipse support follows
   the cutoff. The culler retains ellipses overlapping a viewport edge and rejects centers outside
   the near/far range. A radius limit clips raster coverage while preserving the original Gaussian
   exponent at every covered sample.
2. The compute pass evaluates real SH in the local camera-to-point direction. Perspective and
   parallel rays are handled separately. Default sRGB input is converted to linear scene color after
   SH evaluation. Choose `colorSpace: 'linear'` for scene-linear coefficients.
3. Visible nodes in a view share one range-partitioned projection and one global order. Four stable
   8-bit radix rounds order the full signed float view Z from far to near. Workgroup histograms,
   exclusive scans and lane bit masks preserve source order for ties. Compaction writes the visible
   count directly into the indirect draw. No CPU readback or CPU sort occurs.
4. One indirect indexed draw reuses four quad vertices per instance, takes the sorted ID from an
   instance stream, evaluates the Gaussian per fragment and composites premultiplied alpha against
   opaque depth without writing depth. The shared compiler converts OpenGL clip Z to WebGPU once.
   Both depth conventions use the renderer's comparison mapping. Logarithmic depth is rejected.
5. For a single cloud, matching packed view uniforms and an unchanged revision let the first
   invocation reuse its submitted projection, order and arguments with zero compute dispatches.
   Changes to transforms, camera, viewport dimensions or shading controls trigger recomputation.
   Failed updates invalidate the cache. Device recovery and GPU resource release invalidate the
   projection and replay source data on demand.

Sorting uses center depth, including across clouds. Equal depths retain traversal and asset order.
Other transparent meshes remain separate draws. Interpenetrating volumes can still show artifacts as
their centers cross. There is no relighting, shadow casting, depth writing or mesh picking. This
addon renders trained captures and does not train or stream tiled scenes.

[Offscreen tests](../test/spec/gaussian-splatting/render.test.ts) cover camera changes, depth,
discard, rebuilding and directional color. The [browser test](../test/ui/gaussian-splatting.spec.ts)
checks presentation, interaction, file replacement and lifecycle. See
[compute and storage](./COMPUTE_AND_STORAGE.md) for the shared shader and submission contracts.

## Reproducing the native check

Run `npm run test:webgpu:native -- --grep "Gaussian splatting|orbits a real SPZ"` on a physical
WebGPU machine. The native fixture rejects fallback adapters, measures 100 offscreen frames after 14
warmups per scenario and attaches a JSON report to Playwright. Times include submission completion.
Loading, capture readback and canvas presentation are outside the measured section. The test asserts
pixel coverage, zero dispatches for stable single views and full rejection of offscreen bounds. It
is a local smoke measurement, separate from the enrolled cross-commit RHI protocol.
[Projection and blending tests](../test/spec/gaussian-splatting/composition.test.ts) also verify
interleaved captures, clipped support, cache discard and dim-layer accumulation.

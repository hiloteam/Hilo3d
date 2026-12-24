# WebGPU path tracing with MuTracer

**Unreleased.** [Run the example](../examples/mutracer.html) or read the
[checked integration recipe](./RECIPES.md#mutracer-preview-unreleased). The addon is an optional ESM
workspace with an exact `hilo3d` peer. It loads
[`@meimu/mutracer`](https://github.com/pissang/mutracer) on installation. Core applications do not
import it. The MuTracer scene adapter uses only public Hilo3D APIs.

![Amber glass dragon on a checkered backdrop in the WebGPU example](./assets/mutracer-glass-dragon.png)

The [glass dragon](../examples/models/KhronosPBR/ATTRIBUTION.md#dragonattenuationglb) at 64 samples
per pixel with ten bounces, caustics and OIDN denoising.

## Integration

Create a WebGPU Stage with one perspective or orthographic camera. Use `OrbitControls` on the Stage
canvas. Place a dedicated HTML canvas above it in the same positioned parent, with both canvases
covering the same CSS rectangle. The addon controls the overlay's drawing dimensions, visibility and
pointer passthrough. It restores the previous inline visibility and pointer styles on disposal. A
WebGL2 Stage or a shared canvas fails installation.

Load models through `GLTFLoader` and await each model's `ready` promise. Inspect `resourceErrors`
before attaching the root. Keep the original images and geometry accessible. The example uses
[Damaged Helmet](../examples/models/KhronosPBR/ATTRIBUTION.md#damagedhelmetglb),
[Boom Box](../examples/models/BoomBox/README.md) and the
[glass dragon](../examples/mutracer.html?backend=webgpu&model=dragon), covering embedded images,
external glTF resources, transmission, volume absorption and two caustic estimators. Use the arrow
to change models, the mode switch to keep the raster view and **Save PNG** to export only the traced
image. Open **Trace settings** to compare caustics and display channels. The example uses a
transparent camera background. The CSS gradient and controls are excluded from the PNG.

## Frame and lifetime

- Hilo continues to own the normal Stage, Render Graph and RHI frame. After rendering, the
  [Stage System](../addon-mutracer/src/index.ts) reads world matrices and camera layers, including
  visible offscreen geometry that can affect reflections. MuTracer owns a separate WebGPU canvas,
  device resources, BVH, texture atlas and sample history. Plan for this additional memory.
- Each Stage tick commits scene changes to the tracer. Camera, light, material, geometry or
  membership changes hide the result and restart the idle delay. A resize updates the target.
  Interaction keeps the live Hilo canvas visible. The first presentable traced sample reveals the
  overlay. Refinement stops at the sample limit. No additional animation loop is installed.
- The default delay is 300 ms with 64 samples and four bounces. The example uses 350 ms, ten bounces
  and final OIDN denoising. Reduce `resolutionScale` or `maxSamples` for expensive scenes. Initial
  shader compilation, uploads and BVH construction can take longer than subsequent views.
- `enabled` suspends or resumes the preview. Check `status` and `error` or provide `onError`. Failed
  conversion leaves the live canvas available. Fix unsupported input and reinstall the system to
  retry. Stop the ticker before teardown. Persisted page suspension retains both canvases.
- `exportPNG()` includes MuTracer's display transform and any completed denoising. `readHDR()`
  returns the unfiltered linear RGBA Float32 image, top row first. Both require an available traced
  frame and perform explicit readback. Keep readback out of the frame loop.

## Rendering controls

All interactive settings are optional. Start with the defaults and enable extra passes only for the
scenes that need them. The [entry point](../addon-mutracer/src/index.ts) keeps the native WebGPU
types out of the main package declarations.

- Use `bounces` of 8 to 12 as a starting point for two-wall glass. A ray crossing a closed vessel
  can reach several interfaces before it reaches the background. Pair smooth glass with
  `caustics.lightTracing` for directly visible receivers and `caustics.photonMapping` for indirect
  paths or a receiver seen through glass. Each accepts a boolean or a photon budget. A photon map
  can also specify an initial radius in scene units. The upstream estimators have
  [caster and coverage restrictions](https://github.com/pissang/mutracer/blob/main/docs/caustics.md).
  Change them with `preview.setCaustics(settings)`, or disable both with `preview.setCaustics()`.
- Supply `environment.map` as a Radiance HDR URL or linear Float32 RGBA pixels in an equirectangular
  projection. The top row faces up. Adjust intensity and rotation about Y in radians. A solid or
  transparent `background` overrides the camera view while retaining the environment light.
- Use `lens` to set f-number, focus distance, sensor height and meters per scene unit. An f-number
  of zero disables depth of field. Orthographic projections ignore the lens.
- Tune sampling pattern, direct light candidates, clamping, dispersion, bevels, alpha handling, time
  budget, tile count, batching and adaptive resolution through
  [MuTracerSampling](../addon-mutracer/src/options.ts). The adaptive minimum scale is relative to
  the overlay canvas after the Stage resolution multiplier. Engine options control BVH layout,
  worker count, shader prefetch and texture memory.
- Select `'none'`, `'jnlm'` or `'oidn'` for denoising. OIDN supports the small and standard bundled
  networks. Choose converged, progressive or every-sample filtering. Use the native interface for
  custom filters, large networks or explicit model URLs.
- Use `preview.setDisplay()` for exposure, white balance, tone mapping, bloom, vignette, HDR
  presentation and channel changes. These preserve accumulated samples. Use `preview.restart()` to
  invalidate the result after editing native render settings.
- `exportImage({ type: 'image/webp', quality: 0.95 })` encodes the display including post effects.
  PNG and JPEG use the same call. `readPixels()` reads `hdr`, `denoised`, `normal` or `albedo`.
  Enable additional outputs with `aovs` at installation. The surface channels are depth, position,
  roughness, diffuse and specular albedo, diffuse and specular color, motion, ID, center normal,
  center depth and center position. Each pixel has four float values except `id`, which returns
  unsigned object, instance, material and primitive identifiers. Readbacks can stall the GPU.

## Offline and native integration

Import `createMuTracerSession` from `@hilo/addon-mutracer/advanced`. Pass a Hilo hierarchy, a camera
and optional engine, acceleration, render, display and adapter settings. A Stage input requires
WebGPU. A plain Node hierarchy needs no Stage or browser presentation loop. The
[package example](../addon-mutracer/README.md#render-a-frame) demonstrates a glass material.

Evaluate animation at a fixed time, then await
`session.converge({ samples: 64, sampleSequenceOffset: 0 })`. Read the image using
`session.display.toBlob(session.render)` or `session.render.readPixels('hdr')` before advancing the
clock. The session updates world transforms and commits inputs for each output. Convergence supports
adaptive sampling, progress callbacks, camera overrides, batching and AbortSignal. Concurrent
convergence on the same session is rejected. Use a finally block to dispose the session. The Hilo
scene remains caller-owned.

The advanced module exports the native `MuTracer` namespace, `loadMaterialX()`, `loadOIDN()` and
`getMuTracerRuntime(preview)`. The runtime exposes the WebGPU engine, render, display and Hilo sync.
These provide the native RenderLoop, OpenPBR and material graphs, instancing, procedural sky, HDR
and IES loaders, native lights, shadow catchers, post-processing passes, AOV resources and
diagnostics. A Stage owns its borrowed runtime. Keep its automatic tick in charge of its render. For
an independent sequence use a separate session. Never attach a tracer to the Hilo canvas.

Use the session adapter or set `getMuTracerRuntime(preview).sync.adapter` before the first scene
tick. Return a native material, mesh or light from the corresponding callback. Returning undefined
selects built-in conversion and null omits that object. A mesh override can supply an InstancedMesh,
with local instance transforms under the Hilo world matrix. A light override owns its own transform.
The mesh and light arrays are rebuilt before each `afterSync(scene, camera)`. Reuse native objects
so unchanged frames converge. The scene background and physical lens settings persist between
updates. When preserving custom film shaders, a consumer can use the traced image or auxiliary
channels inside its own compositor and retain the original masks and effects.

## Scene conversion

| Hilo source                   | MuTracer representation                                                                                                                                              |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Triangle lists                | Local positions and normals, UV0/UV1, RGB colors and optional unsigned indices. Interleaved and normalized streams are unpacked. Opaque vertex alpha is accepted.    |
| Skeletons and morphs          | Active position, normal and tangent deltas precede skinning. Each animated mesh has its own dynamic vertex buffer and reuses topology for refits.                    |
| Shared geometry and materials | Per-system caches keyed by object identity. Geometry stream changes invalidate the local snapshot. Slot replacement and texture update revisions refresh image data. |
| Base color and emission       | Linear factors and slot-specific color encodings. Source images follow the Hilo logical top-left UV convention.                                                      |
| Metal and roughness           | Packed glTF blue and green channels are preserved. Separate scalar slots read red before remapping to the target channels.                                           |
| Normals and coverage          | Tangent-space normal texture and scale, double-sided surfaces, alpha cutoff or blended coverage.                                                                     |
| Surface layers                | Clearcoat, transmission, IOR, volume attenuation, anisotropy, iridescence thickness, cloth sheen and approximate subsurface radii.                                   |
| Lighting                      | Ambient, directional, point, spot and rectangular lights. Intensity and attenuation are approximate across lighting models.                                          |

The texture adapter accepts loaded DOM images, canvases, ImageBitmap, ImageData, and tightly packed
RGBA8 or Float32 buffers. It honors sampler wrapping, UV selection, axis-aligned scale and offset,
channel mapping and `flipY`. Use origin-clean sources. Separate scalar and swizzled image slots may
require CPU pixel conversion. glTF occlusion affects ambient raster lighting. The tracer estimates
visibility with rays and does not multiply occlusion into albedo.

The automatic path expects lit metallic-roughness materials. It uses a single tangent basis and the
built-in Hilo morph and four-influence skin conventions. Pause continuous animation to let a Stage
preview converge. For a deforming sequence, evaluate the pose before each offline render. The
adapter traces through real wall geometry. A zero thickness factor selects a thin wall. Attenuation
distance uses world units. Film thickness converts nanometres to micrometres. Per-texel volume
thickness and iridescence strength, diffuse transmission, raster probes, light maps and baked shadow
or post effects have no direct mapping. Subsurface profile radii approximate the two models using
the Hilo thickness bound.

Direct instance streams, GPU-only deformation, custom decode matrices, rotated UV transforms,
compressed-only textures, released source images, vertex opacity, unlit materials, custom shaders
and specular-glossiness shaders need caller-supplied conversions. Raster and path-traced lights can
differ in intensity and falloff.

## Building and verification

Use `npm ci` followed by `npm run build` in this checkout. Vite development excludes
`@meimu/mutracer` from dependency optimization. Keep emitted worker, WASM and OIDN files in the
deployment. The [upstream guide](https://github.com/pissang/mutracer/blob/main/docs/denoising.md)
describes asset hosting. Preserve the
[third-party notices](https://github.com/pissang/mutracer/blob/main/THIRD_PARTY_NOTICES.md) when
distributing assets.

The adapter project resolves MuTracer 0.4's explicit WebGPU type reference to TypeScript 6's
built-in DOM library to avoid duplicate global declarations. The main entry exposes only Hilo and
standard platform types. For the advanced entry on TypeScript 6, configure the
[shipped type root](../addon-mutracer/README.md#render-a-frame). The installed package test checks
both entry points with strict library checking.

The conversion suite covers stream layout, slot semantics, posed geometry, native overrides and
backend rejection. The offscreen test checks a custom material, depth changes, cancellation and
disposal. The macOS surface suite checks asymmetric texture rows, readback, resizing and uninstall.
The WebGPU browser test covers model switching, camera interaction, actual exported pixels and page
lifecycle. The package check compiles and bundles the recipe against installed tarballs.

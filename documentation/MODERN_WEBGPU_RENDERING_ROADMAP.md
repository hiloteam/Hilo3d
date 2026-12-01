# Modern WebGPU rendering roadmap

Engineering notes for the [engine roadmap](./ROADMAP.md), reviewed against `3e15ee6b` on 2026-12-01.
Each proposed change below has an existing renderer path to compare against and a workload that can
establish whether it earns its frame cost.

## Capability envelope

| Execution path                        | Design budget                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Portable Forward on WebGL2 and WebGPU | Shared materials, geometry, skinning, instancing, atlas shadows and raster post-processing. Validate renderable/filterable formats and attachment limits for each effect. Use this path for coarse world proxies, baked lighting and the portable reference image.                                                                            |
| WebGPU Clustered Forward+             | Compute builds visibility and light lists in storage buffers. Submit a bounded set of indirect draws with GPU-written arguments. Plan workgroup size, storage binding size/count, texture usages and transient bytes against the device. The current factory accepts one perspective invocation per frame and one single-sample color output. |
| Optional device features              | Request compression families, timestamps, `shader-f16` or subgroups only in profiles that consume them. The existing timestamp-driven dynamic-resolution mode requires timestamps. A fixed internal scale supplies the reference for devices without that option. Exercise the fail-closed path for an explicitly requested capability.       |

Keep one shared renderer → Render Graph → RHI path. Declare dependencies in setup, prepare reusable
bindings and pipelines, emit commands in execute, and publish resource generations only on valid
submission. Portable raster uses GLSL ES 3.00 and std140. Storage-aware raster uses the constrained
readonly std430 contract. Both go through preprocessing, Vulkan GLSL and Naga for WebGPU. Direct
WGSL compute goes through the validated `ComputeShader` path. Use the existing top-left UV
boundaries for images and attachments. Explicit WebGPU selection reports an unsupported
configuration at creation. These proposals fit a single queue, finite bindings and ordinary indirect
draws. [RHI and shader contracts](./RENDERING_ARCHITECTURE.md) ·
[Factory requirements](../src/render/pipeline/RenderPipelineCapabilities.ts) ·
[W3C WebGPU specification](https://www.w3.org/TR/2026/CRD-webgpu-20261116/).

## Where the previous work landed

Use these identifiers to find earlier decisions and the production paths that implement them.
[Earlier rendering survey](./archive/MODERN_WEBGPU_RENDERING_ROADMAP.md).

| Previous work                    | Source boundary and evidence                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| F0/F1/D0, RG1                    | Subresource hazards, renderer-owned history, depth conventions, camera-relative transforms, profiling and a four-entry submitted schedule cache exist. Compatible transient textures with disjoint lifetimes can share an allocation. The current history recipe is single-mip, single-layer, single-sample 2D color. [Graph reuse](../test/spec/renderer/RenderGraphReuseIntegration.test.ts) · [History and compute](./COMPUTE_AND_STORAGE.md).            |
| G0/L0/S0                         | Registered PBR buckets use Hi-Z, compacted visibility, fixed indirect draws and clustered lights. Eligible deformed/layered materials can use Clustered direct draws. The stable atlas covers directional, spot and point lights. The opt-in virtual pages cover directional rigid GPU Scene casters. [Clustered implementation](../src/render/pipeline/ClusteredForwardPlus.ts) · [Virtual shadows](../src/render/pipeline/VirtualShadowMaps.ts).           |
| A0/M0                            | Texture leases and group meshlet LODs are implemented. DDGI selects the finest complete resident groups independently of the camera. Directional virtual shadows select coherent shadow-texel LODs. Capacity overflow retains whole-object geometry, and missing virtual pages retain stable CSM. [Meshlet contract](./MESHLET_GEOMETRY.md) · [Combined geometry test](../test/spec/renderer/MeshletGlobalIllumination.test.ts).                             |
| T0/E0/Q0/V0/GI0                  | TAA/TAAU, GPU exposure, GTAO, SSR, SSGI, froxels, atmosphere and clouds have working paths. DDGI traces a CPU-built triangle BVH in WebGPU compute and composes with SSGI as a signed diffuse correction. Atlas-shadowed volumetrics include offscreen casters. [Ray scene](../src/render/gi/RayTracingScene.ts) · [Volumetric lighting](../src/render/postprocessing/VolumetricLighting.ts) · [Weather fixture](../test/ui/stormfront-observatory.spec.ts). |
| MAT0/MAT1, REFL0, DECAL0, TRANS0 | Definition/Instance, semantic passes, variant warmup, cloth/thin/SSS, static and budgeted dynamic probes, projected decals and weighted OIT have bounded paths. Compact indirect records support a narrower material subset. Transmitting glass keeps its sorted path. [Materials](./MATERIAL_SYSTEM.md) · [Local reflections](./LOCAL_REFLECTIONS.md) · [Decals](./PBR_DECALS.md) · [Transparency](./TRANSPARENCY.md).                                      |
| DEFORM0                          | Raster skin/morph and ray-scene deformation exist. The opt-in Player pennant compares direct vertex evaluation against a reusable WebGPU compute stream for depth and shading. Production imported-mesh and shadow-atlas integration remain open. [Ray-scene pose extraction](../src/render/gi/scene/SceneDeformation.ts) · [Skinned mesh](../src/core/SkinnedMesh.ts).                                                                                      |

## CPU recording and visibility

In a separate steady-state profile of the November 29 scale scene, 2,919 of 7,400 engine-stack
samples were inside participant preparation, discovery or recording despite the scene having zero
addon participants. The shared driver walks the scene for renderer/view preparation. Clustered also
walks it to find and record GPU participants. These visits take place before schedule compilation.
[Driver](../src/render/internal/SharedRendererDriver.ts) ·
[Clustered recorder](../src/render/pipeline/ClusteredForwardPlus.ts) ·
[Candidate and profile](./validation/RENDERING_2026-11-29.md#gpu-scene-scale-candidate-2026-11-29).

The implemented fast path uses the existing object collection to prove a fully visited, registered
GPU Scene view has no addon participants. Paths with hidden descendants, fallback draws, shadow
culling or mutable hooks retain live discovery. An unaudited local comparison used one fresh
Chromium process per revision, 64 warmup frames and 120 measured frames. CPU record P50/P95 changed
from 101.81/110.84 to 70.83/74.02 ms. Graph recording changed from 85.80/94.10 to 62.47/65.40 ms.
Both had the same pixel hash, 110,000 visible objects, two indirect draws and 2,079,864 staged
bytes. Concurrent workloads and single-round sampling limit interpretation. The remaining recording
work and the shadowed reference level need separate measurements.
[Implementation and regressions](../test/spec/renderer/ScenePreparationRegressions.test.ts).

Compare CPU record P50/P95, traversal counts, staged bytes, draw/dispatch counts and pixels across
clean commits. Use the same workload and rig. Repeat on the SRP material-switch and culled-list
controls and a real addon scene. A gain within round variation or a change in visible output ends
the experiment. [GPU Scene collector](../scripts/performance/collect-gpu-scene-scale.ts) ·
[SRP protocol](../benchmarks/srp/README.md) ·
[Addon contract](../src/render/pipeline/RenderNodeExtension.ts).

## Streamed geometry and world visibility

[Tidepost Harbor](./TIDEPOST_HARBOR.md) now exercises camera-driven cell HLOD on both backends and
budgeted WebGPU meshlet refinement on one roof. The three cells use complete resident proxies and
standalone GLBs. Extending this slice to larger worlds, compressed chunks and independent gameplay
leases remains part of the work below.

1. **Cook transport separately from GPU layout.** Extend the existing cooker with versioned,
   compressed, independently decodable chunks, checksums and a complete coarse mesh per cell. Keep
   v1 assets readable. For range-capable hosting validate offsets, lengths and partial HTTP
   responses. A static host that serves whole files can use bounded standalone chunks. For KTX2,
   account for the header, level index and shared Basis data needed to decode a mip. Compare both
   delivery modes under the same cold cache, bandwidth and latency.
   [Meshlet format](../src/geometry/meshlet/MeshletAsset.ts) ·
   [KTX2 reader](../addon-assets/src/KTX2.ts).
2. **Drive demand from views and gameplay.** Combine camera distance, projected error and player
   prefetch with hysteresis. Retain CPU leases for collision and gameplay independently of detail.
   Keep GPU selection and draw counts on the device. Any later GPU feedback for streaming must be
   delayed, bounded and safe to drop. Admit CPU decode scratch, old and incoming pages, upload work
   and retired allocations under their respective budgets. Keep the last complete representation
   visible until the replacement submission commits.
   [Page management](../addon-assets/src/GeometryPageManager.ts) ·
   [Renderer arena](../src/render/pipeline/internal/MeshletRuntime.ts).
3. **Make the cost of refinement visible.** Replay STRATA coarse → refined → coarse, then the
   playable courtyard with camera cuts, cell reload, skinned actors and fallback content. Record
   first coarse draw, time to desired detail, HTTP bytes, peak CPU copies, GPU reserved/occupied
   bytes, upload P95 and projected error. A previous STRATA transition copied 137,458,752 CPU bytes
   for ray geometry and reserved 36 MiB for virtual-shadow visibility. Measure the contribution of
   each before adding finer geometry levels.
   [Pressure observations](../benchmarks/srp/README.md#strata-pressure-observations) ·
   [Streaming fixture](../test/ui/meshlet-streaming.spec.ts).

## Lighting, shadows and reflections

**Portable lighting.** The PBR evaluator already samples lightmaps, and materials can consume local
reflection probes. First cook static irradiance and a small occlusion-aware probe grid for moving
objects in one cell. Stream a lower-resolution border with its neighbor and document the blend with
dynamic direct light. Compare a moving diffuse reference object, a metal object and a door opening
at the cell boundary. Measure light leaks, transition discontinuity, bake/download size and bytes
per lit pixel on both backends. [PBR evaluator](../src/shader/chunk/pbr_main.frag) ·
[Probe fixtures](../test/spec/renderer/ReflectionProbes.test.ts).

**WebGPU lighting.** Today's DDGI uses a fixed probe volume, bounded ray updates and a software BVH
that includes supported skin/morph, textured masks and decals. Start by measuring BVH build,
refit/rebuild decisions, probe age and convergence after a light or occluder moves. Prototype a
scrolling or cell-local field that reuses valid probes and prioritizes dirty regions at a fixed ray
budget. Preserve the signed SSGI correction and the SSR replacement of the precise specular
baseline. Check an emissive source leaving the screen, a mirror at a probe boundary and a camera
teleport. Charge ray-scene CPU copies, GPU storage and convergence frames to the comparison.
[DDGI contract](./DYNAMIC_GLOBAL_ILLUMINATION.md) · [SSR](./SCREEN_SPACE_REFLECTIONS.md) ·
[Atelier protocol](../benchmarks/ddgi/README.md).

**Lights and shadow updates.** First stress the stable atlas and directional virtual pages with
moving casters, several local lights and fog in the same scene. Track deferred updates, oldest
shadow age, physical pages, shadow visibility bytes and lights per cluster. Use the existing stable
point/spot maps as the reference. The scheduler already considers age, light type, cascade and tile
area. Test whether weighting local updates by visible receiver coverage reduces stale shadows at the
same update budget, while preserving service for deferred casters. Evaluate local virtual pages or
deformed virtual casters if that experiment reaches its limit. Include a moving offscreen caster, a
light crossing the view, pressure overflow and recovery. The new path must preserve coherent
shadowing of surfaces and froxels for its declared light types.
[Shadow scheduler](../src/render/renderer/ShadowAtlasUpdateScheduler.ts) ·
[Pressure fixture](../test/ui/shadow-residency-sanctum.spec.ts) ·
[Froxel shadows](./VOLUMETRIC_LIGHTING.md).

## Temporal quality and materials

Record the same input and exposure change across backlit leaves, a wire fence, disocclusion and
moving glass. Compare native TAA, existing TAAU and a candidate at two fixed internal scales against
a deterministic supersampled reference. Measure temporal luminance variation on the fence, frames to
clear a disoccluded edge, persistent and peak bytes per output pixel, and resolve time. The existing
resolve consumes linear scene color before display exposure. Use a display-only exposure change as a
control and an actual illumination change to tune history rejection. A future pre-exposed history
would need an explicit scale conversion. Test finer reactive coverage on foliage. Keep the fixed
raster grid and matching opaque depth for post-resolve transparent and particle paths. Repeat camera
cuts, scale changes, discard and device loss.
[Temporal implementation](../src/render/postprocessing/TemporalAA.ts) ·
[Motion fixtures](../test/ui/temporal-aa.spec.ts) ·
[Epic's TSR diagnostics](https://dev.epicgames.com/documentation/en-us/unreal-engine/temporal-super-resolution-in-unreal-engine).

For material authoring, start with a reusable recipe for the actual level surfaces and lower it into
existing definitions, texture slots and semantic passes. Generate its bounded variant list during
the cook. Measure first-use compilations and cold startup as well as steady-state programs, texture
bindings and overdraw. Use cloth, a masked leaf, wax, a decal and overlapping glass to exercise
differences between the compact bucket, Clustered direct and portable paths. Preserve depth, motion,
attributes and shadow silhouettes when applicable. Broader probe capture visibility, transparent
volumetric history and arbitrary material layering each require an asset that exposes a visible gap.
[Material compiler](../src/material/MaterialCompiler.ts) ·
[MAT1 fixtures](../test/ui/mat1-materials.spec.ts) ·
[Soft Matter acceptance](./validation/RENDERING_2026-11-29.md#soft-matter-acceptance-2026-10-18).

## Character deformation

Lantern Passage has an opt-in six-vertex, two-bone pennant with a morph input. Its compute mode
reuses current/previous positions, normals and tangents for depth and shading. The comparison covers
matching pixels, failed submission and device recovery. A light-space depth map and sampled receiver
also exercise the same compute output in a real shadow pass. General admission into the shared
production shadow atlas still needs caster identity and vertex-stream integration. On the measured
route the compute path adds one dispatch per frame with no established throughput gain.
[Test](../test/spec/renderer/ComputeSkinningComparison.test.ts) ·
[Physical-device diagnostic](./validation/LANTERN_PASSAGE_2026-12-01.md).

The next DEFORM0 experiment needs several instances of a representative imported animated asset.
Evaluate poses through the existing mixer. Have a WebGPU compute pass write current and previous
positions plus normals and tangents for lighting. Declare the stream reads in the depth, motion,
shadow and color passes that consume them. Key reuse by mesh inputs, pose revision and device
generation. Bound eviction and account for retained previous poses, including visibility gaps.
WebGL2 and small WebGPU workloads can select the existing vertex path.
[Animation mixer](../src/animation/Animation.ts) ·
[Graph buffer uses](../src/render/graph/RenderGraphResource.ts).

Sweep actor count, vertex count and number of shadow passes. Compare against vertex deformation at
identical poses, including non-uniform transforms, morph weights, a camera cut and a failed
submission. Check positions, normals, motion vectors and shadow silhouettes, and measure compute
time, avoided repeated vertex work and peak bytes. Select the path only in the measured range where
total frame cost improves. Ray-scene updates and virtual-shadow participation each retain their own
eligibility rules. [Animation boundaries](./ANIMATION_SYSTEM.md#migration-and-boundaries) ·
[Epic's animation budgeting](https://dev.epicgames.com/documentation/en-us/unreal-engine/animation-budget-allocator-in-unreal-engine).

## Research decisions

| Question                                            | Smallest experiment and promotion criterion                                                                                                                                                                                                                                                                                                                      |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Are group LOD pages too coarse?                     | Compare a boundary-preserving hierarchical cluster cut against v1 groups and world HLODs on one cliff or dense canopy. Require less transfer or fewer processed triangles at matched projected error, within page, draw and memory limits. [Nanite hierarchy reference](https://dev.epicgames.com/documentation/en-us/unreal-engine/nanite-technical-details).   |
| Does opaque material shading dominate bandwidth?    | Trial a visibility buffer for one opaque meshlet bucket. Store triangle/instance identity, reconstruct attributes and texture gradients, and compare total pass time and attachment traffic with the existing forward path. Include material boundaries and an overdraw-heavy view. Keep it experimental unless the full frame gains at equal image quality.     |
| Does a material working set need virtual texturing? | Compare a bounded software tile atlas and delayed feedback against ordinary KTX2 mip leases on a measured oversized texture set. Require reduced peak bytes at matched detail with stable latency through a teleport.                                                                                                                                            |
| Do many shadowed lights exhaust the frame?          | After measuring the deterministic clustered list plus cached shadows, trial importance sampling with a fixed sample count and atlas visibility. Judge temporal noise, ghosting, fog agreement and total denoising cost at matched lighting. [Epic's MegaLights design](https://dev.epicgames.com/documentation/en-us/unreal-engine/megalights-in-unreal-engine). |
| Does offscreen specular need more geometry?         | Compare a bounded software-BVH ray budget on selected rough surfaces against SSR plus local probes. Count memory, animated update cost and recovery time. Promote only if a moving offscreen reflector improves visibly within the target budget.                                                                                                                |

Hardware ray tracing, native mesh/task shaders, sparse residency, unbounded bindless, indirect-count
draws and independent async-compute queues sit outside the current engine capability contract. A
future device feature needs an actual browser capability, compiler/RHI coverage and a workload that
earns a new public contract.
[Compute and storage boundary](./COMPUTE_AND_STORAGE.md#supported-workflows-and-limits).

For each promoted raster change, exercise WebGL2 compile/link where supported, Naga translation and
real WebGPU pipeline creation and pixels. Compare the disabled configuration's passes and
allocations with its original trace. For WebGPU-only work, exercise rejected capabilities,
discard/retry and device recovery. Preserve separate software-GPU correctness, physical-device
execution and enrolled cross-commit performance records. [Engineering checks](./ENGINEERING.md) ·
[Open evidence gates](./ROADMAP.md#performance-and-release-evidence).

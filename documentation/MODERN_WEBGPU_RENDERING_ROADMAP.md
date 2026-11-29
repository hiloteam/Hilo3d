# Modern WebGPU rendering roadmap

Status reviewed against source commit `6433334c` on 2026-09-20. This page tracks remaining work;
[rendering architecture](./RENDERING_ARCHITECTURE.md) describes the implementation. The
[earlier survey and completed work packages](./archive/MODERN_WEBGPU_RENDERING_ROADMAP.md) are
historical. For cross-engine priorities and evidence gates, use [the main roadmap](./ROADMAP.md).

Implementation update: 2026-10-18. GI0 asset coverage, V0 shared-atlas shadows, DECAL0 and TRANS0
have Unreleased source implementations and executable fixtures. MAT1 now also implements cloth, thin
surfaces and bounded profile SSS; RG1 now implements bounded schedule/texture reuse; DEFORM0 remains
unstarted. The bounded M0 group-LOD/geometry-page slice was added on 2026-10-28. Implementation does
not close independent physical-performance or release evidence gates.

Current source also composes M0 with DDGI and directional virtual shadows, using the same staged
resident pages and existing submission transactions. Current functional checks are recorded in the
[2026-10-29 STRATA validation](./STRATA_SHOWCASE.md#validation), separately from the initial M0
slice. Physical workload enrollment, full `validate`/coverage and the complete native-device matrix
remain open.

## Delivered slices and remaining boundaries

“Implemented” means a bounded source implementation with tests, not a newly verified release or
performance result. DDGI is prepared for [alpha.9](./VERSIONS.md); publication is pending.

| ID   | Status                                      | Current contract                                                                                                                  | Remaining work                                                                                                                                        |
| ---- | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| F0   | Implemented                                 | Graph texture subresource views and renderer-owned history.                                                                       | History remains single-sample/mip/layer 2D color; broader validity needs a separate design. RG1 owns schedule and compatible transient-texture reuse. |
| F1   | Implemented                                 | Capability-gated f16/subgroups, query/timestamp ring and graph diagnostics.                                                       | New optional capabilities only with compiler/backend validation; no invented subgroup-size-control gate.                                              |
| D0   | Implemented                                 | Reversed-Z, camera-relative coordinates, submission-aware current/previous transforms.                                            | Preserve the common depth, UV and history ABI in all extensions.                                                                                      |
| MAT0 | Implemented                                 | Definition/Instance, semantic passes, shared GPU PBR records, manifest/warmup and diagnostics.                                    | MAT1 covers cloth/thin-surface/SSS slices; other families and unified schemas remain content-driven.                                                  |
| G0   | Implemented; evidence pending               | Resident object/material data, Hi-Z culling, bucket LOD, compaction, fixed indirect buckets.                                      | Enroll the existing 110k-object scale fixture on the physical rig.                                                                                    |
| L0   | Implemented; evidence pending               | Depth-driven 3D clusters, bounded allocator, PBR/shadows/LTC, direct storage for compatible deformed/layered/transparent content. | Unknown families and mixed incompatible transparent queues retain shared Forward boundaries; comparative performance still needs enrollment.          |
| T0   | Implemented                                 | Motion/reactive, TAA/TAAU, dynamic resolution; separate transparent/transmission/GPU-particle short histories.                    | Broader masks, exposure compensation, thin features and memory/quality tiers.                                                                         |
| E0   | Implemented                                 | GPU histogram/adaptation/history; parameterized filmic display.                                                                   | Arbitrary authored metering masks and expanded diagnostics.                                                                                           |
| Q0   | Implemented                                 | Portable GTAO/SSGI and WebGPU Clustered Hi-Z SSR.                                                                                 | Offscreen specular is separate GI work; transparent/offscreen geometry is not screen-trace input.                                                     |
| S0   | Implemented; evidence pending               | Stable atlas cache, caster cull, budget/cadence/pages; opt-in directional virtual clipmaps, GPU requests/remapping/LRU.           | Physical stress evidence, wider caster and local-light coverage.                                                                                      |
| V0   | Implemented slice                           | Froxels, shared directional/spot/point atlas shadows, height/local fog, atmosphere/clouds.                                        | Transparent volumetric history and enrolled physical performance.                                                                                     |
| A0   | Texture slice implemented; evidence pending | Optional addon: KTX2/Basis workers, bounded leases/mip residency and fenced uploads.                                              | Physical workload budgets; compressed/range pages and broader streaming remain.                                                                       |
| M0   | Bounded slice implemented; evidence pending | Rigid group LOD pages, bounded residency/material-bucket pulling, resident DDGI ray geometry and directional virtual-shadow LODs. | Hierarchical cluster DAGs, compressed/range pages, wider vertex formats and physical scaling evidence.                                                |
| GI0  | Implemented slice; evidence pending         | Textured/masked/deformed PBR software BVH, resident meshlet geometry, DDGI probes, decal transport and signed SSGI hybrid.        | Performance baseline; custom deformation, transparent/specular transport and optional SDF representation.                                             |

## Dependency and evidence order

```mermaid
flowchart LR
  CORE["Implemented: Graph / RHI / Material / GPU Scene"] --> PERF["Pending: enrolled performance evidence"]
  CORE --> A["A0 texture / independent geometry pages"]
  A --> M["Implemented slice: M0 group LOD / geometry pages"]
  S["Implemented: S0 directional virtual pages"] --> SP["Pending: shadow stress evidence"]
  GI["Implemented: GI0 DDGI + SSGI hybrid"] --> GP["Pending: GI baseline review"]
  SP --> SX["Extension: caster / local-light coverage"]
  GP --> GX["Extension: material / geometry / specular GI"]
  A -. scaling .-> GX
```

The initial DDGI and directional virtual-shadow slices do not depend on the remaining A0/M0 scaling
extensions. Streaming becomes a scaling dependency for larger scene representations. Functional
extensions and performance enrollment must have different status rows so already delivered
capabilities are not scheduled again.

## A0: resource streaming

The initial texture slice is implemented in `@hilo/addon-assets`; see
[its contract](./ASSET_STREAMING.md). Whole-file fetch with mip-suffix replacement is explicit.
Independent geometry page streaming now has a bounded source implementation; physical-device
performance enrollment remains open; the list below describes the complete A0 work package.

Inputs: versioned compressed assets, device format capabilities, visibility/LOD demand and explicit
memory/upload/in-flight budgets. Outputs: cancelable requests and observable mip/geometry residency
using the shared resource owner and recovery recipes.

1. Introduce KTX2/Basis with capability-driven transcoding and worker decode; retain KTX1 behavior.
2. Define stable asset identity, cancellation, priority, bounded queues and mip residency.
3. Bound decode/upload work and memory independently; diagnostics must explain evictions and stalls.
4. Rebuild residency after device loss without replacing public resource identity.
5. Add geometry pages/meshopt only after texture residency and budgets are demonstrated.

Acceptance needs low-bandwidth cold start, camera teleport, cancellation, memory pressure and
recovery with actual assets. A format loader alone is not a completed streaming subsystem.

## M0: meshlet and cluster geometry

**Bounded implementation (2026-10-28).** [Meshlet geometry](./MESHLET_GEOMETRY.md) defines an
uncompressed versioned page format, real offline boundary-locked simplification, independent group
LODs, CPU page demand/leases, renderer-local bounded residency and GPU cluster culling/compaction.
Fixed material draws pull vertices through the shared PBR shader path. Missing page sets and visible
capacity overflow retain complete ordinary geometry. Physical-performance enrollment, compressed
transport and an arbitrary hierarchical cluster DAG remain open.

The current combination uses finest resident complete groups for camera-independent DDGI geometry,
with full fallback if any group is missing. Its independent 96-byte-per-triangle CPU snapshots obey
the global DDGI triangle budget. Directional virtual shadows choose complete group LODs in shadow
texels, consistently across every physical page in a clipmap, and own bounded per-page visibility
buffers. Both paths retain submission/discard/device-recovery behavior; stable CSM remains the
fallback for missing or deferred virtual atlas pages. See the
[meshlet contract](./MESHLET_GEOMETRY.md) for the additional fixed allocation formulas and separate
evidence boundary.

Inputs: static rigid geometry, offline cluster bounds/error data, A0 residency and shared material
handles. Outputs: GPU-visible cluster ranges and fixed bounded indirect buckets in the existing
Render Graph/RHI path.

Preserve the offline format/version and cluster frustum/cone/Hi-Z, LOD selection, material-binning
and page-demand contracts. Prove culling and bandwidth benefits on real content. Do not claim native
mesh/task shaders, sparse residency, unbounded bindless or Nanite equivalence. Skinned/morphed
content requires a separate contract, not an unmeasured fallback hidden in the path.

## S0, V0 and GI0 extensions

S0 currently covers rigid GPU Scene directional virtual casters/receivers, including resident
meshlet groups with coherent shadow-texel LODs. Non-virtual casters, Spot/Point and WebGL2 use the
shared stable atlas. Missing/deferred virtual pages fall back to stable CSM. Preserve exact
identity, submission-aware page tables, failure rollback and recovery before expanding coverage.

V0 consumes the shared directional CSM, spot and point atlas through declared graph resources,
including offscreen casters and bounded tile-clamped PCF. Screen-space visibility and cloud shadows
remain complementary inputs. Transparent-media history and physical workload budgets remain open;
see [volumetrics](./VOLUMETRIC_LIGHTING.md).

GI0 now evaluates real diffuse/emissive/normal texels, alpha-mask visibility, vertex colors,
world-space decals, built-in skin/morph poses and finest-resident meshlet geometry, with exact
UV/channel/encoding and submission contracts documented in [DDGI](./DYNAMIC_GLOBAL_ILLUMINATION.md).
Explicit per-mesh opt-out keeps smoke outside solid ray transport without disabling strict
validation of other assets. Custom per-instance/deformation streams remain fail-closed. Local
reflection-probe fallback is REFL0; broader offscreen specular ray transport and SDF clipmaps remain
independent GI0 extensions with transport, temporal, update and memory evidence. An SDF baker must
define thin/two-sided/masked surfaces, format/version, worker/CI artifacts, teleport and recovery.
Require real consumers before exposing a generic scene representation provider. The progressive
compute path-tracing example is not a real-time dynamic GI performance result.

## Planned rendering work packages

| ID      | Priority                   | Status            | Dependencies / reuse                                                                                                           |
| ------- | -------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| REFL0   | P1                         | Implemented slice | Existing PBR environment sampling, SSR response/baseline composition, graph subresource views and resource recipes.            |
| DECAL0  | P1                         | Implemented slice | Shared PBR/attribute ABI, eight atlas-backed world projectors, deterministic overlap and temporal rejection.                   |
| TRANS0  | P1                         | Implemented slice | Explicit composition classes, bounded portable weighted OIT and separate sorted refraction/temporal composition.               |
| RG1     | P1, measurement-driven     | Implemented slice | F0 graph validation/lifetime model and existing CPU/GPU diagnostics; PERF-SRP evidence must stay independently reviewable.     |
| MAT1    | P2, content-driven         | Implemented slice | Material Definition/Instance, semantic roles and shared BRDF/texture slots; additional passes only for a selected SSS profile. |
| DEFORM0 | P2, character-scale-driven | Not started       | Compute/storage/vertex graph accesses, shared skin/morph inputs and D0 current/previous transform contracts.                   |

All slices use the shared renderer -> Render Graph -> portable RHI path. Portable raster keeps one
GLSL source and the existing Naga lowering; compute acceleration is capability-gated WebGPU. An
unsupported requested feature fails at creation/validation rather than silently changing quality.
Unenabled features must not allocate intermediate targets, histories or frame work.

### REFL0: local reflection probes

**Implemented boundary.** Static cubemaps, box correction, at most two probes per material, SSR
baseline integration and budgeted atomic dynamic capture are implemented on both backends. See the
[current contract](./LOCAL_REFLECTIONS.md) for visibility, direct-Clustered, temporal and memory
boundaries. Dedicated physical-device performance enrollment remains pending. The acceptance
criteria below describe the feature; broader capture visibility and automatic scene updates are
future extensions.

**Scope.** Add bounded local reflection volumes with authored/static cubemaps, parallax correction,
roughness-prefiltered mip levels and deterministic probe selection/blending. Reuse the environment
specular baseline consumed by SSR so a hit replaces the matching fallback contribution instead of
adding its energy twice. Start with static probes, then add graph-recorded dynamic captures with
face/filter/update budgets. This is distinct from the diffuse DDGI probe field.

**Lifecycle.** Publish a dynamic capture only after all required faces and filtering work complete
successfully; a failed or partial capture must not replace the last committed result. Define atlas
or array capacity, probe ownership, eviction, recovery and capture visibility/recursion policy. Do
not assume unlimited bindless textures or broaden the current history recipe implicitly.

**Acceptance.** Use connected rooms, a reflective object moving between volumes, offscreen
reflectors and roughness sweeps. Verify blend continuity, correct parallax, SSR hit/miss
transitions, capture rollback and recovery, plus bounded capture time and resident memory.

### DECAL0: PBR decals

**Implemented boundary.** [PBR decals](./PBR_DECALS.md) use the shared material surface evaluator
for Forward and native Clustered direct draws. The fixed compact indirect material schema does not
contain projector data. Attached skinned projection, transparent receivers, automatic scene-wide
projector assignment and finer spatial history remain separate extensions.

**Scope.** Project atlas-backed decals onto opaque receivers with explicit layer, projection-volume,
angle and distance filters. The first slice changes base color, normal and roughness, with stable
overlap ordering. Transparent receivers and attached skinned decals need separate contracts.

**Integration.** Apply decal surface changes consistently to PBR lighting and the attributes read by
GTAO/SSR. Define the required producer/pass order without converting the renderer into a second
deferred stack. Moving/changing projectors and receivers must trigger the appropriate temporal
rejection; they cannot leave persistent trails merely because object transforms stayed unchanged.

**Acceptance.** Cover intersecting projectors, thin geometry, grazing views, receiver masks and
camera/object motion. Prove attribute/color agreement and bounded draw/atlas/overdraw cost on the
declared backend profile, with actual shader translation and pixel evidence.

### TRANS0: transparency quality

**Implemented boundary.** [Transparency](./TRANSPARENCY.md) provides explicit composition classes
and opt-in weighted HDR accumulation/revealage on both backends, including native Clustered PBR.
Compatible instanced Basic/PBR quads are supported; custom GPU particle shaders need their own
semantic pass integration. Exact layered glass and automatic interleaving with sorted transparency
are not claimed by this approximation.

**Scope.** Classify sorted alpha, additive, transmitting and suitable approximate-OIT content, and
expose ordering/overdraw costs. An opt-in weighted-blended OIT slice can target smoke and compatible
particle effects. Its approximation limits must be explicit; it does not provide exact layered
glass, refraction or colored transmission. Keep glass on a separately specified sorted
depth/thickness/refraction path until a better bounded contract is validated.

**Integration.** Preserve global ordering where required and use the existing HDR and fixed-grid
post-TAA composition boundaries. Material/particle definitions declare eligibility; do not silently
switch an incompatible material to OIT. Validate blend/attachment capabilities before runtime
creation and bound accumulation targets, passes and bandwidth.

**Acceptance.** Compare intersecting layers, dense smoke, particles mixed with transparent meshes,
high-opacity surfaces and camera motion. Include a sorted/reference result, documented approximation
error, no double composition and correct resize/recovery/history rejection.

### RG1: graph compilation and transient memory

**Implemented slice, 2026-11-09.** Exact structural matching reuses successfully submitted schedules
in a bounded four-entry cache. Current-frame callbacks/imports/parameters are rebound. Compatible
transient textures with disjoint lifetimes share physical allocations; buffers, imports,
extracted/history and in-flight ownership keep their existing boundaries. Timelines expose estimated
logical, peak-live and physical bytes. The independent [SRP protocol](../benchmarks/srp/README.md)
measures default, HDR post-process and custom workloads; physical baseline enrollment remains
pending.

**Scope.** Measure graph compile/record time and peak transient allocations first. Reuse validated
execution schedules only while their topology and relevant descriptors remain compatible. Reuse
compatible physical textures for logical transient resources with disjoint lifetimes; this is not a
promise of native heap aliasing or sparse residency.

**Invalidation.** Pass/access changes, extents, formats, sample counts and device generation must
invalidate the relevant cached plan. Leased public contexts, frame parameters and submission
transactions remain frame-local. Imported, persistent/history and in-flight resources cannot be
recycled as though they were disposable transients. Validation still completes before the RHI frame.

**Acceptance.** Compare identical multi-effect workloads with and without reuse, recording CPU
compile/record cost and peak allocated bytes. Exercise topology churn, resize, multi-camera,
discarded frames and device recovery. Reject overlapping lifetimes and preserve deterministic
resource ownership; claim savings only from the reviewed comparison.

### MAT1: cloth, thin surfaces and subsurface scattering

**Implemented boundary (2026-10-18).** [MAT1 surfaces](./MAT1_SURFACES.md) provides shared Charlie
sheen, thin diffuse transmission with checked glTF mapping, and portable separable RGB profile
diffusion. SSS preserves specular/emission and aligns the DDGI/SSGI hybrid baseline with its
filtered diffuse contribution. It supports canonical skin/morph, alpha masks, GTAO and TAAU through
Forward and Clustered direct draws. Full-output viewport, opaque/masked material, world-unit radius
and explicit pixel/sample budgets define this slice; unsupported combinations fail before
submission. New material families, volumetric diffuse-ray transport and broader SSS profiles remain
separate extensions. Source completion does not assert a published package or enrolled performance.

**Scope.** Deliver sheen/cloth and thin-surface diffuse transmission as small shared material
slices, then evaluate profile-based skin/wax subsurface scattering separately. Define parameter
units, thickness, energy conservation and supported glTF mappings. Retain one Definition/Instance
and semantic-pass system; a material does not own graph pass ordering.

**Integration.** Share surface/BRDF code across portable and compatible clustered consumers. Define
how each family contributes to depth, shadow, motion, material attributes, reflection response and
GI, including explicit unsupported combinations. SSS intermediates and profile resources are opt-in.

**Acceptance.** Use cloth at grazing angles, backlit leaves/thin sheets and controlled skin/wax
thickness fixtures. Check direct/IBL response, mixed-material edges, animation/history stability,
shader parity and memory/quality budgets. This work item narrows Material-extension; it does not
reopen already delivered MAT0 work.

### DEFORM0: reusable GPU deformation

**Scope.** Add an opt-in WebGPU compute skin/morph path that writes reusable position/normal/tangent
streams for shared depth, shadow, motion and color draws. Existing palette/upload caches are
prerequisites, not evidence that deformed vertex output is already shared between these passes.
Begin with a declared skeletal/morph subset and representative animated-character workloads.

**Lifecycle.** Preserve current/previous pose validity, visibility gaps, bounds, multi-camera reuse
and shadow participation. Commit output generations only after submission; failures and device loss
rebuild the required state. Define cache identity, eviction and memory budgets. A reused vertex
buffer alone does not make deformed geometry eligible for DDGI or virtual shadow casters.

**Acceptance.** Compare output against the existing vertex deformation path, including non-uniform
transforms, morph weights, motion vectors, multiple shadows/cameras and recovery. Measure compute,
extra vertex bandwidth and resident memory as well as saved repeated deformation work. Enable the
profile only where the complete workload demonstrates a benefit.

## Recommended rendering sequence

The GI0/V0/DECAL0/TRANS0 appearance sequence now has bounded source implementations. Prioritize
their combined regression and physical workload evidence before enlarging supported content. REFL0
retains separately tracked visibility, temporal and performance extensions. RG1 proceeds from
measured CPU or transient-memory pressure; DEFORM0 is driven by actual character content. MAT1
extensions build on the implemented material/diffusion contract and its measured content needs.
A0/M0 continues with measured scaling and the explicitly remaining streaming/geometry extensions.
Existing physical-GPU performance gates remain mandatory evidence for their respective workloads;
these planned additions do not mark them complete.

## Evidence gates

| Gate             | Existing fixture or protocol                                          | What remains                                                                                                                     |
| ---------------- | --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| G0/L0 scale      | [scale browser test](../test/ui/clustered-forward-plus-scale.spec.ts) | Review [physical captures](./ENGINEERING.md#gpu-scene-scale-measurements), repeatability and budgets before baseline enrollment. |
| S0 pressure      | [shadow residency test](../test/ui/shadow-residency-sanctum.spec.ts)  | Fast camera/caster pressure and page overflow on enrolled physical hardware.                                                     |
| GI0              | [DDGI candidate protocol](../benchmarks/ddgi/README.md)               | Isolated committed-source capture and independent baseline/budget review.                                                        |
| General renderer | [immutable RHI protocol](../benchmarks/rhi/README.md)                 | Preserve existing baselines; new workloads need their own accepted generation.                                                   |

Software-GPU/browser correctness, local smoke and physical-GPU cross-commit performance are
distinct. Never relabel one as another or restore a retired renderer for same-commit A/B
comparisons. Functional changes still require contract tests, real shader/backend execution,
pixel/lifecycle coverage and the [engineering checks](./ENGINEERING.md).

## Related current contracts

- [Material system](./MATERIAL_SYSTEM.md), [SRP](./SCRIPTABLE_RENDER_PIPELINE.md),
  [compute/storage](./COMPUTE_AND_STORAGE.md).
- [Temporal rendering](./TEMPORAL_RENDERING.md),
  [PBR/post-processing](./PBR_AND_POST_PROCESSING.md).
- [GTAO](./GROUND_TRUTH_AMBIENT_OCCLUSION.md), [SSR](./SCREEN_SPACE_REFLECTIONS.md),
  [SSGI](./SCREEN_SPACE_GLOBAL_ILLUMINATION.md).
- [Weather](./PHYSICAL_ATMOSPHERE_AND_WEATHER.md), [DDGI](./DYNAMIC_GLOBAL_ILLUMINATION.md).

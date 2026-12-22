# Unreleased

### Rendering

- Add the optional WebGPU [MuTracer addon](./documentation/MUTRACER.md) for glTF, PBR textures,
  skinning, morph targets and physical glass. The [interactive example](./examples/mutracer.html)
  returns to Hilo during camera motion, then refines the new view. Support caustics, HDR
  environments, denoising, surface channels and export. Expose native controls and independent
  offline sessions through `@hilo/addon-mutracer/advanced`.
- Add portable Forward planar water with an oblique reflection view, depth-aware refraction, foam,
  caustics and underwater shading. Forward features can record auxiliary views before culling and
  composite on opaque depth before transparent drawing.
- Add heightfield tile LOD, layered terrain painting, seeded vegetation batches and wind-aware
  depth, motion, camera culling and shadow bounds. Basic materials support banded lighting, rim
  highlights and MatCap shading.
- Add a cinematic lens with depth-aware defocus, shutter blur, linear RGB cube grading, outlines,
  haze and spatial overrides. Explore five [Windmere](./documentation/OUTDOOR_RENDERING.md) views on
  WebGL2 or WebGPU, including a meadow with wind-driven grass and volumetric clouds.
- Keep sampled textures resident across rendering passes so depth and motion draws no longer trigger
  repeated uploads of forward textures.

# 2.0.0-alpha.10 (2026-12-12)

### Rendering

- Bake static diffuse lightmaps and visibility-aware probe fields with incremental cell
  dependencies. Author and inspect them in Studio, stream coarse-to-fine lighting in exported
  Players, and select a rolling WebGPU DDGI window with bounded updates for moving lights and
  geometry.

- Load and render 3D Gaussian captures with the optional WebGPU `@hilo/addon-gaussian-splatting`
  package. Visible clouds share a GPU radix sort and one indexed draw. Stable single-cloud views
  reuse submitted projections unless `cacheView` is disabled. Inspect PLY, SPLAT and legacy SPZ
  files in the Pelagia gallery with half-float scene color.
- Refresh cached mesh draws when cameras switch depth conventions on matching attachment formats.
  This preserves opaque occlusion when composing Gaussian clouds with meshes.

- Reuse empty addon-participant discovery during Clustered recording for fully visited GPU Scene
  views, preserving live view and hook behavior for mixed content.

- Preserve GPU-authored storage bytes between disjoint CPU patches and retain those patches across a
  discarded submission. Wireframe draws use derived line indices for shared geometry.
- Include complete stencil and blend state in built-in material definitions. Share raster shaders
  across matching source variants and store the alpha cutoff in the GPU PBR material record.
- Prepare renderer-list draws after graph culling. Clustered Forward+ shares geometry buffers across
  material buckets, tracks visibility layers and matrix contents, and initializes only allocated
  local-light indices. Storage shader warmup accepts representative scene pipelines.

### CI

- Run WebGPU canvas composition and temporal history retirement in the required macOS surface
  rendering lane, retaining shared CPU/WebGL2 coverage and all pixel, recovery and discard checks.

### Features

- Stream authored world-cell detail by projected error through `@hilo/addon-assets`. Keep coarse
  proxies visible during loads, bound simultaneous work and declared payload bytes, and recover from
  stale or failed requests on portable mesh rendering paths.

- Update spatial audio listener position and orientation using the vector setters on browsers that
  expose that Web Audio interface.
- Export content-addressed Studio scenes with bounded neighbor prefetch. Support fixed-step
  character movement, scene travel, remappable gameplay actions and opt-in local pose checkpoints.
  Lantern Passage is an editable two-scene game available from the Studio project browser.
- Author point and spot lights with local shadows and compare the same Player scene with Forward,
  TAA or TAA plus screen-space indirect lighting. Compare vertex and compute deformation on the
  courier pennant with opt-in WebGPU rendering.

- Reuse submitted Render Graph schedules after exact structural validation and share compatible
  transient textures with disjoint pass lifetimes on both backends. Keep callbacks, imports and
  submission transactions frame-local; invalidate plans on descriptor/topology/device changes.
- Expose estimated transient logical/peak/physical bytes and schedule hits in renderer timelines;
  expose meshlet ray-snapshot copy/retention costs and virtual-shadow visibility-list bytes in
  Clustered diagnostics. Add independent default/post-process/custom SRP capture and cross-commit
  comparison commands; local diagnostic captures do not enroll performance baselines.

- Add Studio **Publish website** and a self-contained static Player ZIP with per-scene camera and
  animation settings, relative resource URLs, the bundled project, local runtime/WASM resources and
  license notices. Player and Studio Play share scene loading, rendering and isolated scripts.
- Add scene version 3 physics, particle and audio components with inspector authoring, validated
  persistence, prefab/asset references and migration from scene versions 1/2. Integrate Rapier 3D
  primitive colliders, seeded portable CPU particles and imported PCM WAV sources on the shared
  fixed-step playback clock, including pause, step, stop and deterministic restart of particle
  state.
- Add bounded script commands for impulses, particle bursts and audio playback; enforce dynamic-body
  transform ownership and await script/component cleanup before Player scene replacement. Play also
  advances and restores each imported GLB instance's first animation clip.
- Share bounded response consumption between website export and collaboration: audit byte limits
  before native body completion, and cancel both stream branches on errors or cancellation.
- Publish paused playback only after the current script/component step commits, keeping elapsed
  time, physics and single-step diagnostics aligned while preserving explicit pause/resume intent.

These additions describe the current source. E9 local production export/deployment acceptance passed
on Chromium with WebGL2 and WebGPU; see the dated checks in `documentation/PLAYER.md`. The full
engine release and physical-device performance matrices remain separate, unrun gates.

### Examples

- Add STRATA, an original Blender-authored sandstone sculpture garden with streamed meshlet LODs,
  camera-distance page demand, coarse/adaptive comparison, real residency counters and responsive
  OrbitControls views. Preserve generated concepts, editable source and immutable page versions.

- Remove duplicate Canvas-animation, standalone UBO, minimal PBR-loader and backend-name pages, plus
  two unused helpers. Keep BoomBox coverage in the glTF loader and std140 teaching in the custom
  shader; the reviewed catalog now contains 96 scenes and 180 page/backend combinations.
- Separate page suspension from final teardown across shared, 2D, particle, physics and rendering
  examples. Stop scheduling before cleanup, retain resources for browser back/forward restoration,
  prevent late readbacks or loads from restarting disposed runtimes, and release private targets.
- Serialize post-process comparisons, isolate glTF Viewer replacement loads, honor the glTF loader
  URL override, and correct custom image-shader UV normalization. Reuse repeated materials and
  update Canvas uploads, path markers and diagnostic DOM only at their required cadence.
- Add Soft Matter, an original Blender-authored material exhibition with velvet sheen, thin amber
  petals and a fluted wax sculpture. Include close views, independent material comparisons, bounded
  quality profiles and dual-backend lifecycle acceptance.
- Add 雨后茶寮 / After the rain, a Blender MCP-authored anime garden with morning/evening light,
  dynamic GI, shadowed volumetric mist, fallen-petal decals and weighted transparent glass. Include
  public OrbitControls, feature comparisons and explicit WebGPU capability handling.

### Rendering

- Restrict shadow coverage textures to alpha-masked material variants; opaque textured GPU Scene
  casters retain a position-only shadow ABI. Request meshlet pose-choice history capacity only when
  temporal AA actually allocates it. Derive offline cone cutoffs from serialized Float32 triangle
  planes to preserve conservative culling for nearly planar clusters.

- Add opt-in `MeshletGeometry` buckets to Clustered Forward+: versioned rigid group LOD pages,
  bounded geometry residency and uploads, GPU cluster selection/culling, fixed material-bucket
  vertex pulling and complete-object fallback for missing pages or visibility overflow.
- Add offline meshoptimizer cooking and strict page validation, plus the optional asset addon's
  `GeometryPageManager` with coarse-page dependencies, shared leases, cancellation and independent
  CPU/network/decode budgets. CPU page readiness and renderer GPU residency remain distinct.
- Compose meshlet buckets with DDGI and directional virtual shadows. Ray transport follows the
  finest resident complete group pages under the global DDGI triangle budget; virtual-shadow pages
  share a shadow-texel LOD and bounded per-page cluster output. Missing groups and output overflow
  retain complete ordinary geometry, while missing virtual atlas pages retain stable CSM.
- Correct virtual-shadow selected-object strides to use configured object capacity and keep indirect
  `firstInstance` zero when explicit visible offsets already address per-page output. Preserve page,
  probe and shadow history commits, discard retries and device recovery in the combined path.
- Correct virtual-shadow physical atlas row placement and sampling with top-left page coordinates,
  an explicit atlas-to-attachment conversion and one `hiloRenderTargetUV()` boundary. Preserve
  authored directional bias by converting from selected stable-CSM depth units to virtual projection
  depth units with both depth rows in the same view basis, including scaled/sheared cameras. Add
  asymmetric WebGL2/WebGPU atlas and actual receiver-shadow regressions.
- Distinguish constructor-owned shader replacement fragments from complete sources in the modernity
  guard. Continue checking readonly storage, shader dialects, explicit version edits and statically
  assembled results so meshlet shader composition passes without a path exemption.

- Schedule dirty shadow slices by last successful complete update, preserving fairness across page
  deferral and failed submissions, with bounded overdue progress above saturated soft budgets.
  Invalidate cached shadows for geometry layout, UV decode and active morph-target changes, and
  virtual pages for camera depth-range or depth-mode changes.
- Cull CPU shadow casters per slice with conservative skin/morph/decode bounds and compact atlas
  rectangles at their requested resolutions. Keep stable shader indices and submission-aware cache
  invalidation when placements change.

- Harden SRP initialization ownership, feature/addon callback completion and temporal publication
  across failure paths. Snapshot optional Forward hooks and aggregate observer failures without
  skipping remaining owners; public pipeline/feature timeline hooks explicitly return
  `void | Promise<void>` and retain asynchronous error reporting.
- Move scriptable execute facade creation into preparation, aggregate texture-view usages by
  physical parent, and preserve persistent/history ownership across failed cleanup. Complete only
  resources touched by the active frame instead of scanning dormant histories and targets.
- Prepare compute uniform buffers and their uploads only for live graph passes, before command
  recording; culled passes no longer allocate or upload those buffers.
- Remove scriptable bind-group recipe allocations on cache hits and invalidate dependency-indexed
  groups when storage buffers are destroyed, preserving submission-aware native retirement.
- Replace Render Graph string hazard keys with dense subresource indices and reusable typed-array
  state; cache texture access and depth/stencil validation within each compilation.
- Index only idle transient resources for allocation, avoiding quadratic scans through resources
  still owned by pending submissions while retaining exact matching and bounded LRU retention.
- Canonicalize imported resource identities across pipeline invocations, preserving producer
  dependencies for shared storage buffers, histories and shadow atlases. Reject contradictory import
  contracts and stale or asynchronous pass callbacks; prepare profiling resources before beginning
  the RHI frame and release obsolete executor references.
- Validate upload participants before queue submission, then finish all submitted publication and
  resource tracking before reporting observer/commit failures across pipeline, standalone render and
  readback entry points. Avoid duplicate source validation in successful batch commits.
- Retain bounded per-role mesh Shader variants across multi-pass rendering. Depth, material
  attributes, color, SSS and motion passes now reuse their compiled resources across frames while
  topology changes and mesh teardown release the corresponding ownership.
- Add MAT1 cloth sheen and thin diffuse transmission to shared Forward/Clustered PBR, including
  per-slot textures, energy layering, back lighting and glTF sheen/diffuse-transmission mappings.
  The diffuse-transmission extension is currently a Khronos Release Candidate; volumetric diffuse
  transport remains unsupported and is rejected explicitly.
- Add immutable world-unit `SubsurfaceScatteringProfile` and opt-in portable `SubsurfaceScattering`:
  bounded diffuse-only profile filtering, depth/normal/profile isolation, sharp specular/emission,
  and explicit Forward, post-process and Clustered pipeline integration.
- Append MAT1 values to the 528-byte MaterialBlock and four new texture slots to the 2240-byte
  MaterialTextureBlock. Reserve SubsurfaceScatteringBlock at shared binding 13 / WebGPU global
  binding 5; automatically assigned custom uniform bindings now begin at 14.
- Use a symmetric temporal depth footprint to reduce phase-dependent flicker at thin opaque edges.
- Stabilize post-TAA transparency with an unjittered raster view and matching opaque depth,
  retaining shared culling and GPU indirect visibility while avoiding stale transparent history.
- Correct combined depth/stencil sampled views on WebGPU and GPU particle readonly-counter and
  reversed-depth handling; retain live multi-camera TAA state across history eviction/revival.
- Restore TAA accumulation on static decal receivers; invalidate changed projector/atlas content and
  receiver poses against successful submissions so updates and failed-frame retries still clear old
  footprints.

- Extend dynamic diffuse GI with bounded, GPU-sampled asset textures, independent UV sets and
  transforms, vertex colors, alpha-mask ray visibility, projected decal color/normal transport, and
  canonical skin/morph pose snapshots. Bound transport storage with explicit mesh/triangle/texel
  limits and preserve submitted revisions across failed frames and device recovery.
- Add `Mesh.contributeToGlobalIllumination` for explicit ray-scene opt-out without weakening strict
  validation of other assets or disabling supported PBR reception of indirect illumination.
- Make froxel lighting consume the shared directional, spot and point shadow atlas. Include
  offscreen casters in shared directional depth fitting and reject stale volume history when lights,
  media or atlas contents change.
- Add portable `DecalProjector` and `PBRMaterial.decals`: bounded atlas-backed world projection,
  stable overlap order, material receiver masks, angle/distance filtering and consistent PBR,
  normal/roughness attributes and conservative temporal rejection.
- Add opt-in `weightedBlendedTransparency` to Forward and Clustered pipelines, explicit material
  transparency classification and portable HDR accumulation/revealage. Keep transmission on its
  sorted, opaque-color refraction contract and include transparent-only depth regions in clustered
  light allocation.
- Reserve `DecalBlock` at shared uniform binding 11 (WebGPU material-group binding 65) and the
  16-byte `WeightedTransparencyBlock` at binding 12 (WebGPU global-group binding 4). Automatically
  assigned custom uniform bindings move beyond these reservations and MAT1's binding 13 above;
  explicit custom bindings 11/12/13 must move.
- Bound weighted HDR accumulation with three additive FP16 numeric segments, explicit primitive and
  pixel budgets, and a pooled pass uniform instead of shader variants. Accumulate optical depth so
  faint layers retain coverage. Validate three MRTs/24 bytes per sample and preserve sampler
  retirement across failed prepare through the submission resource tracker.

- Fix SSR spatial confidence reconstruction so isolated stochastic hits cannot expand into block
  artifacts during camera motion. Include valid receiver misses in the coverage kernel and preserve
  confidence-premultiplied radiance, avoiding added energy when replacing the same fallback.

- Normalize changed compressed GI textures through a bounded RGBA32F raster pass before atlas
  population. Preserve exact rows, hardware-sRGB decoding and released-image recovery on native and
  software WebGPU, with no normalization work on stable frames.

# 2.0.0-alpha.9 (2026-10-09)

### Features

- Add the standalone Hilo Studio scene editor with a Blender-inspired workspace, shared-engine
  WebGL2/WebGPU viewport, picking, transform gizmos, multi-selection, material and GLB/image asset
  authoring, prefab overrides, isolated script previews and animation timelines. Include durable
  multi-scene projects, undo/redo and recovery, versioned JSON/offline schemas and portable AI
  workspace ZIPs, a self-hosted capability-based collaboration service, and GitHub Pages deployment
  with production checks for root and project-subpath URLs.

- Add optional `@hilo/addon-audio`: bounded real/virtual voices, spatial attenuation/cones/Doppler,
  budgeted occlusion, concurrency and weighted cues, hierarchical mixing/snapshots/ducking/reverb,
  pinned decode caching, media streaming and Stage-owned lifecycle. Include real Chromium PCM,
  transport/cache tests and installed-tarball streaming validation.

- Add optional `@hilo/addon-assets`: KTX2 ETC1S/UASTC module-worker transcoding, versioned texture
  leases, cancellation/priority, coarse-first mip residency, independent budgets, hidden-resource
  eviction and budgeted recovery replay. This is the initial A0 texture slice; geometry pages and
  sparse HTTP loading remain separate work.
- Make renderer idle waits snapshot already submitted work so continuous rendering cannot starve
  asset retirement; preserve complete fence settlement on failure.
- Add `Renderer.uploadTextures()` for graph-validated, submission-fenced texture warming without
  draws.
- Add a texture residency lab and actual compressed texture/package coverage on both backends.
- Add portable local specular reflection probes with box parallax correction, bounded per-pixel
  blending and roughness filtering, shared by PBR/clearcoat and SSR fallback composition. Add
  budgeted HDR dynamic captures with atomic publication, failure rollback and device recovery; the
  Adjacent gallery demonstrates connected rooms, moving receivers and lighting updates.
- Add `RenderPipelineContext.recordView()` for isolated auxiliary cameras in the same graph and
  submission, and runtime-owned `RenderPipelineCreateContext.createRenderTarget()` recipes that
  rebuild after explicit renderer resource release. Parent leases are suspended during callbacks;
  nested/async callbacks and caught callback failures cannot produce partial frame submissions.

- Add Live2DModel.load with SDK-independent motion, expression, parameter and effect controls; Stage
  automatically advances and destroys owned sessions/assets. Add abortable complete loading, shared
  bounded runtime initialization and explicit asset versioning. Runtime assets are included in the
  addon and loaded locally on demand; applications need no SDK setup or runtimeUrl configuration.
- Add portable render-node raster contributions automatically discovered by Forward, and
  hierarchical transparent sorting groups with matching Camera2D pointer selection.
- Add an official Hatsune Miku Live2D example with pointer tracking, motion controls and head
  close-ups, preserved source/license records and an offline example runtime built from separately
  licensed SDK inputs.

- Add the optional `@hilo/addon-live2d` ESM package: application-owned Cubism source adaptation,
  model3 assets, portable deforming meshes, basic blending, soft/inverted masks and explicit
  lifetime. Core/Framework retain their separate licenses; character resources remain external and
  advanced Cubism 5.3 composition is rejected.
- Add `RenderPipelineContext.createOrderedRendererList()` for explicit ordered mesh membership,
  including hidden mask sources and mixed material queues, through shared draw preparation and RHI.

- Expose immutable render-pipeline invocation policies for camera type and per-frame call limits.
  Forward supports arbitrary cameras and multiple invocations; Clustered declares its existing
  single-perspective-camera limit. The shared host validates calls before recording and rejects
  partial-frame submission after a policy violation. Custom factories without a policy retain their
  previous behavior.
- Add opt-in WebGPU dynamic diffuse global illumination to Clustered Forward+: camera-independent
  rigid PBR BVH tracing, budgeted visibility-aware irradiance probes, dynamic lighting, bounded
  bounce feedback, relocation, transactional history and device recovery. Both indirect and direct
  clustered PBR sample the same field; hybrid SSGI replaces overlapping transport with a signed
  correction. Add validated options, contribution control and submitted resource/coverage
  diagnostics.
- Add the original Blender-authored Afternoon Atelier, with warm oak and linen furniture, an
  integrated up/down linen floor lamp, visible wall-color reflection across sofa and rug, dynamic
  lamp/door/wall controls, live night/day environment changes, public OrbitControls, stable captures
  and lifecycle-safe teardown.

### Documentation

- Extend the consumer game skill with exact-version audio, KTX2 residency and Live2D guidance. Check
  synchronized package versions and skill regressions in ordinary CI preflight.

- Separate current engineering/rendering contracts and the roadmap from archived implementation
  plans. Correct prerelease installation, exposure, temporal, material ABI and SRP guidance.
- Publish a concise llms.txt and source Markdown with build provenance; add source/anchor/command
  checks and synchronized public-API recipes verified against packed core/addon packages.

### Changes

- Reserve uniform-block binding 10 for optional local reflection data; custom block allocation now
  starts at 11. Existing material scalar/texture layouts and material sampler indices are unchanged.
  Applications using explicit custom binding 10 must select an unreserved binding.

- Keep Live2D build and package verification tooling inside the addon. Remove its obsolete public
  SDK builder CLI/tools export, optional build-tool peers and unused standalone provider output;
  examples reuse bundler-emitted runtime assets and copy only their license notices.

- Separate SRP invocation context, resource/history ownership and pass execution, and register
  built-in preparation adapters at pass construction instead of identifying pass classes in the
  central setup path. Split Clustered shader, layout and parameter modules from frame orchestration
  while preserving shader sources and the shared Render Graph/RHI path.
- Replace quadratic Render Graph ready-pass scans with stable minimum-index heap scheduling and
  reusable typed-array workspace, preserving existing dependency validation and pass order.

### Fixes

- Normalize ImageBitmap uploads explicitly on WebGL2, preserving row direction and low/zero-alpha
  RGB bytes through cropping, cube/array uploads and recovery without Canvas2D conversion.
- Dispatch nested non-Mesh destruction overrides and complete sibling/renderer cleanup after errors.

- Detect native WebGL2 context loss before delayed browser notification, preserve lost queue state
  through abort cleanup, and keep restoration enabled by preventing the eventual loss event.

- Release final-owner vertex/index and uniform-buffer recipes when meshes are destroyed, while
  preserving shared geometry aliases, custom UBOs and submission-aware native retirement.

- Bound completed Render Graph transient-resource retention by idle count, estimated bytes and age
  while preserving in-flight submission ownership and exact-descriptor reuse.
- Recycle abandoned graph builders after recording/setup failures and reject stale references
  without retaining every failed frame's parameters and resource providers.
- Separate content liveness from ordering hazards so unused readers and fully overwritten writes are
  culled. Preserve load/read-write/partial-clear dependencies and support complete then partial
  clears of a new transient buffer in one pass.
- Commit history validity from the final surviving store/discard operations. A discarded current
  slot becomes invalid without replacing the last stored history.
- Report timeline observer failures after committed GPU work without rolling back runtime/history
  state; observe asynchronous diagnostic and runtime callbacks independently from GPU timestamps.
- Honor `material-front-to-back` using cached view-space depth within opaque state groups, including
  explicit instance batches. Keep mixed opaque/transparent sorting transitive so opaque entries
  cannot obstruct transparent depth ordering.

- Stabilize static DDGI with fixed per-probe quadrature, geometry-stable relocation and exact
  submission-aware light revisions. Correct TAA/TAAU jitter-free history reprojection, neighborhood
  shading-change detection and depth-checked one-pixel silhouette motion coverage, preventing
  repeating edge shimmer while retaining camera-cut and moving-object rejection.

- Reject unsupported or rapidly moving SSR missed-hit history, fade confidence-premultiplied
  radiance together with confidence, and honor zero history weight on every resolve path. This
  removes red reflection trails on empty floors during fast camera orbit.

- Keep built-in scene vertex positions invariant across depth, motion, material-attributes and color
  variants, eliminating jitter-dependent attribute holes and flickering SSR black speckles. Remove
  the red and blue point fill lights that produced circular floor highlights in Afterimage.

- Apply runtime normal-map scale in shared raster shading, restoring smooth Car Concept paint on
  WebGL2 and WebGPU.
- Traverse SSR Hi-Z cells conservatively and refine thin-surface crossings before rejecting hits.
  Keep integer history counts separate from confidence during packing and bilinear reprojection.
- Refine the Afterimage studio camera, paint, lighting, and polished floor reflection; fit portrait
  viewports and cap physical rendering dimensions to the declared GPU budget.

# 2.0.0-alpha.8 (2026-09-08)

### Breaking changes

- Replace direct-to-node `AnimationStates` playback with immutable `AnimationTrack`/`AnimationClip`
  assets and a character-local layered pose mixer. Add interruptible crossfades, synchronized 1D
  locomotion blends, masked override/additive layers, playback-rate controls, semantic markers and
  one-shot completion. Remove the old state-handler API, mutable clip ranges and `isMultiAnim`; glTF
  animations remain independent clips. Migrate loader, clone, UV and animation examples. See
  `documentation/ANIMATION_SYSTEM.md` for behavior-composer integration and explicit boundaries.

- Move skin history validity from the removed `SkinningBlock.u_skinHistoryParams.x` to
  `ModelBlock.u_modelHistoryParams.y`. The two 128-joint palettes now occupy exactly 16,384 bytes,
  fitting the WebGL2 minimum uniform-block capacity. Custom shaders and block producers must use the
  new location; model and skin validity remain independent.

- Integrate typed particle parameters into emission and spawn initialization across CPU, stateless,
  and stateful WebGPU command generation; runtime value changes no longer require recompilation.
  Apply `ParticleBudgetManager` decisions directly to live capacity, spawn rate, sorting, soft
  particles, collision, and ribbon work. Connect the bounded stateless WebGPU generator to Render
  Graph compute, indirect storage raster, and device-loss regeneration, with explicit CPU fallback
  for unsupported definitions and manual emission. Explicit stateful GPU emitters now reject
  `replace-oldest`; unsupported module/backend pairs fail compilation instead of doing nothing.
- Replace the mutable `Material` monolith with immutable `MaterialDefinition` plus
  `MaterialInstance`. Remove legacy topology mutation, WebGL-style blend/side fields, material-owned
  render order and shadow participation, material display transforms, shared UV matrices, shadow
  proxy materials, `onBeforeCompile`, and `shaderCacheId`. Move object ordering and shadow flags to
  `Mesh`; require construction-time topology, explicit coverage/compositing, typed
  `MaterialAttributeSemantic`/`MaterialUniformSemantic`/`MaterialTextureSemantic` bindings, and
  explicit pass pipeline state. This is a direct migration with no compatibility adapter.
- Split per-texture-slot std140 metadata out of `MaterialBlock` into the fixed
  `MaterialTextureBlock`. The material scalar block is now 448 bytes and includes
  `u_temporalReactiveFactor`; the texture-slot block is 1,920 bytes, WebGPU material textures begin
  at binding 2, and custom uniform block registrations begin after ten built-in WebGL2 binding
  points.
- Advance the shared GPU PBR material record to `builtin-pbr-storage-v3`. The byte length is
  unchanged, but the third surface vector's formerly reserved W component now stores authored
  temporal reactivity for the fused GPU Scene depth/motion pass.
- Expand the fixed Camera/Model/Skinning/Morph/Instance std140 ABI with current/previous transforms,
  stable and jittered camera projections, render origins, and per-domain history/depth flags. Custom
  shaders that redeclare built-in blocks must use the updated field order and capacities. Add
  `u_modelLayerParams` to `ModelBlock` so direct and GPU Scene clustered shading share the uint32
  receiver light-layer contract.
- Make forward feature color encoding explicit. `replaceColor()` now requires `linear` or `srgb`,
  and the default Forward pipeline always routes surface presentation through the Render Graph so
  the final output transfer is owned by the output stage rather than individual materials.
- Replace the Forward-specific color-encoding type with the shared `RenderColorEncoding`. Manual
  RenderTarget presentation now accepts an explicit `colorEncoding`; linear inputs receive the final
  sRGB transfer, while display-transformed `srgb` inputs are preserved without a second conversion.
- Make `ClusteredForwardPlusPipelineFactory.create()` asynchronous so renderer initialization can
  finish its declared material-variant warmup before the first frame.

### Changes

- Configure WebGPU canvas surfaces with `navigator.gpu.getPreferredCanvasFormat()` while retaining
  the portable `rgba8unorm` WebGL 2 surface. Render-pipeline outputs now expose backend-selected
  canvas formats through `RenderPipelineColorFormat`. This avoids browser presentation copies on
  devices whose native canvas format is `bgra8unorm`.
- Add `Renderer`/`Stage` `shadowUpdateMode: 'paged' | 'full'`. Paged updates now defer complete
  caster-only shadow slices instead of publishing mixed page revisions; `full` disables page-budget
  deferral for fully dynamic scenes. This prevents continuously moving or deforming casters from
  combining old and new poses in one visible shadow slice.
- Add tag-driven npm releases: the release command creates and pushes an annotated tag matching all
  three package versions, then GitHub Actions validates the tagged commit and publishes `hilo3d`,
  `@hilo/addon-particle`, and `@hilo/addon-physics` under one dist-tag through npm Trusted
  Publishing. Addon peer dependencies use the exact synchronized core version, and safe workflow
  retries skip package versions that are already present in npm.
- Allow local Playwright release validation to select an unoccupied loopback port with
  `HILO3D_PLAYWRIGHT_PORT`; CI retains the deterministic default port.
- Make `site:build` own the complete public API declaration/check prerequisite for the core and both
  addon packages. The Pages and CI preflight workflows now invoke self-contained `site:build` and
  `lint` commands, while the Node-side repository preflight prevents clean-checkout jobs from
  calling built-only commands without addon declarations.
- Replace the unenrolled Linux-only RHI performance-rig contract with an auditable Apple M3 Max
  macOS/Metal profile. Require AC power, High Power Mode, a warning-free thermal state, exact
  Node/Playwright/Chromium identity, physical Metal, GPU timers, precise memory, and allocation
  profiling before collection or immutable baseline freezing. Size the release benchmark for a small
  engine with three rounds, 500 timing/GPU frames, bounded one-frame allocation profiles, and a
  single-draw absolute-allocation sentinel while retaining stress allocation data diagnostically.
  Add per-phase progress and abortable browser/heap-profiler waits so a lost response fails
  explicitly instead of hanging a formal run. Keep the large-instancing workload's 640,000-byte
  dynamic budget scoped to instance transforms instead of incorrectly requiring the dynamic-texture
  fixture, and distinguish a persistent shadow caster from steady shadow redraws after the atlas
  cache is warm. Keep the sole churn shadow caster identity stable while cycling all ordinary mesh
  slots, and explicitly budget the two shadow-view redraws caused by scene-child churn. Give the
  depthless MRT/MSAA source workload the same explicit no-depth-write state as its fullscreen
  continuation passes. Count first-complex-frame dynamic shadow invalidation and its final
  linear-to-sRGB surface transfer in the declared steady draw budget. Keep targeted churn smoke
  bounded to one complete ordinary-mesh replacement cycle unless its 10,000-frame tail is explicitly
  requested; formal enrolled-rig capture still completes the full workload.
- Add the versioned, dependency-aware public Stage System ABI with typed services, transactional
  asynchronous setup, synchronous frame hooks, dynamic leaf installation, and reverse-order
  teardown. Add the separately packaged `@hilo/addon-physics` portable 2D/3D runtime with bounded
  fixed stepping, interpolated Hilo node bindings, bodies, colliders, joints, events, filtered ray
  and shape queries, bounded overlaps, point projection, kinematic character controllers, snapshots,
  debug geometry, diagnostics, and independently importable Rapier 2D/3D adapters. Replace the
  Cannon example and dependency with a Rapier 3D System example.
- Move the authored particle runtime out of the `hilo3d` entry into the independently tree-shakable
  `@hilo/addon-particle` ESM package. Add a Stage-owned particle runtime and frame budget service,
  route addon rendering through a generic core render-node capability, migrate maintained particle
  examples and package types, and add Rapier material, joint, and 2D sensor showcases.

- Rebuild portable GTAO around view-relative dual horizons, projected-normal analytic visible-arc
  integration, depth-derived or hybrid normals, a separately controlled contact lobe, integrated
  bent normals, distance/edge fading, and explicit low/medium/high/ultra budgets. Add logarithmic-
  depth reconstruction, per-camera pass/UBO isolation, closest-depth motion selection, depth/normal
  confidence, variance clipping, vector-space bent-normal filtering, unblurred rejection depth, and
  joint bilateral upsampling. Feed color-aware multi-bounce visibility and bent-cone specular
  visibility into ordinary and Clustered PBR, retune The Silent Dragon, and add a deterministic GTAO
  Acceptance Lab with corner, thin-card, slab, stair, normal-map, dielectric/metal, moving-occluder,
  screen-edge, log-depth, on/off, temporal, and WebGL2/WebGPU parity gates.
- Upgrade WebGPU high-end SSR with response-aware 8×8 tile masks, coherent prefix compaction,
  indirect stochastic visible-GGX tracing, roughness-adaptive ray budgets, refined depth crossings,
  hit-normal facing validation, and explicit uncertain/backface outcomes. Evaluate receiver- and
  hit-motion-domain history candidates against real previous material/depth state, authored reactive
  masks, YCoCg neighborhood variance and roughness-adaptive sample counts; replace four fixed
  filters with one adaptive bilateral hole-fill and a full-resolution edge-aware resolve. Align
  clearcoat/anisotropy trace lobes with forward IBL, keep fallback removal independent from SSR
  intensity, replace absolute half-float hit UVs with motion/depth state, compress material
  attributes to `rgba8unorm`, prefer `rg11b10ufloat` reflection MRTs when supported, and expose
  mutually exclusive uncertain/backface and history diagnostics alongside active/hit/miss counters.
  Cap compacted active-tile indirect work to a two-dimensional 65,535-wide dispatch, retain
  reflection-response/material identity in temporal history and spatial filtering, and make ordinary
  Forward reflection MRTs reuse the main PBR GTAO visibility and iridescence parameters.
- Add the first S0 production shadow-cache slice. Stable atlas tiles now use exact light/caster
  snapshots, scissored portable depth clears, per-slice invalidation, submission commit/rollback,
  recovery invalidation, and `RendererDiagnostics.caches.shadowAtlas`; static slices issue no shadow
  pass, while local-light changes redraw only their affected faces.
- Extend S0 shadows with clustered GPU Scene caster culling and fixed-bucket indirect depth draws;
  receiver-driven local/cascade resolution; deterministic slice budgets and 1/2/4/8-frame CSM
  cadence; and submission-aware 128-pixel page residency with coalesced page-scissored updates that
  avoid replaying the caster queue once per adjacent page. Expose page
  request/update/defer/residency and budget-overflow counts in frame diagnostics.
- Add opt-in WebGPU Clustered virtual directional shadows through
  `ClusteredForwardPlusPipelineOptions.virtualShadows`: previous-Hi-Z receiver classification,
  atomic GPU request deduplication and deterministic ordering, arbitrary logical-to-physical page
  remapping with LRU eviction, deferred dirty-page retry, per-page GPU caster compact/indirect depth
  draws, and camera-centered directional clipmaps. Double-buffer page tables, residency, and clipmap
  epochs commit only after successful submission; failed frames roll back and device recovery
  reinitializes mappings without CPU request readback. Expose on-demand virtual-shadow diagnostics
  and retain shared CSM fallback for missing pages and non-GPU caster scenes.
- Complete the WebGPU high-end Clustered Forward+ P0 closure. Globally sorted compatible transparent
  PBR and direct GPU Scene skin, morph, and layered glTF PBR now consume the native storage light
  list, while mixed Transmission/custom/particle transparent queues fail closed to the shared
  Forward path. Add transparent/transmission and isolated GPU-particle reactive, depth-agreement,
  history-resurrection composition; analytic Spot cookie/IES records and uint32 light-layer
  filtering; a public material-variant manifest with asynchronous warmup, transactional runtime
  admission, fixed budgets, and diagnostics; and real WebGPU pixel/UI coverage for rollback, device
  loss, recovery, layered/deformed lighting, particles, and mixed-queue fallback. Fix the stateless
  particle WGSL hash expression for strict browser parser precedence.

- Resolve the `hilo3d-game` starter dependency from the npm `next` dist-tag, validate its supported
  2.0 release shape, and pin the resolved concrete version for reproducible installs.
- Update the standalone `hilo3d-game` skill for immutable material topology, Mesh-owned ordering and
  shadow participation, and the completed portable/WebGPU particle authoring workflow.
- Normalize managed particle textures through the shared top-left UV boundary for CPU and WebGPU
  sprite, mesh, motion-vector, ribbon, and trail shaders. Fix WebGPU 2D Sprite orientation when
  `Texture.flipY` is false, and extend the asymmetric row-direction fixture across WebGL 2/WebGPU
  render targets, ordinary materials, 2D Sprites, particles, and cube textures.

- Add the versioned public `ParticleSystemDefinition`/`ParticleSystem` API through P0-P3. Compile
  immutable fixed modules into liveness-based SoA layouts with deterministic counter RNG and shared
  curve/gradient LUTs; provide portable CPU fixed-step simulation with one interleaved instanced
  sprite draw on WebGL 2/WebGPU; and add renderer-owned stateful WebGPU simulation, alive/dead
  compaction, spawn commands, indirect arguments, Bitonic/distance-bucket sorting, recovery-aware
  commit/rollback, and constrained storage-aware sprite raster through the default Forward Render
  Graph. Keep the existing specialized compute-particle showcase unchanged until the remaining
  particle phases are complete. Add stateless eligibility metadata and asset-level diagnostics,
  absolute-time CPU reconstruction, a no-state Naga-validated WebGPU renderer-data generator,
  deterministic live budget/quality application, and reusable short-effect system pooling.
- Extend the particle runtime through P4 with analytic collision and triggers, WebGPU scene-depth
  collision, sampled-depth soft sprites with fragment depth comparison, compact bounded CPU events,
  typed `ParticleEventChannel`, asynchronous aggregate reads, and GPU-resident event
  capture/sub-emitter routing without count or state readback. Allow constrained storage graphics
  shaders to specialize ordinary GLSL numeric depth samplers into WGSL depth textures.
- Complete particle P5 with portable mesh instancing and per-mesh buckets, ribbon/trail topology and
  dense segment streams, WebGPU mesh scatter plus per-asset indirect draws, per-view GPU ribbon
  topology sorting/segment compaction/indirect raster, ambient plus bounded directional Lambert
  lighting, soft ribbons, explicit Bloom/TAA composition semantics, and opt-in motion vectors for
  supported portable opaque/masked mesh output. Add fail-closed advanced quality gates instead of
  silently degrading unsupported tiers. Allow the built-in opaque GPU particle boundary to request
  opaque/transparent Forward splitting only on frames that actually draw eligible particles.
- Add the first particle P6 authoring slice with normalized versioned JSON serialization, strict
  parsing and compiler validation, sequential application-owned upgrades, document-local shared
  parameter identities, and stable application-resolved Texture/Geometry references. Reject future
  versions, missing or skipped upgrades, unknown schema fields/tags, and unresolved or wrong-kind
  resources before runtime construction.
- Add versioned reusable in-memory particle simulation checkpoints. Capture and restore CPU SoA,
  fixed-step scheduler, pending manual emission, bounded events, playback/budget/culling state, and
  stateless GPU absolute time without production-loop readback. Bind checkpoints to definition,
  compiled plan, seed, parameter identity/revision, and event capacity; reject stateful GPU capture
  until an explicit asynchronous device-state transfer contract exists.
- Add bounded deterministic particle baking APIs. Export stable-ID/generation-sorted frame-major
  mesh instance caches with motion/orientation inputs and bounds, and pack application-rendered,
  tightly packed render-target readbacks into native-format flipbook atlases. Restore the caller's
  simulation checkpoint after success or failure, bound frame/particle/atlas work, and reject
  stateful GPU baking rather than introducing synchronous device-state readback.
- Complete particle P6 external authoring with a published fixed-module graph JSON Schema,
  deterministic definition-to-graph conversion, strict ownership/compiler validation,
  node-addressable diagnostics, normalized inspector IR, and a versioned preview controller for
  compile/play/pause/restart/seek/step/inspect/dispose without GPU particle readback.
- Allow a Forward feature runtime to request sampled single-sample scene depth per frame before
  attachment allocation, so scene-dependent effects do not force unrelated RenderTarget frames
  through an intermediate depth path.
- Add an integrated WebGPU physical atmosphere and weather chain to Clustered Forward+: cached
  Rayleigh/Mie/ozone transmittance and multiple-scattering LUTs, a per-frame sky-view LUT, aerial
  perspective, physical sun disc, procedural weather map, quality-tier Perlin/Worley volumetric
  cloud ray marching, blue-noise sampling, representative-depth temporal reprojection, cloud shadows
  for registered PBR directional light and froxel scattering, and storm lightning/sun-shaft
  lighting. Add GPU histogram percentile exposure with asymmetric eye adaptation, on-demand
  diagnostics, and submission-aware `rgba16float` exposure history; add configurable filmic Color
  Uber and Clustered display transforms. Add the interactive Stormfront Observatory WebGPU example
  with solar time, cloud, wind, storm, quality, debug, and camera controls.
- Add production dynamic resolution and authored reactive masks to `TemporalAA` and the integrated
  Clustered Forward+ temporal path. Dynamic resolution is explicitly gated by WebGPU
  `timestamp-query`, consumes asynchronous Render Graph GPU pass durations without stalling the
  frame, and applies EWMA smoothing, hysteresis, quantized steps, warmup, settling, min/max bounds,
  duplicate-sample rejection, and fail-closed handling for unavailable, failed, or saturated
  timings. Resolution changes synchronously resize scene color/depth/motion/reactive, Hi-Z,
  clusters, GTAO/SSGI/SSR, volumetric, atmosphere and cloud resources while invalidating
  size-dependent history; color/depth history, transparent/UI composition and presentation remain
  output resolution. Add `MaterialInstance.temporalReactiveFactor`, write it through a second
  `r8unorm` motion MRT in ordinary Forward and the fused GPU Scene prepass, conservatively dilate it
  3×3, and combine it with luminance reactivity during TAA/TAAU rejection. Expose single-runtime
  Forward diagnostics and Clustered scale/GPU-time diagnostics, with tests for controller stability,
  ABI validation, material revisions, shared GPU packing, fallback and resource requirements.
- Complete the native GPU Scene/Clustered Forward+ coverage slice for alpha-masked PBR, shared
  shadows, and area lights. Alpha coverage now uses base-color/opacity slot transforms, channels,
  encodings, factors, and cutoff consistently in indirect depth, motion, material-attribute, and
  color passes. Directional, spot, and point lights keep GPU Scene objects on the clustered path
  while sampling the renderer's exact shared shadow-atlas graph texture with standard/reversed-depth
  3×3 PCF, cascades, slope bias, shadow strength, and per-mesh `receiveShadows`. Area lights use the
  ordinary Forward LTC LUTs as global storage-light records with explicit-LOD WebGPU sampling rather
  than point-light approximation or whole-camera fallback. `RenderPipelineContext.recordShadows()`
  now returns frame-scoped atlas, light order, bias, cascade, and matrix data for custom pipelines;
  the atlas remains renderer-owned, recovery-aware, and submission-tracked.
- Add production screen-space diffuse global illumination to ordinary Forward on WebGPU/WebGL 2 and
  to the WebGPU Clustered Forward+ profile. The opt-in path reuses GTAO/GPU Scene material
  attributes and motion/log-depth when available, traces configurable stochastic view-space
  hemisphere rays against opaque depth, transports bounded linear HDR scene radiance, applies
  motion/depth/normal history rejection with YCoCg variance clipping, runs one to three
  depth/normal/luminance-aware a-trous filters, performs bilateral full-resolution upsampling, and
  composites before transparent, Bloom, and display. Keep per-camera history submission-aware across
  cuts, resize, discarded frames and recovery; use explicit-LOD sampling so translated WGSL remains
  valid in non-uniform ray/filter control flow; and keep the disabled path resource- and pass-free.
  Add the dual-backend Prismatic Vespers procedural chapel with cyan, vermilion, violet, and warm
  emissive architecture, same-view on/off controls, responsive editorial UI, and WebGL 2/WebGPU
  render-health and GPU-validation coverage.
- Add production WebGPU high-end froxel volumetric lighting to
  `ClusteredForwardPlusPipelineFactory`. The opt-in path expands the bounded local-light allocator
  from surface depth ranges to the complete camera cluster volume, tiles logarithmic Z slices into a
  dimension-validated `rgba16float` atlas, injects directional/point/spot radiance plus exponential
  height and sphere/box local fog, cumulatively integrates each froxel column once, reconstructs
  depth-bounded radiance/transmittance in constant texture-fetch cost, and performs previous-view
  reprojection, depth/reactive temporal rejection, neighborhood clamping, and linear HDR
  transmittance/scattering composition before TAA/TAAU, transparent fallback, Bloom, and display.
  Add bounded screen-space light visibility, low/medium/high/ultra budgets, radiance/transmittance
  debug views, submission-aware diagnostics, camera-cut/resize/failure/device-recovery history, and
  fail-closed storage/format/texture-dimension requirements. Keep explicit shadow-atlas and
  transparent-volume participation as documented future ABIs rather than silently approximating
  either contract. Add Neon Reliquary around the repository-bundled Khronos Sponza with a cinematic
  40px surface grid, 0.375-scale froxel XY/20-slice volume, 0.72-scale TAAU, animated chromatic
  spotlights, seven local fog fields, camera/debug controls, and a physical-WebGPU
  stability/on-off/GPU-validation gate.
- Add production ground-truth ambient occlusion to ordinary Forward on WebGPU/WebGL 2 and to the
  WebGPU Clustered Forward+ profile. The opt-in path records shared depth/material-attribute/motion
  producers, configurable rotated horizon search, bent-normal visibility, submission-aware temporal
  rejection, two edge-aware filters, and bounded depth/normal upsampling before applying the result
  only to PBR ambient/IBL. Keep direct lights and emission unoccluded, reset or roll back per-camera
  history across cuts, resize, discarded frames and recovery, and keep the disabled path resource-
  and pass-free. Add The Silent Dragon museum study around the repository-bundled 1.2 MB Stanford
  Dragon, with same-page GTAO A/B switching, responsive art direction, and real WebGPU/WebGL 2
  non-black and on/off pixel coverage. Keep the deployed glTF beside its external binary payload,
  and make the site link gate validate nested glTF buffer, image, and extension URIs before publish.
- Add production WebGPU high-end screen-space reflections to `ClusteredForwardPlusPipelineFactory`.
  The opt-in path adds a strict built-in `material-attributes` `rgba8unorm` ABI, matching HDR GPU
  Scene MRT and ordinary Forward fallback coverage, RG32F min/max Hi-Z, hierarchical coarse-to-fine
  tracing, roughness radiance cones, edge/distance/roughness confidence, motion/log-depth temporal
  rejection and confidence-aware depth/normal à-trous filtering before HDR composition and TAA/TAAU.
  Keep the disabled path allocation- and pass-free, fail closed without Hi-Z or TemporalAA, and
  reset history across camera cuts/identity changes, resize, discarded frames and device recovery.
  Feed ordinary Forward opaque through a `depth-only` fallback prepass before current Hi-Z
  construction so layered PBR objects are present in both the radiance source and hierarchical depth
  trace. Add `rg32float` to the public compute storage-texture formats, add the repository-bundled
  Khronos Car Concept to the dedicated Afterimage SSR showcase, and cover real WebGPU on/off pixels
  plus GPU validation. The existing Temporal Observatory remains focused on TAA/TAAU.
- Add the `TemporalAA` Forward feature with native-resolution TAA and fixed-scale TAAU. Built-in
  opaque/masked materials now expose a strict single-sample `rgba16float` motion pass containing
  current-to-previous UV velocity, expected previous logarithmic view depth, and current logarithmic
  view depth. Camera, model, instance, skin, morph, visibility, and failed-frame history are
  submission-aware. TAA runs after opaque and before transparent/Bloom with `rgba16float` color
  history, `r32float` logarithmic-depth history, conservative depth rejection, YCoCg variance
  clipping, motion/luminance-reactive history weight, resolve-only sharpening,
  projection-cut/resize/device-loss invalidation, and deterministic jitter rollback. Clustered
  Forward+ can opt into the same resolve; GPU Scene fuses motion output into its existing depth
  prepass, double-buffers visibility, and composes ordinary Forward fallback opaque before TAA and
  fallback transparent afterward. Add the WebGPU Temporal Observatory example and real-pixel
  convergence/camera-cut/GPU-validation coverage. `TemporalAAOptions.renderScale` accepts 0.5–1;
  sub-native modes render opaque color, depth, motion, Clustered Forward+ Hi-Z, and cluster sizing
  at the fixed internal scale, then reconstruct Catmull-Rom current color into output-resolution
  color/depth history and a full-resolution depth attachment before transparent composition. Dynamic
  resolution, authored reactive masks, and transparent history remain deferred.

- Add canonical built-in material definitions, stable material IDs and revisions, explicit
  forward/depth-only/shadow-caster/picking roles, role-aware shader variants, per-slot texture/UV
  transform/encoding/channel data, and deterministic coverage/transmission/compositing ownership.
  Shadow rendering now requests the original material's shadow role, glTF constructs layered PBR
  topology and all texture transforms before instantiation, and display conversion remains solely in
  post-processing/output.
- Add the renderer-local shared GPU Material Database. Deduplicate material identities into stable
  family/layout handles, coalesce revision-driven dirty record uploads, commit texture slot state
  only after valid submission, retry discarded frames, and retain recovery through the
  renderer-owned CPU shadow. Migrate Clustered Forward+ from its private per-bucket PBR table so GPU
  Scene objects keep independent geometry-bucket and shared-material indices.
- Complete the Forward+/Clustered/Hi-Z/batching remediation audit. Preserve one global direct/batch
  draw order, pack per-slot PBR texture metadata, use a single compact visible table with aligned
  per-bucket storage offsets and zero indirect `firstInstance`, make overflow membership
  deterministic, keep directional lights global, route AreaLight and shadow-enabled lights through
  exact Forward fallback, restrict previous-frame Hi-Z to stable conservative LOD bounds, compose
  fallback in linear HDR before separable Bloom/display, elide Bloom resources and passes at zero
  strength, cache static batch normal matrices, and separate CPU record timing from GPU completion
  in the 110k-object scale fixture.
- Add a repository-bundled Khronos Sponza Clustered Forward+ lighting lab with 202 animated local
  lights, including 10 slow chromatic runners that curve through a wall-height central volume, GPU
  Scene diagnostics, HDR bloom, a multi-region OrbitControls camera tour, responsive controls, and
  an offline-friendly asset path with native WebGPU release coverage.
- Avoid repeated scene traversal, camera refresh, LightManager packing, and built-in semantic-block
  activation while preparing resource-only compute, GPU-driven, and fullscreen passes. Their shared
  buffer/texture/resource-use transaction remains submission-aware; scene passes activate semantics
  only when an actual renderer list or mesh draw needs them. Clustered Forward+ now also batches all
  fixed-bucket depth draws and all color draws into one native render pass each while retaining
  independent indirect arguments, pipelines, bindings, and graph-declared dependencies.
- Make previous-frame Hi-Z occlusion conservative for moving and stationary cameras. Disable it for
  the first frame after a view-projection or depth change, project bounds from the sphere's nearest
  depth and all eight corners of its view-space bounding cube, select a mip covering the full
  projected extent, and cover the full configured viewport with a specialized pyramid of up to
  thirteen levels. Only transform- and bounds-stable objects consume previous history. The current
  pyramid is still retained so culling resumes immediately on the next stable frame without temporal
  disocclusion holes, off-axis under-bounds, or large-geometry false positives. GPU Scene frustum
  culling now tests the exact view-space side-plane radius instead of underestimating large spheres
  near a screen edge, and honors each mesh's `frustumTest` opt-out.
- Keep GPU Scene depth-prepass and color-pass clip-space transforms byte-identical so reversed-depth
  testing remains stable while the camera moves instead of exposing stippled, checkerboard, or large
  missing regions from cross-program floating-point rounding.
- Keep default Forward lighting, clear colors, transparent blending, and intermediate effects in
  linear space, then apply one exact linear-to-sRGB transfer at the browser surface. Multi-camera
  load/blend stays in a renderer-owned linear composition target, while already transformed Color
  Uber output is presented without a second conversion. Single-camera MSAA resolves into the
  persistent single-sample composition target; multi-camera stacks use one single-sample
  color/depth/stencil composition contract so later cameras can load prior contents exactly.
- Keep ShaderMaterial scene output linear and make custom pipeline presentation encoding explicit.
  ShaderToy now relies on the shared Forward output transfer, while the compute particle field and
  crystal path tracer declare their display-referred output so their authored grading is not
  transferred twice.
- Advance the RHI benchmark manifest to schema 4 and model fixed surface-output draws separately
  from primary scene and post-process draws; immutable snapshots from earlier schemas remain
  historical evidence and are not rewritten.
- Route opaque-composited transmission surfaces through the after-opaque forward queue so their
  scene-color dependency is satisfied without conflating transmission with alpha blending. Apply
  texture-slot encoding consistently to 2D, cube, and environment samples, including explicit sRGB
  decoding for the LDR studio IBL. WebGPU shader lowering now retains the managed material sampler
  for single-UV shaders instead of bypassing texture transforms, decoding, and channel remapping,
  restoring WebGL2/WebGPU material parity.
- Add the `high-end` rendering profile, per-camera standard/reversed depth modes, finite/infinite
  reversed-Z projection, depth-convention-aware surfaces, render targets, shadows, storage graphics,
  and GPU picking. Add optional camera-relative GPU transforms while preserving CPU world identity,
  plus submission-transactional current/previous camera, mesh, instance, skinning, and morph state.
  `Node.invalidateTransformHistory()` resets discontinuous motion deterministically.
- Add the WebGPU-only `ClusteredForwardPlusPipelineFactory` high-end opaque-scene slice. Registered
  ordinary Mesh buckets now use stable dirty GPU Scene records, full-viewport previous-frame Hi-Z
  occlusion, projected-size LOD compaction, fixed indexed-indirect draws, depth-driven logarithmic
  3D clusters, a bounded count/prefix/write light allocator, storage GGX PBR, HDR Bloom, ACES
  display, and on-demand visibility/overflow diagnostics. Add real WebGPU renderer coverage for the
  compute/dispatch/indirect-draw path. Make Hi-Z conservative for both standard and reversed depth,
  use the committed previous view/projection/depth convention for temporal occlusion, preserve the
  depth prepass during color shading, and use inverse-transpose object normal matrices. Registered
  buckets now migrate at runtime between the GPU path and a shared Forward compatibility path for
  material/geometry replacement, alpha, transparency, skinning, morphing, unregistered meshes, and
  object-capacity overflow; the fallback preserves normal opaque/transparent sorting, shadows, and
  transmission scene-color input without double-drawing GPU-managed meshes. Device limit
  requirements cover every configured geometry/cluster buffer and dispatch dimension. Add a real
  WebGPU 100k-static + 10k-dynamic + 256-light scale/recovery acceptance fixture and deterministic
  cluster-overflow coverage. Share metallic/roughness surface evaluation and the BRDF between
  ordinary Forward and clustered storage shaders so Forward+ replaces only light-list iteration. Add
  native GPU Scene base-color, metallic, roughness, combined metallic-roughness, occlusion,
  emission, and normal maps with UV0/UV1, UV matrices, tangent streams, sampler mutation, runtime
  texture replacement, and device-recovery coverage; incompatible alpha/layered/deformed inputs
  continue to use the Forward fallback.
- Let scriptable pipeline factories create persistent renderer-owned storage buffers, stage dirty
  writes before graph import, and commit or discard CPU temporal state at the actual submission
  boundary through `frameSubmitted()` and `frameDiscarded()`. Pipeline-owned buffers retain normal
  device-loss recipes and submission-aware destruction. Frame completion still runs when a
  post-submission pipeline callback throws, so presentation, events, diagnostics, and temporal
  cleanup are not skipped after GPU work has already been submitted.
- Let scriptable render graphs import engine-managed `Texture` objects as sampled persistent
  resources while preserving renderer upload/recovery/submission ownership. Expose the public
  per-stage sampler limit alongside the existing sampled-texture limit.

- Add modern WebGPU capability discovery for `subgroups`, adapter subgroup-size limits,
  `shader-f16`, and `timestamp-query`; expose renderer feature queries for explicit f32/workgroup
  fallback selection. Direct WGSL f16 now preserves the exact native artifact while completing Naga
  validation through an equivalent f32 specialization. Compute buffer `minBindingSize` is derived
  from WGSL store types, including the required one-element runtime-array minimum.
- Add submission-aware timestamp QuerySets, pass timestamp writes, explicit resolves, and validated
  debug groups/markers to the portable RHI. Opt-in renderer diagnostics now publish Render Graph
  record/compile/prepare/execute CPU timing, per-pass asynchronous GPU timing, and compiled resource
  lifetime intervals through a non-blocking three-slot readback ring; the default diagnostics-off
  path creates no query resources.
- Add explicit Render Graph texture views for mip, array-layer, dimension, compatible-format, and
  depth/stencil-aspect access across sampled, storage, attachment, and copy paths. Add
  renderer-owned double/triple-buffer history textures whose recipes survive device recovery, whose
  contents invalidate on descriptor or device-generation changes, and whose current/history rotation
  commits only after a successful submitted writer frame. History recipes initially accept one
  single-sample 2D color mip/layer so slot validity always means complete initialization.
- Add camera-relative cascaded shadows for directional lights on the shared WebGL 2/WebGPU shadow
  atlas path. `DirectionalLight.shadow` now supports one to four cascades, practical split
  weighting, a maximum shadow distance, cross-cascade blending, and texel stabilization while
  preserving the existing single-shadow default. Filtered directional shadow contrast is
  art-directable through `shadowStrength`. Add an interactive pastel sunset geometry-garden example
  with live cascade count, stabilization, orbit controls, split, blend, strength, distance, and 4×
  MSAA.
- Promote `OrbitControls` from an example helper to the public `src/controls` API, add constrained
  `setView()` support for scripted tours, and make maintained examples reuse the engine control
  instead of carrying local camera gesture implementations.

# 2.0.0-alpha.2 (2026-07-26)

### Breaking changes

- Expand the fixed `MaterialBlock` std140 ABI for layered PBR material data and reserve WebGPU group
  3 bindings 0/1 for the pass-global opaque scene texture. Portable custom uniform blocks retain
  registration order and now start at WebGPU group 3 binding 2.

### Changes

- Replace the legacy PBR lighting core with correlated Smith-GGX, Burley diffuse, anisotropic GGX,
  energy-compensated/specular-occluded IBL, layered clearcoat, and physically smooth punctual-light
  attenuation. Add glTF parsing and material shader support for `KHR_materials_anisotropy`,
  `KHR_materials_clearcoat`, `KHR_materials_transmission`, `KHR_materials_volume`, and
  `KHR_materials_ior`, plus spectrally integrated thin-film `KHR_materials_iridescence`.
- Add forward opaque scene-color capture and pass-global transparent-material sampling through the
  Render Graph/RHI path. Add a linear-HDR `PostProcessRenderPipelineFactory`, engine-owned
  soft-knee/13-tap/tent-pyramid `Bloom`, and a one-pass `ColorUber` display transform with LMS white
  balance, grading, PBR Neutral/ACES/Reinhard tone mapping, vignette, exact sRGB output, and
  display-space dithering.
- Replace the Bloom example's application-owned RenderTarget/Gaussian/composite implementation with
  the built-in HDR Bloom and Color Uber pipeline.
- Add a layered PBR studio with live anisotropy, clearcoat, transmission, and volume comparisons,
  plus a switchable Khronos glTF material gallery using the attributed Anisotropy Barn Lamp,
  Clearcoat Wicker, Dragon Attenuation, and animated Iridescent Dish with Olives sample assets.
- Replace the overlapping legacy PBR sphere stack with a controlled 30-sample Material Lab,
  switchable steel/copper/gold/ceramic families, explicit metallic/roughness axes, studio lighting,
  and the engine HDR post-processing pipeline.
- Remove the twelve low-resolution baked/cloud cube-map images from the examples. Shared PBR and
  glTF pages now use a seam-coherent procedural studio environment with neutral fill, warm/cool
  softboxes, generated mipmaps, and runtime PNG face URLs for the CubeTextureLoader/image-release
  examples.
- Add measured-width `Text2D` wrapping for mixed CJK/Latin content, max-line clipping and ellipsis,
  baseline, paragraph spacing, and letter spacing. Add in-place Sprite source replacement,
  material-only Sprite initialization, atlas-batched `SlicedSprite`, four-state `UiButton`, and
  ImageGen-authored responsive text/nine-slice examples for WebGL 2 and WebGPU.
- Add Node-level `sortingLayer` and `zIndex` for Sprite/Text2D display order, retain stable
  scene-tree order for ties, make pointer picking select the same topmost 2D node, and restrict
  transparent instancing to adjacent compatible items so batching cannot reorder interleaved
  textures. Document the independent top-left Camera2D and centered Sprite-anchor contracts, and add
  an ImageGen-authored pixel-town example with A* walking, click-to-route interaction, and foot-Y
  ordering across both backends.
- Lower the supported development and package runtime floor to Node.js 20.19.0, the shared minimum
  accepted by Vite 8 and ESLint 10, and pin npm 10.9.4 so the declared package manager also runs on
  Node 20.

### Fixes

- Preserve GLSL comparison shadow samplers during storage-graphics WGSL lowering instead of
  incorrectly sending already translated depth textures through numeric-depth specialization.
- Keep float scene-color variants linear by suppressing material-local gamma encoding and legacy
  per-material tone mapping until the final display transform. Preserve HDR Bloom energy with
  normalized Karis weights, remove the non-physical far-distance light floor, and use refracted
  volume path length for Beer-Lambert attenuation.
- Rebalance the Khronos layered-material gallery around neutral photographic key/fill lighting,
  readable opaque transmission backdrops, restrained warm highlights, and a 90-degree orbit pitch so
  dark metals and iridescent glass remain legible without clipping the top view.
- Define one portable coordinate contract for fullscreen render targets, native fragment
  coordinates, top-left managed 2D textures, cube-map face rows, BRDF/LTC lookup tables, compute
  storage rows, pointer input, and readback. Apply it to Bloom, Color Uber, graph present,
  transmission, ShaderToy, Life Game, the compute particle field, the compute path tracer, and
  built-in material/environment sampling so WebGL 2 and WebGPU retain the same Y orientation.
- Keep shared Shadow Atlas rectangles in positive top-left coordinates and convert light-space UVs
  through the portable render-target helper. WebGL 2 no longer samples a vertically mirrored depth
  atlas that made moving shadows appear to rotate opposite their casters.
- Correct `SpriteFrame`'s top-left atlas-row offset for `flipY` textures on both backends. Full
  textures were unaffected, but subframes previously selected the vertically opposite source row,
  swapping nine-slice top/bottom pieces and requiring reversed character-direction maps. Use a
  strictly nine-slice-safe postal UI atlas with uniform stretchable edges and deterministically
  mirrored corners/edge lighting.
- Expand the game-building skill's coordinate contract: Sprite positions target their anchor in the
  parent local coordinate system, and the default center anchor does not become top-left merely
  because Camera2D uses a top-left screen origin.

# 2.0.0-alpha.1 (2026-07-25)

### Breaking changes

- Replace the public abstract/concrete renderer split with one public `Renderer`. Create every
  backend through `await Renderer.create(...)`; direct `new Renderer()` and `new Stage()`
  construction are unavailable so initialization always has one explicit asynchronous boundary.
- Remove the public `WebGLRenderer`, `WebGPURenderer`, `WebGLRenderTarget`, and `WebGPURenderTarget`
  classes and their backend-specific parameter and lifecycle types. The sole offscreen surface
  remains the backend-neutral `RenderTarget` returned by Renderer.
- Replace the backend-class support probe with `Renderer.isBackendSupported('webgpu', options)`.
  Explicit backend requests remain fail-closed; `auto` still probes WebGPU without requesting a
  device or allocating GPU resources.
- Move the render frontend to `src/render` and the RHI to `src/render/rhi/{webgl2,webgpu}`. Remove
  the legacy `src/renderer` and `src/rhi` source trees and do not provide compatibility re-export
  paths.

### Changes

- Add a portable `hilo3d-game` Agent Skill under `skills/` with strict TypeScript/Vite starters for
  2D, 3D, and hybrid games, stable-first `2.0.0` dependency resolution, focused public-API
  references, and repository checks that keep bundled examples and version-selection behavior valid
  without treating the skill as repository-scoped Codex guidance.
- Separate the full release gate from npm's publish lifecycle: `npm run release:check` retains the
  complete validation matrix, while `prepublishOnly` performs only fast deterministic checks before
  `prepack` builds the tarball, avoiding repeated browser suites and expired publish OTPs.
- Make the releasable-texture example deterministic by always installing a replacement CPU image
  before marking the texture for upload, removing a random page error from the WebGL2/WebGPU UI
  release gate.
- Add a shared 2D frontend with atlas-backed `Sprite`, `SpriteFrame` sequence animation,
  Canvas-2D-backed `Text2D`, pixel-space `Camera2D`, actual-size sprite pointer hit tests, and
  automatic portable instance batches capped at 128 sprites per draw. Sprite raster uses one GLSL ES
  3.00 source through native WebGL 2 or the existing Naga WGSL pipeline.
- Add ordered multi-camera Stage composition through `Camera.priority`, per-camera color/depth/
  stencil clear policy, and `Camera.visibility & Node.layer` filtering for Mesh, Light, scriptable
  culling, and pointer input. All cameras record into one Render Graph/RHI frame; Camera2D defaults
  to the dedicated 2D layer and preserves prior 3D color.
- Redesign the examples gallery with categorized metadata, search, responsive navigation, accessible
  controls, isolated per-example query parameters, source/direct links, loading states, and a shared
  renderer statistics panel that reports the active WebGL 2 or WebGPU backend.
- Curate the gallery into focused Highlights and All Examples collections, replace generic
  descriptions with capability-oriented copy, merge five primitive micro-pages into one visual
  geometry lab, rename the two CanvasTexture demos, and remove obsolete OSG/SMD/TGA loaders,
  duplicated Polly content, unused media, and the non-visual math fixture page.
- Refresh the shared example lighting and dark canvas treatment, and rebuild Quick Start, point
  lights, instancing, and bloom around deterministic showcase scenes. Add an ImageGen-authored
  graphite/cyan/violet showroom-floor texture used by the new scenes.
- Add renderer-local scriptable render pipelines through `RendererCommonOptions.renderPipeline`,
  reusable `RenderPipelineFactory` configurations, frame-scoped culling/renderer-list handles, a
  narrow `ScriptableRenderGraph`, retained pass-parameter pools, recovery-aware persistent targets,
  and shared scene, shadow, fullscreen, copy, and present pass primitives.
- Add `ForwardRenderPipelineFactory` feature injection with per-Renderer feature runtimes and
  creation-time capability/limit/format requirements. The empty default feature set retains the
  existing direct forward recorder with no intermediate scene target or public-facade draw cost.
  WebGPU-only `storage-buffer`, `storage-texture`, `compute-pass`, and `indirect-draw` requirements
  now participate in backend selection and device capability/limit/format validation.
- Add the WebGPU compute/storage foundation on the shared renderer path: WGSL host-shareable
  `StorageLayout`, renderer-owned `StorageBuffer` upload/readback/recovery semantics, public graph
  buffer access, Direct WGSL `ComputeShader` validation through Naga, immutable `ComputeKernel`,
  `ComputeRenderPass`, and uniform/storage/complete-2D sampled or write-only-storage-texture
  bindings. Compute is a dedicated pass model rather than a `Material` subtype.
- Add portable RHI compute pipeline/pass contracts, direct and indirect dispatch, buffer clear,
  direct/indexed indirect draw, compute/storage limits and diagnostics, a one-hop WebGPU backend,
  and a WebGL 2 negative implementation that fails before native GL work instead of emulating
  storage or compute. Creation-time pipeline requirements now prevent compute/storage pipelines from
  falling back to WebGL 2.
- Add the storage-aware raster path with constrained GLSL ES 3.10 translated through Naga, readonly
  graphics storage bindings, graph vertex/index/indirect inputs, `GPUDrivenRenderPass`, and
  `SceneRenderPass` group-3 pass-global storage variants. Scene variants reuse ordinary renderer
  lists and deterministically expand instanced batches to direct per-mesh draws.
- Add a polished deterministic WebGPU showcase and acceptance example: depth prepass → sampled-depth
  tile culling → Scene group-3 storage shading, Gaussian cull/reorder/indirect draw, and a
  1024-particle Hilo3D wordmark driven by Direct WGSL fractal value/curl noise, breathing, swirl,
  return motion, compaction, GPU-generated indirect draw, and additive glow. GPU-produced counts,
  indices, and draw arguments remain GPU-only. The Forward+/Gaussian algorithms are acceptance-scale
  proofs, and the page is not a production performance baseline.
- Add a standalone interactive WebGPU compute-physics showcase with 65,536 persistent GPU bodies
  split between a readable Hilo3D word lattice and an independent deep-field collision layer of
  size-tiered stars, drifting aurora/nebula particles, and cyber-dune grains. Three-octave
  value/curl noise, magnetic/shockwave/vortex pointer fields, meteor-head collisions and wake
  forces, boundary physics, GPU-authored indirect arguments, and three particle raster layers stay
  on the public Render Graph/RHI path. Its deterministic test mode drives real pointer input without
  reading particle state back to the CPU.
- Keep storage texture writes write-only and complete for the selected single-mip view; overlapping
  sampled/write feedback remains invalid. Persistent texture state uses renderer-owned history
  recipes, while persistent buffer state uses externally owned renderer `StorageBuffer` objects
  imported per frame; each Renderer accepts one pending storage-buffer readback. `cpu-shadow`
  recovery restores CPU bytes rather than later GPU mutations, and Direct WGSL `f16` remains
  fail-closed until the Naga validation path can validate it end to end. Storage-aware graphics
  retains broader Material/Scene texture reflection, while `GPUDrivenRenderPass` validates explicit
  graph view dimension, format, and sample type before backend execution.
- Expose the built-in forward culling results to features, reject feature runtimes shared across
  Renderers, and preserve selected RenderTarget color/depth/stencil clear/load/store operations
  across feature-enabled scene, intermediate-color, and output passes.
- Reject pre-opaque scene-color sampling and support built-in Forward `sampledDepth` through
  single-sample sampleable depth plus portable non-filtering fullscreen bindings. A custom SRP can
  still explicitly compose depth prepass, compute culling, and a storage-aware Scene pass for
  Forward+.
- Add backend-neutral `Renderer.waitForIdle()` for application completion fences. Native WebGL 2 or
  WebGPU interoperability is opt-in through `Renderer.getExtension()` instead of public `gl` or
  `gpuDevice` fields.
- Harden scriptable rendering with role-specific sampled/copy texture usage, pre-frame exact-copy
  validation, explicit resolve terminal tracking, per-invocation shadow binding isolation,
  effective-material transparent depth sorting, filterable fullscreen capability checks, complete
  recovery capability-superset validation, non-revivable per-invocation/per-callback lease facades
  over reusable internal storage, and an internal-only pass-pool acquisition path.
- Route `renderToTarget()` through the configured pipeline, make public graph handles unique across
  invocations, reject nested rendering through record/prepare/execute, add transactional per-key
  persistent-target release, preserve pre-draw Mesh event mutation before draw preparation, and
  align after-scene events/face counts with every renderer-list occurrence actually drawn by live
  graph passes.
- Keep backend selection outside the draw loop and preserve the existing native fast paths, state
  caches, prepared resources, and pass-level execution so the unified public surface adds no
  per-draw dispatch or allocation cost.
- Add one internal `RHIFactory` composition root for concrete RHI construction and support probes;
  backend drivers receive the concrete RHI directly rather than a command-forwarding facade.

### Fixes

- Keep the full WebGL2/WebGPU Playwright matrix in local/release validation, while GitHub hosted CI
  runs the stable WebGL2 UI/visual matrix and the native/offscreen WebGPU RHI lane instead of
  pretending its SwiftShader environment supports reliable canvas presentation.
- Route ShaderToy's two backend cases through its dedicated offscreen pixel/hash interaction gate
  instead of loading the same continuous ray-march page again in the generic gate, while retaining
  native draw/submit, GPU health, page, network, console, DevTools graphics, and stable-frame
  checks.
- Keep the portable RHI benchmark smoke bounded to a single-draw production scenario and isolate
  every scenario/backend in fresh Chromium. PR CI runs the stable WebGL 2 production smoke while
  WebGPU remains covered by dedicated RHI/browser lanes and the enrolled physical-GPU benchmark;
  local non-evidence WebGPU smoke avoids the physical-rig-only timestamp-query feature and uses the
  stable Playwright transport.
- Clear handled old-generation submission-fence failures across every renderer submission tracker
  only after successful device recovery, so a recovered renderer's `waitForIdle()` observes new
  failures without hiding tracker/collection errors.
- Restore the full portable Playwright UI, WebGPU, and visual matrix to `validate:ci`; the
  physical-GPU lane remains a separate manual workflow.
- Remove the production handwritten WebGPU mipmap WGSL module. Renderer initialization reuses its
  compiler and supplies required GLSL/Naga artifacts through the WebGPU RHI creation contract, while
  native shader, pipeline, view, and bind-group creation completes before frame execution.
- Preserve WebGL2 buffer capacity and portable texture-copy orientation, restore browser-managed
  external-image color conversion, reject unsupported WebGL2 stencil uploads and depth/stencil
  readbacks before native commands, validate render-attachment subresources and depth/stencil
  operations before backend execution, mark unused WebGPU combined depth/stencil sibling aspects
  read-only, reject pipelines that read an unavailable aspect or write a read-only/unused aspect,
  and reject partial WebGL2 compressed buffer uploads whose opaque blocks cannot preserve the
  portable top-left row contract without format-specific recompression.
- Make render-target release, replacement, and destroy cleanup resumable per handle so a cleanup
  failure retains its owner/record, never double-releases completed handles, and never leaks a
  staged replacement allocation.
- Elide unchanged vertex-buffer bindings between adjacent prepared draws and keep WebGPU
  buffer-range validation paths static, removing draw-count-amplified hot-path allocations without
  weakening the backend validation contract.

## Earlier 2.0.0 development baseline (2026-07-14)

### Breaking changes

- Replace the renderer-interface-only `Renderer` export with an abstract shared renderer base and a
  separate `RendererContract` type. Backend implementations now inherit common frame planning,
  render/light queues, diagnostics, and resource ownership from that base; the protected result is
  available as the exported `RenderGraphFramePlan` type for custom subclasses.
- Add the required synchronous `Renderer.renderFrame(callback)` application-frame boundary. Custom
  renderer implementations must provide it; callbacks may not return a Promise or retain the frame
  facade after returning.
- Make `UniformBuffer` a backend-neutral CPU/std140 object. Remove its WebGL-native `getBuffer()`,
  `bind()`, and `destroy()` methods; native allocations now belong to renderer-local WebGL/WebGPU
  managers and are released through renderer resource ownership.
- Make `Texture` a backend-neutral CPU descriptor. Remove `Texture.getCache()`, `reset()`,
  `getGLTexture()`, `setGLTexture()`, `updateTexture()`, the protected WebGL upload hooks, and the
  root `TextureWebGLState` type; WebGL allocation, upload revision, descriptor snapshot, and native
  cache ownership now belong to the renderer's texture manager/uploader.
- Restrict `TextureBinding` and `MaterialTexture` to engine `Texture<unknown>` objects so both
  backends consume one real resource contract. Remove the WebGL-native `location`, `type`, `size`,
  and `glTypeInfo` fields from `ProgramBindingInfo`.
- Change `Shader.reset(gl?)` to backend-independent `Shader.reset()`. Change `RendererFrameCallback`
  to return `unknown`; the runtime rejects Promise-like results and escaped frame facades rather
  than allowing asynchronous recording.
- Remove the unused WebGL-native `GeometryData.glBuffer` field. Geometry data now exposes only CPU
  content/revisions, while each backend owns its buffer variants.
- Make WebGPU manager/target suspend, device-rebind, and atomic attachment-replacement operations
  renderer-internal. Public `WebGPUTextureManager` mutations now preserve render-target ownership;
  `registerExternal()` rejects target-owned textures instead of creating detached allocations.
- Require Node.js 22.22.2 and npm 12 for development and releases.
- Publish a single ES2022 ESM package entry and remove CommonJS/UMD, global-script, and namespace
  declaration variants.
- Remove the dynamic `Class.create`/`Class.mix` and `EventMixin` APIs in favor of native classes and
  `EventDispatcher`; use backend-neutral `releaseGPUResources()` for renderer resource lifecycles.
- Require WebGL 2 when the WebGL backend is selected and native GLSL ES 3.00 for shader sources;
  remove WebGL 1 contexts, compatibility shader rewriting, and extension adapters for WebGL 2 core
  features.
- Change asynchronous `Stage.create()` to default to `backend: 'auto'`. Auto selection uses the
  public, device- and GPU-resource-free `WebGPURenderer.isSupported()` adapter probe and prefers
  WebGPU when the fallback-adapter policy, required features/limits, and engine minimum limits are
  satisfied; it otherwise creates WebGL 2 directly. The probe never requests a device or canvas
  context and never initializes the shader compiler, pipelines, or resources. Supplying
  `preserveDrawingBuffer` or requesting `alpha: true, premultipliedAlpha: false` straight-alpha
  compositing selects WebGL 2 directly. Synchronous `new Stage()` remains WebGL 2 by default because
  it cannot await adapter discovery.
- Keep explicit `backend: 'webgpu'` fail-closed with no fallback. Once auto has selected WebGPU,
  device/context creation, compiler, pipeline, and resource initialization errors also reject
  directly instead of being reinterpreted as capability failures.
- Make `Renderer`/`RenderTarget` the backend-neutral offscreen contract for WebGL 2 and WebGPU,
  including MRT, 1×/4× MSAA, sampleable attachments, target rendering, resize, and asynchronous
  readback. `MeshPicker` now accepts a `Stage` and returns `Promise<Mesh[]>` from a backend-neutral
  GPU object-ID pass with no CPU fallback.
- Remove the public `Framebuffer`, `LightShadow`, and `CubeLightShadow` types, public light
  `lightShadow` fields, renderer-owned `useFramebuffer`/`framebufferOption`, implicit render-target
  creation, and backend-specific framebuffer example. Native framebuffer and shadow allocation are
  renderer internals; the replacement example uses the shared `RenderTarget` contract.
- Remove the WebGL-cache-specific `logGLResource()` export. Use
  `renderer.resourceManager.getDiagnostics(rootNode?)` for stable backend-neutral ownership counts.
- Remove the context-blind `capabilities` and `extensions` singletons. WebGL 2 callers use the
  owning `WebGLRenderer.capabilities` and `WebGLRenderer.extensions`; remaining public low-level
  Program/Buffer/VAO cache inspection requires `getCache(gl)`, while Texture native caches are
  backend-private.
- Restrict shadow construction to directional, spot, and point lights through
  `ShadowCastingLightParameters`. Area, ambient, and base lights reject shadow configuration before
  backend selection instead of allowing a backend to ignore it.
- Require low-level `WebGPUTextureManager` construction to receive an already initialized
  `NagaShaderTranslator`; the optional resource-destroy callback moves to the third argument.
- Narrow `KTXLoadRequest` texture overrides to the exported `KTXTextureOptions` contract. Callers
  may set sampler, lifecycle, name, UV, and anisotropy options, but container-owned texel format,
  extent, image, mipmap, and compression metadata can no longer be overridden.
- Move every non-sampler shader value to the fixed std140 `FrameBlock`, `CameraBlock`, `SceneBlock`,
  `LightBlock`, `MaterialBlock`, `ModelBlock`, `GeometryBlock`, `SkinningBlock`, or `MorphBlock`
  ABI. Custom `ShaderMaterial` numeric uniforms must migrate to a registered UBO; samplers are the
  only classic uniform exception.
- Remove `KHR_techniques_webgl` loading and its GLSL 1.00 sample assets because the extension's
  arbitrary classic-uniform shader interface is incompatible with the fixed WebGL 2 UBO ABI.
- Remove the example-only Draco adapter and assets instead of retaining its build-time UMD/CommonJS
  wrapper rewrite; future decoder integrations must provide directly consumable ESM and strict
  TypeScript declarations.
- Remove the backend-specific `Texture.colorSpaceConversion` boolean. External images now always use
  the browser-standard sRGB-managed path, while raw TypedArray/DataView pixels remain explicit
  untagged values on both backends.
- Replace `Texture.updateSubTexture(xOffset, yOffset, image)` with the sole descriptor form
  `updateSubTexture({ mipLevel, face?, layer?, z?, x, y, width, height, depth?, image })`. The
  positional overload has been removed.
- Correct legacy public API spellings: `SkinedMesh` is now `SkinnedMesh`, `needBasicUnifroms` is
  `needBasicUniforms`, `ignoreTranparent` is `ignoreTransparent`, and the
  diffuse-environment/ambient-light material flag now uses its correctly spelled name.
- Replace the legacy Gulp, Webpack, Mocha, JSDoc and Electron toolchain with Vite, strict
  TypeScript, Vitest Browser Mode, Playwright, TypeDoc and ESLint flat config.

### Changes

- Add a WebGPU-shaped RHI with separate thin native WebGPU and immediate, state-cached WebGL 2
  implementations. It covers device resources, prepared shader modules, pipeline/layout/bind-group
  objects, render passes, command encoders, queues, surfaces, explicit features/limits, and
  device/context recovery without importing engine scene semantics.
- Split rendering code into explicit `renderer/common`, `renderer/shader`, `renderer/webgl`,
  `renderer/webgpu`, `rhi/webgl`, and `rhi/webgpu` boundaries. Move GLSL-to-WGSL compilation above
  the RHI, move WebGL shadow allocation under its renderer backend, and keep common frame planning
  free of native graphics handles.
- Give RHI devices bounded immutable sampler, bind-group-layout, pipeline-layout, and
  render-pipeline caches with fixed-field keys and deterministic loss/destroy invalidation. Keep
  material, Mesh, shader-variant, binding-set, and upload caches in Renderer; do not
  descriptor-deduplicate buffers, textures, shader modules, or bind groups in the RHI.
- Record resource-ready WebGPU scene, shadow, target, and presentation passes through an explicit
  application frame. One submission uses revision-snapshotted UBO slots so each camera/pass observes
  its own data; recording failures poison the frame instead of submitting partial commands.
- Add bounded per-group bind-group layout/resource caches, WebGPU sampler/snapshot and numeric-depth
  specialization LRUs, presentation bind-group reuse, pooled UBO submission slots, dirty-range
  instance uploads, and per-pass command-state deduplication.
- Move WebGL texture allocation/upload into a per-state manager and backend uploader, detect
  descriptor changes without replacing stable framebuffer texture objects, and release native
  allocations through an internal lifecycle channel that public events cannot cancel.
- Add a bounded immutable WebGLSampler cache with per-texture descriptor-key memoization and
  per-unit bindings. Numeric and comparison reads can share one depth texture without mutating its
  global state, and active samplers are never evicted from a texture unit.
- Track render-target attachment allocation generations across WebGL 2 and WebGPU. Texture target
  changes, failed uploads, and public attachment destruction now invalidate the previous allocation;
  targets rebuild or reattach before reuse and reject stale native handles.
- Protect pending WebGPU submissions from early target, buffer, texture, and shadow-atlas
  destruction; defer native retirement until submission ends and reject same-submission geometry or
  instance-buffer mutation instead of rewriting resources already referenced by recorded passes.
- Replace serialized shader variant keys with a bounded, structured dual-lane 64-bit hash, exact
  collision buckets, stable-draw revision snapshots, source-aware custom shader keys, and
  generation-safe cache release. GLSL ES 3.00 remains the only authored portable raster language;
  WebGPU-only compute/storage use the constrained source contracts described above.
- Migrate all maintained engine, test, example and tooling code to checked TypeScript without
  type-checking bypasses.
- Split TypeScript into referenced library, test, example and Node projects with strict shared
  rules.
- Generate bundled public declarations and API reports directly from the checked source.
- Add repository-wide typed linting, deterministic formatting and enforced browser coverage.
- Add Vite multi-page example builds and an automatically collected 80-HTML Playwright matrix.
  Seventy-eight pages run through WebGL 2 and WebGPU; `webxr.html` is explicitly WebGL 2-only while
  browsers expose XR presentation through `XRWebGLLayer`, and `compute_gpu_driven.html` is
  explicitly WebGPU-only because its required capabilities are not simulated on WebGL 2.
- Gate the same deterministic lit PBR readback and screenshot through both backends, and exercise
  fractional-DPR resizing, life-game and ShaderToy input, glTF Viewer load/replace/release, live
  post-process changes, native compressed textures, and GPU mesh picking on both backends. The first
  WebGL 2 and WebGPU frames must be byte-for-byte identical.
- Validate the packed package with publint, Are the Types Wrong, Bundler and NodeNext consumers, and
  ESM runtime loading.
- Generate and deploy the API documentation and examples site from TypeDoc and Vite in CI.
- Run the existing engine suite in headless Chromium with real WebGL contexts.
- Bundle the area-light LTC lookup data and skybox textures locally so rendering never depends on
  third-party runtime URLs.
- Remove obsolete `OES_standard_derivatives` and `WEBGL_depth_texture` requests because both are
  WebGL 2 core features, and enforce this class of WebGL 1 extension wrapper in the modernity gate.
- Add type-safe std140 layout packing, stable global uniform-block bindings, reflected range-size
  validation, partial dirty uploads, and static/runtime rejection of legacy shader interfaces.
- Keep GLSL ES 3.00 as the single portable raster shader source, prepare active variants as Vulkan
  GLSL 4.50, and translate them through Naga WASM to WGSL. Preparation assigns IO locations,
  separates texture and sampler bindings, maps the four WebGPU bind groups, and converts clip-space
  depth.
- Route renderer-owned fullscreen presentation and WebGPU mipmap generation through that same GLSL
  preprocessing and Naga path. Both consume translated sampler metadata and have no handwritten or
  fallback WGSL module; the modernity gate rejects graphics WGSL entry points and only permits
  Direct WGSL `@compute` structurally associated with `ComputeShader` validation.
- Express the shared std140 ABI in generated WGSL with explicit `@align`/`@size` wrappers that work
  with WebGPU's default language features; do not request or depend on the optional
  `uniform_buffer_standard_layout` feature.
- Load Naga through a dynamic ESM boundary so WebGL 2 consumers do not download its JavaScript/WASM
  graph; package smoke initializes Naga and translates GLSL from the installed tarball.
- Add WebGPU buffer, texture, uniform, bind-group, render-state, pipeline, and resource-lifecycle
  managers with device-limit validation and deterministic caches.
- Complete the GLSL ES 3.00 texture surface across WebGL 2 and WebGPU: `sampler3D`,
  `sampler2DArray`, `sampler2DArrayShadow`, and every signed/unsigned integer sampler family for 2D,
  3D, cube, and 2D-array textures now pass through Naga into dimension- and sample-type-correct bind
  groups. Managed `Texture` supports 2D, cube, 3D, and 2D-array targets plus signed/unsigned integer
  formats. Integer textures require nearest-only sampling, anisotropy 1, and explicit complete mip
  chains; mipmapped 3D textures also require explicit complete chains. Both backends reject
  compressed 3D textures before allocation, while native compressed 2D-array textures remain
  supported.
- Preserve dynamically-uniform sampler-array indexing by lowering flattened texture/sampler pairs
  into typed dispatch functions, including texture builtins, sampler function parameters, and
  multiple arrays. Add ordinary-sampler numeric depth reads by specializing Naga WGSL bindings to
  `texture_depth_*`; WebGPU enforces nearest-only non-filtering depth samplers, while WebGL 2
  selects comparison mode from reflected sampler types.
- Complete the shader preprocessing frontend with function-like macros, strict recursive expansion,
  bitwise/shift/ternary conditional expressions, named interface blocks, arrays, multi-declarations,
  reordered std140 layout qualifiers, and projective sampler operations. Reject builtins outside the
  GLSL ES 3.00/WebGL 2 contract before backend selection, and derive depth-only Naga variants that
  preserve discard/depth side effects without declaring dummy color outputs.
- Support descriptor-based subresource updates for 2D, cube, 3D, and 2D-array textures across both
  backends, including raw, external-image, and legal compressed block updates. Define cube mip
  chains as six entries per level in canonical `+X, -X, +Y, -Y, +Z, -Z` order; add portable raw
  depth16/depth32float and feature-gated depth32float-stencil8 uploads; reject nonportable raw depth
  tuples before allocation; and use physical 4×4 upload extents for compressed 2×2/1×1 mip tails.
- Cap each texture's sub-update journal at 64 entries while maintaining an exact full-content
  checkpoint. Independently paced WebGL contexts and WebGPU devices replay the checkpoint when
  behind and then resume incremental revisions. Route CubeTexture, DataTexture, and LazyTexture
  construction through the base validation contract and preserve loaded LazyTexture depth/wrapR.
- Make geometry, material, texture, and partial-upload revisions backend-local; add bounded cache
  eviction, transactional GPU resource replacement, immutable descriptor-keyed samplers, and
  destroy-during-initialization cleanup.
- Scope WebGL 2 program, buffer, vertex-array, texture, framebuffer, custom uniform-buffer,
  capability, extension, and current-binding state to the owning context. Multiple renderers no
  longer reuse native handles or destroy each other's allocations during release or context
  restoration; `Texture.needDestroy` invalidates old allocations across every WebGL context and
  WebGPU device instead of being consumed by only the first backend.
- Detect `MaterialBlock` changes from a reusable snapshot of the final std140 bytes, including
  direct mutations of nested color/matrix and texture-derived values, without requiring manual
  `isDirty`; unchanged bytes do not advance revisions or upload again.
- Give raw texture uploads one backend-neutral, tightly packed row contract; WebGL 2 and WebGPU now
  apply `flipY` to TypedArray/DataView sources in the same deterministic byte order.
- Upload WebGPU `HTMLVideoElement` textures from decoded-frame callbacks through a private staging
  canvas. Queue completion fences prevent the canvas from changing during a copy; source changes,
  release, and device recovery cancel and rebuild observation without a WebGL or placeholder
  fallback.
- Bound backend-neutral UBO dirty history with full-upload recovery for slow consumers. Own render
  state by `mesh → pass owner → material/shader/instancing variant`, cap each mesh at 32 variants
  with LRU eviction, atomically union resources across passes, and reclaim failed-frame and replaced
  identity resources without destroying shared final references.
- Upload dynamic WebGPU interleaved attributes and Uint8/16/32 indices by precise dirty ranges,
  including matrix columns, normalized/strided sources, discrete regions, 4-byte copy alignment,
  primitive-restart conversion, history-expiry fallback, buffer resize, and deterministic old-buffer
  destruction.
- Isolate shader structural/precision cache keys per geometry and renderer; keep pending pipeline
  compilations deduplicated outside the settled LRU and allow Naga initialization to retry after a
  transient failure. Remove the mutable global shader header and include canonical `commonOptions`
  snapshots in every header and shader-variant key.
- Recover automatically after WebGPU device loss: emit `webgpuDeviceLost`, safely skip renders,
  request a fresh equivalent adapter with the frozen initial options, revalidate the fallback policy
  plus all required features and limits, and request a replacement device with the same effective
  descriptor. Rebuild context/managers while preserving selected `RenderTarget` and attachment
  identities, then emit `webgpuDeviceRestored`. Emit `webgpuDeviceRecoveryFailed` and make later
  renders throw explicitly on failure; renderer destruction cancels in-flight or stale-generation
  recovery.
- Preserve engine-private, `Texture`-identity recovery backings for `isImageCanRelease` textures,
  including immutable raw/cube/mipmap/sub-texture snapshots and private external-source references,
  so a new WebGL 2 context allocation or WebGPU device can replay uploads without restoring access
  to the released public image.
- Keep `releaseGPUResources()` reusable on WebGPU by rebuilding main-canvas depth/MSAA attachments
  immediately instead of tearing down the device. Scope shadow cameras and debug helpers per
  renderer/light and prune them when debug, shadow, enabled, stage membership, release, recovery, or
  destruction changes ownership.
- Reject cross-stage UBO layout mismatches before Naga and keep generated entry-point
  post-processing correct when custom GLSL returns early.
- Add shared WebGL 2/WebGPU render targets with MRT, 1×/4× MSAA resolve, optional sampleable
  depth/stencil, explicit ownership/presentation, resize, and tightly packed asynchronous color
  readback. Attachment `Texture` identities survive resize and context/device recovery; WebGL 2
  resize updates every draw/resolve/depth attachment transactionally. Both backends present through
  fullscreen texture-load pipelines; WebGL 2 restores canvas and saved framebuffer state on every
  clear/resolve failure instead of blitting into an antialiased default framebuffer. WebGPU keeps
  its required 256-byte row alignment internal to the implementation.
- Build post-processing ping-pong passes and asynchronous `MeshPicker` exclusively on the shared
  render-target contract, with dual-backend interaction tests and no hidden fallback path.
- Normalize `LINE_LOOP` and `TRIANGLE_FAN` to explicit `LINES` and `TRIANGLES` indices before upload
  for indexed, non-indexed, and glTF-loaded geometry, so WebGL 2 and WebGPU consume the same
  topology.
- Add shared compressed-texture capability queries. WebGPU enables adapter-exposed BC, ETC2, and
  ASTC device features, maps all ten WebGL 2 core ETC2/EAC formats, and explicitly rejects PVRTC
  instead of substituting or decoding it. Both backends require an exact, dimensionally valid mip
  chain when a mipmap filter is selected, while the KTX loader continues to accept legal base-only
  and partial chains for non-mipmap sampling. KTX1 parsing honors container endianness for headers
  and mip sizes, rejects truncation, and keeps container texel metadata authoritative over request
  options.
- Replace WebGL cache logging with backend-neutral tracked/used/pending resource diagnostics.
- Partition WebGPU resources by update frequency: global/pass resources in group 0, material and
  texture resources in group 1, object/geometry/pose resources in group 2, and custom blocks in
  group 3. Instanced transforms use the bounded `InstanceBlock` instead of matrix vertex attributes.
- Add Naga compilation coverage for the built-in shader feature corpus and a dedicated Playwright
  test that creates a real Chromium WebGPU adapter/device/pipeline and exercises Basic/PBR,
  instancing, indexed strips with partial updates, mipmapped texture replacement, three shadow-light
  kinds, 4× MSAA/stencil, MRT, presentation, and readback through SwiftShader. This fixture actively
  destroys the device, verifies fresh adapter/device recovery, released-texture replay, selected
  `RenderTarget` identity, and exact pre/post-recovery readback. It supplements the full
  example-gallery WebGPU matrix; it is not the only WebGPU UI path.
- Extend that real-browser WebGPU gate with managed 3D, 2D-array, integer-array, and depth-array
  textures. It translates the extended sampler set through Naga, builds the actual bind groups and
  pipeline, draws and submits without shader-compilation or GPU-validation errors, and requires the
  exact `[64, 128, 200, 255]` pixel readback.
- Require all 155 page/backend cases to observe a real WebGL draw or WebGPU canvas acquisition,
  render-pass draw, and queue submission, with page, network, console, GPU validation, uncaptured
  error, and unexpected device-loss failures promoted to release-gate failures. After the
  stable-frame window, fence every observed real `GPUQueue` with `onSubmittedWorkDone()` before the
  final instrumentation sample so delayed validation events cannot arrive after a passing result.
  Interaction gates additionally require action-local draw/submit progress and GPU readback changes
  for life-game attachment updates, ShaderToy pointer input, post-process kernels, and glTF Viewer
  replacement. WebGPU color render-target allocations include `COPY_DST`, so public attachment
  `updateSubTexture()` writes are real GPU updates rather than ignored validation errors.
- Add an explicit optional native WebGPU Playwright project and manual self-hosted GPU workflow. It
  requests `forceFallbackAdapter: false`, disables Chromium's software rasterizer, rejects fallback
  and known software adapters, and reuses the production draw/recovery/readback fixture without
  pretending that physical GPU availability is a portable PR or release requirement. WebXR remains
  excluded from the WebGPU gate.
- Expand WebGL 2 instanced matrix attributes into legal column locations, preserve independent read
  and draw framebuffer bindings across reset/check/bind/unbind transactions, reject cross-context
  framebuffer copies, and route reflected `ivec*`/`uvec*` inputs through strictly typed
  `vertexAttribIPointer` calls. Keep point-shadow cube attachments square and complete. Refresh
  `CameraBlock` for each of the six point-shadow faces even though the shadow camera object is
  reused. Prepare ShaderToy derivatives in uniform control flow so the same GLSL compiles cleanly
  through Naga and Dawn.
- Render WebGPU directional, spot, and point-light shadows through a comparison depth atlas whose
  rects, matrices, and bias data live in `LightBlock`. Restrict shadow parameters to those three
  light kinds and reject Area/Ambient/base-light shadow assignment before backend selection.
- Make package entry evaluation safe in non-browser runtimes.
- Fix the `COPY_WRITE_BUFFER_BINDING` WebGL2 constant.

## [1.19.1](https://github.com/hiloteam/Hilo3d/compare/1.19.0...1.19.1) (2025-10-15)

### Bug Fixes

- Fix WebGLResourceManager.destroyUnusedResource typo
  ([c8c9075](https://github.com/hiloteam/Hilo3d/commit/c8c9075fd0ece73c5c65adb28e997d2229e35b5c))
- github workflows node not found
  ([c1d1eea](https://github.com/hiloteam/Hilo3d/commit/c1d1eea617bd7b873beb0bd7618072849fd95bff))
- remove uc browser game mode support
  ([58401a5](https://github.com/hiloteam/Hilo3d/commit/58401a54f596f8c60c595a50c25bb8dd823e8a2f))
- return a white texture when the texture is missing in semantic.handlerTexture
  ([f38bd14](https://github.com/hiloteam/Hilo3d/commit/f38bd1456e7d258c73b5022930401fa38f29b72c))
- The stencilMask method should be passed a numeric parameter
  ([33f71d9](https://github.com/hiloteam/Hilo3d/commit/33f71d9482dab23eea107a4669475c71c4aa425a))

### Features

- add webxr demo
  ([7610e68](https://github.com/hiloteam/Hilo3d/commit/7610e682299690da1d2bd5d18770fd2974bc52da))
- fire event while render mesh
  ([85923a7](https://github.com/hiloteam/Hilo3d/commit/85923a727c798e0904e881d51c3e4a50a4869eed))

# [1.19.0](https://github.com/hiloteam/Hilo3d/compare/1.18.0...1.19.0) (2023-05-05)

### Bug Fixes

- Fix Framebuffer unbind bug
  ([bd8557c](https://github.com/hiloteam/Hilo3d/commit/bd8557cac5b669b1c09cea411f463c6e349f632f))
- Implement the transpose function only in webgl1
  ([012a4f7](https://github.com/hiloteam/Hilo3d/commit/012a4f7cda33b76a03932c17525b5fafc40c0efc))

### Features

- Add material.getShadowMaterial to allow users to customize shadow material
  ([21fde64](https://github.com/hiloteam/Hilo3d/commit/21fde64c332f544f0acf43c0981841040bab9587))
- Add the ability to visualize shadow camera for debug
  ([a327a69](https://github.com/hiloteam/Hilo3d/commit/a327a69247b48637b3e72104644b4dbaf8f75236))
- Add the enableShadow property to lightManager to control whether to generate shadow map
  ([fe1b99c](https://github.com/hiloteam/Hilo3d/commit/fe1b99ceb644eabe5fc64952f16a950ebeb60be3))
- Add the ILightManager interface, which allows users to implement their own lighting controls
  ([8075db3](https://github.com/hiloteam/Hilo3d/commit/8075db3f128362ed188976a81839773f46724dc7))
- Add the onlySyncQuaternion attribute of Node to optimize performance
  ([0739e6a](https://github.com/hiloteam/Hilo3d/commit/0739e6ad9198cd6b91e6cd381986a8686b936a76))
- Add worldMatrixVersion attribute to node for performance optimization
  ([6f8d76b](https://github.com/hiloteam/Hilo3d/commit/6f8d76b70ae563c69c5d1d89549e7f638dd663d6))
- Store shadow map Z in four channels to optimize precision
  ([5bba760](https://github.com/hiloteam/Hilo3d/commit/5bba76065d8ac081a2515026f7dd9b638af07fb9))

### Performance Improvements

- Optimize the performance of node transform changes
  ([5a263cf](https://github.com/hiloteam/Hilo3d/commit/5a263cfdb4366295c9b749a1d205fb56495a4c98))

# [1.18.0](https://github.com/hiloteam/Hilo3d/compare/1.17.0...1.18.0) (2023-01-29)

### Bug Fixes

- Fix Texture reset internalFormat bug
  ([2b3f534](https://github.com/hiloteam/Hilo3d/commit/2b3f534a4af77e3c3ee717879776b5feab5b591e))
- framebuffer resize should resize all attachments
  ([2b8aa0b](https://github.com/hiloteam/Hilo3d/commit/2b8aa0b38df7b0ec745d40c3861733cea6e7595a))

### Features

- add framebuffer drawBuffers
  ([2f68dc1](https://github.com/hiloteam/Hilo3d/commit/2f68dc101b9848d3252e4112fbea9eb441870f10))
- add uniform buffer object support
  ([03d2fa3](https://github.com/hiloteam/Hilo3d/commit/03d2fa3630664c04b79a163c969e443e95594070))

# [1.17.0](https://github.com/hiloteam/Hilo3d/compare/1.16.4...1.17.0) (2022-12-19)

### Features

- Add WebGL2 support ([#40](https://github.com/hiloteam/Hilo3d/issues/40))
  ([3dc82ec](https://github.com/hiloteam/Hilo3d/commit/3dc82ec8f0ce8880413e6e756a57108baa81b77e))

## [1.16.4](https://github.com/hiloteam/Hilo3d/compare/1.16.3...1.16.4) (2022-11-14)

### Bug Fixes

- add TypedArray forEach polyfill to fix iOS9 bug
  ([59bf238](https://github.com/hiloteam/Hilo3d/commit/59bf238e12a63fc58e937f083ed77f2204e0bbce))
- Fix the bug of destroying mesh when using multiple materials
  ([e9e0175](https://github.com/hiloteam/Hilo3d/commit/e9e0175036631ec7649aaf16bac06b4a5e9599a9))
- wrong value in get shadow pcf while pos out of range
  ([#39](https://github.com/hiloteam/Hilo3d/issues/39))
  ([f8a425a](https://github.com/hiloteam/Hilo3d/commit/f8a425a0aaf4ad7cc8f177af9ead230f90902e0e))

## [1.16.3](https://github.com/hiloteam/Hilo3d/compare/1.16.2...1.16.3) (2022-08-24)

### Bug Fixes

- Fix animation normalization bug
  ([35b5d19](https://github.com/hiloteam/Hilo3d/commit/35b5d194777e8d7fc3b5b3c1adc853a372e50d68))
- Fix pointerChildren value judgment error during node raycast
  ([4eee579](https://github.com/hiloteam/Hilo3d/commit/4eee5798cc5eefe7451af8d8317ecc1fe3d6e333))
- Fix frontface should be set in all cases
  ([6ccc39d](https://github.com/hiloteam/Hilo3d/commit/6ccc39de8ad048acd2602e5005c942422ac320fe))
- Fix in some cases, detecting the supportTransform property will report an error
  ([9215ba6](https://github.com/hiloteam/Hilo3d/commit/9215ba663bb44a4838cfe71ddf300be0dd8ef2b4))

### Features

- add lightManager.updateCustomInfo
  ([cc6d95b](https://github.com/hiloteam/Hilo3d/commit/cc6d95bae1b1d8732e066314a7511a13dbe71991))

## [1.16.2](https://github.com/hiloteam/Hilo3d/compare/1.16.1...1.16.2) (2022-03-24)

### Bug Fixes

- in KHR_techniques_webgl, premultiplyAlpha of material default value should be false
  ([bdf4100](https://github.com/hiloteam/Hilo3d/commit/bdf41003b803c50fad7e43ec9992c6fc33a14111))

## [1.16.1](https://github.com/hiloteam/Hilo3d/compare/1.16.0...1.16.1) (2022-03-23)

### Features

- add _Time semantic
  ([4a9a43d](https://github.com/hiloteam/Hilo3d/commit/4a9a43de486e295a50863d3c064e6687098a44f1))
- add material.shaderName
  ([25b1880](https://github.com/hiloteam/Hilo3d/commit/25b1880aaf56c6e0b172e19c984741cc7a17a0b0))
- imporve parsing of glTF KHR_techniques_webgl extension
  ([ca69682](https://github.com/hiloteam/Hilo3d/commit/ca6968209eada71714591122a3ee64d74a482c71))

# [1.16.0](https://github.com/hiloteam/Hilo3d/compare/1.15.20...1.16.0) (2022-01-04)

### Bug Fixes

- KHR_techniques_webgl parse texture bug
  ([f45879e](https://github.com/hiloteam/Hilo3d/commit/f45879ed7b826eb6049e14069120f0c2e3192f6b))
- pbr shader texture lod bug
  ([8256991](https://github.com/hiloteam/Hilo3d/commit/825699140ccc44bf7b9bbc83769526a5fac9584c))
- the nextTick callback of ticker should pass in the dt parameter
  ([db267cb](https://github.com/hiloteam/Hilo3d/commit/db267cb06d40bdb8ad63a3db7d14ca3ed1a43f71))
- unlit material transparency bug
  ([1006c60](https://github.com/hiloteam/Hilo3d/commit/1006c60340c511a908fd90d5ef8f331b1749d468))

### Features

- add JOINT & WEIGHT semantic
  ([2a9da6a](https://github.com/hiloteam/Hilo3d/commit/2a9da6aa59113c8e5f0d7cd4df46a938cd2e7d15))
- Add the function of dynamically modifying the targetFPS of the ticker
  ([e41f6cf](https://github.com/hiloteam/Hilo3d/commit/e41f6cf521040b0ffa0bf32b980eca1de0c15f84))

## [1.15.20](https://github.com/hiloteam/Hilo3d/compare/1.15.19...1.15.20) (2021-07-19)

### Bug Fixes

- the webglContextLost & webglContextRestored event should be triggered last
  ([87c9d2d](https://github.com/hiloteam/Hilo3d/commit/87c9d2d8ed9b2005f990db6acdab2e1e107058d9))

## [1.15.19](https://github.com/hiloteam/Hilo3d/compare/1.15.18...1.15.19) (2021-05-20)

### Features

- add wrapS & wrapT property of the framebuffer
  ([eaae512](https://github.com/hiloteam/Hilo3d/commit/eaae5129fc4324ece40d652bf7b76c625ef36d9b))

## [1.15.18](https://github.com/hiloteam/Hilo3d/compare/1.15.17...1.15.18) (2021-05-14)

- update doc & .d.ts

## [1.15.17](https://github.com/hiloteam/Hilo3d/compare/1.15.16...1.15.17) (2021-02-22)

### Bug Fixes

- glTF texture should ignore texture colorspace conversion, fix
  [#32](https://github.com/hiloteam/Hilo3d/issues/32)
  ([08f1252](https://github.com/hiloteam/Hilo3d/commit/08f1252e4658131f425419f25c21313859645aea))

### Features

- add colorSpaceConversion property of the texture
  ([ddd170b](https://github.com/hiloteam/Hilo3d/commit/ddd170be451b7f76103f54d31ab934398254da2b))
- add PBRMaterial emissionFactor support
  ([de7cf25](https://github.com/hiloteam/Hilo3d/commit/de7cf25fd36cbc845fa829f7270f95e8f7aaa795))

## [1.15.16](https://github.com/hiloteam/Hilo3d/compare/1.15.15...1.15.16) (2021-01-20)

- update doc & .d.ts
- refactor: optimize multiple destroy framebuffer
  ([c68599e](https://github.com/hiloteam/Hilo3d/commit/c68599e131c2f1b258d5675884cdcc06fcdda279))

## [1.15.15](https://github.com/hiloteam/Hilo3d/compare/1.15.14...1.15.15) (2021-01-05)

### Bug Fixes

- Animation.clipTime should be updated while updating the animStatesList
  ([447ae1e](https://github.com/hiloteam/Hilo3d/commit/447ae1e75a2213865a9ed42ac08a048ecf0ac9a5))

## [1.15.14](https://github.com/hiloteam/Hilo3d/compare/1.15.13...1.15.14) (2020-12-15)

### Features

- add LoadCache.getLoaded
  ([302c690](https://github.com/hiloteam/Hilo3d/commit/302c690b341c30537510f8b1b56cccc491a217b8))
- add Loader.preHandlerUrl
  ([ed7ff87](https://github.com/hiloteam/Hilo3d/commit/ed7ff8715701bbd5d81278985d88b76597297171))

## [1.15.13](https://github.com/hiloteam/Hilo3d/compare/1.15.12...1.15.13) (2020-11-18)

### Bug Fixes

- RenderList.useInstanced should update after renderer init
  ([d91293e](https://github.com/hiloteam/Hilo3d/commit/d91293ec2cefb7041ceb727aa07db7b37f229ba4))

## [1.15.12](https://github.com/hiloteam/Hilo3d/compare/1.15.11...1.15.12) (2020-11-05)

### Bug Fixes

- Semantic Tangent data should also be returned when there is no normal map
  ([c7b261b](https://github.com/hiloteam/Hilo3d/commit/c7b261b08803b6c4a0b185a9bac26e8725cf3e5d))

### Features

- Add GLTFLoader KHR_materials_clearcoat extension support
  ([0cfa90c](https://github.com/hiloteam/Hilo3d/commit/0cfa90c5109f8cd06aaa0478cc93fae1e4aeed00))
- Add material stencil support, close [#30](https://github.com/hiloteam/Hilo3d/issues/30)
  ([6dbb2c1](https://github.com/hiloteam/Hilo3d/commit/6dbb2c1530e47ba8a5ab5e148cdc4565a921cded))
- Add PBRMaterial Clearcoat support, close [#15](https://github.com/hiloteam/Hilo3d/issues/15)
  ([b83cbe6](https://github.com/hiloteam/Hilo3d/commit/b83cbe62dd243e1987573ab85871c5f64aaef68e))

## [1.15.11](https://github.com/hiloteam/Hilo3d/compare/1.15.10...1.15.11) (2020-10-19)

### Bug Fixes

- attribute pointer should use GeometryData.size
  ([bdab767](https://github.com/hiloteam/Hilo3d/commit/bdab767f621b17cb5fdd00ce633c1571383f91b0))

## [1.15.10](https://github.com/hiloteam/Hilo3d/compare/1.15.9...1.15.10) (2020-10-13)

### Bug Fixes

- Add light.isDirty and fix the bug that directionalLight lignt shadow does not update
  ([d808a89](https://github.com/hiloteam/Hilo3d/commit/d808a8992366c9d7537a26836f472bfd4ae1d051))

### Features

- add material.frontFace
  ([ef85b56](https://github.com/hiloteam/Hilo3d/commit/ef85b56f2eb1170ac2763deee2d059d514c08297))

## [1.15.9](https://github.com/hiloteam/Hilo3d/compare/1.15.8...1.15.9) (2020-09-10)

### Bug Fixes

- capabilities remove duplicate MAX_COMBINED_TEXTURE_IMAGE_UNITS
  ([f601071](https://github.com/hiloteam/Hilo3d/commit/f6010717e78dcf3e96e482797016bf71143e8d32))

### Features

- add userData property to Node,Geometry,Material and Skeleton
  ([40db285](https://github.com/hiloteam/Hilo3d/commit/40db285bfd5e3299b8e94931bed453b2a583d964))

## [1.15.8](https://github.com/hiloteam/Hilo3d/compare/1.15.7...1.15.8) (2020-09-01)

- update doc & .d.ts

## [1.15.7](https://github.com/hiloteam/Hilo3d/compare/1.15.6...1.15.7) (2020-08-31)

### Bug Fixes

- iOS 9 doesn't support TypedArray slice, add polyfill
  ([7ad428a](https://github.com/hiloteam/Hilo3d/commit/7ad428ac71cd8a72ed8f601dd8e43097de7075ee))

## [1.15.6](https://github.com/hiloteam/Hilo3d/compare/1.15.5...1.15.6) (2020-08-26)

- update doc & .d.ts

## [1.15.5](https://github.com/hiloteam/Hilo3d/compare/1.15.4...1.15.5) (2020-07-31)

### Bug Fixes

- vao.getResources miss checking whether the attribute is empty
  ([40ea681](https://github.com/hiloteam/Hilo3d/commit/40ea681bc8189081a784600522977d17e48a8486))

### Features

- add pbrMaterial.isSpecularEnvMapIncludeMipmaps
  ([#23](https://github.com/hiloteam/Hilo3d/issues/23))
  ([fea3cdf](https://github.com/hiloteam/Hilo3d/commit/fea3cdfaded3c34452ba7bcf2273e74fd5fa76cb))

## [1.15.4](https://github.com/hiloteam/Hilo3d/compare/1.15.3...1.15.4) (2020-07-07)

### Bug Fixes

- skeleton.clone should also clone jointNames
  ([8168c64](https://github.com/hiloteam/Hilo3d/commit/8168c6457fb51f5d5df1119dde202956b0a5ac8e))

## [1.15.3](https://github.com/hiloteam/Hilo3d/compare/1.15.2...1.15.3) (2020-07-03)

### Bug Fixes

- skinnedMesh bone position is wrong under special circumstances
  ([cccd91e](https://github.com/hiloteam/Hilo3d/commit/cccd91e0dc2c552922c0083293532530ee56428d))

## [1.15.2](https://github.com/hiloteam/Hilo3d/compare/1.15.1...1.15.2) (2020-06-30)

### Bug Fixes

- ResourceManager.destroyUnsuedResource parameter become optional
  ([3e15fbe](https://github.com/hiloteam/Hilo3d/commit/3e15fbe9d6c141e580e85bfe97bd11cb253c4d0d))

## [1.15.1](https://github.com/hiloteam/Hilo3d/compare/1.15.0...1.15.1) (2020-06-24)

### Features

- add skeleton.resetJointNamesByNodeName
  ([91418e4](https://github.com/hiloteam/Hilo3d/commit/91418e4e3521a33e9b3dcf5a05df0da7f4460dee))

# [1.15.0](https://github.com/hiloteam/Hilo3d/compare/1.14.0...1.15.0) (2020-06-24)

### Bug Fixes

- cubic spline interpolation for quaternions is wrong
  ([47a93ab](https://github.com/hiloteam/Hilo3d/commit/47a93abef05435236dab150146e37031476c113c))
- geometryData bindLayout change should repoint attribute
  ([25d1282](https://github.com/hiloteam/Hilo3d/commit/25d12826b77dbfdff51ff647aaca90dcbea0be93))

### Features

- Add easier log level control
  ([b0a2870](https://github.com/hiloteam/Hilo3d/commit/b0a28708be3fbfa5714c4daeee6bbd1965d4a094))
- add Skeleton ([#9](https://github.com/hiloteam/Hilo3d/issues/9))
  ([7944d70](https://github.com/hiloteam/Hilo3d/commit/7944d70eed88a694875e4a8842c53131a490f982))
- add SkinedMesh.resetJointNamesByNodeName
  ([14f095b](https://github.com/hiloteam/Hilo3d/commit/14f095b49de7a8819563b2ddc331069019e0bbeb))
- add skinedMesh.resetSkinIndices
  ([b7df689](https://github.com/hiloteam/Hilo3d/commit/b7df689785484f731fb1952ad9783926850d8ee8))

### Performance Improvements

- improve resource management performance ([#10](https://github.com/hiloteam/Hilo3d/issues/10))
  ([6ff8cbd](https://github.com/hiloteam/Hilo3d/commit/6ff8cbd73f622ac2d47a895e797dabfca37084aa))

# [1.14.0](https://github.com/hiloteam/Hilo3d/compare/1.13.47...1.14.0) (2020-05-06)

### Bug Fixes

- GLTFParser.getImageType use indexOf check support type
  ([262dfb8](https://github.com/hiloteam/Hilo3d/commit/262dfb8d931b421a0d56b2bb7ef1522e6c6f8682))

### Features

- add GeometryData.getCopy
  ([4a03269](https://github.com/hiloteam/Hilo3d/commit/4a0326911c0cd83dcb362ef5c2d19a0c9614ab36))
- AnimationStates support custom State handler register
  ([cda1d01](https://github.com/hiloteam/Hilo3d/commit/cda1d012e0596c7114a0f8eac9ab3e83f7ad1141))

## [1.13.47](https://github.com/hiloteam/Hilo3d/compare/1.13.46...1.13.47) (2020-01-07)

### Bug Fixes

- LazyTexture release ktx image buffer data has not work
  ([321f017](https://github.com/hiloteam/Hilo3d/commit/321f017c20f6ef49b91704def1901831626f3b4a))

## [1.13.46](https://github.com/hiloteam/Hilo3d/compare/1.13.45...1.13.46) (2019-12-31)

### Performance Improvements

- optimize Buffer.uploadGeometryData
  ([152ec21](https://github.com/hiloteam/Hilo3d/commit/152ec2156002b02ca11a3a4dd8d23ce735176d44))

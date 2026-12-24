# Hilo3D roadmap

The 2026-12-01 source audit used `dev` at `3e15ee6b`. The first implementation from that plan is
**Lantern Passage**, an editable Studio game. An exported Player loads the gatehouse first, stages
the courtyard while the courier moves and saves the opened gate across a return trip. The same
content exercises portable Forward, temporal and indirect-light quality settings.
[Play the reference level](./PLAYER.md#lantern-passage).

This page sets engine priorities. The rendering companion specifies algorithms, supported paths and
experiments. **Implemented** below means the checkout contains a production path and executable
coverage. **Proposed** work has a deliverable and an acceptance test. **Research** has a question
that can be answered before committing to an API. Package availability follows the release record.
[Rendering work packages](./MODERN_WEBGPU_RENDERING_ROADMAP.md) ·
[Version boundaries](./VERSIONS.md).

## What the engine can build today

| Area                         | Implemented in this checkout                                                                                                                                                                                                                                                                                                                                                                             | Boundary that matters to the next game                                                                                                                                                                                                                                                                                                                                                                  |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frame and visibility         | One shared renderer, SRP, transactional Render Graph and portable RHI. Submitted schedules and compatible transient textures are reused. Live scene passes defer draw preparation. [Schedule cache](../src/render/graph/RenderGraphScheduleCache.ts) · [Scene preparation regressions](../test/spec/renderer/ScenePreparationRegressions.test.ts).                                                       | Clustered skips repeated addon discovery for fully visited eligible GPU Scene views with no participants. Mixed or mutable cases retain live traversal. The opt-in WebGPU Clustered path takes one perspective view per frame and keeps fixed indirect buckets. [Shared driver](../src/render/internal/SharedRendererDriver.ts) · [Clustered pipeline](../src/render/pipeline/ClusteredForwardPlus.ts). |
| Geometry and assets          | KTX2/Basis worker transcoding, mip leases, an offline meshlet cooker, independent rigid group LOD pages and renderer-owned residency. STRATA exercises streamed geometry with DDGI and directional virtual shadows. [Texture owner](../addon-assets/src/AssetManager.ts) · [Page owner](../addon-assets/src/GeometryPageManager.ts) · [STRATA validation](./STRATA_SHOWCASE.md#validation).              | Textures fetch whole files, geometry fetches whole uncompressed pages and applications request detail. The Player can stage one neighboring authored scene. The asset addon streams ordinary mesh detail over complete authored cell proxies on both backends. Geometry range transport and gameplay-cell activation remain open.                                                                       |
| Lighting and image formation | Forward PBR, GTAO, SSGI, TAA/TAAU, probes, decals, weighted transparency and profile SSS have portable slices. WebGPU adds clustered lights, Hi-Z SSR, froxels/weather, scheduled directional shadow pages and software-BVH diffuse probes. [Combined rendering fixture](../test/ui/rendering-production.spec.ts) · [MAT1 surfaces](./MAT1_SURFACES.md) · [Temporal rendering](./TEMPORAL_RENDERING.md). | Local lights use the stable shadow atlas. The DDGI volume and ray-scene budgets are finite. Local reflection probes and screen hits cover different specular sources. Dense lights, streamed occluders and moving characters need measured quality tiers.                                                                                                                                               |
| Gameplay and animation       | Stage Systems host optional addons. Rapier 2D/3D supplies fixed stepping, queries, character movement and native snapshots. Animation has clips, 1D blend trees, layers, masks and markers. [System host](../src/core/StageSystem.ts) · [Physics conformance](../test/spec/physics/RapierConformance.test.ts) · [Animation tests](../test/spec/animation/Animation.test.ts).                             | A physics restore advances the handle generation. Player pose saves use stable scene/node IDs within one deployment revision. Physics rollback, replay journals and root-motion ownership remain open. [Physics world](../addon-physics/src/PhysicsWorld.ts) · [Animation boundaries](./ANIMATION_SYSTEM.md#migration-and-boundaries).                                                                  |
| Presentation and tools       | Sprites, text and UI picking, optional Live2D, CPU/GPU/stateless particles and spatial audio exist. Studio has prefabs, timelines, worker scripts, collaboration and static Player export. [2D](./2D_RENDERING.md) · [Live2D](./LIVE2D.md) · [Particles](./PARTICLE_SYSTEM.md) · [Audio](./AUDIO.md) · [Export test](../test/ui/player-export.spec.ts).                                                  | The Player shares the play controller and exposes a bounded subset of physics, local emitters and PCM audio. Fixed-step actions support keyboard, standard gamepad and Player touch controls. Per-scene streaming and optional checkpoints now exercise those paths. [Player entry](../editor/player/main.ts) · [Player contract](./PLAYER.md).                                                         |

## 1. Fit a playable frame

The November 29 candidate at `07b2130c` used one rigid material/geometry bucket at 320 × 180 on an
M3 Max. Across three fresh processes, 100,000 static and 10,000 moving objects with 256 lights took
a pooled **105.62 ms median CPU render/submit**, including **89.22 ms graph recording**. Graph
compilation took about **0.07 ms**. The **5.70 ms** median sum of 24 GPU passes excludes uploads
outside passes, gaps and presentation. The fixture issued two indirect draws and the final readbacks
found all 110,000 objects visible. These measurements isolate a CPU problem even at low resolution.
Independent budget review and enrollment are open.
[Candidate, sample counts and digest](./validation/RENDERING_2026-11-29.md#gpu-scene-scale-candidate-2026-11-29)
· [Measurement boundaries](./ENGINEERING.md#gpu-scene-scale-measurements).

1. **CPU recording.** The first optimization avoids redundant walks in fully GPU-managed scenes. A
   local before/after capture reduced median render/submit from 101.81 to 70.83 ms on the 110k
   workload with identical final pixels and draw counts. Independent cross-commit enrollment and
   investigation of remaining recording cost are open.
   [Recording experiment](./MODERN_WEBGPU_RENDERING_ROADMAP.md#cpu-recording-and-visibility).
2. **Playable reference.** The courier uses a collision-constrained Rapier movement command. A keyed
   action opens a physical gate and triggers its sound. The player can cross into the courtyard,
   reload there and return to the open gate. The Studio play controller and exported game share
   fixed-step movement. [Implementation](../editor/lantern-passage.ts) ·
   [Export and replay fixture](../test/ui/player-export.spec.ts).
3. **Establish device budgets on that level.** Proposed starting targets are 30 Hz at 1280 × 720
   output on a named mobile device and 60 Hz at 1920 × 1080 on a named desktop. Record browser,
   adapter, power state, internal scale, quality settings and the route. Use 33.3/16.7 ms as
   candidate P95 frame-interval targets. Report CPU update and recording, GPU passes, missed frames
   and sustained-run drift separately. For a first cold-start test, propose a 5-second budget from
   navigation to the first displayed response to input over 10 Mbit/s with 100 ms round-trip latency
   and an empty cache. Activate Start as soon as it is available and timestamp that gesture in the
   trace. Review these targets and set memory and image-error budgets with the first device
   captures.

## 2. Cook and stream a playable world

The v2 export now cooks scene dependency closures and content-hashed files for static HTTP hosting.
The Player fetches its starting scene, can prefetch one destination, and checks the size and hash of
incoming content. Scripts, colliders and rendering resources activate at the scene boundary. The
editable ZIP and the v1 Player read path remain supported. The asset addon now selects independent
visual cell detail by projected error and maintains full coarse proxies under load pressure.
Continuous gameplay activation and shared residency across cells remain open.
[Player startup](../editor/player/main.ts) · [Runtime content](../editor/player-content.ts).

- **Build the content pipeline.** Start with GLB, KTX2, rigid meshlet pages, collision geometry and
  material variants. Produce a versioned dependency manifest with content hashes, coarse startup
  assets and optional detail chunks. Reuse the meshoptimizer cooker, asset leases and Clustered
  warmup manifest. Rebuilding the same inputs should reproduce the outputs. Editing one material
  should invalidate only dependent artifacts. Track download bytes, decode time, first-use shader
  hitches and peak CPU/GPU ownership on cold and warm starts.
  [Existing cooker](../scripts/geometry/meshlet-cooker.ts) ·
  [Asset contracts](./ASSET_STREAMING.md).
- **Extend cell streaming to gameplay.** Camera-driven detail selection with hysteresis, concurrent
  cell loads, cancellation and persistent coarse proxies is available in the
  [asset addon](./ASSET_STREAMING.md#continuous-world-cell-detail). Couple gameplay prefetch demand
  to those visual cells. WebGPU refines eligible geometry through the resident meshlet arena.
  Portable Forward uses ordinary LOD meshes. Give actors, collisions, navigation data and saves
  stable IDs independent of render residency. Test a slow connection, a teleport, a failed or stale
  request, an unload/revisit and device recovery. A door that was opened must stay open, the player
  must retain a walkable floor and the scene must stay within declared download, decode, upload and
  residency limits.
  [World geometry work](./MODERN_WEBGPU_RENDERING_ROADMAP.md#streamed-geometry-and-world-visibility).
- **Complete the first game save.** Extend the fixed-step command path with authored trigger events,
  stable entity references and a versioned checkpoint. Physics P5 contributes cooked colliders,
  bounded cache ownership and a replayable mutation subset. Replay the input trace in each pinned
  adapter/build, reload an older save and restore twice across a cell change. Compare gameplay
  events and poses at fixed ticks, including failures partway through a load. Keep render histories
  and transient native handles outside persistent state.
  [Physics P5](./PHYSICS_IMPLEMENTATION_PLAN.md#p5--content-and-rollback) ·
  [Play controller](../editor/play-controller.ts).

## 3. Spend the frame budget on visible quality

Lantern Passage now supplies the common route. On the M3 Max the final 1080p export measured
10.64–11.10 ms P95 between canvas submissions across Forward, TAA and TAA + SSGI. At 10 Mbit/s and
100 ms RTT, the first visible Forward movement was captured at 8.199 s with identity transfer and
4.012 s with gzip. On the six-vertex pennant, compute reuse did not show a repeatable frame-time
advantage over vertex deformation. Mobile device and sustained display pacing remain open.
[Archive digest, route, comparisons and timing boundaries](./validation/LANTERN_PASSAGE_2026-12-01.md).

| Investment                   | Proposed delivery                                                                                                                                                                                                | Decision on the reference level                                                                                                                                                                                                                                                                                   |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Light and shadow scalability | Baked cell lighting, Player streaming and rolling WebGPU probe refresh are available. Measure physical-device budgets and explore local shadow updates by receiver coverage.                                     | Walk from sunlight into the room, open the door and move a local light. Compare indirect response, shadow staleness, transition time, atlas/probe memory and P95 cost against today's lightmaps, probes, CSM and DDGI. [Lighting plan](./MODERN_WEBGPU_RENDERING_ROADMAP.md#lighting-shadows-and-reflections).    |
| Temporal reconstruction      | Improve exposure transitions, disocclusion and thin animated detail using the existing motion/reactive contract. Publish quality and history-memory settings per output size.                                    | Compare recorded sequences at fixed render scales against a higher-resolution reference. Measure trail length after occlusion, edge flicker over time and bytes per output pixel alongside frame cost. [Temporal plan](./MODERN_WEBGPU_RENDERING_ROADMAP.md#temporal-quality-and-materials).                      |
| Characters                   | Author locomotion states and root motion with explicit animation/physics ownership. Add significance-based pose update rates. Prototype compute deformation (DEFORM0) for characters rendered in several passes. | Start with one hero and progressively add visible characters. Keep feet, contacts, motion vectors and shadows aligned. Measure animation CPU, GPU skinning, repeated draws and cache bytes at the point where compute reuse pays. [Deformation plan](./MODERN_WEBGPU_RENDERING_ROADMAP.md#character-deformation). |
| Art direction                | Cook bounded material recipes and variant lists for the level. Give artists a preview of opaque, masked, thin and translucent material costs.                                                                    | A material edited in Studio round-trips through the export with matching pixels and pass participation. Report permutations, cold compilation and overdraw. Add another shading model when authored content needs it. [Material system](./MATERIAL_SYSTEM.md).                                                    |

### Editor development

Studio and Player now support authored point/spot lights and shadows, as well as fixed-output
Forward, TAA and SSGI comparison presets. The default viewport uses Forward. Persisted
capability-aware Clustered configurations and automatic material bucket cooking are follow-ups.
[Viewport creation](../editor/viewport.ts) · [Player manifest](../editor/player-manifest.ts).

Expose cell boundaries, proxy error, asset dependencies, variant warmup, frame timings and residency
in the editor where an artist can act on them. A designer should be able to locate an expensive
asset, edit it, rebuild its dependants and see the difference in the exported game. Keep project
data versioned and edits validated and undoable. Reuse those operations for scriptable tooling. The
export test should continue to exercise root and subdirectory hosting, older projects and recovery
on both backends. [Studio evidence](./EDITOR.md#release-candidate-evidence--2026-10-05) ·
[Player evidence](./PLAYER.md#validation-status).

### Path-traced previews

The [MuTracer addon](./MUTRACER.md) supports posed meshes and explicit native overrides in the
WebGPU checkout. Remaining work includes automatic conversion for compressed texture sources and
rotated UV transforms, plus longer GPU memory measurements across scene replacement.

### Audio extensions

Carry the existing mixer, voice budgets and streaming runtime into authored Player components as the
level requires them. Measure first sound after user activation, mobile interruption/resume, voice
pressure and teardown on physical devices. Pair effect and sound events with the same fixed-step
gameplay IDs so replay has an explicit policy for one-shot cues. Particle P6 already supplies
schema, preview and baking. GPU checkpoints, a visual graph editor, and AudioWorklet DSP each need a
specific effect or authoring workflow and a separate resource budget.
[Audio validation](./validation/AUDIO_2026-10-04.md) ·
[Particle authoring](./PARTICLE_SYSTEM.md#external-authoring-and-preview).

## Research after the first game

- **Terrain, foliage and procedural placement.** [Windmere](./OUTDOOR_RENDERING.md) uses resident
  heightfield tiles, seed-based vegetation batches, vertex wind and distance LOD. Extend this to
  independently cooked cells with editable overrides, test wind and shadow continuity across a
  streaming boundary and measure cold download, overdraw and memory on mobile. Further work includes
  multi-level water, independent transparent motion and Clustered camera effects.
- **Navigation and networked play.** A patrol through the door is a first use for cooked navigation
  tiles, path queries and a bounded agent update budget. An authoritative two-client interaction is
  a separate experiment after stable IDs, commands and checkpoint replay work. Measure correction
  under latency and packet loss before committing to prediction or a public replication API.
- **Higher-end rendering.** Hierarchical cluster selection, virtual texturing, sampled many-light
  shading and offscreen specular tracing each have a cheaper reference path and a condition for
  promotion. Revisit them when a measured content limit justifies the additional state.
  [Rendering research decisions](./MODERN_WEBGPU_RENDERING_ROADMAP.md#research-decisions).

## What to take from Unreal Engine

- **Scalable lighting.** UE 5.8 shipped MegaLights as production-ready and introduced Lumen Lite
  with occlusion-aware irradiance fields. The applicable questions for Hilo3D are how many lights
  can change in one frame and how cheaply moving objects can receive indirect light. Clustered
  lists, a stable shadow atlas and budgeted probe updates give us measurable starting points on
  WebGPU.
  [Epic's UE 5.8 release](https://www.unrealengine.com/news/unreal-engine-5-8-is-now-available).
- **World-scale detail starts in the cooker.** Unreal's World Partition HLOD keeps distant cells
  visible with proxy meshes and materials. UE 5.8 also explored mesh terrain and procedural
  vegetation. Hilo3D can first export a complete proxy, stream finer geometry, and keep gameplay
  state independent of what is drawn.
  [World Partition HLOD](https://dev.epicgames.com/documentation/unreal-engine/world-partition-hierarchical-level-of-detail-in-unreal-engine)
  · [UE 5.8 worldbuilding](https://www.unrealengine.com/news/unreal-engine-5-8-is-now-available).
- **Browser delivery and inspectable tools.** Epic's November UE 5.9 Preview describes its
  WebAssembly/WebGPU target as experimental and based on the mobile renderer. The November UE6
  update describes a future modular scene model and wider access to editor operations. For Hilo3D
  the near-term payoff is a smaller first playable download and a versioned Studio edit that can be
  validated, replayed and exported using TypeScript.
  [UE 5.9 Preview announcement](https://forums.unrealengine.com/t/preview-2-unreal-engine-5-9-preview/2852840)
  ·
  [Epic's UE6 direction](https://www.unrealengine.com/news/an-update-on-blueprints-and-the-path-to-ue6).

## Performance and release evidence

| Open gate                           | Evidence that closes it                                                                                                                                                                                                                                                                                                                                                                                                            |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PERF-G0/L0 and PERF-SRP             | Independently review comparable clean-commit frame distributions on the enrolled rig, including pixels, CPU work, GPU passes, allocations and uploads. The scale candidate exists. SRP has separate Forward, post-process, custom, material-switch and renderer-list workloads. [Scale protocol](./ENGINEERING.md#gpu-scene-scale-measurements) · [SRP comparison](../benchmarks/srp/README.md).                                   |
| A0/M0 and PERF-S0                   | Measure cold/teleport residency, bandwidth and frame stalls with real compressed content. Stress rapid camera motion and caster churn at fixed shadow quality. Review DDGI CPU copies, shadow visibility capacity, stale/deferred pages and complete geometry fallback. [Geometry pressure](./MESHLET_GEOMETRY.md#cpu-extraction-and-shadow-pressure-diagnostics) · [Shadow fixture](../test/ui/shadow-residency-sanctum.spec.ts). |
| PERF-GI0 and combined image quality | Run the isolated DDGI candidate collector on committed content. Review update latency, noise/leaks, memory and per-pass time. Exercise GI, shadowed froxels, probes, decals, transparency and SSS on their supported combinations. [DDGI protocol](../benchmarks/ddgi/README.md) · [Dated rendering records](./validation/RENDERING_2026-11-29.md).                                                                                |
| Release and deployment              | Run affected browser groups, real canvas presentation, recovery and static Player exports. Expand the reference level to Safari/WebKit, Firefox and physical mobile devices. Record the device/browser and actual checks for each release. Use the existing release matrix and independent immutable performance protocol. [Engineering](./ENGINEERING.md) · [RHI baselines](../benchmarks/rhi/README.md).                         |

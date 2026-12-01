# Rendering validation records, October–November 2026

These records preserve the workloads, commits, executed checks and limitations reported at the dates
shown. Current priorities and open performance gates live in the
[engine roadmap](../ROADMAP.md#performance-and-release-evidence).

## GPU Scene scale candidate, 2026-11-29

The [PERF-G0/L0 collector](../ENGINEERING.md#gpu-scene-scale-measurements) ran on clean commit
`07b2130c4f07d6f00962837d3a36a31dd984e849` with Apple M3 Max, Metal driver 26.2 and Chromium
149.0.7827.55. Each of three fresh processes produced 120 measured frames after 64 warmup frames.
All 360 frames moved 10,000 objects and issued two indirect draws. All three final readbacks found
110,000 visible objects, zero fallbacks, 256 lights and zero cluster overflow. The final canvas
pixels matched across rounds.

| Measurement                            | Round 1 median | Round 2 median | Round 3 median | Pooled median | Pooled P95 |
| -------------------------------------- | -------------: | -------------: | -------------: | ------------: | ---------: |
| CPU render and submit (ms)             |         105.11 |         105.53 |         106.78 |        105.62 |     110.23 |
| Graph recording within CPU render (ms) |          88.68 |          88.95 |          90.46 |         89.22 |      93.78 |
| Sum of 24 GPU passes (ms)              |           5.47 |           5.73 |           5.72 |          5.70 |      10.54 |

The 2026-12-01 review of the retained raw candidate also found a pooled median of 0.070 ms and P95
of 0.085 ms for graph compilation within CPU render/submit.

Each measured submission staged 2,079,864 bytes. The live owned resource estimate was 63,574,368
bytes, including 33,685,504 bytes of retained upload pages. The raw candidate has SHA-256
`965afeed7e6b0f7c67135f15ae4145cbd7762e4f8f49ea2b88205ca101610595`. Review of budgets and baseline
enrollment remain open.

A separate Chromium CPU profile during steady-state frames 64–168 found 2,919 of 7,400 samples with
engine frames on the stack inside `prepareAddonRendererResources`, `hasGPUSceneParticipants` or
`recordGPUSceneParticipants`. This scene has no addon render participants. The next experiment is to
reuse participant discovery across these traversals and compare clean commits on the same protocol,
including coverage for actual addon participants and per-view visibility.

## Render Graph reuse, 2026-11-09

RG1 acceptance, 2026-11-09: bounded submitted schedule caching, compatible transient-texture reuse
and memory/copy diagnostics passed the focused 300-test selection, architecture/RHI, real canvas,
complete affected WebGL2 groups (123), complete software WebGPU (38), native STRATA (4), and
static/API/package contracts. The
[SRP validation record](../../benchmarks/srp/README.md#local-validation-2026-11-09) separates
measured local improvements and unchanged pixels from outstanding independent physical baseline
enrollment. Default whole-frame CPU did not improve consistently; full `validate`, coverage and the
full native-device matrix remain separate gates.

## Meshlet and geometry streaming, 2026-10-28

The bounded M0 implementation adds versioned single-material rigid group LOD pages, an offline
meshoptimizer cooker, strict page validation, CPU page leases and a renderer-local geometry arena.
The existing Clustered pipeline performs GPU page/LOD selection, cluster culling, bounded material
compaction and vertex pulling while retaining ordinary complete-object fallback. See
[the current contract](../MESHLET_GEOMETRY.md) for supported formats, ownership and validation.

The 2026-10-29 [STRATA showcase](../STRATA_SHOWCASE.md) adds original Blender-authored content,
distance-driven page demand, coarse/adaptive comparisons and software/native browser lifecycle
coverage. Real assets extended validation to near-flat Float32 cone bounds and opaque textured
shadow casters. Its content/residency counters remain separate from enrolled performance evidence.

Follow-up work includes compressed page transport, HTTP ranges, implicit camera-driven page demand,
a hierarchical cluster DAG, wider vertex/deformation/material coverage, combined ray/shadow pressure
evidence and independently enrolled physical performance. The current correctness fixtures do not
establish scene-scale frame times, bandwidth savings or mobile memory budgets.

## Render Graph, SRP and examples review, 2026-10-20

Render Graph review, 2026-10-20: dense subresource hazards, per-compilation access validation
caches, idle-only transient lookup and graph-wide imported identities are implemented. Local
CPU/fake-RHI regressions cover these paths; the real WebGL2/WebGPU import-integration, renderer
architecture and RHI gates remain evidence pending because the review environment rejects local
browser-server listening (`EPERM`). Run those gates on an enabled browser runner before release. The
synthetic compiler timing comparison is local diagnostic evidence only. RG1 follow-up on 2026-11-09
implements submitted structural schedule caching, compatible in-frame transient texture reuse and
estimated peak-budget reporting. The [SRP protocol](../../benchmarks/srp/README.md) owns new
capture/comparison commands; historical EPERM records above are not current-run results.

SRP review, 2026-10-20: lifecycle/initialization ownership, feature callback completion,
texture-view usage aggregation, persistent/history transactions and bind-group invalidation are
implemented with passing CPU/fake-RHI regressions. Optional Forward hook dispatch, execute-facade
preparation, frame-touched resource bookkeeping, live-pass compute uniform preparation and
bind-group cache hits remove avoidable work. This does not complete PERF-SRP: the dedicated
cross-commit timing/allocation protocol and real WebGL2/WebGPU browser evidence remain pending; the
current browser runner and package consumer check fail to listen with `EPERM`. Static checks and
CPU/fake-RHI regressions do not replace those gates.

Examples review, 2026-10-20: the catalog is reduced to 96 distinct scenes, with duplicate teaching
coverage moved into retained entries. Page suspension/teardown, asynchronous replacement/readback
guards and bounded UI/upload updates are implemented. Node lifecycle/catalog contracts and static
checks do not replace browser acceptance: complete affected WebGL2 groups, WebGPU rendering and
custom-shader compile/translation/pixel parity must run on a browser-enabled runner. The current
environment rejects the Playwright web server with `listen EPERM`; no frame-rate improvement or
visual-baseline approval is claimed. See [the catalog review](../EXAMPLE_CATALOG.md).

## Soft Matter acceptance, 2026-10-18

[Soft Matter](../SOFT_MATTER_SHOWCASE.md) supplies the maintained MAT1 art showcase: generated
concept, original editable Blender source, six runtime material batches retaining all 97,740
triangles, independent material comparisons, close views and explicit page lifecycle handling.
Implementation: `5909560dcb554390abee0a0a7982095ce0ef9bcf`; portrait light-shaper placement:
`a867e5f41890608432aaf2cf1d8b85e002b56ee6`.

The scene exposed a shared multi-pass cache defect, corrected in
`d52e651815b284a5dd6159d6e2fe23f3b95a87a3`. Mesh Shader ownership now retains bounded role/context
variants instead of evicting the preceding pass. With the same two-frame warmup, the old regression
created 22 extra WebGL2 shader modules or 11 WebGPU pipelines on the next frame; the fixed steady
frames create no extra modules, pipelines or programs. Actual pixels, data updates, new topology,
shared ownership, bounded eviction, detach and device recovery accompany the counter assertions.

Executed commands and results for the correction and showcase:

- Documented four-shard `vitest run --coverage --maxWorkers=1 --shard=N/4` protocol followed by
  `vitest --merge-reports=reports/vitest-soft-matter --coverage`: **298 files / 2723 tests passed**.
  Global coverage: statements **84.22%**, branches **74.42%**, functions **88.93%**, lines
  **85.87%**.
- Targeted mesh/cache regressions: **91 passed**. `test:render:architecture`: **150 passed**.
  `test:rhi`: **224 portable plus 3 native-RHI passed**; the software adapter's optional
  `shader-f16` case was skipped, as in the preceding MAT1 acceptance.
- `test:webgpu`: **33 passed**; `test:webgpu:native`: **27 passed**; `test:visual`: **3 passed**.
- The dedicated Soft Matter Playwright spec passed **4 cases on each project**, including real
  interaction, per-sculpture on/off/restored pixels, retained/final teardown and initialization
  cancellation with an actual late GLB response. The last framing-only change reran these cases.
- Complete `CI=true HILO3D_UI_GROUP=post-processing npm run test:ui:webgl2:ci`: **11 passed**. Both
  MAT1 specs with `CI=true --project=chromium --grep @webgpu`: **4 passed**. These gates were rerun
  after the portrait adjustment. UI contracts: **34 passed**; grouping verifies **127 WebGL2 cases
  exactly once**.
- `typecheck`, `lint:built`, `format:check`, `build`, `test:types`, `api:check:built`,
  `test:package:built`, `examples:build`, `docs:check:built` and `site:build:built` passed. Site
  validation checked **73,139 internal references across 1,585 files**. Built-asset desktop close
  views and a 430×860 portrait viewport were also inspected.

Evidence is retained under `reports/soft-matter-*` and `reports/vitest-soft-matter/`. Earlier
software timeout diagnostics and Vite reload failures are not passing results. The final software
quality profile was restored after correcting ownership; no pixel threshold, retry or test skip was
used to make the scene pass. The full 267-case UI command and monolithic `validate` were not rerun
for this example-only addition and cache correction; the full unit coverage, renderer/RHI,
WebGPU/native matrices and affected complete UI group above are the executed gates. Cross-device
performance enrollment and publication remain separate, unexecuted work.

## MAT1 acceptance, 2026-10-18

Feature source: `f73da7957fdde06e2c5451c2922d43d3860d5f5a` on `codex/mat1-materials`, based on
updated `dev` commit `e9cc67d9ab0dddfcfc7c05f8a82a564561b793c3`. The reviewed contract is
[MAT1 surfaces](../MAT1_SURFACES.md). Shared [PBR materials](../../src/material/PBRMaterial.ts) and
[surface GLSL](../../src/shader/chunk/pbr_main.frag) implement cloth sheen and thin diffuse
transmission; [profile diffusion](../../src/render/postprocessing/SubsurfaceScattering.ts) supplies
the portable Forward/Clustered SSS passes.

Executed checks on this change:

| Gate                                       | Result                                                                                                                                                                                                                                                                          |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Final four-shard coverage and global merge | **297 files / 2709 tests passed**; statements 84.18%, branches 74.34%, functions 88.92%, lines 85.84%.                                                                                                                                                                          |
| Renderer architecture and RHI              | Architecture **6 files / 150 tests**; portable RHI **14 files / 224 tests**; native-RHI configuration **3 passed, 1 optional `shader-f16` case skipped** on the software adapter.                                                                                               |
| Browser matrices                           | `test:webgpu` **33 passed**; complete `test:ui` **263 passed**; `test:visual` **3 passed**, including exact first-frame backend parity.                                                                                                                                         |
| Physical GPU                               | Complete `test:webgpu:native` **23 passed**. MAT1 Forward/Clustered assert a non-fallback adapter, render 1920×1080, verify pixels/submission and observe teardown errors.                                                                                                      |
| Affected CI lanes                          | Complete `CI=true HILO3D_UI_GROUP=post-processing npm run test:ui:webgl2:ci` **9 passed**; both MAT1 WebGPU cases under `CI=true` **passed**. UI grouping verifies all **125 WebGL2 cases exactly once**; UI contracts **6 files / 34 tests passed**.                           |
| Surface/editor/player                      | Surface **2 files / 5 tests**, editor rendering **3 / 25**, editor server **3 / 17**, built Pages editor **2 browser cases**, exported Player **2 browser cases**, all passed.                                                                                                  |
| Packaging and documentation                | `build`, `editor:build`, `site:build:built`, `test:types`, `api:update` then `api:check`, `docs:check:built`, main/addon package checks, Live2D runtime build and `pack:check` passed. Installed-tarball recipes and asset-worker/WASM pixels/recovery passed on both backends. |
| Static and protocol checks                 | `typecheck`, `lint:built`, `format:check`, `check:modernity`, `test:skill` and RHI benchmark contracts (**8 files / 83 tests**) passed. Benchmark contracts are not workload performance evidence.                                                                              |

The monolithic `validate` invocation stopped when its long-lived coverage browser lost the RPC
connection before `HDRLoader.test.ts`; that invocation is **not** a passing validation result. The
[documented local four-shard protocol](../ENGINEERING.md#唯一验收入口) completed every test and
enforced the unchanged global coverage thresholds. The remaining release gates completed as separate
commands. The final coverage includes the actual custom-SRP target regressions and the
`beforeRender` activation regressions. The 33-case WebGPU and 263-case UI matrices ran earlier in
this change; the final target guard and fixture-layout correction were followed by the full native
matrix, complete affected WebGL2 CI group and both MAT1 WebGPU CI cases.

The initial native 1080p checks exposed fractional page-layout screenshot rounding (1081 captured
rows for a 1080-row canvas). Integer heading spacing fixed the fixture; the unchanged exact-size,
pixel, submission and lifecycle assertions then passed. The visual command now explicitly selects
`visual.spec.ts`, preserving all three existing visual cases while avoiding Vitest contract-file
collection. No failing case was skipped, pixel threshold relaxed, baseline replaced or retry added.

Local evidence remains in `reports/mat1-release-*`, `reports/mat1-native-release-final.log`,
`reports/mat1-native-release-final/`, `reports/vitest-mat1-release/` and the earlier
`reports/mat1-gate-*` logs. The original interrupted run is retained at
`/tmp/hilo-mat1-validate.log`. CI group timings remain under `reports/ui-timings/` and
`reports/mat1-ci-webgpu-timings/`.

This closes the bounded MAT1 functional implementation and local release-check slice. SSS remains
opaque/masked, full-viewport and explicitly budgeted; dynamic-probe capture of active SSS content,
compact GPU Scene MAT1 records and MAT1 ray-contributor BSDFs remain outside the contract. Other
physical-device matrices, enrolled cross-commit performance/memory budgets and registry publication
were not executed and are not implied by these results.

## Rendering acceptance, 2026-10-13

Feature source: `86723c2177e1d9faec52053bfc39ecc20c53e3f5` on `codex/rendering-production`. The
reviewed contracts are [dynamic GI](../DYNAMIC_GLOBAL_ILLUMINATION.md),
[volumetrics](../VOLUMETRIC_LIGHTING.md), [decals](../PBR_DECALS.md) and
[transparency](../TRANSPARENCY.md). Combined pixels, interactivity and post-teardown error
observation are exercised by `test/ui/rendering-production.spec.ts`; the corresponding renderer
tests cover resource transactions, actual backend pixels, shader translation and device/context
recovery.

| Capability            | Implementation                                                                                                                             | Executable coverage                                                                                                                                                                                                                                                                                  |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GI assets             | [Scene collection](../../src/render/gi/RayTracingScene.ts), [texture atlas](../../src/render/gi/SceneTextureAtlas.ts)                      | [Asset transport](../../test/spec/renderer/DynamicGlobalIlluminationAssets.test.ts), [HDR/BC1 transport and recovery](../../test/spec/renderer/DynamicGIEncodedTextureTransport.test.ts), [source identity and import transactions](../../test/spec/renderer/DynamicGITextureSourceIdentity.test.ts) |
| Volumetric shadows    | [Froxel lighting](../../src/render/postprocessing/VolumetricLighting.ts), [caster bounds](../../src/render/renderer/ShadowCasterBounds.ts) | [Volume/shadow pixels](../../test/spec/renderer/VolumetricLighting.test.ts), [deformed bounds](../../test/spec/renderer/ShadowCasterBounds.test.ts)                                                                                                                                                  |
| Decals                | [Projector](../../src/render/decals/DecalProjector.ts), [material binding](../../src/render/decals/DecalMaterialBinding.ts)                | [Dual-backend decals](../../test/spec/renderer/PBRDecals.test.ts)                                                                                                                                                                                                                                    |
| Weighted transparency | [Shared controller](../../src/render/pipeline/WeightedBlendedTransparency.ts)                                                              | [Composition/lifecycle](../../test/spec/renderer/WeightedBlendedTransparency.test.ts), [HDR and faint layers](../../test/spec/renderer/WeightedBlendedPrecision.test.ts)                                                                                                                             |
| SSR correction        | [Production filters](../../src/render/postprocessing/ScreenSpaceReflections.ts)                                                            | [Coverage and energy](../../test/spec/renderer/ScreenSpaceReflectionSpatialFilter.test.ts), [unchanged browser gates](../../test/ui/screen-space-reflections.spec.ts)                                                                                                                                |

Executed on the macOS development rig with npm 10.9.4:

- Four serial `vitest run --coverage --maxWorkers=1 --shard=N/4` runs and the normal
  `vitest --merge-reports=reports/vitest-final --coverage` gate on final source `d49daf14`: **279
  files / 2,529 tests passed**. Statements 84.01%, branches 73.94%, functions 88.73%, lines 85.70%;
  unchanged global thresholds. No `GITHUB_ACTIONS` substitution was used, so the local shader/pixel
  cases remained active.
- `test:webgpu:native`: **13 passed**, including the 110k-object workload, Sponza camera tour,
  volumetric lighting, Atelier GI and the combined production fixture. This is physical-GPU
  correctness evidence, not benchmark timing evidence.
- Final `CI=true npm run test:webgpu` on the SSR-corrected source: **26 passed** in 10.5 minutes.
  `reports/rendering-final-webgpu.log` retains the complete aggregate run; no assertion, retry or
  threshold was relaxed.
- `test:ui:contract`: **6 files / 34 tests passed**. UI grouping still schedules all 123 WebGL2
  cases exactly once.
- `build` including addons, `examples:build`, `typecheck`, `lint:built`, `format:check`,
  `docs:check:built`, `test:types`, `api:update` then `api:check`, `check:modernity`, `test:skill`
  and the UI grouping check passed. The generated API report also records the new reserved uniform
  bindings 11/12 and the custom-binding start at 13.

SSR follow-up source: `6bc7bd57263e28bf776948a7ad474ac00436df38`. The initial full WebGPU run passed
25 cases and reproduced the inherited rapid-orbit failure (`1.129689578714 > 1`). It was traced to
spatial confidence reconstruction, not reprojection: disabling either SSR or TAA history
independently still reproduced it. The correction includes valid miss pixels in the coverage kernel
and preserves confidence-premultiplied energy. All four unchanged Afterimage browser tests then
passed on software WebGPU and native Metal, including the original rapid-orbit threshold. Three new
real-GPU production-filter regressions and the four existing trace/history/miss cases passed;
TypeScript, focused lint/format, fresh package builds, API and documentation checks also passed. The
interrupted intermediate attempt is not acceptance evidence.

Compressed-source recovery follow-up: `d49daf14520632287d621bafd2a782a60ec62223`. Real RGBA16F and
BC1-sRGB transport comparisons exposed a software-WebGPU cold-recovery failure: the restored source
texture was correct but direct compressed compute sampling left the atlas empty. A shared raster
normalization into RGBA32F resolves this while retaining the original recovery assertions. The final
source passed **67 related software-GPU/controller checks across eight files**, plus **four
encoded-texture/directional/recovery checks on a verified non-fallback Metal adapter**. These
include both raster backends' asymmetric image rows, HDR energy equivalence, sRGB negative controls,
GI-off isolation, stable zero-pass behavior and discard/retry. Fresh build, API, installed package
consumers, TypeScript, focused lint/format and TypeDoc checks passed after this change.
`reports/rendering-gi-normalization-final-checks.txt` indexes the exact commands and logs. Earlier
failed diagnostic attempts remain retained, and no failing case was moved out of the software lane.

The final `test:rhi` run passed 217 portable checks and three native-RHI checks; its optional
`shader-f16` compute case was skipped because the software adapter lacks that feature.
`test:package:built` passed publishing/type resolution checks, installed-tarball recipe compilation,
audio and Live2D consumers, and asset-worker/WASM pixels plus recovery on both backends. These
checks used the fresh build after the SSR correction.

The complete affected `csm`, `post-processing` and `chromatic` UI groups passed on both WebGL2 and
WebGPU: **3 + 8 + 2 cases per backend, 26 total**. WebGL2 used
`CI=true HILO3D_UI_GROUP=<group> npm run test:ui:webgl2:ci`; WebGPU used the same group filters and
CI browser configuration with the corresponding Playwright files. Original screenshot thresholds,
interaction checks and group membership were preserved. Each group's result, elapsed time and
retained artifacts remain separate under `reports/rendering-ui-*`.

A final seven-case browser selection also passed after the SSR correction: model replacement,
layered PBR lobe switches and Khronos material asset switches on both backends, plus the complete
high-end transparent/particle/recovery fixture. Its source files were `runtime-parity.spec.ts` and
`webgpu.spec.ts`; `reports/rendering-final-material-parity.log` retains the exact selected titles.

The complete project `validate`/`validate:ci` and every catalog/editor/physics/visual browser lane
were not rerun as a release matrix for this rendering change; the executed lanes above are the
acceptance record. Broader compressed/HDR format combinations and additional physical devices still
need their own format/device matrix; source capability support is not that evidence.

Local command logs and retained native/portable screenshots live under ignored `reports/`; they are
not immutable benchmark snapshots. A failed earlier monolithic coverage attempt disconnected its
browser; only the complete merged four-shard result above closes that coverage gate. Formal DDGI
candidate collection still requires confirmed GPU isolation and independent review; no existing
benchmark baseline was overwritten or enrolled by these functional runs.

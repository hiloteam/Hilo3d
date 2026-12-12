# Baked cell lighting measurements, 2026-12-02

WebGL2 and WebGPU returned identical sampled RGB values at both ends of a two-cell crossing, at the
border and behind a thin partition on an Apple M3 Max. On a white moving receiver, switching
directly from the warm cell to the cool cell changed a channel by 191 of 255 in one step. Keeping
both cells resident reduced the largest step to 2 with coarse probes and 8 with full probes.
[Renderer contract](../BAKED_CELL_LIGHTING.md).

## Image controls

The portable Forward pipeline drew a white dielectric PBR plane facing the camera into a 321 × 181
RGBA8 target, with a fixed camera-relative receiver pose, no direct lights, no multisampling and no
temporal effects. Mesh and camera moved together along world X. Every color below is the center
pixel read after a real frame. Channel values are RGBA8 output codes from 0 to 255. The diagnostic
used the production CPU baker for both controls.
[Workload and assertions](../../test/performance/fixtures/cell-lighting-route.ts).

- **Cell crossing.** Two four-unit-wide cells had different constant linear sky radiance, warm (0.8,
  0.02, 0.02) and cool (0.02, 0.02, 0.8). With both resident, the receiver read (196, 5, 5) at X =
  −2, (100, 5, 100) at X = 0 and (5, 5, 196) at X = 2. The sweep measured the largest absolute
  change in any RGB channel between adjacent positions, 1/64 world unit apart, from X = −1 through
  +1. The hard-switch control used the warm cell alone at −1/128 and the cool cell alone at +1/128.
  Each tier blends over half its probe spacing on either side, so the denser grid produces a
  narrower transition.
- **Thin wall.** An emissive red panel at X = −2 and a two-sided, zero-thickness black partition at
  X = 0 each consisted of two triangles. A black sky, a 12-unit ray limit and 128 deterministic bake
  rays per probe isolated energy from the panel. The lit-side pixel at X = −1/32 was red. At X =
  +1/32 the axial blockers removed its red contribution. Replacing the six blocker distances by 12
  while keeping every baked irradiance value fixed restored the leak. This test exercises an
  axis-aligned wall. Oblique and sub-grid blockers have a different sampling error.

| Probes per cell | Two-cell atlas bytes | Two-cell JSON bytes | Largest blended step | Hard-switch step | Lit / blocked / unrestricted red |
| --------------- | -------------------: | ------------------: | -------------------: | ---------------: | -------------------------------: |
| 2 × 2 × 2       |                  776 |               6,294 |                    2 |              191 |                     113 / 0 / 55 |
| 8 × 5 × 5       |               20,488 |             151,446 |                    8 |              191 |                     102 / 0 / 40 |

Atlas bytes include padded rows and one eight-byte empty texture. The shared std140 block adds 96
bytes. The JSON column counts the uncompressed UTF-8 encoding of the two probe-only assets. Static
charts, native allocation padding, retired resources, CPU copies and HTTP overhead require separate
accounting. [Atlas packing](../../src/render/lighting/BakedLightingField.ts).

## Frame timings

Each backend started a fresh headless Chromium 149.0.7827.55 process on Darwin arm64 25.2.0, macOS
26.2, with the physical Apple M3 Max GPU and Metal driver Apple 26.2. Per tier, 24 warmup frames
preceded 96 measured frames going from X = −2 to +2. The renderer waited for completion after each
frame. Timed frames excluded baking, texture replacement and pixel readback. CPU render/submit
covers the synchronous call to render the target. Graph recording is an internal subset. The WebGPU
column sums resolved render/compute pass timestamps for each submitted frame. The timing omits
inter-pass gaps, fence waits and presentation. WebGL2 reported CPU measurements.

| Backend and tier | CPU render/submit P95, ms | Graph recording P95, ms | GPU pass sum P95, ms |
| ---------------- | ------------------------: | ----------------------: | -------------------: |
| WebGL2 coarse    |                     0.930 |                   0.185 |                    — |
| WebGL2 full      |                     0.850 |                   0.145 |                    — |
| WebGPU coarse    |                     0.990 |                   0.360 |                0.250 |
| WebGPU full      |                     0.930 |                   0.330 |                0.153 |

P95 uses sample 92 in ascending order. Grid spacing changes the fraction of on-screen pixels that
sample both cells. The full tier followed the coarse tier in each process. These short, one-mesh
runs shared the host with other validation, including software-browser checks, and used uncontrolled
thermal and power conditions. They establish desktop execution and pixel parity. Playable-level
frame pacing, sustained mobile budgets and independently enrolled cross-commit performance remain
open.

## Repeat the capture

From the repository root on macOS with Playwright Chromium installed, pass a fresh output path. The
collector refuses a software GPU and writes raw per-frame samples and image controls.

```sh
node_modules/.bin/jiti scripts/performance/measure-cell-lighting.ts reports/cell-lighting/repeat.json
```

This capture used the working tree based on `5cfa31ea622a32e54d6ae3996259b88a24804176`. The local
report is `reports/cell-lighting/final.json`, SHA-256
`d263c9a39a307763c5fa1223179b2ad334bf903bf4f46d1e6f00dd6f5efbb94e`.
[Collector](../../scripts/performance/measure-cell-lighting.ts).

## Dynamic convergence on WebGPU

The convergence capture used the physical Apple M3 Max and Chromium build above. The camera looked
at a matte floor in a 64 × 64 offscreen RGBA8 image. An 8 × 8 region at (28, 28) recorded all 192
RGB codes for error measurement after each of 52 submitted frames. Two separate edits changed the
indirect lighting in the region:

- An opaque black gate rose 3 m, exposing an offscreen red emissive panel to the receiver. The ray
  scene contained 36 triangles. The mean receiver RGB went from (0, 0, 0) to (162, 10, 4.11).
- A range-limited point light moved from X = −2.95 to −1.65 at Y = 1. The light illuminated the
  receiver-facing side of a red panel at X = −2.2. The receiver patch was outside its 1.35 m
  direct-light range. The 24-triangle scene changed the mean patch RGB from (0, 0, 0) to (8, 2, 1).

Each mode used a stationary 5 × 4 × 5 lattice with 64 deterministic spherical rays per updated
probe. The one-bounce diagnostic used zero hysteresis, zero propagated bounce, a black environment
and fixed probe positions. The reference updated all 100 probes, using 6,400 primary rays per
submission. The budgeted modes updated four probes, using 256 primary rays. Secondary visibility
rays depend on hit counts and the local light. A submission counts as settled when its mean absolute
RGB error is at most one display code relative to the reference's final image and all remaining
samples stay within that tolerance. The reference settled both changes on the first submission. The
gate's pre-edit error was 58.70 codes and the light's was 3.67.

The four phase columns use 50, 56, 62 and 68 warmup submissions before the same edit. This changes
the round-robin cursor while keeping the settled scene and camera fixed. The earlier candidate
prioritized the immediate source bounds. Its local capture is
`reports/cell-lighting/ddgi-convergence-phases.json`, SHA-256
`b9c542b494425199bc669c640760f794529bf18dbd963f5e397a8aea0de738b3`.

| Edit       | Probe selection at the four-probe budget | 50 warm | 56 warm | 62 warm | 68 warm |
| ---------- | ---------------------------------------- | ------: | ------: | ------: | ------: |
| Raise gate | Round-robin                              |      11 |       5 |      24 |      18 |
| Raise gate | Earlier source-only priority             |      20 |       9 |      32 |      26 |
| Raise gate | Visible dirty receiver priority          |       1 |       1 |       1 |       1 |
| Move light | Round-robin                              |      11 |       5 |      24 |      18 |
| Move light | Earlier source-only priority             |      12 |       6 |      25 |      19 |
| Move light | Visible dirty receiver priority          |       1 |       1 |       1 |       1 |

The source-only scheduler spent its reserved work nearer the door and light, delaying the probes
sampled by this floor patch. The current scheduler pads the changed bounds by one interpolation cell
and tests candidate probes against the camera frustum. It assigned two of the four updates to
priority work on the first submission. The gate patch's first-frame MAE was 0.0365 and the point
light patch matched the reference exactly. At submission 52 all final samples from every mode
matched the reference. This test covers the specified visible receiver, edit locations and lattice.
The remaining probes can take additional submissions to settle.

The final physical run also recorded a steady-clock interval around `renderToTarget()` and the
WebGPU timestamp of the DDGI compute pass. Each sample waited for submission completion before
reading pixels. CPU times exclude that wait and readback. GPU times cover the ray query and probe
integration pass; uploads, queue gaps and other passes are outside that interval. The full update
had 104 post-edit observations pooled across both edits. The two finite-budget schedules each had
416 pooled observations across both edits and four phases.

| Schedule                        | CPU render/submit P50 / P95 (ms) | GPU probe pass P50 / P95 (ms) |
| ------------------------------- | -------------------------------: | ----------------------------: |
| Full update                     |                    1.005 / 1.318 |                 0.147 / 0.151 |
| Round-robin                     |                    0.955 / 1.230 |                 0.151 / 0.171 |
| Visible dirty receiver priority |                    0.855 / 1.148 |                 0.150 / 0.161 |

These isolated passes used two small scenes, one browser process and a fixed run order. Their times
do not establish the cost of the scheduler in a larger level or its effect on display frame pacing.
To repeat the convergence capture, use a fresh output file:

```sh
node_modules/.bin/jiti scripts/performance/measure-cell-lighting.ts reports/cell-lighting/repeat-ddgi.json --dynamic
```

The final report is `reports/cell-lighting/ddgi-receiver-priority.json`, SHA-256
`1e793e08a00082b1bb5c5f646adacf7a891f55e367cdc9ccf15ed9eac35345ee`.
[Convergence workload](../../test/performance/fixtures/cell-lighting-convergence.ts) ·
[Probe scheduler](../../src/render/gi/CellProbeUpdates.ts).

## Checkout acceptance

The editor created and published Lantern Passage, then the production Player loaded the export on
WebGL2 and WebGPU. The route held one detail response while the courier walked to the closed gate,
compared two submitted images before and after detail arrived, opened the gate, entered the
courtyard and restored the checkpoint. The separate WebGPU cell-GI preset also started the actual
game scripts and presented a frame. All four Player export cases passed. The two independently
hashed, uncompressed detail JSON files totaled 44,570 bytes for the gatehouse and 43,985 for the
courtyard. [Export fixture](../../test/ui/player-export.spec.ts).

The affected WebGL2 CI run compared against fetched `origin/dev` at `5cfa31ea`. The runner recorded
the same source fingerprint before and after every group:
`6867de5a5c19a61f0b296ad133dba868bc5f6578ef78682eb12b2c576ce57ffd` (before this acceptance note).
Catalog, catalog-scenes, CSM, physics, post-processing and chromatic passed 29, 71, 3, 9, 11 and 2
cases respectively. An earlier run experienced Vite reloads during parallel development.

The 38-case WebGPU browser suite passed on an isolated SwiftShader source snapshot with HMR
disabled, including STRATA, SSR, DDGI and the Rain Tea Garden. The snapshot predates the final
receiver-priority scheduling and point-light range changes. The final targeted engine, cooker,
residency and editor suite passed 137 tests. The physical-device measurements above cover the
specified scenes and camera positions. Mobile sustained frame pacing and the complete release
aggregate remain separate validation gates.

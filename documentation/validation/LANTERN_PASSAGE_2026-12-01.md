# Lantern Passage Player measurements, 2026-12-01

The delivered ZIP recorded **10.64–11.10 ms P95** between canvas submissions across three lighting
presets on an Apple M3 Max at 1920 × 1080. With an empty HTTP cache, 10 Mbit/s and 100 ms network
latency, Forward first movement was visible by **8.199 s** over uncompressed HTTP and **4.012 s**
when the host served the same content with gzip.
[Delivered artifact measurements](#delivered-artifact-measurements).

## Artifact and setup

The production Studio export included the gate chime and courier's pennant attachment. The measured
archive has SHA-256 `a153fe65410ec59f19b4237a6ebf8b862c7a427559e6198f65cca9a5e085a152`. Source was
the working tree based on `3e15ee6b`. The collector serves entries directly from this ZIP on
loopback. Each row starts a fresh headless Chromium 149.0.7827.55 process and browser context. The
install uses Node 20.19.0 on Darwin 25.2.0. The canvas used the Apple Metal adapter (`apple`,
`metal-3`, `isFallbackAdapter=false`), driver `Apple:26.2`, and device pixel ratio 1.

The Player rendered at native 1920 × 1080 in all cases. Forward uses HDR and PBR-neutral display.
Temporal adds native-resolution TAA. Indirect also adds SSGI at 0.5 resolution per axis, six rays,
eight steps and two denoise passes. The default comparison omits the optional deformation
experiment. [Preset definitions](../../editor/render-quality.ts).

## Cold navigation and first movement

CDP disabled the HTTP cache and set both bandwidth directions to 1,250,000 B/s with 100 ms emulated
latency. The visitor activated Start as soon as the button was actionable. The collector captured
the courier region before pressing the right arrow. It recorded the first canvas submission
observing a changed courier position, and captured the same region again after movement and two
animation-frame callbacks. Every run changed more than 18,000 pixels in the region. The screenshot
completion time is an upper bound on a visible response. It includes automation and screenshot
overhead. Physical display scanout and touch latency were outside the measurement.

| HTTP and preset   | Resource body bytes | Ready (s) | Start clicked (s) | Arrow pressed (s) | Motion submitted (s) | Visible by (s) |
| ----------------- | ------------------: | --------: | ----------------: | ----------------: | -------------------: | -------------: |
| Identity Forward  |           7,475,703 |     7.593 |             7.722 |             8.031 |                8.043 |          8.142 |
| Identity Temporal |           7,475,703 |     7.740 |             7.784 |             8.144 |                8.169 |          8.247 |
| Identity Indirect |           7,475,703 |     8.029 |             8.080 |             8.471 |                8.492 |          8.613 |
| Gzip Forward      |           2,387,609 |     3.532 |             3.645 |             4.025 |                4.041 |          4.125 |

All timestamps are milliseconds from navigation in the raw report, converted to seconds here. Byte
counts sum browser Resource Timing `encodedBodySize` through the verified first movement. The
uncompressed entry JavaScript contributed 5,907,630 B and the shader compiler WASM 1,531,827 B. Gzip
reduced those to 1,852,847 B and 519,195 B respectively, with 7,475,703 decoded bytes in the Forward
case. The comparison uses gzip level 6 for representations that shrink, negotiated
`Content-Encoding: gzip`, `Vary: Accept-Encoding`, and truthful encoded content lengths. HTTP
headers, transport overhead and subsequent courtyard-prefetch traffic are outside these body totals.
The Player loads the starting scene's dependencies separately from its editable project archive.

## Rendering the route

After the input check, Restart reset the courier to the authored pose. Real keyboard input drove the
ordinary simulation and renderer through the closed gate, its scripted opening, outward travel,
portal activation and a walk in the streamed courtyard. Every run checked that the courier reached
the gate while closed, the gate actually opened, and the destination became playable. The same
waypoints controlled each route. Timing includes the scene transition and excludes the cold-start
screenshots. The `test=1` flag exposes pose assertions and `benchmark=1` disables the screenshot
harness's artificial frame pacing.

The collector times consecutive successful queue submissions that acquired the Player canvas. This
measures real CPU-side frame production. A second trace retains browser animation-frame
opportunities. Neither trace measures per-pass GPU duration or end-to-end display latency. Each
traversal lasted approximately 2.6–2.7 seconds. The second quality run reversed the tier order. Each
pair of results below lists the first and second capture.

| Preset   | Frame intervals |    P50 (ms) |      P95 (ms) |  Maximum (ms) |
| -------- | --------------: | ----------: | ------------: | ------------: |
| Forward  |       338 / 334 | 7.90 / 7.90 | 10.30 / 10.50 | 12.90 / 13.60 |
| Temporal |       338 / 345 | 7.70 / 7.50 | 10.40 / 10.30 | 14.20 / 13.30 |
| Indirect |       342 / 347 | 7.60 / 7.70 | 10.70 / 10.40 | 15.50 / 15.30 |

### Deformation on the same Forward route

Both variants render the same six-vertex pennant with a depth draw and color draw. Vertex mode
evaluates deformation for each draw. Compute mode writes the current and previous positions, normals
and tangents once. The collector counted direct dispatch calls during the traversal and tracked the
sizes of named native buffer descriptors from device creation through route end.
[Renderer feature and layout](../../editor/character-deformation.ts).

| Mode    | Frame intervals | P50 / P95 (ms) |               Direct dispatches | Named posed-buffer allocations                           |
| ------- | --------------: | -------------: | ------------------------------: | -------------------------------------------------------- |
| Vertex  |             336 |   7.80 / 10.80 |                               0 | None                                                     |
| Compute |             348 |   7.50 / 10.50 | 349 across 349 submitted frames | Five × 384 B, peak live 1,920 B, 768 B live at route end |

Both modes allocated one 96-byte rest-pose buffer and one 272-byte joint/projection buffer. The
384-byte logical output occupied multiple native allocations during the measured run. The peak is
the sum of live requested descriptor sizes, excluding driver padding and unrelated allocations.
These short runs verify reuse and quantify its cost for one attachment. Their timing difference does
not establish a crossover for character rigs or crowds.

## Repeat the capture

From the repository root on macOS with a physical WebGPU adapter and the repository's Chromium
installed, use the retained export or create a fresh one from Studio. Re-exporting changes project
identity metadata and the archive digest. The helper requires the system `unzip` command. Supply a
fresh output path for each capture.
[Collector](../../scripts/performance/measure-lantern-player.ts).

```sh
mkdir -p reports/lantern-player-repeat
archive=reports/lantern-passage/Lantern-Passage.zip
out=reports/lantern-player-repeat
node_modules/.bin/jiti scripts/performance/measure-lantern-player.ts "$archive" "$out/quality.json"
node_modules/.bin/jiti scripts/performance/measure-lantern-player.ts "$archive" "$out/reverse.json" --reverse
node_modules/.bin/jiti scripts/performance/measure-lantern-player.ts "$archive" "$out/deformation-gzip.json" --extra
```

The reported raw JSON, navigation resource entries, ordered frame timestamps and paired PNG captures
are retained locally under `reports/lantern-player-native-1080/`. Other validation was active on the
same machine during this session. Hardware thermal/power state and OS shader caches were
uncontrolled. The 16.7 ms target held for this desktop submission workload. A sustained
physical-display run, a mobile device, additional browser engines and independent clean-commit
performance enrollment remain open. [Engine targets](../ROADMAP.md) · [Player](../PLAYER.md).

## Graphics rebuild

The build preceding the Firefox audio fix has SHA-256
`c916bc0bca3a66d3a82a74299ae520258d6e9ee9a582ee2919afa87b7535d931`. Both backend exports passed the
static Player tests, including the delayed courtyard response, gate collision, portal travel,
checkpoint reload and return. The WebGL2 test also played the route in Studio before exporting. The
same collector then repeated six fresh-browser runs against this ZIP on the M3 Max. These are short
local measurements under the timing boundaries above.

| Final route              | P95 canvas submission interval (ms) | First movement visible by (s) |
| ------------------------ | ----------------------------------: | ----------------------------: |
| Forward                  |                               10.10 |                         8.119 |
| TAA                      |                               10.30 |                         8.237 |
| TAA + SSGI               |                               10.98 |                         8.597 |
| Forward, vertex pennant  |                               10.30 |                         8.177 |
| Forward, compute pennant |                               10.68 |                         8.264 |
| Forward, gzip transfer   |                               10.50 |                         4.098 |

The ZIP, raw JSON samples and before/after pixel captures are retained under
`reports/lantern-passage/final/`. The ordering of the two pennant timings reversed between exports.
Keep the general character crossover and mobile budget open. A separate 390 × 844 Chromium touch
emulation exercised actual touch-down, fixed-step movement and release on WebGL2.

## Desktop browser compatibility

The production Player archive with SHA-256
`aef92f2e6a7949185248f24836527691e59130e740e2ff00bdad273408f5cfab` exercised the listener
compatibility change on macOS 26.2. Each case opened a fresh Playwright desktop browser context with
a 960 × 540 canvas. The visitor started the engine, moved until the closed gate blocked the courier,
opened it with Space, walked through it, pressed E, and reached the playing courtyard. Before/after
captures showed the courier move. A Web Audio analyser tapped the same signal feeding the
destination, with its own output muted to prevent double playback. The gatehouse was silent before
the action. Opening the gate produced the following absolute sample peaks.

| Playwright browser    | Explicit backend | Result                                                                                                                              |
| --------------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Firefox 151.0, headed | WebGL2           | Route completed, 4,936 changed pixels in the courier crop and chime peak 0.000908.                                                  |
| Firefox 151.0, headed | WebGPU           | Route completed, 4,970 changed pixels and chime peak 0.001017.                                                                      |
| WebKit 26.5, headed   | WebGL2           | Route completed, 4,968 changed pixels and chime peak 0.005881.                                                                      |
| WebKit 26.5, headed   | WebGPU           | This build lacked `navigator.gpu` on the secure loopback origin. The explicit backend request reported that WebGPU was unavailable. |

All three completed routes had zero uncaught page errors and zero failed network requests. Firefox
reported WebGL warnings about the emulation of disabled vertex attribute zero on macOS and
implementation-dependent comparison filtering on depth textures. On WebKit, a controlled run
produced zero CSP violations during playback. Taking a Playwright screenshot triggered an inline
`style-src-elem` refusal in the isolated `about:srcdoc` script frame.

The earlier build had rendered the Firefox gatehouse but failed on Start because Firefox's
`AudioListener` exposes immediate vector setters. Its source panners expose scheduled AudioParams.
The shared listener now applies the available API for position and orientation, including changes to
the up vector. Focused coverage and the original Chromium stereo-output cases are in
[AudioSpatial](../../test/spec/audio/AudioSpatial.test.ts). The installed headless Firefox
configuration exposed no compatible WebGPU adapter in the earlier check. These are desktop
Playwright builds. Safari, iOS/Android and speaker latency remain unmeasured.

The retained per-browser assertions and screenshots for this artifact are under
`reports/lantern-player-portability/shipped-*`.

## Delivered artifact measurements

`reports/lantern-passage/shipped/Lantern-Passage.zip` has SHA-256
`aef92f2e6a7949185248f24836527691e59130e740e2ff00bdad273408f5cfab`. This is the archive used for the
desktop compatibility checks above. Running the same native WebGPU quality and deformation/gzip
collector commands against it produced the following independent, short, cold-browser runs.

| Preset and transport     | Measured frame intervals | P50 / P95 submission interval (ms) | First movement visible by (s) |
| ------------------------ | -----------------------: | ---------------------------------- | ----------------------------: |
| Forward                  |                      314 | 8.20 / 11.10                       |                         8.199 |
| TAA                      |                      314 | 8.30 / 10.64                       |                         8.183 |
| TAA + SSGI               |                      318 | 8.30 / 10.70                       |                         8.573 |
| Forward, vertex pennant  |                      314 | 8.20 / 10.80                       |                         8.164 |
| Forward, compute pennant |                      319 | 8.40 / 10.32                       |                         8.172 |
| Forward, gzip            |                      318 | 8.30 / 10.90                       |                         4.012 |

The raw JSON captures and paired images are alongside the shipped ZIP. The first graphics build,
rebuild and delivered package have separately identifiable receipts. The results support a hosted
cold-start decision for this workload. Full character-scale deformation crossover, sustained display
pacing and physical mobile measurements remain open.

## Functional acceptance

The completed affected WebGL2 run used the hosted CI settings on macOS, based on
`3e15ee6be30fa5d8128265b0c7da3b1a1fc5f5e4` with source fingerprint
`b2ab6eb5ea8eb75667733b5a90cb49aa502020b2ed2e55a6bd93e57ab4d0b20e`. All six before/after receipts
matched. Catalog, catalog-scenes, CSM, physics, post-processing and chromatic passed 27, 71, 3, 9,
11 and 2 cases respectively (123 total). The complete software WebGPU matrix passed 38 cases. The
final source matches the tested rendering, example, Studio and grouped browser test sources. The
spatial listener compatibility fix followed that snapshot. The four affected Chromium/WebGL2 piano,
gallery and editor audio-owner cases also passed on the updated source.

The final Chromium Player export suite passed four cases. Studio authoring, component lifecycle and
collaboration passed 11 browser cases. The editor, audio, deformation and scene-preparation Vitest
selection passed 246 cases. Renderer architecture, RHI, surface rendering, editor rendering,
consumer types, API reports, packed-package checks, TypeScript, lint, formatting and documentation
checks also ran. The full release aggregate and physical mobile tests remain open.

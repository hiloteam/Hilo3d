# Streamed cell lighting

The checkout supports offline diffuse lighting for static surfaces and moving PBR receivers on
WebGL2 and WebGPU. The Studio **Lantern Passage** project contains two adjacent lighting cells in
each of its separately loaded gatehouse and courtyard scenes. The courier and moving gate receive
probe lighting. The paving uses static lightmaps. Play from the gatehouse, open the gate, walk to
the exit and travel to the courtyard to exercise both kinds of transition.

## Authoring and cooking

In Studio, open the scene settings and expand **Baked cell lighting**. Add a cell, set its
world-space minimum, maximum and linear sky color, then select the static mesh and point-light
sources. Use **Rebake changed cells** and enable **Show active probes and cell bounds** to inspect
their placement and axial visibility. The bake runs in a worker and its result is an undoable scene
edit. The editable project ZIP retains the sources and bake. Publishing checks the dependencies
again and recooks changed cells in a detached export snapshot before writing its editable ZIP and
content-addressed detail files.

The Studio adapter handles transformed cubes, planar UV charts and point lights. It samples a 4 × 3
× 4 grid, using eight deterministic ray directions per location and 8 × 8 lightmaps per authored
plane. Neighboring volumes share transport inputs across an overlapping volume or face. Directional
and spot lights still provide their ordinary real-time direct lighting. Keep moving geometry out of
a static bake.

For an offline build, supply a JSON array of world-space triangle, point-light and chart inputs
matching `CellLightingBakeInput`. Call the public `bakeCellLightingWorld` in a tool, or run:

```sh
npm run lighting:bake -- cells.json build/lighting
```

Each output contains its bounds, a regular probe grid, six linear diffuse RGB values and six axial
blocker distances per probe, plus top-left RGBA8 RGBD surface charts. The CPU baker traces emissive
geometry, sky on misses and one diffuse bounce from visible point lights using a triangle BVH.
Studio point lights retain their authored range and the smooth inverse-square PBR falloff. Editing
the range invalidates their baked transport. Offline inputs may omit `range` for ideal
inverse-square attenuation, or supply zero for the unlimited runtime PBR falloff with its near-field
clamp. The static triangles selected for transport always block bake rays, independently of the
real-time shadow-map toggle. Explicit neighbor dependencies contribute geometry and lights. A
changed chart invalidates its own cell. A changed transport source also invalidates cells that list
it. The CLI verifies cached payloads and publishes the versioned manifest after writing the
content-hashed files. [Input and bake API](../src/render/lighting/BakeCellLighting.ts) ·
[File format and CPU sampler](../src/render/lighting/BakedCellLighting.ts).

## Rendering and residency

Create a shared `BakedLightingField`, call `setCells([active, neighbor])` and pass it as
`bakedLighting` to lit PBR materials. A receiver with a lightmap uses its RGBD chart. Other
receivers interpolate the visible grid corners using the surface normal and approximate blocker
distances. The two fields overlap by half a probe spacing at their borders. Outside that coverage,
ordinary PBR environment lighting applies. Probe accuracy depends on spacing and the six axial
visibility samples. Fine diagonal occluders can require denser grids or an authored cell boundary.

The field allocates one RGBA16F atlas per resident cell (six texels per probe) and reuses an
unchanged input object. It publishes a complete replacement through the normal material texture and
uniform bindings. Release the field after detaching its materials. The opt-in material uses the
portable or Clustered direct PBR path. Dynamic DDGI takes over the diffuse baseline as live probes
become valid. Static charts on these opt-in materials are excluded from ray-hit emission.
[Field lifetime](../src/render/lighting/BakedLightingField.ts) ·
[PBR shader](../src/shader/chunk/pbr_main.frag).

A Studio scene supports up to 64 authored lighting cells within the scene document budget. The
Player initially has the eight corner probes of each baked cell. It selects the camera's nearest
cell and an adjoining cell, fetches up to two full payloads (at most 2 MiB each), and checks byte
length, SHA-256, identity and bounds before replacing the coarse data. Cancelled jobs hold their
transfer slots until they settle. Failed detail leaves coarse lighting available. Leaving and
revisiting permits a retry. Geometry, gameplay state and checkpoints have independent lifetimes.
[Player content](../editor/player-content.ts) · [Residency](../editor/player-cell-residency.ts).

## Dynamic lighting on WebGPU

The optional Player quality preset `?backend=webgpu&quality=cell-gi` uses Clustered Forward+ and a
rolling, finite DDGI window. Engine callers enable `dynamicGlobalIllumination.cellUpdates` and move
its first probe with `setDynamicGlobalIlluminationOrigin()`. The origin snaps to the original probe
lattice. Overlapping world-space histories are remapped, newly exposed slots start invalid, and a
teleport clears unrelated probe data. When loading another world at the same coordinates, call
`resetDynamicGlobalIlluminationHistory()` as the Player does. Failed submissions retain the
committed origin, dirty work and scheduling cursors.

At most `maxProbesPerFrame` probes receive rays. Priority work covers newly exposed cells, the old
and new bounds of refitted surfaces and the neighborhood of changed local lights. A one-cell border
includes nearby receivers. Dirty probes in the stable camera frustum are serviced first. At least
half the budget continues sweeping background probes. A one-probe budget alternates priority and
background service. Rebuilds and general lighting changes converge through the background sweep.
Diagnostics report prioritized probes and overlapping slots. Every probe has a fixed 8 × 8
directional representation, and moving the window preserves its memory ceiling.
[Dynamic GI](./DYNAMIC_GLOBAL_ILLUMINATION.md) ·
[Rolling window tests](../test/spec/renderer/DynamicGlobalIllumination.test.ts).

## Verified image controls

On an M3 Max the two backends produced identical sampled RGB values in the moving-receiver crossing
and thin-wall controls. With a 1/64-unit step across the seam, the maximum change in one 8-bit
output channel was 191 for an abrupt switch, 2 for the two coarse fields and 8 for the two fine
fields. See the
[test geometry, device, timings and limits](./validation/CELL_LIGHTING_2026-12-02.md).

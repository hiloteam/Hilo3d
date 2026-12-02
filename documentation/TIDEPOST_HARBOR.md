# Tidepost Harbor

Tidepost Harbor is a 48 m waterfront with three adjoining HLOD cells. Open the harbor in the
examples gallery, orbit or zoom with the pointer, or select West quay, Beacon or East docks to
inspect a district. Select Tour for a continuous trip along the waterfront. Dragging, zooming,
choosing a district or stopping the tour returns control immediately. The Cell residency panel shows
the visible level and the declared detail payload in memory. It also opens the WebGPU meshlet
version of the post office roof. [Open the example](../examples/tidepost_harbor.html) ·
[Streaming contract](./ASSET_STREAMING.md#continuous-world-cell-detail).

![The original harbor design beside the Blender reconstruction](./assets/tidepost/comparison.png)

## Model and reference

The initial design sheet fixes the order of the landmarks, the three open post office arches, red
mailboat, single vermilion lighthouse stripe, three copper warehouse roofs and yellow dock crane.
The Blender model gives these elements depth on a shared quay. The roof ridges, shutters, cargo
doors, hanging loggia lanterns, iron balustrades, Fresnel lens and crane rigging are geometry. The
lighthouse has separate translucent window panes and lens prisms around an incandescent core. The
dry limestone uses a generated shell-bearing stone texture and a normal map. The quay has a
height-registered band of damp stone, algae and salt.

The water's color map includes reflections baked from the harbor geometry at the hero angle. Those
reflected shapes stay in place when orbiting. The normal and roughness maps respond to real-time
lighting. The proxy uses smaller maps over the same world coordinates. All three proxy GLBs together
occupy 3,845,888 bytes, including their water and stone maps.
[Original design sheet](./assets/tidepost/design.png) ·
[Blender hero render](./assets/tidepost/harbor.png).

Open the editable Blender file for the detailed model, its studio lighting and the named hero,
front, right and top cameras. The second scene contains the three editable coarse proxies. The scene
and proxy textures are packed. The source design is packed into the file and available in Blender's
Image Editor. [Blender project](../examples/models/Tidepost/tidepost-harbor.blend) ·
[Rendered orthographic views](./assets/tidepost/orthographic.png).

The Blender export script rebuilds the seven runtime GLBs and cell bounds from these two scenes. It
retains the separate west roof for the WebGPU meshlet path. Re-exporting the delivered model
reproduced all seven GLBs and the byte manifest exactly. Geometry edits to that roof also require
the meshlet extraction and cooking step.
[Harbor exporter](../examples/models/Tidepost/export_harbor.py) ·
[Roof extractor](../examples/models/Tidepost/extract_roof.py) ·
[Material close-ups](./assets/tidepost/details.png).

## Runtime evidence

The portable example first loads all three proxies. Its camera drives the admission of separate
detail GLBs. Moving away releases the detailed representation. Delaying or failing a detail response
leaves the proxy visible. WebGPU can also stream independent meshlet groups for the post office
roof. The Blender extractor preserves the paint palette and hard edges used by the 25,100-triangle
full-detail roof. [Cell manifest](../examples/assets/tidepost/cells.json) ·
[Roof extractor](../examples/models/Tidepost/extract_roof.py) ·
[Geometry format](./MESHLET_GEOMETRY.md).

The December 2 checks exercised the initial overview, failed detail decode, retry, pixel coverage,
wheel-driven eviction, continuous camera travel, manual tour interruption and teardown on WebGL2 and
WebGPU. A separate WebGPU case checked GPU residency while approaching and leaving the roof. Both
WebGPU cases also ran on the physical desktop adapter. The browser test compares matching views of
the rendered proxies and details. City-scale residency, mobile-device budgets and a sustained
frame-rate target remain open. [Browser cases](../test/ui/tidepost-harbor.spec.ts) ·
[Engine roadmap](./ROADMAP.md).

# @hilo/addon-mutracer

WebGPU path tracing for Hilo3D. The Stage System displays your live scene during camera motion and
refines the view after it settles. The advanced entry renders stills and frame sequences from a Hilo
hierarchy. Both use [MuTracer](https://github.com/pissang/mutracer) 0.4.0.

This workspace is unreleased. Build it with the matching Hilo3D checkout and install the addon and
core at the same exact version. The ESM entry loads MuTracer on system installation. Three.js is
unnecessary. In Vite development use `optimizeDeps: { exclude: ['@meimu/mutracer'] }` to preserve
worker, WASM and model URLs.

## Preview a scene

Create a WebGPU Stage with a single perspective or orthographic camera. Position a second canvas
above the Stage canvas with matching CSS dimensions. Use OrbitControls on the original canvas. Await
`model.ready` before adding a glTF model and retain its source images.

```ts
import { createMuTracerStageSystem, MUTRACER_STAGE_SERVICE } from '@hilo/addon-mutracer';

const system = createMuTracerStageSystem({
    canvas: overlay,
    idleDelayMs: 350,
    maxSamples: 64,
    bounces: 10,
    caustics: { lightTracing: true, photonMapping: true },
    aovs: ['centerDepth', 'id'],
    denoiser: 'oidn'
});
await stage.installSystem(system);
const preview = stage.systems.get(MUTRACER_STAGE_SERVICE);
```

Continue ticking the Stage. Watch `preview.status`, `preview.samples` and `preview.error`. Use
`preview.enabled = false` to stay in real time. With a visible result, call
`preview.setDisplay({ toneMapping: 'aces', toneMappingExposure: 1.2 })`,
`await preview.exportPNG()`, `await preview.readHDR()` or `await preview.readPixels('centerDepth')`.
Uninstall with `stage.uninstallSystem(system.descriptor.id)` or destroy the Stage after stopping its
ticker.

## Render a frame

```ts
import { createMuTracerSession, MuTracer } from '@hilo/addon-mutracer/advanced';

const glass = new MuTracer.OpenPBRMaterial({
    transmissionWeight: 1,
    transmissionColor: [0.1, 0.75, 0.6],
    transmissionDepth: 0.02,
    specularIor: 1.5,
    specularRoughness: 0.02
});
const session = await createMuTracerSession({
    root,
    camera,
    render: {
        width: 1280,
        height: 720,
        bounces: 10,
        caustics: { lightTracing: true, photonMapping: true },
        denoiser: { type: 'oidn', model: 'standard' }
    },
    adapter: {
        material: mesh => (mesh.name === 'Bottle' ? glass : undefined)
    }
});
try {
    await session.converge({ samples: 64, sampleSequenceOffset: 0 });
    const png = await session.display.toBlob(session.render);
} finally {
    session.dispose();
}
```

Provide scene lights or add an environment in `adapter.afterSync`. To access a running Stage's
engine, render, display and sync, borrow `getMuTracerRuntime(preview)`. The advanced entry also
exposes MuTracer's native namespace and the optional `loadMaterialX()` and `loadOIDN()` imports.

The main entry uses ordinary DOM types. For the advanced entry on TypeScript 6 with the built-in
WebGPU DOM types, use the bundled type root to resolve MuTracer's explicit WebGPU reference once.
Keep any other application type roots and types that you use.

```json
{
    "compilerOptions": {
        "types": [],
        "typeRoots": ["./node_modules/@hilo/addon-mutracer/types", "./node_modules/@types"]
    }
}
```

The adapter handles lit metallic-roughness PBR, retained uncompressed 2D maps, two UV sets, volume
absorption, clearcoat, anisotropy, film thickness, sheen, posed skin and morph targets. Custom
raster shaders, direct instance streams and GPU-only deformation need explicit conversion. Each
tracer owns independent GPU resources. See the
[integration notes](https://github.com/hiloteam/Hilo3d/blob/dev/documentation/MUTRACER.md) for
supported channels, limits and lifecycle. Retain the
[upstream notices](https://github.com/pissang/mutracer/blob/main/THIRD_PARTY_NOTICES.md) when
redistributing the runtime and model weights.

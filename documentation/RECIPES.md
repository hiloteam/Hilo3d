# Checked consumer recipes

These ESM TypeScript modules use only public package imports. Copy the relevant files, including
relative helpers, into a Vite project. Core scenes need only `hilo3d`; optional recipes require the
matching addons. Files are typechecked through both Bundler and NodeNext and compiled/bundled
against actual packed checkout packages by `npm run test:package`. This verifies the checkout
contract, not every npm release or browser/device. See [versions](./VERSIONS.md).

Markdown snippets are synchronized from [recipe source](../test/types/recipes/); edit the
TypeScript, then run `npm run docs:sync`. Source-link and snippet checks reject drift.

## MuTracer preview (unreleased)

Use the [WebGPU preview](./MUTRACER.md) with an overlaid canvas and one perspective or orthographic
camera. Continue ticking the Stage and use OrbitControls for navigation. Save with
`await preview.exportPNG()` after the status reaches `finished`.

<!-- recipe: test/types/recipes/mutracer.ts -->

```ts
import {
    createMuTracerStageSystem,
    MUTRACER_STAGE_SERVICE,
    type MuTracerPreview
} from '@hilo/addon-mutracer';
import { GLTFLoader, type Stage } from 'hilo3d';

/** The application supplies a lit scene, a framed perspective camera and a separate overlay. */
export async function addTracedModel(
    stage: Stage<'webgpu'>,
    src: string,
    canvas: HTMLCanvasElement
): Promise<MuTracerPreview> {
    const model = await new GLTFLoader().load({ src });
    await model.ready;
    if (model.resourceErrors.length) throw new AggregateError(model.resourceErrors, 'glTF failed');
    stage.addChild(model.node);
    await stage.installSystem(
        createMuTracerStageSystem({
            canvas,
            idleDelayMs: 350,
            maxSamples: 64,
            bounces: 10,
            caustics: { lightTracing: true, photonMapping: true },
            aovs: ['centerDepth', 'id'],
            denoiser: 'oidn'
        })
    );
    return stage.systems.get(MUTRACER_STAGE_SERVICE);
}
```

<!-- /recipe -->

## WebGPU Gaussian splatting (alpha.10)

Use a Stage created with `backend: 'webgpu'`. Abort pending work before teardown. The Stage owns the
attached node. Call `capture.destroy(stage.renderer)` when removing it early.
[Formats and rendering limits](./GAUSSIAN_SPLATTING.md).

<!-- recipe: test/types/recipes/gaussian-splatting.ts -->

```ts
import { GaussianSplat, loadGaussianSplat } from '@hilo/addon-gaussian-splatting';
import type { Stage } from 'hilo3d';

/** Use a WebGPU Stage with the camera aimed at the source coordinates. */
export async function addCapture(
    stage: Stage<'webgpu'>,
    source: string | File,
    signal: AbortSignal
): Promise<GaussianSplat> {
    const data = await loadGaussianSplat(source, { signal, maxSplats: 1_000_000 });
    signal.throwIfAborted();
    const capture = new GaussianSplat(data, { colorSpace: 'srgb' });
    stage.addChild(capture);
    return capture;
}
```

<!-- /recipe -->

## Projected surfaces and smoke (alpha.10)

Bind the returned material to an opaque receiver, use the returned pipeline when creating the Stage,
and retain ownership of the atlas texture. Weighted blending is an approximation for suitable
smoke/surface layers; transmitting glass keeps sorted refraction.

<!-- recipe: test/types/recipes/rendering-surfaces.ts -->

```ts
import {
    Color,
    DecalProjector,
    ForwardRenderPipelineFactory,
    Matrix4,
    Mesh,
    PBRMaterial,
    PostProcessRenderPipelineFactory,
    SubsurfaceScatteringProfile,
    type PBRDecalOptions,
    type Texture,
    type WeightedBlendedTransparencyOptions
} from 'hilo3d';

/** Alpha.10 API: portable projected surfaces and explicitly opted-in smoke composition. */
export function projectedSurfaces(atlas: Texture): {
    readonly projector: DecalProjector;
    readonly receiver: PBRMaterial;
    readonly smoke: PBRMaterial;
    readonly pipeline: ForwardRenderPipelineFactory;
} {
    const projector = new DecalProjector({ transform: new Matrix4(), layer: 1 });
    const decals: PBRDecalOptions = {
        projectors: [projector],
        baseColorAtlas: atlas,
        receiverMask: 1
    };
    const receiver = new PBRMaterial({ decals, metallic: 0, roughness: 0.8 });
    const smoke = new PBRMaterial({
        compositing: { mode: 'weighted-blended' },
        baseColor: new Color(0.6, 0.7, 0.9, 0.25),
        metallic: 0
    });
    // Transparent smoke is explicitly omitted from solid diffuse GI ray transport.
    new Mesh({ material: smoke, contributeToGlobalIllumination: false });
    const budget: WeightedBlendedTransparencyOptions = { maxPixelCount: 1920 * 1080 };
    const pipeline = new ForwardRenderPipelineFactory({ weightedBlendedTransparency: budget });
    projector.update({ opacity: 0.75 });
    return { projector, receiver, smoke, pipeline };
}

/** Alpha.10 MAT1: ordinary PBR materials share one portable HDR diffusion pipeline. */
export function clothThinAndSubsurface(): {
    readonly cloth: PBRMaterial;
    readonly thinSheet: PBRMaterial;
    readonly skin: PBRMaterial;
    readonly pipeline: PostProcessRenderPipelineFactory;
} {
    const cloth = new PBRMaterial({
        metallic: 0,
        baseColor: new Color(0.12, 0.02, 0.04),
        sheenColor: new Color(0.8, 0.2, 0.3),
        sheenRoughness: 0.6
    });
    const thinSheet = new PBRMaterial({
        metallic: 0,
        diffuseTransmissionFactor: 0.7,
        diffuseTransmissionColor: new Color(0.3, 0.8, 0.08),
        cullMode: 'none'
    });
    // This radius is in metres when the application's geometry is authored in metres.
    const skin = new PBRMaterial({
        metallic: 0,
        baseColor: new Color(0.65, 0.3, 0.18),
        subsurfaceProfile: new SubsurfaceScatteringProfile({ radius: [0.001, 0.00035, 0.0002] }),
        subsurfaceThickness: 0.003
    });
    const pipeline = new PostProcessRenderPipelineFactory({
        subsurfaceScattering: { sampleCount: 17, maxPixelCount: 1920 * 1080 },
        temporalAA: {},
        bloom: false
    });
    return { cloth, thinSheet, skin, pipeline };
}
```

<!-- /recipe -->

## Lifecycle

Call `destroy()` when unmounting. A persisted navigation pauses ticking and keeps resources for the
return; normal teardown stops ticking before releasing controls, systems and Stage resources.

<!-- recipe: test/types/recipes/lifecycle.ts -->

```ts
import { type Stage, Ticker } from 'hilo3d';

export interface RunningScene {
    readonly stage: Stage;
    destroy(): void;
}

/** Own ticking, resize listeners and persisted-page navigation in one place. */
export function runScene(stage: Stage, resize: () => void, dispose?: () => void): RunningScene {
    const ticker = new Ticker(60);
    let destroyed = false;
    const onHide = (event: PageTransitionEvent): void => {
        if (event.persisted) ticker.stop();
        else destroy();
    };
    const onShow = (event: PageTransitionEvent): void => {
        if (event.persisted && !destroyed) {
            resize();
            ticker.start();
        }
    };
    function destroy(): void {
        if (destroyed) return;
        destroyed = true;
        ticker.stop();
        ticker.removeTick(stage);
        window.removeEventListener('resize', resize);
        window.removeEventListener('pagehide', onHide);
        window.removeEventListener('pageshow', onShow);
        try {
            dispose?.();
        } finally {
            stage.destroy();
        }
    }
    try {
        resize();
        ticker.addTick(stage);
        window.addEventListener('resize', resize);
        window.addEventListener('pagehide', onHide);
        window.addEventListener('pageshow', onShow);
        ticker.start();
    } catch (error: unknown) {
        destroy();
        throw error;
    }
    return { stage, destroy };
}
```

<!-- /recipe -->

## 2D scene

The container must have a nonzero CSS size. The camera and Stage are resized together. To use 3D
instead, see [getting started](./GETTING_STARTED.md#first-3d-scene).

<!-- recipe: test/types/recipes/scene2d.ts -->

```ts
import { Camera2D, Stage, Text2D } from 'hilo3d';
import { runScene, type RunningScene } from './lifecycle.js';

export async function startScene2D(container: HTMLElement): Promise<RunningScene> {
    const camera = new Camera2D({ width: 640, height: 480 });
    const stage = await Stage.create({ backend: 'auto', container, camera });
    try {
        new Text2D({
            text: 'Hello Hilo3D',
            style: { font: '24px sans-serif', lineHeight: 32, fillStyle: '#1a2638' },
            x: 24,
            y: 24,
            anchorX: 0,
            anchorY: 0
        }).addTo(stage);
        return runScene(stage, () => {
            const width = Math.max(1, container.clientWidth);
            const height = Math.max(1, container.clientHeight);
            stage.resize(width, height, Math.min(devicePixelRatio || 1, 2));
            camera.resize(width, height);
        });
    } catch (error: unknown) {
        stage.destroy();
        throw error;
    }
}
```

<!-- /recipe -->

## Assets and animation

Load before starting rendering, then add the returned node to your Stage. Preserve the directory
structure for glTF assets with external buffers/images. This minimal helper assumes loading finishes
before application teardown; cancellable scene transitions must guard against late completion. For
complete clip/layer playback and ownership, see [animation](./ANIMATION_SYSTEM.md).

<!-- recipe: test/types/recipes/assets.ts -->

```ts
import { GLTFLoader, type Animation, type Node } from 'hilo3d';

/** Load before starting the ticker; the returned model owns the loaded scene/assets. */
export async function loadModel(url: string): Promise<Node> {
    const model = await new GLTFLoader().load({ src: url });
    await model.ready;
    return model.node;
}

/** Manual animation update runs before Stage rendering; do not also enroll automatic ticking. */
export function updateAnimation(animation: Animation, milliseconds: number): void {
    animation.update(Math.min(milliseconds, 50) / 1000);
}
```

<!-- /recipe -->

## Post-processing

Pass the selected factory to `Stage.create()` as `renderPipeline`. The exposure factory declares
WebGPU requirements. It cannot be used on explicit WebGL2. Effects and their histories are opt-in;
see [PBR/post-processing](./PBR_AND_POST_PROCESSING.md).

<!-- recipe: test/types/recipes/postprocessing.ts -->

```ts
import { PostProcessRenderPipelineFactory } from 'hilo3d';

/** Pass this factory as Stage.create({ renderPipeline: ... }); both backends are supported. */
export function portablePostProcessing(): PostProcessRenderPipelineFactory {
    return new PostProcessRenderPipelineFactory({
        bloom: { intensity: 0.8 },
        colorUber: { exposure: 0, toneMapping: 'filmic', filmicSlope: 1 }
    });
}

/** Auto exposure requires WebGPU; explicit WebGL2 creation must fail instead of emulating it. */
export function webGPUExposure(): PostProcessRenderPipelineFactory {
    return new PostProcessRenderPipelineFactory({
        autoExposure: {},
        bloom: { intensity: 0.8 },
        colorUber: { exposure: 0, toneMapping: 'filmic' }
    });
}
```

<!-- /recipe -->

## Local reflections (alpha.9)

The current source supports portable static probes and budgeted dynamic capture. The recipe below
uses dynamic capture; see [the local reflection contract](./LOCAL_REFLECTIONS.md) for capture
visibility, SSR integration and resource budgets. Match the installed API before using it.

<!-- recipe: test/types/recipes/reflections.ts -->

```ts
import {
    PBRMaterial,
    PostProcessRenderPipelineFactory,
    ReflectionProbe,
    ReflectionProbePipelineFactory,
    Vector3
} from 'hilo3d';

/** Pass the returned pipeline to Stage.create and use material on a receiver. */
export function localRoomReflections(): {
    readonly probe: ReflectionProbe;
    readonly material: PBRMaterial;
    readonly pipeline: ReflectionProbePipelineFactory;
} {
    const probe = new ReflectionProbe({
        position: new Vector3(0, 2, 0),
        boxMin: new Vector3(-4, -1, -4),
        boxMax: new Vector3(4, 5, 4),
        blendDistance: 0.6
    });
    const material = new PBRMaterial({ reflectionProbes: [probe], metallic: 0.9, roughness: 0.2 });
    const pipeline = new ReflectionProbePipelineFactory({
        probes: [probe],
        resolution: 128,
        facesPerFrame: 1,
        filterLevelsPerFrame: 1,
        pipeline: new PostProcessRenderPipelineFactory({ bloom: false })
    });
    // After a relevant scene/light edit, call probe.requestUpdate(). Stage destruction releases
    // capture targets; materials do not own authored static probe cubemaps.
    return { probe, material, pipeline };
}
```

<!-- /recipe -->

## Optional addons

The alpha.9 asset addon has a checked
[streaming setup recipe](../test/types/recipes/asset-streaming.ts). See
[asset streaming](./ASSET_STREAMING.md) for manifests, readiness and budget ownership.

Install the addon version matching your exact `hilo3d` version; each addon declares an exact core
peer. For example, after verifying all required packages on npm:

```sh
npm install --save-exact hilo3d@2.0.0-alpha.10 @hilo/addon-particle@2.0.0-alpha.10
# Only for 3D physics:
npm install --save-exact @hilo/addon-physics@2.0.0-alpha.10 @dimforge/rapier3d-compat@0.20.0
# Install only when used:
npm install --save-exact @hilo/addon-audio@2.0.0-alpha.10
npm install --save-exact @hilo/addon-assets@2.0.0-alpha.10
npm install --save-exact @hilo/addon-live2d@2.0.0-alpha.10
npm install --save-exact @hilo/addon-gaussian-splatting@2.0.0-alpha.10
```

Rapier's declarations use explicit resource-management symbols. Keep strict checking enabled and
include `ESNext.Disposable` in the consumer TypeScript `compilerOptions.lib`, alongside `ES2022`,
`DOM` and `DOM.Iterable`; this is a type-library requirement, not a request to suppress dependency
errors or to use disposal syntax in the application.

These creation helpers return an unticked Stage. Use the lifecycle helper with camera resize logic;
the Stage owns the installed System. The particle recipe selects portable CPU simulation explicitly.
The physics recipe creates one falling body; add a fixed ground collider when a floor is required.
Use the independent `/rapier2d` adapter and its peer for 2D; do not load both dimensions
accidentally.

<!-- recipe: test/types/recipes/particles.ts -->

```ts
import { PerspectiveCamera, Stage } from 'hilo3d';
import {
    PARTICLE_STAGE_SERVICE,
    ParticleSystemDefinition,
    createParticleStageSystem
} from '@hilo/addon-particle';

/** The caller starts ticking and owns Stage.destroy(); the Stage System owns its particles. */
export async function createParticleScene(container: HTMLElement): Promise<Stage> {
    const stage = await Stage.create({
        backend: 'auto',
        container,
        camera: new PerspectiveCamera({ z: 6 }),
        systems: [createParticleStageSystem()]
    });
    try {
        const definition = ParticleSystemDefinition.create({
            emitters: [
                {
                    name: 'spark',
                    capacity: 256,
                    execution: 'cpu',
                    emission: { rateOverTime: 40 },
                    initialize: { lifetime: 0.8, speed: 3, size: 0.05 },
                    renderers: [{ type: 'sprite', blend: 'additive' }]
                }
            ]
        });
        stage.systems.get(PARTICLE_STAGE_SERVICE).createSystem({ definition, seed: 42 });
        return stage;
    } catch (error: unknown) {
        stage.destroy();
        throw error;
    }
}
```

<!-- /recipe -->

<!-- recipe: test/types/recipes/physics.ts -->

```ts
import { PerspectiveCamera, Stage, type Mesh } from 'hilo3d';
import {
    PHYSICS_WORLD_3D_SERVICE,
    bindNode3D,
    createRapier3DPhysicsSystem
} from '@hilo/addon-physics/rapier3d';

/** Use an unscaled, unpivoted mesh. Stage ticking steps physics; do not step it a second time. */
export async function createPhysicsScene(container: HTMLElement, mesh: Mesh): Promise<Stage> {
    const stage = await Stage.create({
        backend: 'auto',
        container,
        camera: new PerspectiveCamera({ z: 8 }),
        systems: [
            createRapier3DPhysicsSystem({
                gravity: { x: 0, y: -9.81, z: 0 },
                fixedTimeStep: 1 / 60,
                maxSubSteps: 4
            })
        ]
    });
    try {
        stage.addChild(mesh);
        const world = stage.systems.get(PHYSICS_WORLD_3D_SERVICE);
        const body = world.createRigidBody({ type: 'dynamic', position: { x: 0, y: 4, z: 0 } });
        world.createCollider({ shape: { type: 'ball', radius: 0.5 }, density: 1 }, body);
        bindNode3D(world, body, mesh);
        return stage;
    } catch (error: unknown) {
        stage.destroy();
        throw error;
    }
}
```

<!-- /recipe -->

## Live2D rendering

Load a model directly; the addon includes and manages its runtime. See [Live2D](./LIVE2D.md) for
supported models and lifecycle.

<!-- recipe: test/types/recipes/live2d.ts -->

```ts
import { OrthographicCamera, Stage } from 'hilo3d';
import { Live2DModel } from '@hilo/addon-live2d';
import { runScene } from './lifecycle.js';

/** High-level Live2D scene with a lifecycle-owned ticker. */
export interface Live2DScene {
    readonly stage: Stage;
    readonly model: Live2DModel;
    destroy(): void;
}

/** Load a model directly; Stage owns animation, masks and destruction. */
export async function createLive2DScene(
    container: HTMLElement,
    modelUrl: string,
    signal?: AbortSignal
): Promise<Live2DScene> {
    const model = await Live2DModel.load(modelUrl, signal === undefined ? {} : { signal });
    let stage: Stage | null = null;
    try {
        const camera = new OrthographicCamera({ near: 0.1, far: 10, z: 2 });
        stage = await Stage.create({ backend: 'auto', container, camera });
        signal?.throwIfAborted();
        stage.addChild(model);
        if (model.settings.motions['Idle']?.length) model.playMotion('Idle', { loop: true });
        const ownedStage = stage;
        const running = runScene(stage, (): void => {
            const width = Math.max(1, container.clientWidth);
            const height = Math.max(1, container.clientHeight);
            ownedStage.resize(width, height);
            camera.left = -width / height;
            camera.right = width / height;
        });
        return {
            stage,
            model,
            destroy: (): void => {
                running.destroy();
            }
        };
    } catch (error: unknown) {
        model.destroy(stage?.renderer);
        stage?.destroy();
        throw error;
    }
}
```

<!-- /recipe -->

## Audio (alpha.9)

The optional audio workspace requires the matching checkout core. See the
[audio contract](./AUDIO.md) for autoplay, units, ownership and budgets. Stop ticking before Stage
destruction; keep the engine on persisted navigation.

<!-- recipe: test/types/recipes/audio.ts -->

```ts
import { Node, Stage, PerspectiveCamera } from 'hilo3d';
import {
    AUDIO_STAGE_SERVICE,
    HiloAudioTransform,
    createAudioStageSystem,
    type AudioVoice
} from '@hilo/addon-audio';

/** The caller owns ticking/navigation; call enable from a user gesture. */
export async function createAudioScene(container: HTMLElement): Promise<{
    stage: Stage;
    emitter: Node;
    enable(): Promise<void>;
    playEffect(url: string, signal?: AbortSignal): Promise<AudioVoice | null>;
}> {
    const stage = await Stage.create({
        container,
        camera: new PerspectiveCamera({ z: 6 }),
        systems: [createAudioStageSystem({ maxRealVoices: 32, maxVoices: 256 })]
    });
    const audio = stage.systems.get(AUDIO_STAGE_SERVICE);
    const emitter = new Node({ x: 3 });
    stage.addChild(emitter);
    const transform = new HiloAudioTransform(emitter);
    const effects = audio.mixer.createBus('effects', { volume: 0.8 });
    audio.defineConcurrency('impacts', { maxCount: 8, resolution: 'oldest' });
    return {
        stage,
        emitter,
        enable: () => audio.resume(),
        async playEffect(url, signal): Promise<AudioVoice | null> {
            const lease = await audio.clips.load(url, signal === undefined ? {} : { signal });
            try {
                return audio.play(lease.clip, {
                    bus: effects,
                    concurrency: 'impacts',
                    fadeIn: 0.005,
                    spatial: { transform, refDistance: 1, maxDistance: 40 }
                });
            } finally {
                lease.release();
            }
        }
    };
}
```

<!-- /recipe -->

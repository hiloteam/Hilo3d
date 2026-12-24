import * as Mu from '@meimu/mutracer';
import type * as MaterialX from '@meimu/mutracer/materialx';
import type * as OIDN from '@meimu/mutracer/oidn';
import { Stage, type Camera, type Light, type Mesh, type Node } from 'hilo3d';
import { HiloSync } from './HiloSync.js';
import type { MuTracerPreview } from './index.js';
import { runtimeFor } from './runtime.js';

export { Mu as MuTracer };
export * from './index.js';

/** Conversion hooks run synchronously during scene synchronization. Reuse returned objects across frames. */
export interface MuTracerAdapter {
    /** Return a complete instance or mesh, null to exclude it, or undefined for built-in conversion. The source world transform is applied after conversion. */
    readonly mesh?: (mesh: Mesh) => Mu.Mesh | Mu.InstancedMesh | null | undefined;
    /** Replace just the material of a mesh, including custom ShaderMaterial surfaces. Null excludes the mesh. */
    readonly material?: (mesh: Mesh) => Mu.OpenPBRMaterial | null | undefined;
    /** Supply a fully positioned native light, null to omit it, or undefined for the standard mapping. */
    readonly light?: (light: Light) => Mu.SceneLight | null | undefined;
    /** Edit the converted scene and camera before commit. Mesh and light lists are repopulated on each update. */
    readonly afterSync?: (scene: Mu.Scene, camera: Mu.Camera) => void;
}

/** Native controls for the independent WebGPU tracer. No handles from the Hilo renderer are shared. */
export interface MuTracerRuntime {
    /** The external tracer's engine, including diagnostics, BVH preparation and material graph compilation. */
    readonly engine: Mu.Engine;
    /** Native render with its sampling, AOVs, caustics, denoiser and output textures. */
    readonly render: Mu.Render;
    /** Native display with its tone mapper, HDR output, channels and post processes. */
    readonly display: Mu.Display;
    /** Hilo adapter usable by a MuTracer RenderLoop. */
    readonly sync: Mu.Sync & { adapter: MuTracerAdapter | undefined };
    /** MuTracer's scene, material graph, light, texture, render and utility constructors. */
    readonly api: typeof Mu;
}

/** Full access to a caller-owned offline render of a Hilo node hierarchy. */
export interface MuTracerSession extends MuTracerRuntime {
    /** Refresh Hilo transforms, synchronize scene data and commit it. Returns whether the scene changed. */
    update(): boolean;
    /** Synchronize and render a deterministic still. Concurrent calls on the same session are rejected. */
    converge(options: Mu.ConvergeOptions): Promise<Mu.ConvergeResult>;
    /** Cancel work, dispose the engine and retire all its renders. Hilo objects stay caller-owned. */
    dispose(): void;
}

/** Independent camera and scene source with complete MuTracer construction settings. */
export interface MuTracerSessionOptions {
    /** Scene root. A Stage must be WebGPU and cannot share its canvas with the tracer. */
    readonly root: Node;
    /** A perspective or orthographic camera. */
    readonly camera: Camera;
    /** Native engine options, including OffscreenCanvas, an external tracer device and texture binding mode. */
    readonly engine?: Omit<Mu.EngineParams, 'backend'>;
    /** Static BVH and memory settings applied before the first scene update. */
    readonly acceleration?: Partial<
        Pick<
            Mu.Engine,
            | 'bvhBuilder'
            | 'bvhLayout'
            | 'bvhSpatialSplits'
            | 'bvhWorkerCount'
            | 'textureAtlasBudgetBytes'
        >
    >;
    /** Native render settings, including fixed output size, sampling, AOVs and caustics. */
    readonly render?: Mu.RenderOptions;
    /** Initial display options. */
    readonly display?: Mu.DisplaySettings;
    /** Per-object mapping and scene customization. */
    readonly adapter?: MuTracerAdapter;
}

/** Create an independent WebGPU-only renderer for stills, frame sequences or a custom loop. */
export async function createMuTracerSession(
    options: MuTracerSessionOptions
): Promise<MuTracerSession> {
    const { root, camera, adapter } = options;
    if (root instanceof Stage) {
        if (root.renderer.backend !== 'webgpu') throw new Error('MuTracer requires a WebGPU Stage');
        if (root.canvas === options.engine?.canvas)
            throw new Error('MuTracer needs a separate canvas');
    }
    const engine = new Mu.Engine({ ...options.engine, backend: 'webgpu' });
    const sync = new HiloSync(engine, root, undefined, camera, adapter);
    let disposed = false;
    let busy = false;
    try {
        await engine.init();
        Object.assign(engine, options.acceleration);
        Object.assign(engine.display, options.display);
        const { denoiser, ...settings } = options.render ?? {};
        const render = new Mu.Render(engine, settings);
        if (denoiser) await render.setDenoiser(denoiser);
        function update(): boolean {
            if (disposed) throw new Error('MuTracer session is disposed');
            if (busy) throw new Error('MuTracer session is already converging');
            root.updateMatrixWorld();
            camera.updateViewProjectionMatrix();
            sync.update();
            return engine.update();
        }
        return {
            api: Mu,
            engine,
            render,
            display: engine.display,
            sync,
            update,
            async converge(request): Promise<Mu.ConvergeResult> {
                request.signal?.throwIfAborted();
                update();
                busy = true;
                try {
                    return await render.converge(request);
                } finally {
                    busy = false;
                }
            },
            dispose(): void {
                if (disposed) return;
                disposed = true;
                sync.dispose();
                engine.dispose();
            }
        };
    } catch (cause) {
        sync.dispose();
        engine.dispose();
        throw cause;
    }
}

/** Borrow a Stage preview's native objects. The Stage owns their lifetime. Use another Render for independent work. */
export function getMuTracerRuntime(preview: MuTracerPreview): MuTracerRuntime {
    return runtimeFor(preview);
}

/** Load MuTracer's optional MaterialX importer on demand. */
export async function loadMaterialX(): Promise<typeof MaterialX> {
    return import('@meimu/mutracer/materialx');
}

/** Load MuTracer's OIDN model URLs and weight helpers on demand. */
export async function loadOIDN(): Promise<typeof OIDN> {
    return import('@meimu/mutracer/oidn');
}

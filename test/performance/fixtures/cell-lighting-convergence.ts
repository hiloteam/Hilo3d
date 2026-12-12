import Renderer from '../../../src/render/Renderer';
import {
    registerRendererDiagnostics,
    unregisterRendererDiagnostics
} from '../../../src/render/diagnostics/RendererDiagnosticsRegistry';
import PerspectiveCamera from '../../../src/camera/PerspectiveCamera';
import Node from '../../../src/core/Node';
import Mesh from '../../../src/core/Mesh';
import BoxGeometry from '../../../src/geometry/BoxGeometry';
import PBRMaterial from '../../../src/material/PBRMaterial';
import Color from '../../../src/math/Color';
import Vector3 from '../../../src/math/Vector3';
import PointLight from '../../../src/light/PointLight';
import { ClusteredForwardPlusPipelineFactory } from '../../../src/render/pipeline/ClusteredForwardPlus';

type Edit = 'raise-gate' | 'move-light';
type Mode = 'full-update' | 'round-robin' | 'dirty-regions';
type RGB = readonly [number, number, number];
const ROI = { x: 28, y: 28, width: 8, height: 8 } as const;
const warmup = 50;
const afterEdit = 52;

function meanRGB(data: Uint8Array): RGB {
    const totals = [0, 0, 0];
    for (let i = 0; i < data.length; i += 4)
        for (const c of [0, 1, 2] as const) totals[c] = (totals[c] ?? 0) + (data[i + c] ?? 0);
    const count = data.length / 4;
    return [(totals[0] ?? 0) / count, (totals[1] ?? 0) / count, (totals[2] ?? 0) / count];
}

function error(a: Uint8Array, b: Uint8Array): number {
    let sum = 0;
    for (let i = 0; i < a.length; i++) if (i % 4 !== 3) sum += Math.abs((a[i] ?? 0) - (b[i] ?? 0));
    return sum / ((a.length * 3) / 4);
}

interface UpdateCost {
    readonly cpuRenderSubmitMs: number;
    readonly gpuProbePassMs: number;
}

interface Capture {
    mode: Mode;
    phase: number;
    edit: Edit;
    triangles: number;
    probesPerFrame: number;
    primaryRaysPerFrame: number;
    warm: RGB;
    final: RGB;
    initialError: number;
    finalError: number;
    settledFrame: number | null;
    errorByFrame: readonly number[];
    prioritizedByFrame: readonly number[];
    updateCosts: readonly UpdateCost[];
}

async function sequence(
    edit: Edit,
    mode: Mode,
    phase: number
): Promise<{
    readonly before: Uint8Array;
    readonly after: readonly Uint8Array[];
    readonly counts: { triangles: number; probesPerFrame: number; primaryRaysPerFrame: number };
    readonly priority: readonly number[];
    readonly costs: readonly UpdateCost[];
}> {
    const scene = new Node();
    const floor = new BoxGeometry({ width: 5, height: 0.2, depth: 5 });
    const material = new PBRMaterial({
        baseColor: new Color(0.8, 0.8, 0.8),
        roughness: 1,
        metallic: 0
    });
    new Mesh({ geometry: floor, material, y: -0.1 }).addTo(scene);
    const panelMaterial =
        edit === 'raise-gate'
            ? new PBRMaterial({
                  baseColor: new Color(0, 0, 0),
                  emissionFactor: new Color(4, 0.05, 0.01),
                  roughness: 1,
                  metallic: 0
              })
            : new PBRMaterial({ baseColor: new Color(0.9, 0.03, 0.01), roughness: 1, metallic: 0 });
    new Mesh({
        geometry: new BoxGeometry({ width: 0.1, height: 2.5, depth: 3 }),
        material: panelMaterial,
        x: -2.2,
        y: 1.25
    }).addTo(scene);
    const gate = new Mesh({
        geometry: new BoxGeometry({ width: 0.12, height: 2.7, depth: 3.3 }),
        material: new PBRMaterial({ baseColor: new Color(0, 0, 0), roughness: 1, metallic: 0 }),
        x: -1.45,
        y: 1.35
    });
    const lamp = new PointLight({
        x: -2.95,
        y: 1,
        z: 0,
        range: 1.35,
        amount: 16,
        color: new Color(1, 1, 1)
    });
    if (edit === 'raise-gate') gate.addTo(scene);
    else lamp.addTo(scene);
    const budget = mode === 'full-update' ? 100 : 4;
    const factory = new ClusteredForwardPlusPipelineFactory({
        buckets: [{ geometry: floor, material }],
        maxObjects: 8,
        maxLights: 4,
        maxLightIndices: 64,
        maxLightsPerCluster: 4,
        maxViewportWidth: 64,
        maxViewportHeight: 64,
        hiZ: false,
        bloomStrength: 0,
        dynamicGlobalIllumination: {
            cellUpdates: mode !== 'round-robin',
            origin: new Vector3(-2.5, 0.1, -2.5),
            spacing: new Vector3(1.25, 1, 1.25),
            probeCounts: [5, 4, 5],
            maxProbesPerFrame: budget,
            raysPerProbe: 64,
            maxTriangles: 128,
            maxLights: 4,
            maxMeshes: 8,
            maxTextureTexels: 1,
            maxRayDistance: 16,
            relocation: false,
            hysteresis: 0,
            bounceStrength: 0,
            environment: new Color(0, 0, 0)
        }
    });
    const canvas = document.createElement('canvas');
    const diagnostics = registerRendererDiagnostics(canvas);
    const renderer = await Renderer.create({
        domElement: canvas,
        requiredFeatures: ['timestamp-query'],
        backend: 'webgpu',
        forceFallbackAdapter: false,
        width: 64,
        height: 64,
        antialias: false,
        pixelRatio: 1,
        renderPipeline: factory
    });
    renderer.clearColor = new Color(0, 0, 0);
    const target = renderer.createRenderTarget({
        width: 64,
        height: 64,
        colorAttachments: [{ format: 'rgba8unorm' }],
        depthStencilAttachment: { format: 'depth32float' }
    });
    const camera = new PerspectiveCamera({ aspect: 1, near: 0.1, far: 12, fov: 20 });
    camera.setPosition(0, 2.5, 2.5).lookAt(new Vector3(0, 0, 0));
    try {
        for (let i = 0; i < warmup + phase; i++) {
            renderer.renderToTarget(target, scene, camera);
            await renderer.waitForIdle();
        }
        const before = (await target.readColorAttachment(ROI)).data;
        if (edit === 'raise-gate') gate.y += 3;
        else lamp.x = -1.65;
        const after: Uint8Array[] = [];
        const priority: number[] = [];
        const costs: UpdateCost[] = [];
        let triangles = 0;
        for (let i = 0; i < afterEdit; i++) {
            const start = performance.now();
            renderer.renderToTarget(target, scene, camera);
            const cpuRenderSubmitMs = performance.now() - start;
            const index = diagnostics.snapshot().renderGraph?.frameIndex;
            await renderer.waitForIdle();
            const timeout = performance.now() + 10000;
            let graph = diagnostics.snapshot().renderGraph;
            while (graph?.gpuStatus === 'pending' && performance.now() < timeout) {
                await new Promise<void>(resolve => setTimeout(resolve, 0));
                graph = diagnostics.snapshot().renderGraph;
            }
            const gpuProbePassMs = graph?.passes.find(
                pass => pass.name === 'DDGI BVH ray queries and probe integration'
            )?.gpuDurationMs;
            if (
                graph?.gpuStatus !== 'ready' ||
                graph.frameIndex !== index ||
                gpuProbePassMs === null ||
                gpuProbePassMs === undefined
            )
                throw new Error('Missing submitted DDGI pass timestamps');
            costs.push({ cpuRenderSubmitMs, gpuProbePassMs });
            after.push((await target.readColorAttachment(ROI)).data);
            const gi = (await factory.readDiagnostics()).dynamicGlobalIllumination;
            if (gi?.tracedRayCount !== 64 * budget)
                throw new Error('Unexpected scheduled ray count');
            triangles = gi.sceneTriangleCount;
            priority.push(gi.prioritizedProbeCount);
        }
        return {
            before,
            after,
            counts: { triangles, probesPerFrame: budget, primaryRaysPerFrame: 64 * budget },
            priority,
            costs
        };
    } finally {
        target.destroy();
        renderer.destroy();
        unregisterRendererDiagnostics(canvas, diagnostics);
    }
}

/** Compare post-edit displayed receiver pixels at identical directions, poses and camera exposure. */
export async function measureCellLightingConvergence(): Promise<Capture[]> {
    const rows: Capture[] = [];
    for (const edit of ['raise-gate', 'move-light'] as const) {
        let reference: Uint8Array | undefined;
        for (const mode of ['full-update', 'round-robin', 'dirty-regions'] as const) {
            for (const phase of mode === 'full-update' ? [0] : [0, 6, 12, 18]) {
                const seq = await sequence(edit, mode, phase);
                const last = seq.after.at(-1);
                if (!last) throw new Error('Missing final update');
                const expected = (reference ??= last);
                const initialError = error(seq.before, reference);
                const finalError = error(last, reference);
                if (initialError < 2 || finalError > 1)
                    throw new Error(
                        `Insufficient edit or reference mismatch for ${edit}/${mode} ${JSON.stringify({ initialError, finalError, pre: meanRGB(seq.before), post: meanRGB(last), reference: meanRGB(reference) })}`
                    );
                const errorByFrame = seq.after.map(frame => error(frame, expected));
                // First submission after which every remaining sample stays within one code per RGB channel.
                const lastOutside = errorByFrame.reduce(
                    (lastBad, value, i) => (value > 1 ? i : lastBad),
                    -1
                );
                rows.push({
                    edit,
                    mode,
                    phase,
                    ...seq.counts,
                    warm: meanRGB(seq.before),
                    final: meanRGB(last),
                    initialError,
                    finalError,
                    settledFrame: lastOutside + 1 < errorByFrame.length ? lastOutside + 2 : null,
                    errorByFrame,
                    updateCosts: seq.costs,
                    prioritizedByFrame: seq.priority
                });
            }
        }
    }
    return rows;
}

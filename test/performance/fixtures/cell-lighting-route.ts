import Renderer from '../../../src/render/Renderer';
import PerspectiveCamera from '../../../src/camera/PerspectiveCamera';
import Mesh from '../../../src/core/Mesh';
import Node from '../../../src/core/Node';
import PlaneGeometry from '../../../src/geometry/PlaneGeometry';
import PBRMaterial from '../../../src/material/PBRMaterial';
import {
    registerRendererDiagnostics,
    unregisterRendererDiagnostics
} from '../../../src/render/diagnostics/RendererDiagnosticsRegistry';
import { BakedLightingField } from '../../../src/render/lighting/BakedLightingField';
import {
    bakeCellLightingWorld,
    type CellLightingBakeInput,
    type CellLightingTriangle
} from '../../../src/render/lighting/BakeCellLighting';
import type {
    BakedCellLighting,
    BakedLightingVec3
} from '../../../src/render/lighting/BakedCellLighting';

const width = 321,
    height = 181;
const warmup = 24,
    frames = 96;
type RGB = readonly [number, number, number];

function adjacent(dimensions: BakedLightingVec3): BakedCellLighting[] {
    const cells: CellLightingBakeInput[] = [
        {
            id: 'warm',
            min: [-4, -2, -2],
            max: [0, 2, 2],
            neighbors: ['cool'],
            sky: [0.8, 0.02, 0.02],
            dimensions,
            triangles: [],
            lights: [],
            maxDistance: 32,
            samples: 32
        },
        {
            id: 'cool',
            min: [0, -2, -2],
            max: [4, 2, 2],
            neighbors: ['warm'],
            sky: [0.02, 0.02, 0.8],
            dimensions,
            triangles: [],
            lights: [],
            maxDistance: 32,
            samples: 32
        }
    ];
    const baked = bakeCellLightingWorld(cells);
    return cells.map(c => {
        const record = baked.get(c.id);
        if (!record) throw new Error('Missing baked cell');
        return record.asset;
    });
}

function thinWall(dimensions: BakedLightingVec3): BakedCellLighting {
    const panel = (x: number, emission: RGB): CellLightingTriangle[] => {
        const a: RGB = [x, -16, -16],
            b: RGB = [x, 16, -16],
            c: RGB = [x, 16, 16],
            d: RGB = [x, -16, 16];
        const albedo: RGB = [0, 0, 0];
        return [
            { a, b, c, albedo, emission },
            { a, b: c, c: d, albedo, emission }
        ];
    };
    const asset = bakeCellLightingWorld([
        {
            id: 'wall',
            min: [-1, -1, -1],
            max: [1, 1, 1],
            dimensions,
            sky: [0, 0, 0],
            neighbors: [],
            maxDistance: 12,
            samples: 128,
            lights: [],
            triangles: [...panel(-2, [1, 0, 0]), ...panel(0, [0, 0, 0])]
        }
    ]).get('wall')?.asset;
    if (!asset) throw new Error('Missing baked wall');
    return asset;
}

function maxStep(a: RGB, b: RGB): number {
    return Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), Math.abs(b[2] - a[2]));
}

interface FrameSample {
    readonly cpuMs: number;
    readonly graphRecordMs: number;
    readonly gpuMs: number | null;
}

interface RouteCapture {
    readonly tier: string;
    readonly atlasBytes: number;
    readonly jsonBytes: number;
    readonly warm: RGB;
    readonly border: RGB;
    readonly cool: RGB;
    readonly blendedMaxStep: number;
    readonly hardBoundaryStep: number;
    readonly wall: { lit: RGB; blocked: RGB; unguarded: RGB };
    readonly samples: readonly FrameSample[];
}

/** Local physical-adapter quality diagnostic. All colors come from real RGBA8 offscreen readback. */
export async function captureCellLighting(backend: 'webgl2' | 'webgpu'): Promise<RouteCapture[]> {
    if (!window.crossOriginIsolated)
        throw new Error('Cell lighting diagnostic requires an isolated clock');
    const canvas = document.createElement('canvas');
    const diagnostics = registerRendererDiagnostics(canvas);
    const renderer = await Renderer.create({
        backend,
        domElement: canvas,
        width,
        height,
        pixelRatio: 1,
        antialias: false,
        ...(backend === 'webgpu'
            ? { forceFallbackAdapter: false, requiredFeatures: ['timestamp-query' as const] }
            : {})
    });
    const target = renderer.createRenderTarget({
        width,
        height,
        colorAttachments: [{ format: 'rgba8unorm' }]
    });
    const field = new BakedLightingField();
    const scene = new Node();
    const mesh = new Mesh({
        geometry: new PlaneGeometry({ width: 2, height: 2 }),
        material: new PBRMaterial({ metallic: 0, bakedLighting: field })
    }).addTo(scene);
    const camera = new PerspectiveCamera({ z: 3, near: 0.1, far: 10, aspect: width / height });
    function move(x: number): void {
        mesh.x = camera.x = x;
    }
    async function pixel(x: number): Promise<RGB> {
        move(x);
        renderer.renderToTarget(target, scene, camera);
        const { data } = await target.readColorAttachment({ x: 160, y: 90, width: 1, height: 1 });
        return [data[0] ?? 0, data[1] ?? 0, data[2] ?? 0];
    }
    async function sample(x: number): Promise<FrameSample> {
        move(x);
        const start = performance.now();
        renderer.renderToTarget(target, scene, camera);
        const cpuMs = performance.now() - start;
        const index = diagnostics.snapshot().renderGraph?.frameIndex;
        await renderer.waitForIdle();
        let graph = diagnostics.snapshot().renderGraph;
        const deadline = performance.now() + 10000;
        while (graph?.gpuStatus === 'pending' && performance.now() < deadline) {
            await new Promise<void>(resolve => setTimeout(resolve, 0));
            graph = diagnostics.snapshot().renderGraph;
        }
        if (!graph || index !== graph.frameIndex) throw new Error('Missing sampled frame');
        let gpuMs: number | null = null;
        if (backend === 'webgpu') {
            if (graph.gpuStatus !== 'ready') throw new Error('Missing GPU timestamps');
            gpuMs = 0;
            for (const pass of graph.passes) {
                if (pass.kind === null) continue;
                if (pass.gpuDurationMs === null) throw new Error('Missing render pass time');
                gpuMs += pass.gpuDurationMs;
            }
        }
        return { cpuMs, graphRecordMs: graph.recordDurationMs, gpuMs };
    }
    const result: RouteCapture[] = [];
    try {
        for (const [tier, dimensions] of [
            ['coarse', [2, 2, 2]],
            ['full', [8, 5, 5]]
        ] as const) {
            const cells = adjacent(dimensions);
            const [left, right] = cells;
            if (!left || !right) throw new Error('Missing adjacent cell');
            const jsonBytes = new TextEncoder().encode(JSON.stringify(cells)).length;
            field.setCells(cells);
            const atlasBytes = field.residentBytes;
            const samples: FrameSample[] = [];
            for (let i = -warmup; i < frames; i++) {
                const timed = await sample(-2 + (4 * Math.max(0, i)) / (frames - 1));
                if (i >= 0) samples.push(timed);
            }
            const warm = await pixel(-2),
                border = await pixel(0),
                cool = await pixel(2);
            let previous = await pixel(-1),
                blendedMaxStep = 0;
            for (let i = 1; i <= 128; i++) {
                const rgb = await pixel(-1 + i / 64);
                blendedMaxStep = Math.max(blendedMaxStep, maxStep(previous, rgb));
                previous = rgb;
            }
            field.setCells([left]);
            const hardLeft = await pixel(-1 / 128);
            field.setCells([right]);
            const hardBoundaryStep = maxStep(hardLeft, await pixel(1 / 128));
            const wall = thinWall(dimensions);
            field.setCells([wall]);
            const lit = await pixel(-1 / 32),
                blocked = await pixel(1 / 32);
            field.setCells([{ ...wall, visibility: wall.visibility.map(() => 12) }]);
            const unguarded = await pixel(1 / 32);
            if (
                warm[0] < 100 ||
                cool[2] < 100 ||
                border[0] < 25 ||
                border[2] < 25 ||
                blendedMaxStep >= hardBoundaryStep ||
                lit[0] < 40 ||
                unguarded[0] < 20 ||
                blocked[0] >= unguarded[0]
            ) {
                throw new Error(
                    `Cell diagnostic missing expected signal: ${JSON.stringify({ tier, warm, border, cool, blendedMaxStep, hardBoundaryStep, lit, blocked, unguarded })}`
                );
            }
            result.push({
                tier,
                atlasBytes,
                jsonBytes,
                warm,
                border,
                cool,
                blendedMaxStep,
                hardBoundaryStep,
                wall: { lit, blocked, unguarded },
                samples
            });
        }
    } finally {
        target.destroy();
        renderer.destroy();
        field.destroy();
        unregisterRendererDiagnostics(canvas, diagnostics);
    }
    return result;
}

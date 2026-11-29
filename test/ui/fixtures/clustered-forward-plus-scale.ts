import {
    AmbientLight,
    ClusteredForwardPlusPipelineFactory,
    Geometry,
    GeometryData,
    Mesh,
    Node,
    PBRMaterial,
    PerspectiveCamera,
    PointLight,
    Renderer,
    Vector3
} from '../../../src/Hilo3d';
import type { RHIDevice } from '../../../src/render/rhi/core';

import { GPU_SCENE_SCALE } from '../../../benchmarks/gpu-scene-scale/contract';
import { registerRendererDiagnostics } from '../../../src/render/diagnostics/RendererDiagnosticsRegistry';

const { width, height, staticObjects, dynamicObjects, lights } = GPU_SCENE_SCALE;
const OBJECT_COUNT = staticObjects + dynamicObjects;

interface ClusteredForwardPlusScaleResult {
    readonly objectCount: number;
    readonly fallbackObjectCount: number;
    readonly lightCount: number;
    readonly droppedLightCount: number;
    readonly visibleObjectCount: number;
    readonly clusterOverflowCount: number;
    readonly hiZValid: boolean;
    readonly cpuFrameRecordMilliseconds: readonly number[];
    readonly gpuBatchCompletionMilliseconds: readonly number[];
    readonly recoveryDeviceChanged: boolean;
    readonly recoveredObjectCount: number;
    readonly recoveredFallbackObjectCount: number;
}

declare global {
    interface Window {
        __HILO3D_CLUSTERED_FORWARD_PLUS_SCALE_RESULT__?: ClusteredForwardPlusScaleResult;
    }
}

const geometry = new Geometry({
    vertices: new GeometryData(
        new Float32Array([-0.045, -0.04, 0, 0.045, -0.04, 0, 0, 0.05, 0]),
        3
    ),
    normals: new GeometryData(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), 3),
    indices: new GeometryData(new Uint16Array([0, 1, 2]), 1)
});
const material = new PBRMaterial({ metallic: 0.15, roughness: 0.72 });
const factory = new ClusteredForwardPlusPipelineFactory({
    buckets: [{ geometry, material }],
    maxObjects: OBJECT_COUNT,
    maxLights: lights,
    maxLightIndices: 1_048_576,
    maxLightsPerCluster: 64,
    tileSize: 16,
    zSlices: 24,
    maxViewportWidth: width,
    maxViewportHeight: height
});
const canvas = document.createElement('canvas');
document.body.appendChild(canvas);
const benchmark = new URLSearchParams(location.search).get('benchmark') === '1';
const timeline = benchmark ? registerRendererDiagnostics(canvas) : null;
const renderer = await Renderer.create({
    backend: 'webgpu',
    domElement: canvas,
    width,
    height,
    ...(benchmark
        ? {
              pixelRatio: 1,
              forceFallbackAdapter: false,
              failIfMajorPerformanceCaveat: true,
              requiredFeatures: ['timestamp-query' as const]
          }
        : {}),
    antialias: false,
    renderingProfile: 'high-end',
    renderPipeline: factory
});
const scene = new Node();
const dynamicMeshes: Mesh[] = [];
const columns = 400;
const gridX = (index: number): number => ((index % columns) - (columns - 1) * 0.5) * 0.12;
for (let index = 0; index < OBJECT_COUNT; index += 1) {
    const mesh = new Mesh({
        geometry,
        material,
        x: gridX(index),
        y: (Math.floor(index / columns) - 137) * 0.12,
        z: 0
    });
    mesh.addTo(scene);
    if (index >= staticObjects) dynamicMeshes.push(mesh);
}
new AmbientLight({ amount: 0.08 }).addTo(scene);
for (let index = 0; index < lights; index += 1) {
    const column = index % 32;
    const row = Math.floor(index / 32);
    new PointLight({
        amount: 1.25,
        range: 3.5,
        x: (column - 15.5) * 1.4,
        y: (row - 3.5) * 2.5,
        z: 4
    }).addTo(scene);
}
const camera = new PerspectiveCamera({
    aspect: width / height,
    near: 0.1,
    far: 100,
    depthMode: 'reversed'
});
camera.setPosition(0, 0, 40).lookAt(new Vector3(0, 0, 0));

function moveDynamicMeshes(offset: boolean): number {
    let changed = 0;
    for (let index = 0; index < dynamicMeshes.length; index++) {
        const mesh = dynamicMeshes[index];
        if (mesh !== undefined) {
            const displacement = index % 2 === 0 ? 0.01 : -0.01;
            const previous = mesh.x;
            mesh.x = gridX(staticObjects + index) + (offset ? displacement : 0);
            if (mesh.x !== previous) changed++;
        }
    }
    return changed;
}

async function runAcceptance(): Promise<void> {
    const cpuFrameRecordMilliseconds: number[] = [];
    const gpuBatchCompletionMilliseconds: number[] = [];
    const recordFrame = (): void => {
        const start = performance.now();
        renderer.render(scene, camera);
        cpuFrameRecordMilliseconds.push(performance.now() - start);
    };
    const measureSubmittedBatch = async (frameCount: number): Promise<void> => {
        const completionStart = performance.now();
        for (let frame = 0; frame < frameCount; frame += 1) recordFrame();
        await renderer.waitForIdle();
        gpuBatchCompletionMilliseconds.push(performance.now() - completionStart);
    };

    // Warm pipelines and high-water frame storage without counting compilation/recovery startup.
    renderer.render(scene, camera);
    renderer.render(scene, camera);
    await renderer.waitForIdle();
    moveDynamicMeshes(true);
    material.roughness = 0.46;
    await measureSubmittedBatch(3);
    const diagnostics = await factory.readDiagnostics();
    const rhi = renderer.getExtension('rhi') as { readonly device: RHIDevice } | null;
    if (rhi === null)
        throw new Error('GPU Scene scale acceptance requires the public RHI extension');
    const deviceBeforeRecovery = rhi.device;
    const deviceLost = new Promise<void>(resolve => {
        renderer.on(
            'webgpuDeviceLost',
            () => {
                resolve();
            },
            true
        );
    });
    const deviceRestored = new Promise<void>(resolve => {
        renderer.on(
            'webgpuDeviceRestored',
            () => {
                resolve();
            },
            true
        );
    });
    deviceBeforeRecovery.destroy();
    await deviceLost;
    await Promise.all([renderer.waitForIdle(), deviceRestored]);
    await measureSubmittedBatch(2);
    const recoveredDiagnostics = await factory.readDiagnostics();
    window.__HILO3D_CLUSTERED_FORWARD_PLUS_SCALE_RESULT__ = {
        objectCount: diagnostics.objectCount,
        fallbackObjectCount: diagnostics.fallbackObjectCount,
        lightCount: diagnostics.lightCount,
        droppedLightCount: diagnostics.droppedLightCount,
        visibleObjectCount: diagnostics.visibleObjectCount,
        clusterOverflowCount: diagnostics.clusterOverflowCount,
        hiZValid: diagnostics.hiZValid,
        cpuFrameRecordMilliseconds,
        gpuBatchCompletionMilliseconds,
        recoveryDeviceChanged: rhi.device !== deviceBeforeRecovery,
        recoveredObjectCount: recoveredDiagnostics.objectCount,
        recoveredFallbackObjectCount: recoveredDiagnostics.fallbackObjectCount
    };
}

if (timeline === null) {
    await runAcceptance();
} else {
    const { installGPUSceneScaleBenchmark } =
        await import('../../performance/fixtures/gpu-scene-scale');
    material.roughness = 0.46;
    installGPUSceneScaleBenchmark(
        renderer,
        timeline,
        factory,
        () => {
            renderer.render(scene, camera);
        },
        moveDynamicMeshes
    );
}

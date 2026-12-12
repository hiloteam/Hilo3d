import { afterEach, describe, expect, it, vi } from 'vitest';
import * as H from '../../src/Hilo3d';
import { importAsset } from '../../editor/assets';
import { createDefaultScene, type SceneDocument, type SceneNode } from '../../editor/scene';
import { EditorViewport } from '../../editor/viewport';
import { ScriptRuntime } from '../../editor/script-runtime';
import { createLanternPassage } from '../../editor/lantern-passage';
import type { PennantMode } from '../../editor/character-deformation';
import type { ViewportQuality } from '../../editor/render-quality';

const views: EditorViewport[] = [];
const containers: HTMLElement[] = [];
afterEach(() => {
    for (const view of views.splice(0)) view.destroy();
    for (const container of containers.splice(0)) container.remove();
});
function node(type: SceneNode['type'], z = 0): SceneNode {
    return {
        name: type,
        type,
        parent: null,
        visible: true,
        transform: {
            position: { x: 0, y: 0, z },
            rotation: { x: 0, y: 0, z: 0 },
            scale: { x: 1, y: 1, z: 1 }
        }
    };
}
function fixtureScene(): SceneDocument {
    const scene = createDefaultScene();
    scene.environment = { background: '#000000', ambientIntensity: 1 };
    scene.nodes = {
        camera: { ...node('camera', 4), camera: { fov: 42, near: 0.05, far: 100 } },
        cube: { ...node('mesh'), geometry: 'cube', material: 'red' }
    };
    scene.materials = { red: { name: 'Red', color: '#ff3311', metallic: 0, roughness: 1 } };
    return scene;
}
async function create(
    backend: 'webgl2' | 'webgpu',
    quality?: ViewportQuality,
    deformation?: PennantMode
): Promise<{ view: EditorViewport; errors: string[]; container: HTMLElement }> {
    const container = document.createElement('div');
    container.style.cssText = 'width:64px;height:64px;position:relative';
    document.body.append(container);
    containers.push(container);
    const errors: string[] = [];
    const view = await EditorViewport.create(
        container,
        vi.fn(),
        value => {
            errors.push(value);
        },
        undefined,
        {
            mode: 'player',
            backend,
            ...(quality ? { quality } : {}),
            ...(deformation ? { deformation } : {}),
            autoStart: false,
            managePageLifecycle: false
        }
    );
    views.push(view);
    return { view, errors, container };
}

/** A compact animated GLB with an asymmetric translating triangle and no network references. */
function animatedModel(): File {
    const values = new Float32Array([
        -0.5, -0.5, 0, 0.5, -0.5, 0, 0, 0.5, 0, 0, 1, 0, 0, 0, 1, 0, 0
    ]);
    const json = {
        asset: { version: '2.0' },
        scene: 0,
        scenes: [{ nodes: [0] }],
        nodes: [{ name: 'Animated triangle', mesh: 0 }],
        meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
        buffers: [{ byteLength: values.byteLength }],
        bufferViews: [
            { buffer: 0, byteOffset: 0, byteLength: 36 },
            { buffer: 0, byteOffset: 36, byteLength: 8 },
            { buffer: 0, byteOffset: 44, byteLength: 24 }
        ],
        accessors: [
            {
                bufferView: 0,
                componentType: 5126,
                count: 3,
                type: 'VEC3',
                min: [-0.5, -0.5, 0],
                max: [0.5, 0.5, 0]
            },
            { bufferView: 1, componentType: 5126, count: 2, type: 'SCALAR', min: [0], max: [1] },
            { bufferView: 2, componentType: 5126, count: 2, type: 'VEC3' }
        ],
        animations: [
            {
                name: 'Travel',
                samplers: [{ input: 1, output: 2, interpolation: 'LINEAR' }],
                channels: [{ sampler: 0, target: { node: 0, path: 'translation' } }]
            }
        ]
    };
    const encoded = new TextEncoder().encode(JSON.stringify(json));
    const jsonSize = Math.ceil(encoded.length / 4) * 4;
    const bytes = new Uint8Array(28 + jsonSize + values.byteLength);
    const header = new DataView(bytes.buffer);
    header.setUint32(0, 0x46546c67, true);
    header.setUint32(4, 2, true);
    header.setUint32(8, bytes.length, true);
    header.setUint32(12, jsonSize, true);
    header.setUint32(16, 0x4e4f534a, true);
    bytes.fill(32, 20, 20 + jsonSize);
    bytes.set(encoded, 20);
    header.setUint32(20 + jsonSize, values.byteLength, true);
    header.setUint32(24 + jsonSize, 0x004e4942, true);
    bytes.set(new Uint8Array(values.buffer), 28 + jsonSize);
    return new File([bytes], 'Travel.glb');
}

describe('standalone Player uses the shared viewport', () => {
    it('keeps one cell-GI submission in flight and yields the renderer thread during script startup', async () => {
        const { view, errors } = await create('webgpu', 'cell-gi');
        const project = createLanternPassage();
        const scene = project.scenes[project.activeSceneId];
        if (!scene) throw new Error('Missing gatehouse');
        const placement = vi.spyOn(
            H.ClusteredForwardPlusPipelineFactory.prototype,
            'setDynamicGlobalIlluminationOrigin'
        );
        view.setScene(scene);
        view.setCamera('camera');
        const renderer = view.runtimeStage.renderer;
        const waitForGPU = renderer.waitForIdle.bind(renderer);
        let release = (): void => undefined;
        const held = new Promise<void>(resolve => {
            release = resolve;
        });
        const ticks = vi.spyOn(view.runtimeStage, 'tick');
        let submitted: Promise<void> | undefined;
        const firstFence = vi.spyOn(renderer, 'waitForIdle').mockImplementationOnce(async () => {
            submitted = waitForGPU();
            await submitted;
            await held;
        });
        const nextFrame = (): Promise<void> =>
            new Promise(resolve => {
                requestAnimationFrame(() => {
                    resolve();
                });
            });
        try {
            view.startRendering();
            await expect.poll(() => firstFence.mock.calls.length).toBe(1);
            // Cold SwiftShader compilation can monopolize the browser during the first draw.
            // Drain the actual submission before timing sandbox startup. The viewport still
            // sees an outstanding fence until release(), independent of adapter speed.
            if (!submitted) throw new Error('Missing first cell-GI submission');
            await submitted;
            // The authored side camera is centered on two adjacent cells. Its gate at X=.85
            // stays inside the five-probe window, which extends from X=-2.5 to X=2.5.
            expect(placement.mock.calls.at(-1)?.[0].x).toBe(-2.5);
            expect(view.activeLightingCells).toEqual(['entry', 'exit']);
            await nextFrame();
            await nextFrame();
            expect(ticks).toHaveBeenCalledTimes(1);
            view.setPlaybackStarting(true);
            const script = new ScriptRuntime();
            try {
                // Initialize actual authored scripts while the outstanding GPU fence is still held.
                await script.start(scene, project.scripts);
                expect(ticks).toHaveBeenCalledTimes(1);
            } finally {
                script.dispose();
            }
            release();
            await waitForGPU();
            await nextFrame();
            await nextFrame();
            expect(ticks).toHaveBeenCalledTimes(1);
            view.setPlaybackStarting(false);
            await expect.poll(() => ticks.mock.calls.length).toBeGreaterThan(1);
            expect(errors).toEqual([]);
        } finally {
            release();
            view.stopRendering();
            await waitForGPU();
        }
    }, 30_000);

    for (const backend of ['webgl2', 'webgpu'] as const) {
        it(`renders authored camera motion without editor helpers through ${backend}`, async () => {
            const { view, errors, container } = await create(backend);
            const scene = fixtureScene();
            view.setScene(scene);
            await view.waitForAssets();
            view.setCamera('camera');
            const camera = view.getRuntimeNode('camera');
            expect(view.runtimeCamera).toBe(camera);
            expect(container.querySelector('.transform-gizmo')).toBeNull();
            expect(view.runtimeStage.children.some(child => child.name === 'Editor helpers')).toBe(
                false
            );
            expect(view.runtimeRoot.children).toHaveLength(2);
            const target = view.runtimeStage.renderer.createRenderTarget({ width: 64, height: 64 });
            try {
                view.runtimeStage.renderer.setRenderTarget(target);
                view.runtimeStage.tick(0);
                const visible = await target.readColorAttachment();
                const transform = structuredClone(scene.nodes['camera']?.transform);
                if (!transform) throw new Error('Missing camera');
                transform.position.x = 8;
                view.applyTransforms({ camera: transform });
                view.runtimeStage.tick(0);
                const hidden = await target.readColorAttachment();
                const changed = visible.data.reduce(
                    (sum, value, index) =>
                        sum + (Math.abs(value - (hidden.data[index] ?? 0)) > 10 ? 1 : 0),
                    0
                );
                expect(changed).toBeGreaterThan(100);
                expect(view.runtimeCamera).toBe(camera);
                expect(camera?.x).toBe(8);
                expect(scene.nodes['camera']?.transform.position.x).toBe(0);
                expect(errors).toEqual([]);
            } finally {
                view.runtimeStage.renderer.setRenderTarget(null);
                target.destroy();
            }
        });
    }

    for (const backend of ['webgl2', 'webgpu'] as const) {
        it(`compares shadowed local lights, temporal edges and indirect light along the same route on ${backend}`, async () => {
            const scene = fixtureScene();
            scene.environment.ambientIntensity = 0.08;
            scene.nodes['lamp'] = {
                ...node('light', 2),
                light: { kind: 'spot', color: '#ffffff', intensity: 8, range: 9, shadows: true }
            };
            scene.nodes['fill'] = {
                ...node('light', 2),
                light: { kind: 'point', color: '#ffaa99', intensity: 2, range: 7, shadows: false }
            };
            scene.materials['wall'] = { name: 'Wall', color: '#dddccc', roughness: 1, metallic: 0 };
            const wall = node('mesh', -0.8);
            wall.transform.scale = { x: 4, y: 3, z: 0.2 };
            scene.nodes['wall'] = { ...wall, geometry: 'cube', material: 'wall' };
            const rail = node('mesh', 0.9);
            rail.transform.rotation.z = 17;
            rail.transform.scale = { x: 0.075, y: 2.2, z: 0.1 };
            scene.nodes['rail'] = { ...rail, geometry: 'cube', material: 'red' };
            const drawCounts: number[] = [];
            const captures: Uint8Array[] = [];
            for (const quality of ['forward', 'temporal', 'indirect'] as const) {
                const { view, errors } = await create(backend, quality);
                view.setScene(scene);
                view.setCamera('camera');
                expect(view.getRuntimeNode('lamp')).toBeInstanceOf(H.SpotLight);
                expect(view.getRuntimeNode('fill')).toBeInstanceOf(H.PointLight);
                view.runtimeStage.tick(0);
                await view.runtimeStage.renderer.waitForIdle();
                const target = view.runtimeStage.renderer.createRenderTarget({
                    width: 64,
                    height: 64,
                    ...(quality === 'forward' ? {} : { depthStencilAttachment: false as const })
                });
                try {
                    view.runtimeStage.renderer.setRenderTarget(target);
                    const authoredCamera = scene.nodes['camera'];
                    if (!authoredCamera) throw new Error('Missing route camera');
                    const camera = structuredClone(authoredCamera.transform);
                    for (let frame = 0; frame < 8; frame++) {
                        camera.position.x = frame / 64;
                        view.applyTransforms({ camera });
                        view.runtimeStage.tick(16);
                    }
                    drawCounts.push(view.runtimeStage.renderer.renderInfo.drawCount);
                    const image = await target.readColorAttachment();
                    captures.push(new Uint8Array(image.data));
                    expect(image.data.some((value, i) => i % 4 === 0 && value > 40)).toBe(true);
                    expect(errors).toEqual([]);
                } finally {
                    view.runtimeStage.renderer.setRenderTarget(null);
                    target.destroy();
                    view.destroy();
                }
            }
            expect(drawCounts[1]).toBeGreaterThan(drawCounts[0] ?? Infinity);
            expect(drawCounts[2]).toBeGreaterThan(drawCounts[1] ?? Infinity);
            for (let i = 1; i < captures.length; i++) {
                const previous = captures[i - 1];
                const current = captures[i];
                if (!current || !previous) throw new Error('Missing comparison image');
                expect(
                    current.reduce(
                        (sum, value, index) =>
                            sum + Number(Math.abs(value - (previous[index] ?? 0)) > 2),
                        0
                    )
                ).toBeGreaterThan(16);
            }
        }, 90000);
    }

    it('draws matching depth-tested courier pennants in the authored passage through the Player viewport', async () => {
        const project = createLanternPassage();
        const hall = project.scenes[project.activeSceneId];
        if (!hall) throw new Error('Missing passage');
        const compare: Uint8Array[] = [];
        for (const mode of ['vertex', 'compute'] as const) {
            const { view, errors } = await create('webgpu', 'forward', mode);
            view.setScene(hall);
            view.setCamera('camera');
            const courier = view.getRuntimeNode('courier');
            const anchor = view.getRuntimeNode('courier-pennant');
            if (!anchor || !courier) throw new Error('Missing pennant attachment');
            // Inspect the outer shoulder using the actual playable camera, looking from the side.
            view.runtimeCamera
                .setPosition(courier.x - 1.9, courier.y + 0.6, courier.z + 1.2)
                .lookAt(new H.Vector3(courier.x - 0.15, courier.y + 0.4, courier.z));
            view.stepModelAnimations(0.23);
            const target = view.runtimeStage.renderer.createRenderTarget({
                width: 128,
                height: 128
            });
            try {
                view.runtimeStage.renderer.setRenderTarget(target);
                view.runtimeStage.tick(0);
                const visible = (await target.readColorAttachment()).data;
                anchor.visible = false;
                view.runtimeStage.tick(0);
                const hidden = (await target.readColorAttachment()).data;
                expect(
                    visible.reduce(
                        (sum, v, i) => sum + Number(Math.abs(v - (hidden[i] ?? 0)) > 10),
                        0
                    )
                ).toBeGreaterThan(24);
                compare.push(visible);
                expect(errors).toEqual([]);
            } finally {
                view.runtimeStage.renderer.setRenderTarget(null);
                target.destroy();
                view.destroy();
            }
        }
        expect(compare[1]).toEqual(compare[0]);
    }, 30000);

    it('keeps GLB clips on the explicit playback clock and restores their reference pose', async () => {
        const { view, errors } = await create('webgl2');
        const asset = await importAsset(animatedModel());
        const scene = fixtureScene();
        scene.nodes['model'] = { ...node('model'), asset: asset.id };
        delete scene.nodes['cube'];
        await view.setAssets({ [asset.id]: asset });
        view.setScene(scene);
        await view.waitForAssets();
        const wrapper = view.getRuntimeNode('model');
        let animated: H.Node | undefined;
        wrapper?.traverse(value => {
            if (value.name === 'Animated triangle') animated = value;
        });
        expect(animated).toBeDefined();
        view.startModelAnimations();
        view.stepModelAnimations(0.5);
        expect(animated?.x).toBeCloseTo(0.5);
        H.Animation.tick(1000);
        expect(animated?.x).toBeCloseTo(0.5);
        view.stopModelAnimations();
        expect(animated?.x).toBe(0);
        view.startModelAnimations();
        view.stepModelAnimations(0.25);
        expect(animated?.x).toBeCloseTo(0.25);
        view.stopModelAnimations();
        expect(errors).toEqual([]);
    });

    it('does not restart explicitly stopped rendering on visibility or caller-owned page transitions', async () => {
        const { view } = await create('webgl2');
        view.setScene(fixtureScene());
        view.setCamera('camera');
        const ticks = vi.spyOn(view.runtimeStage, 'tick');
        document.dispatchEvent(new Event('visibilitychange'));
        window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
        await new Promise<void>(resolve => {
            requestAnimationFrame(() => {
                resolve();
            });
        });
        expect(ticks).not.toHaveBeenCalled();
        view.startRendering();
        await expect.poll(() => ticks.mock.calls.length).toBeGreaterThan(0);
        view.stopRendering();
        await view.runtimeStage.renderer.waitForIdle();
        const count = ticks.mock.calls.length;
        document.dispatchEvent(new Event('visibilitychange'));
        window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
        window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
        await new Promise<void>(resolve => {
            requestAnimationFrame(() => {
                resolve();
            });
        });
        expect(ticks).toHaveBeenCalledTimes(count);
        expect(view.runtimeRoot.parent).toBe(view.runtimeStage);
        view.destroy();
        await expect(view.waitForAssets()).rejects.toThrow('destroyed');
    });
});

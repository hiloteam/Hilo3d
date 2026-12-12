import './style.css';
import './quality';
import packageJson from '../../package.json' with { type: 'json' };
import {
    openPlayerDeployment,
    type PlayerDeployment,
    type PlayerLightingDetail
} from '../player-content';
import { PlayerCellResidency } from '../player-cell-residency';
import { PlayerSceneStaging } from '../player-scene-staging';
import { PlayerProgress } from '../player-progress';
import type { PlayerManifest } from '../player-manifest';
import type { ProjectDocument } from '../project';
import { EditorViewport } from '../viewport';
import { PlayController } from '../play-controller';
import { ComponentAudioSession } from '../component-runtime';
import { createViewportPlayback, type ViewportPlayback } from '../viewport-playback';

function element(id: string): HTMLElement;
function element<T extends HTMLElement>(id: string, type: new () => T): T;
function element(id: string, type?: new () => HTMLElement): HTMLElement {
    const value = document.getElementById(id);
    if (!value || (type && !(value instanceof type)))
        throw new Error(`Missing Player element: ${id}`);
    return value;
}
const root = element('player');
const host = element('viewport');
const status = element('status');
const error = element('error');
const welcome = element('welcome');
const start = element('start', HTMLButtonElement);
const pause = element('pause', HTMLButtonElement);
const restart = element('restart', HTMLButtonElement);
const scenes = element('scene', HTMLSelectElement);
const loading = new AbortController();
const checkpoint = element('checkpoint', HTMLButtonElement);
let deployment: PlayerDeployment;
let staging: PlayerSceneStaging | undefined;
let authored: ProjectDocument;
let project: ProjectDocument;
let progress: PlayerProgress | undefined;
let manifest: PlayerManifest;
let viewport: EditorViewport | undefined;
let playback: ViewportPlayback | undefined;
let lightingDetails: readonly PlayerLightingDetail[] = [];
const cellResidency = new PlayerCellResidency((state, failure) => {
    if (state) root.dataset['lighting'] = state;
    else delete root.dataset['lighting'];
    if (failure) root.dataset['lightingError'] = failure;
    else delete root.dataset['lightingError'];
});

function refineLighting(): void {
    const scene = project.scenes[project.activeSceneId];
    if (!viewport || !scene) return;
    const coarse = new Map(
        Object.entries(scene.lightingCells ?? {}).map(([id, cell]) => [id, cell.baked])
    );
    cellResidency.install(lightingDetails, (id, asset) => {
        const cell = scene.lightingCells?.[id];
        const original = coarse.get(id);
        if (!cell || !original) throw new Error('Player lighting source changed');
        const previous = cell.baked;
        cell.baked = asset ? { key: original.key, asset } : original;
        try {
            if (!destroyed && scene === project.scenes[project.activeSceneId])
                viewport?.refreshBakedLighting(scene);
        } catch (cause) {
            cell.baked = previous ?? original;
            throw cause;
        }
    });
    cellResidency.select(viewport.activeLightingCells);
}
let controller: PlayController | undefined;
let pendingAudio: ComponentAudioSession | null = null;
let destroyed = false;
let switching = false;
let resumeVisible = false;
let suspended = false;
const keys = new Set<string>();
let pointer = { x: 0, y: 0, buttons: 0 };

function report(cause: unknown): void {
    if (destroyed) return;
    const message = cause instanceof Error ? cause.message : String(cause);
    error.textContent = message;
    error.hidden = false;
    root.dataset['error'] = message;
}
function input(): void {
    controller?.setInput({ keys: [...keys], pointer });
}
function clearInput(): void {
    keys.clear();
    pointer = { ...pointer, buttons: 0 };
    input();
}

async function prepareScene(replaceAssets = false): Promise<void> {
    const scene = project.scenes[project.activeSceneId];
    if (!viewport || !scene) throw new Error('Player scene is unavailable');
    if (replaceAssets) await viewport.setAssets(project.assets, scene);
    else viewport.setScene(scene);
    await viewport.waitForAssets();
    if (destroyed) throw new DOMException('Player closed', 'AbortError');
    viewport.setCamera(manifest.cameras[project.activeSceneId] ?? null);
    if (!manifest.cameras[project.activeSceneId]) viewport.focus(null);
}

/** Audio is unlocked in the original gesture, before WASM/asset/script initialization awaits. */
function begin(): void {
    try {
        if (
            !controller ||
            switching ||
            destroyed ||
            suspended ||
            document.hidden ||
            controller.state === 'starting' ||
            controller.state === 'playing'
        )
            return;
        error.hidden = true;
        delete root.dataset['error'];
        const scene = project.scenes[project.activeSceneId];
        if (!scene) return;
        const audio = controller.state === 'paused' ? null : ComponentAudioSession.create(scene);
        pendingAudio = audio;
        void (audio?.unlock() ?? playback?.runtime.unlockAudio() ?? Promise.resolve()).catch(
            report
        );
        void controller
            .play()
            .catch(report)
            .finally(() => {
                if (pendingAudio === audio) {
                    pendingAudio = null;
                    void audio?.stop().catch(report);
                }
            });
        host.focus();
    } catch (cause) {
        report(cause);
    }
}

function disableProgress(cause: unknown): void {
    progress = undefined;
    checkpoint.hidden = true;
    report(cause);
}

function restoredProject(source: ProjectDocument): ProjectDocument {
    try {
        return progress?.restoreScene(source) ?? source;
    } catch (cause) {
        disableProgress(cause);
        return source;
    }
}

async function saveProgress(): Promise<void> {
    if (!progress || !controller) return;
    const source = authored;
    const transforms = await controller.checkpoint();
    if (transforms) {
        try {
            progress.saveScene(source, transforms);
        } catch (cause) {
            disableProgress(cause);
        }
    }
}
checkpoint.addEventListener('click', () => {
    if (!controller || switching || checkpoint.disabled) return;
    const resumeAfterSave = controller.playbackRequested;
    const scene = authored;
    checkpoint.disabled = true;
    void saveProgress()
        .then(async () => {
            if (progress) status.textContent = 'Checkpoint saved.';
            if (resumeAfterSave && !switching && !destroyed && !suspended && scene === authored)
                await controller?.play();
        })
        .catch(report)
        .finally(() => {
            checkpoint.disabled = false;
        });
});

async function changeScene(
    id: string,
    mode: 'select' | 'travel' | 'restart' = 'select'
): Promise<void> {
    if (!controller || !staging || switching || destroyed) return;
    if (!deployment.sceneNames.has(id)) throw new Error('Unknown Player scene');
    const previous = { authored, manifest, lightingDetails };
    const wasPlaying = controller.playbackRequested;
    switching = true;
    start.disabled = true;
    scenes.disabled = true;
    clearInput();
    let replaced = false;
    try {
        const next =
            id === authored.activeSceneId
                ? { project: authored, manifest, lightingDetails }
                : await staging.acquire(id, authored);
        if (id === authored.activeSceneId) staging.cancel();
        loading.signal.throwIfAborted();
        if (mode !== 'restart') await saveProgress();
        await controller.dispose();
        loading.signal.throwIfAborted();
        playback = undefined;
        cellResidency.reset();
        replaced = true;
        authored = next.project;
        manifest = next.manifest;
        lightingDetails = next.lightingDetails ?? [];
        project = mode === 'restart' ? authored : restoredProject(authored);
        await prepareScene(true);
        refineLighting();
        if (progress) {
            try {
                if (mode === 'restart') progress.resetScene(id);
                progress.enter(id);
            } catch (cause) {
                disableProgress(cause);
            }
        }
        status.textContent = 'Ready. Start to run this scene and enable sound.';
        welcome.hidden = false;
        start.textContent = 'Start experience';
        root.dataset['scene'] = id;
    } catch (cause) {
        if (replaced && !loading.signal.aborted) {
            authored = previous.authored;
            project = restoredProject(previous.authored);
            manifest = previous.manifest;
            lightingDetails = previous.lightingDetails;
            await prepareScene(true);
            refineLighting();
        }
        if (wasPlaying && !loading.signal.aborted && !suspended && controller.state === 'paused')
            await controller.play();
        throw cause;
    } finally {
        switching = false;
        scenes.value = project.activeSceneId;
        scenes.disabled = destroyed;
        start.disabled = destroyed;
    }
    if (mode === 'travel') begin();
}

start.addEventListener('click', begin);
pause.addEventListener('click', () => {
    if (controller?.state === 'playing') controller.pause();
    else begin();
});
restart.addEventListener('click', () => {
    if (switching || destroyed) return;
    try {
        const scene = project.scenes[project.activeSceneId];
        if (!scene) return;
        const audio = ComponentAudioSession.create(scene);
        void audio?.unlock().catch(report);
        void changeScene(project.activeSceneId, 'restart')
            .then(async () => {
                if (destroyed) return;
                pendingAudio = audio;
                await controller?.play();
            })
            .catch(report)
            .finally(() => {
                if (pendingAudio === audio) pendingAudio = null;
                // Only the new component runtime may retain this session.
                if (!playback || playback.runtime.getDiagnostics().stopped || destroyed)
                    void audio?.stop().catch(report);
            });
    } catch (cause) {
        report(cause);
    }
});
scenes.addEventListener('change', () => {
    void changeScene(scenes.value).catch(report);
});
element('fullscreen').addEventListener('click', () => {
    void (document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen()).catch(
        report
    );
});
window.addEventListener('keydown', event => {
    if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLSelectElement ||
        event.target instanceof HTMLButtonElement
    )
        return;
    keys.add(
        event.code === 'Space'
            ? 'Space'
            : event.key.startsWith('Arrow')
              ? event.key
              : event.key.toLowerCase()
    );
    input();
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code))
        event.preventDefault();
});
window.addEventListener('keyup', event => {
    keys.delete(
        event.code === 'Space'
            ? 'Space'
            : event.key.startsWith('Arrow')
              ? event.key
              : event.key.toLowerCase()
    );
    input();
});
host.addEventListener('pointermove', event => {
    const bounds = host.getBoundingClientRect();
    pointer = {
        x: ((event.clientX - bounds.left) / Math.max(1, bounds.width)) * 2 - 1,
        y: 1 - ((event.clientY - bounds.top) / Math.max(1, bounds.height)) * 2,
        buttons: event.buttons
    };
    input();
});
host.addEventListener('pointerdown', event => {
    pointer.buttons = event.buttons;
    input();
    host.focus();
});
window.addEventListener('pointerup', event => {
    pointer.buttons = event.buttons;
    input();
});
window.addEventListener('pointercancel', clearInput);
window.addEventListener('blur', clearInput);

function suspend(): void {
    suspended = true;
    resumeVisible ||= controller?.playbackRequested ?? false;
    clearInput();
    controller?.pause();
    viewport?.stopRendering();
}
function resume(): void {
    if (destroyed || document.hidden) return;
    suspended = false;
    viewport?.startRendering();
    if (resumeVisible && controller?.active) void controller.play().catch(report);
    resumeVisible = false;
}
document.addEventListener('visibilitychange', () => {
    if (document.hidden) suspend();
    else resume();
});
window.addEventListener('pagehide', event => {
    suspend();
    if (event.persisted) return;
    destroyed = true;
    loading.abort();
    cellResidency.reset();
    staging?.cancel();
    const current = viewport;
    void Promise.all([controller?.dispose(), pendingAudio?.stop()])
        .finally(() => current?.destroy())
        .catch(() => undefined);
});
window.addEventListener('pageshow', event => {
    if (event.persisted) resume();
});

async function boot(): Promise<void> {
    if (location.protocol === 'file:')
        throw new Error('Serve this folder over HTTP or HTTPS to open the experience.');
    deployment = await openPlayerDeployment(
        new URL('.', document.baseURI),
        packageJson.version,
        loading.signal
    );
    staging = new PlayerSceneStaging(deployment);
    if (deployment.rememberProgress) {
        try {
            progress = new PlayerProgress(deployment.projectId, deployment.revision, localStorage);
            checkpoint.hidden = false;
        } catch (cause) {
            disableProgress(cause);
        }
    }
    const savedScene = progress?.activeSceneId;
    const initialSceneId =
        savedScene && deployment.sceneNames.has(savedScene) ? savedScene : deployment.startSceneId;
    const initial = await deployment.loadScene(initialSceneId, loading.signal);
    authored = initial.project;
    project = restoredProject(authored);
    manifest = initial.manifest;
    lightingDetails = initial.lightingDetails ?? [];
    loading.signal.throwIfAborted();
    document.title = manifest.title;
    element('title').textContent = manifest.title;
    element('welcome-title').textContent = manifest.title;
    scenes.replaceChildren(
        ...Array.from(deployment.sceneNames, ([sceneId, name]) => new Option(name, sceneId))
    );
    scenes.value = project.activeSceneId;
    const backend = new URL(location.href).searchParams.get('backend') ?? 'auto';
    if (backend !== 'auto' && backend !== 'webgl2' && backend !== 'webgpu')
        throw new Error('Unknown rendering backend');
    viewport = await EditorViewport.create(host, () => undefined, report, undefined, {
        mode: 'player',
        backend,
        managePageLifecycle: false,
        autoStart: false
    });
    if (destroyed) {
        viewport.destroy();
        return;
    }
    viewport.onLightingDemand = ids => {
        cellResidency.select(ids);
    };
    await prepareScene(true);
    refineLighting();
    try {
        progress?.enter(initialSceneId);
    } catch (cause) {
        disableProgress(cause);
    }
    if (!document.hidden && !suspended) viewport.startRendering();
    controller = new PlayController({
        getProject: () => project,
        getClipId: () => manifest.clips[project.activeSceneId] ?? null,
        beforeStart: async signal => {
            // Scene assets are the startup dependency. The previous display submission can finish
            // independently while the script sandbox and components initialize.
            await prepareScene();
            signal.throwIfAborted();
        },
        createComponents: async (scene, source, signal) => {
            if (!viewport) throw new Error('Player renderer is missing');
            const audio = pendingAudio;
            pendingAudio = null;
            playback = await createViewportPlayback(viewport, scene, source, signal, audio);
            return playback;
        },
        onTransforms: transforms => viewport?.applyTransforms(transforms),
        onRestore: () => {
            const scene = project.scenes[project.activeSceneId];
            if (!destroyed && scene) {
                viewport?.setScene(scene);
                viewport?.setCamera(manifest.cameras[project.activeSceneId] ?? null);
            }
        },
        onState: (state, time) => {
            viewport?.setPlaybackStarting(state === 'starting');
            if (state === 'starting' && (suspended || document.hidden)) controller?.pause();
            root.dataset['state'] = state;
            root.dataset['time'] = time.toFixed(4);
            start.disabled = state === 'starting';
            pause.disabled = state !== 'playing' && state !== 'paused';
            pause.textContent = state === 'paused' ? 'Resume' : 'Pause';
            restart.disabled = state === 'starting';
            scenes.disabled = switching || state === 'starting';
            welcome.hidden = state === 'playing' || state === 'paused';
            element('toolbar').hidden = !manifest.showControls && welcome.hidden;
            if (state === 'starting') status.textContent = 'Starting scripts, physics and effects…';
            if (state === 'stopped') status.textContent = 'Ready to start.';
        },
        onPrefetch: id => {
            if (!switching && !destroyed) staging?.prefetch(id, authored, report);
        },
        onTravel: id => {
            void changeScene(id, 'travel').catch(report);
        },
        onLog: message => {
            root.dataset['lastLog'] = message.slice(0, 1000);
        },
        onError: report
    });
    element('backend').textContent = viewport.backend.toUpperCase();
    start.disabled = false;
    restart.disabled = false;
    status.textContent = 'Start to explore this scene and enable sound.';
    root.dataset['ready'] = 'true';
    root.dataset['state'] = 'stopped';
    root.dataset['scene'] = project.activeSceneId;
    if (new URL(location.href).searchParams.get('test') === '1') {
        Reflect.set(window, '__HILO_PLAYER_TEST__', {
            step: async () => {
                await controller?.step();
            },
            snapshot: () => ({
                state: controller?.state,
                time: controller?.elapsedTime,
                components: playback?.runtime.getDiagnostics(),
                transforms: Object.fromEntries(
                    Object.keys(project.scenes[project.activeSceneId]?.nodes ?? {}).map(id => {
                        const node = viewport?.getRuntimeNode(id);
                        return [id, node ? { x: node.x, y: node.y, z: node.z } : null];
                    })
                )
            })
        });
    }
}
void boot().catch(async (cause: unknown) => {
    cellResidency.reset();
    viewport?.stopRendering();
    await controller?.dispose();
    await pendingAudio?.stop();
    viewport?.destroy();
    if (!destroyed) {
        status.textContent = 'The experience could not be opened.';
        report(cause);
    }
});

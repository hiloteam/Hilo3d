import { MAX_SCENE_LIGHTING_CELLS } from './cell-lighting-selection';
import {
    parseBakedCellLighting,
    type BakedCellLighting
} from '../src/render/lighting/BakedCellLighting';
import type { SceneLightingCell } from './cell-lighting';
import {
    assetBytes,
    assetHash,
    MAX_ASSET_BYTES,
    encodeAssetBytes,
    validateProjectAssetDecoding
} from './assets';
import { readBoundedResponse } from './bounded-response';
import { validateProject, type ProjectDocument } from './project';
import { validatePlayerManifest, type PlayerManifest } from './player-manifest';
import { importProjectArchive } from './project-archive';

const MiB = 1024 * 1024;
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const hashPattern = /^[a-f0-9]{64}$/u;

interface ContentFile {
    hash: string;
    size: number;
}
interface SceneEntry extends ContentFile {
    name: string;
}
export interface PlayerLightingDetail {
    readonly cellId: string;
    load(signal: AbortSignal): Promise<BakedCellLighting>;
}
interface PlayerScene {
    lightingDetails?: readonly PlayerLightingDetail[];
    project: ProjectDocument;
    manifest: PlayerManifest;
}
export interface PlayerDeployment {
    projectId: string;
    revision: number;
    startSceneId: string;
    rememberProgress: boolean;
    sceneNames: ReadonlyMap<string, string>;
    loadScene(id: string, signal: AbortSignal, previous?: ProjectDocument): Promise<PlayerScene>;
}

function resourcePath(hash: string): string {
    return `content/${hash}.bin`;
}
function json(value: unknown): Uint8Array<ArrayBuffer> {
    return encoder.encode(JSON.stringify(value));
}

/** Preserve the eight exact corner probes for startup, even if the detail file never arrives. */
function coarseLighting(asset: BakedCellLighting): BakedCellLighting {
    const [nx, ny, nz] = asset.dimensions;
    const irradiance: number[] = [];
    const visibility: number[] = [];
    for (const z of [0, nz - 1])
        for (const y of [0, ny - 1])
            for (const x of [0, nx - 1]) {
                const index = x + nx * (y + ny * z);
                irradiance.push(...asset.irradiance.slice(index * 18, (index + 1) * 18));
                visibility.push(...asset.visibility.slice(index * 6, (index + 1) * 6));
            }
    return { ...asset, dimensions: [2, 2, 2], irradiance, visibility, lightmaps: [] };
}

/** Cook one dependency closure per playable scene. Prefab instances already have concrete nodes. */
export function packPlayerContent(
    files: Map<string, Uint8Array<ArrayBuffer>>,
    project: ProjectDocument,
    settings: PlayerManifest
): void {
    const scenes: Record<string, SceneEntry> = {};
    const put = (bytes: Uint8Array<ArrayBuffer>): ContentFile => {
        const hash = assetHash(bytes);
        files.set(resourcePath(hash), bytes);
        return { hash, size: bytes.length };
    };
    for (const [id, scene] of Object.entries(project.scenes)) {
        const assetIds = new Set<string>();
        const scriptIds = new Set<string>();
        for (const node of Object.values(scene.nodes)) {
            if (node.asset) assetIds.add(node.asset);
            if (node.components?.audio) assetIds.add(node.components.audio.asset);
            for (const scriptId of node.scripts ?? []) scriptIds.add(scriptId);
        }
        for (const material of Object.values(scene.materials)) {
            for (const key of [
                'baseColorTexture',
                'normalTexture',
                'metallicRoughnessTexture',
                'emissiveTexture'
            ] as const) {
                const texture = material[key];
                if (texture) assetIds.add(texture);
            }
        }
        const assets = Object.fromEntries(
            Array.from(assetIds, assetId => {
                const asset = project.assets[assetId];
                if (!asset) throw new Error('Missing Player asset');
                const { name, kind, mimeType, size, hash, source } = asset;
                const metadata = { id: assetId, name, kind, mimeType, size, hash, source };
                if (!files.has(resourcePath(asset.hash)))
                    files.set(resourcePath(asset.hash), assetBytes(asset));
                return [assetId, metadata];
            })
        );
        const scripts = Object.fromEntries(
            Array.from(scriptIds, scriptId => {
                const script = project.scripts[scriptId];
                if (!script) throw new Error('Missing Player script');
                return [scriptId, { ...script, source: put(encoder.encode(script.source)) }];
            })
        );
        const clips = Object.fromEntries(
            Object.entries(project.clips).filter(([, clip]) => clip.sceneId === id)
        );
        const camera = settings.cameras[id];
        const clip = settings.clips[id];
        const lightingFiles: Record<string, ContentFile> = {};
        const lightingCells: Record<string, SceneLightingCell> = {};
        for (const [cellId, cell] of Object.entries(scene.lightingCells ?? {})) {
            if (cell.baked) {
                const bytes = json(cell.baked.asset);
                if (bytes.length > 2 * MiB) throw new Error('Player lighting detail exceeds 2 MiB');
                lightingFiles[cellId] = put(bytes);
                lightingCells[cellId] = {
                    ...cell,
                    baked: { key: cell.baked.key, asset: coarseLighting(cell.baked.asset) }
                };
            } else lightingCells[cellId] = cell;
        }
        const content = put(
            json({
                project: {
                    ...project,
                    activeSceneId: id,
                    scenes: { [id]: scene.lightingCells ? { ...scene, lightingCells } : scene },
                    assets,
                    scripts,
                    clips,
                    prefabs: {},
                    instances: {}
                },
                ...(Object.keys(lightingFiles).length ? { lightingFiles } : {}),
                settings: {
                    ...settings,
                    startSceneId: id,
                    cameras: camera ? { [id]: camera } : {},
                    clips: clip ? { [id]: clip } : {}
                }
            })
        );
        if (content.size > 32 * MiB) throw new Error('Player scene content exceeds 32 MiB');
        scenes[id] = { name: scene.name, ...content };
    }
    files.set(
        'player.json',
        json({
            format: 'hilo3d-player',
            version: 2,
            engineVersion: settings.engineVersion,
            projectId: project.id,
            revision: project.revision,
            startSceneId: settings.startSceneId,
            rememberProgress: settings.rememberProgress === true,
            scenes
        })
    );
}

function record(value: unknown): Record<string, unknown> {
    if (!value || typeof value !== 'object' || Array.isArray(value))
        throw new Error('Invalid Player content record');
    return value as Record<string, unknown>;
}
function reference(value: unknown, maximum: number): ContentFile {
    const input = record(value);
    const size = input['size'];
    const hash = input['hash'];
    if (
        typeof size !== 'number' ||
        !Number.isSafeInteger(size) ||
        size < 0 ||
        size > maximum ||
        typeof hash !== 'string' ||
        !hashPattern.test(hash)
    )
        throw new Error('Invalid Player content fingerprint or size');
    return { size, hash };
}
async function readFile(
    base: URL,
    path: string,
    budget: number,
    signal: AbortSignal
): Promise<Uint8Array<ArrayBuffer>> {
    signal.throwIfAborted();
    const response = await fetch(new URL(path, base), { signal });
    if (!response.ok)
        throw new Error(`Could not load deployment resource (${String(response.status)})`);
    return readBoundedResponse(response, budget, signal);
}
async function readContent(
    base: URL,
    file: ContentFile,
    signal: AbortSignal
): Promise<Uint8Array<ArrayBuffer>> {
    const bytes = await readFile(base, resourcePath(file.hash), file.size, signal);
    if (bytes.length !== file.size || assetHash(bytes) !== file.hash)
        throw new Error('Player content integrity check failed');
    return bytes;
}

function stableId(value: unknown): value is string {
    return (
        typeof value === 'string' &&
        value.length <= 64 &&
        /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u.test(value) &&
        value !== 'constructor' &&
        value !== 'prototype'
    );
}

/** Read the selected scene and its dependencies before publishing any new active project state. */
export async function openPlayerDeployment(
    base: URL,
    version: string,
    signal: AbortSignal
): Promise<PlayerDeployment> {
    const index = record(
        JSON.parse(
            decoder.decode(await readFile(base, 'player.json', 128 * 1024, signal))
        ) as unknown
    );
    if (index['format'] !== 'hilo3d-player' || (index['version'] !== 1 && index['version'] !== 2))
        throw new Error('Unsupported Player manifest');
    if (index['engineVersion'] !== version)
        throw new Error(
            'This project requires a different Player runtime version. Re-export it from Studio.'
        );
    if (index['version'] === 1) {
        const legacy = await importProjectArchive(
            new Blob([await readFile(base, 'project.zip', 128 * MiB, signal)])
        );
        const manifest = validatePlayerManifest(index, legacy);
        return {
            projectId: legacy.id,
            revision: legacy.revision,
            startSceneId: manifest.startSceneId,
            sceneNames: new Map(
                Object.entries(legacy.scenes).map(([id, scene]) => [id, scene.name])
            ),
            rememberProgress: manifest.rememberProgress === true,
            loadScene(id, currentSignal) {
                currentSignal.throwIfAborted();
                if (!Object.hasOwn(legacy.scenes, id))
                    return Promise.reject(new Error('Unknown Player scene'));
                return Promise.resolve({ project: { ...legacy, activeSceneId: id }, manifest });
            }
        };
    }
    const startSceneId = index['startSceneId'];
    const projectId = index['projectId'];
    const revision = index['revision'];
    const rememberProgress = index['rememberProgress'];
    if (
        !stableId(startSceneId) ||
        !stableId(projectId) ||
        typeof revision !== 'number' ||
        !Number.isSafeInteger(revision) ||
        revision < 0 ||
        typeof rememberProgress !== 'boolean'
    )
        throw new Error('Invalid Player project identity');
    const entries = Object.entries(record(index['scenes']));
    if (!entries.length || entries.length > 32) throw new Error('Invalid Player scene count');
    const scenes = new Map<string, SceneEntry>();
    for (const [id, value] of entries) {
        const entry = record(value);
        if (
            !stableId(id) ||
            typeof entry['name'] !== 'string' ||
            entry['name'].length > 120 ||
            !entry['name'].trim()
        )
            throw new Error('Invalid Player scene directory');
        scenes.set(id, { ...reference(entry, 32 * MiB), name: entry['name'] });
    }
    if (!scenes.has(startSceneId)) throw new Error('Missing Player start scene');
    return {
        projectId,
        revision,
        startSceneId,
        rememberProgress,
        sceneNames: new Map(Array.from(scenes, ([id, entry]) => [id, entry.name])),
        async loadScene(id, currentSignal, previous) {
            const entry = scenes.get(id);
            if (!entry) throw new Error('Unknown Player scene');
            const data = record(
                JSON.parse(decoder.decode(await readContent(base, entry, currentSignal))) as unknown
            );
            const candidate = record(data['project']);
            const sceneKeys = Object.keys(record(candidate['scenes']));
            if (
                candidate['id'] !== projectId ||
                candidate['revision'] !== revision ||
                candidate['activeSceneId'] !== id ||
                sceneKeys.length !== 1 ||
                sceneKeys[0] !== id
            )
                throw new Error('Player scene identity mismatch');
            const assets = Object.entries(record(candidate['assets']));
            const scripts = Object.entries(record(candidate['scripts']));
            if (assets.length > 128 || scripts.length > 64)
                throw new Error('Player scene exceeds dependency limit');
            let bytes = 0;
            const requests = assets.map(([assetId, value]) => {
                const meta = record(value);
                const file = reference(meta, MAX_ASSET_BYTES);
                bytes += file.size;
                if (!stableId(assetId) || meta['id'] !== assetId || bytes > 64 * MiB)
                    throw new Error('Invalid Player scene asset dependencies');
                return { assetId, meta, file };
            });
            const scriptRequests = scripts.map(([scriptId, value]) => {
                const meta = record(value);
                if (!stableId(scriptId) || meta['id'] !== scriptId)
                    throw new Error('Invalid Player script identity');
                return { scriptId, meta, file: reference(meta['source'], 65536) };
            });
            const hydratedAssets: Record<string, unknown> = {};
            for (const { assetId, meta, file } of requests) {
                const cached = previous?.assets[assetId];
                const payload =
                    cached?.hash === file.hash && cached.size === file.size
                        ? cached.data
                        : encodeAssetBytes(await readContent(base, file, currentSignal));
                hydratedAssets[assetId] = { ...meta, data: payload };
            }
            const hydratedScripts: Record<string, unknown> = {};
            for (const { scriptId, meta, file } of scriptRequests) {
                hydratedScripts[scriptId] = {
                    ...meta,
                    source: decoder.decode(await readContent(base, file, currentSignal))
                };
            }
            const project = validateProject({
                ...candidate,
                assets: hydratedAssets,
                scripts: hydratedScripts
            });
            const manifest = validatePlayerManifest(data['settings'], project);
            if (
                manifest.startSceneId !== id ||
                manifest.engineVersion !== version ||
                (manifest.rememberProgress === true) !== rememberProgress
            )
                throw new Error('Player scene settings differ from deployment');
            await validateProjectAssetDecoding(project.assets);
            currentSignal.throwIfAborted();
            const detailEntries = Object.entries(record(data['lightingFiles'] ?? {}));
            if (detailEntries.length > MAX_SCENE_LIGHTING_CELLS)
                throw new Error('Player lighting dependency limit exceeded');
            const lightingDetails: PlayerLightingDetail[] = detailEntries.map(([cellId, ref]) => {
                const coarse = project.scenes[id]?.lightingCells?.[cellId]?.baked?.asset;
                if (!stableId(cellId) || !coarse)
                    throw new Error('Unknown Player lighting dependency');
                const file = reference(ref, 2 * MiB);
                return {
                    cellId,
                    async load(detailSignal) {
                        const source = await readContent(base, file, detailSignal);
                        const detail = parseBakedCellLighting(
                            JSON.parse(decoder.decode(source)) as unknown
                        );
                        if (
                            detail.id !== cellId ||
                            detail.min.some((v, i) => v !== coarse.min[i]) ||
                            detail.max.some((v, i) => v !== coarse.max[i])
                        )
                            throw new Error('Player lighting detail identity mismatch');
                        detailSignal.throwIfAborted();
                        return detail;
                    }
                };
            });
            return { project, manifest, ...(lightingDetails.length ? { lightingDetails } : {}) };
        }
    };
}

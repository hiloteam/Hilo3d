import type { ProjectDocument } from './project';
import { validateTransform, type SceneNode } from './scene';

type Transforms = Record<string, SceneNode['transform']>;
interface Checkpoint {
    version: 1;
    active: string | null;
    scenes: Record<string, Transforms>;
}

const LIMIT = 1_000_000;

function validId(id: string): boolean {
    return (
        id.length <= 64 &&
        /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u.test(id) &&
        id !== 'constructor' &&
        id !== 'prototype'
    );
}
function entries(value: unknown, limit: number): [string, unknown][] {
    if (!value || typeof value !== 'object' || Array.isArray(value))
        throw new Error('Invalid checkpoint record');
    const pairs = Object.entries(value as Record<string, unknown>);
    if (pairs.length > limit || pairs.some(([id]) => !validId(id)))
        throw new Error('Invalid checkpoint identifiers');
    return pairs;
}
function readCheckpoint(raw: string | null): Checkpoint {
    if (raw === null) return { version: 1, active: null, scenes: {} };
    if (raw.length > LIMIT) throw new Error('Player checkpoint exceeds its storage budget');
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== 'object' || Reflect.get(data, 'version') !== 1)
        throw new Error('Unsupported Player checkpoint');
    const active: unknown = Reflect.get(data, 'active');
    if (active !== null && (typeof active !== 'string' || !validId(active)))
        throw new Error('Invalid checkpoint scene');
    const scenes: Record<string, Transforms> = {};
    for (const [scene, poses] of entries(Reflect.get(data, 'scenes'), 32)) {
        scenes[scene] = Object.fromEntries(
            entries(poses, 1000).map(([id, pose]) => [
                id,
                validateTransform(pose, 'checkpoint pose')
            ])
        );
    }
    return { version: 1, active, scenes };
}

/** Opt-in, atomic pose checkpoints scoped to a deployment and an authored project revision. */
export class PlayerProgress {
    private readonly key: string;
    private data: Checkpoint;
    private serialized: string | null;
    constructor(
        projectId: string,
        revision: number,
        private readonly storage: Storage
    ) {
        this.key = JSON.stringify([
            'hilo3d-player-progress',
            new URL('.', document.baseURI).pathname,
            projectId,
            revision
        ]);
        this.serialized = storage.getItem(this.key);
        this.data = readCheckpoint(this.serialized);
    }

    get activeSceneId(): string | null {
        return this.data.active;
    }

    enter(sceneId: string): void {
        if (!validId(sceneId)) throw new Error('Invalid checkpoint scene');
        if (this.data.active !== sceneId) this.write({ ...this.data, active: sceneId });
    }

    saveScene(authored: ProjectDocument, transforms: Readonly<Transforms>): void {
        const id = authored.activeSceneId;
        const scene = authored.scenes[id];
        if (!scene) throw new Error('Missing checkpoint source scene');
        const poses: Transforms = {};
        for (const [nodeId, transform] of Object.entries(transforms)) {
            const node = scene.nodes[nodeId];
            if (!node || !Object.hasOwn(scene.nodes, nodeId))
                throw new Error('Unknown checkpoint node');
            const pose = validateTransform(transform, 'checkpoint pose');
            if (JSON.stringify(pose) !== JSON.stringify(node.transform)) poses[nodeId] = pose;
        }
        this.write({ version: 1, active: id, scenes: { ...this.data.scenes, [id]: poses } });
    }
    restoreScene(authored: ProjectDocument): ProjectDocument {
        const id = authored.activeSceneId;
        const scene = authored.scenes[id];
        const saved = this.data.scenes[id];
        if (!scene || !saved) return authored;
        const nodes = { ...scene.nodes };
        for (const [nodeId, pose] of Object.entries(saved)) {
            const node = nodes[nodeId];
            if (!node) throw new Error('Checkpoint references a missing node');
            nodes[nodeId] = { ...node, transform: structuredClone(pose) };
        }
        return { ...authored, scenes: { ...authored.scenes, [id]: { ...scene, nodes } } };
    }
    resetScene(sceneId: string): void {
        const scenes = { ...this.data.scenes };
        Reflect.deleteProperty(scenes, sceneId);
        this.write({ ...this.data, scenes });
    }
    private write(data: Checkpoint): void {
        const raw = JSON.stringify(data);
        if (raw.length > LIMIT) throw new Error('Player checkpoint exceeds its storage budget');
        if (this.storage.getItem(this.key) !== this.serialized)
            throw new Error('A newer checkpoint was saved in another tab. Reload to use it.');
        this.storage.setItem(this.key, raw);
        this.serialized = raw;
        this.data = data;
    }
}

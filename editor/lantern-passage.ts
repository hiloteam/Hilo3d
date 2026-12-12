import { rebakeSceneLighting } from './cell-lighting';
import { assetHash, encodeAssetBytes, validateAsset, type ProjectAsset } from './assets';
import { defaultAudioComponent, defaultPhysicsComponent } from './components';
import { createProject, validateProject, type ProjectDocument } from './project';
import type { SceneDocument, SceneNode, Vec3 } from './scene';
import type { ScriptDocument } from './script-types';

function vec3(x: number, y: number, z: number): Vec3 {
    return { x, y, z };
}
function node(
    type: SceneNode['type'],
    name: string,
    position: Vec3,
    scale = vec3(1, 1, 1)
): SceneNode {
    return {
        type,
        name,
        visible: true,
        parent: null,
        transform: { position, scale, rotation: vec3(0, 0, 0) }
    };
}

function cell(courtyard: boolean): SceneDocument {
    const nodes: Record<string, SceneNode> = {};
    function box(
        id: string,
        material: string,
        position: Vec3,
        dimensions: Vec3,
        parent: string | null = null
    ): SceneNode {
        const n: SceneNode = {
            ...node('mesh', id.replaceAll('-', ' '), position, dimensions),
            geometry: 'cube',
            material,
            parent
        };
        nodes[id] = n;
        return n;
    }
    function solid(n: SceneNode, body: 'static' | 'kinematic'): void {
        n.components = { physics: { ...defaultPhysicsComponent(), body, restitution: 0 } };
    }
    solid(box('floor', 'slate', vec3(0, -0.25, 0), vec3(10, 0.5, 4)), 'static');
    for (const side of [-1, 1]) {
        solid(
            box(
                side < 0 ? 'west-stop' : 'east-stop',
                'stone',
                vec3(4.85 * side, 0.4, 0),
                vec3(0.3, 0.8, 4)
            ),
            'static'
        );
    }
    for (let i = 0; i < 6; i++) {
        const x = -4 + i * 1.6;
        box(`column-${String(i)}`, 'stone', vec3(x, 1.3, -1.7), vec3(0.24, 2.6, 0.3));
        box(`capital-${String(i)}`, 'brass', vec3(x, 2.63, -1.7), vec3(0.44, 0.13, 0.46));
        if (courtyard) {
            const branch = node('group', 'Willow frond', vec3(x + 0.4, 1.12, -2.0));
            const branchId = `willow-${String(i)}`;
            nodes[branchId] = branch;
            branch.scripts = ['wind'];
            for (let leaf = 0; leaf < 4; leaf++) {
                const blade = box(
                    `${branchId}-leaf-${String(leaf)}`,
                    'foliage',
                    vec3(leaf * 0.105 - 0.2, 0.13 + leaf * 0.08, 0),
                    vec3(0.09, 0.58, 0.05),
                    branchId
                );
                blade.transform.rotation.z = 12 + leaf * 15;
            }
            box(`hedge-${String(i)}`, 'foliage', vec3(x, 0.6, -2.4), vec3(1.35, 1.2, 0.9));
            for (let j = 0; j < 3; j++)
                box(
                    `rail-${String(i)}-${String(j)}`,
                    'brass',
                    vec3(x + j * 0.43, 0.75, -1.38),
                    vec3(0.036, 1.5, 0.038)
                );
        } else {
            box(`wall-${String(i)}`, 'plaster', vec3(x + 0.65, 1.35, -2.1), vec3(1.25, 2.7, 0.25));
            box(`window-${String(i)}`, 'glass', vec3(x + 0.65, 1.7, -1.96), vec3(0.52, 1.12, 0.05));
        }
    }
    box('lintel', 'stone', vec3(0, 2.88, -1.7), vec3(9.3, 0.27, 0.5));
    const lamp = node('light', 'Lantern', vec3(1.3, 2.85, 0.76));
    lamp.light = { kind: 'point', color: '#ffc97c', intensity: 8, range: 9, shadows: true };
    nodes['lantern'] = lamp;
    box('lantern-glass', 'glass', vec3(1.3, 3.05, 0.76), vec3(0.33, 0.41, 0.32));
    const sun = node('light', 'Low sunlight', vec3(-3, 6, 4));
    sun.light = { kind: 'directional', intensity: courtyard ? 1.45 : 0.75, color: '#fff0cf' };
    sun.transform.rotation = vec3(-45, -25, 0);
    nodes['sun'] = sun;
    const courier = node('group', 'Courier', vec3(-2.8, 0.69, 0.18));
    courier.components = {
        physics: {
            ...defaultPhysicsComponent(),
            body: 'kinematic',
            shape: 'capsule',
            radius: 0.25,
            halfHeight: 0.4
        }
    };
    courier.scripts = [courtyard ? 'return-route' : 'outbound-route'];
    nodes['courier'] = courier;
    nodes['courier-pennant'] = {
        ...node('group', 'Pennant attachment', vec3(-0.24, 0.42, -0.17), vec3(0.7, 0.7, 0.7)),
        parent: 'courier'
    };
    box('coat', 'ochre', vec3(0, 0.1, 0), vec3(0.48, 0.64, 0.41), 'courier');
    box('head', 'stone', vec3(0, 0.61, 0), vec3(0.32, 0.36, 0.32), 'courier');
    box('cap', 'teal', vec3(0, 0.82, 0.04), vec3(0.41, 0.1, 0.4), 'courier');
    for (const [i, side] of [-1, 1].entries()) {
        const limb = box(
            `boot-${String(i)}`,
            'teal',
            vec3(0.14 * side, -0.43, 0),
            vec3(0.18, 0.42, 0.23),
            'courier'
        );
        limb.scripts = [side < 0 ? 'stride-left' : 'stride-right'];
    }
    if (!courtyard) {
        const gate = box('gate', 'teal', vec3(0.85, 1, 0), vec3(0.32, 2, 2.3));
        solid(gate, 'kinematic');
        gate.scripts = ['lift-gate'];
    } else {
        box('fountain-base', 'stone', vec3(1.7, 0.16, -0.88), vec3(1.7, 0.32, 0.85));
        const bowl = box('fountain', 'brass', vec3(1.7, 0.67, -0.88), vec3(0.85, 0.67, 0.85));
        bowl.geometry = 'cylinder';
    }
    const camera = node('camera', 'Passage view', vec3(0, 3.2, 9.9));
    camera.camera = { fov: 38, near: 0.1, far: 70 };
    camera.transform.rotation.x = -11;
    nodes['camera'] = camera;
    return {
        format: 'hilo3d-scene',
        version: 3,
        name: courtyard ? 'Lantern Courtyard' : 'Gatehouse',
        units: 'meters',
        environment: {
            background: courtyard ? '#91b4b5' : '#33454e',
            ambientIntensity: courtyard ? 0.56 : 0.37
        },
        materials: Object.fromEntries(
            Object.entries({
                slate: '#394854',
                stone: '#dbb98a',
                brass: '#bc9140',
                foliage: '#406658',
                plaster: '#ac7252',
                teal: '#245c60',
                ochre: '#e29935',
                glass: '#ffd387'
            }).map(([id, color]) => [
                id,
                {
                    name: id,
                    color,
                    roughness: id === 'brass' ? 0.25 : 0.74,
                    metallic: id === 'brass' ? 0.8 : 0.05,
                    ...(id === 'glass' ? { emissiveColor: '#ffae62' } : {})
                }
            ])
        ),
        nodes
    };
}

function bakePassageLighting(scene: SceneDocument, courtyard: boolean): void {
    // Two charts on the floor meet at the gate. Its collider and the scripted door stay independent.
    // The door and courier receive probes, but their moving geometry never enters the static bake.
    const sources = (near: boolean): string[] => {
        const chart = near ? 'entry-paving' : 'exit-paving';
        scene.nodes[chart] = {
            ...node(
                'mesh',
                near ? 'Entry paving' : 'Exit paving',
                vec3(near ? -2.5 : 2.5, 0.004, 0),
                vec3(5, 1, 4)
            ),
            geometry: 'plane',
            material: 'slate'
        };
        const ids = [chart, near ? 'west-stop' : 'east-stop'];
        for (const i of near ? [0, 1, 2] : [3, 4, 5]) {
            ids.push(`column-${String(i)}`, `${courtyard ? 'hedge' : 'wall'}-${String(i)}`);
        }
        if (!near) ids.push('lantern', 'lantern-glass');
        return ids;
    };
    scene.lightingCells = {
        entry: {
            min: [-5, 0.02, -2.5],
            max: [0, 3.4, 2.5],
            sky: courtyard ? [0.22, 0.29, 0.32] : [0.11, 0.13, 0.16],
            nodes: sources(true)
        },
        exit: {
            min: [0, 0.02, -2.5],
            max: [5, 3.4, 2.5],
            sky: courtyard ? [0.22, 0.29, 0.32] : [0.11, 0.13, 0.16],
            nodes: sources(false)
        }
    };
    rebakeSceneLighting(scene);
}

function walk(destination: string, exitCondition: string): string {
    return `({
    start() { this.held = true; },
    update(ctx, dt) {
        const actions = ctx.input.actions;
        if (!this.prefetched && Math.abs(ctx.position.x) < 1.5) {
            ctx.prefetch("${destination}");
            this.prefetched = true;
        }
        const direction = Number(actions.right) - Number(actions.left);
        ctx.moveCharacter(direction * 3 * dt, -0.8 * dt, 0);
        if (actions.travel && !this.held && (${exitCondition})) ctx.travel("${destination}");
        this.held = actions.travel;
    }
})`;
}

/** Generate an original damped, two-partial bell as a portable mono PCM asset. */
function gateChime(importedAt: string): ProjectAsset {
    const samples = 4800,
        sampleRate = 16000;
    const bytes = new Uint8Array(44 + samples * 2);
    const view = new DataView(bytes.buffer);
    const tag = (offset: number, value: string): void => {
        bytes.set(new TextEncoder().encode(value), offset);
    };
    tag(0, 'RIFF');
    view.setUint32(4, bytes.length - 8, true);
    tag(8, 'WAVE');
    tag(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    tag(36, 'data');
    view.setUint32(40, samples * 2, true);
    for (let i = 0; i < samples; i++) {
        const t = i / sampleRate;
        const ring = Math.sin(2 * Math.PI * 720 * t) + 0.34 * Math.sin(2 * Math.PI * 1718 * t);
        view.setInt16(
            44 + i * 2,
            Math.round(12000 * ring * Math.min(1, t * 500) * Math.exp(-21 * t)),
            true
        );
    }
    const hash = assetHash(bytes);
    return validateAsset({
        id: `gate-chime-${hash.slice(0, 12)}`,
        name: 'Gate chime',
        kind: 'audio',
        mimeType: 'audio/wav',
        size: bytes.length,
        hash,
        source: { fileName: 'gate-chime.wav', importedAt },
        data: encodeAssetBytes(bytes)
    });
}
/** A two-cell editable game with a colliding gate, a fixed-step courier and a courtyard return trip. */
export function createLanternPassage(): ProjectDocument {
    const hall = cell(false);
    const project = createProject({ ...hall, nodes: {} }, 'Lantern Passage');
    const chime = gateChime(project.createdAt);
    project.assets[chime.id] = chime;
    const gate = hall.nodes['gate'];
    if (!gate?.components) throw new Error('Gatehouse is missing the interactive gate');
    gate.components.audio = { ...defaultAudioComponent(chime.id), autoplay: false };
    const courtyard = cell(true);
    bakePassageLighting(hall, false);
    bakePassageLighting(courtyard, true);
    project.scenes['scene-main'] = hall;
    project.scenes['courtyard'] = courtyard;
    const sources: Record<string, string> = {
        wind: `({update(ctx) { ctx.setRotation(0,0,11 * Math.sin(ctx.time * 2.1 + ctx.position.x)); }})`,
        'outbound-route': walk('courtyard', 'ctx.position.x>2'),
        'return-route': walk('scene-main', 'ctx.position.x < -1.8'),
        'lift-gate': `({
    update(ctx) {
        const actor = ctx.trackedPosition('courier');
        if (ctx.input.actions.open && actor && Math.abs(actor.x - ctx.position.x) < 1.6 && ctx.position.y < 2) {
            ctx.translate(0, 2.6, 0);
            ctx.playAudio();
        }
    }
})`
    };
    for (const [index, id] of ['stride-left', 'stride-right'].entries()) {
        sources[id] = `({
    update(ctx) {
        const x = ctx.trackedPosition('courier').x;
        const distance = this.previous === undefined ? 0 : x - this.previous;
        this.previous = x;
        this.phase = (this.phase || 0) + distance * 9;
        const angle = Math.abs(distance) > 0.0001 ? 25 * Math.sin(this.phase + ${String(index)} * Math.PI) : 0;
        ctx.setRotation(angle, 0, 0);
    }
})`;
    }
    for (const [id, source] of Object.entries(sources)) {
        const script: ScriptDocument = { id, name: id, enabled: true, source };
        project.scripts[id] = script;
    }
    return validateProject(project);
}

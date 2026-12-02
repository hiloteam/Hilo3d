import { describe, expect, it } from 'vitest';
import { rebakeSceneLighting, type SceneLightingCell } from '../../../editor/cell-lighting';
import { selectSceneLightingCells } from '../../../editor/cell-lighting-selection';
import { createDefaultScene, parseScene, serializeScene } from '../../../editor/scene';
import { ProjectHistory } from '../../../editor/project-history';
import { createProject } from '../../../editor/project';
import { exportProjectArchive, importProjectArchive } from '../../../editor/project-archive';

function cell(x: number, nodes: string[]): SceneLightingCell {
    return { min: [x, 0, -2], max: [x + 4, 3, 2], nodes, sky: [0.15, 0.25, 0.4] };
}

describe('Studio baked lighting cells', () => {
    it('recooks changed transport and adjoining cells while retaining a distant output, with undo and ZIP round trip', async () => {
        const scene = createDefaultScene();
        const cells = (scene.lightingCells = {
            west: cell(-4, ['side-plinth', 'ground']),
            east: cell(0, ['small-block']),
            remote: cell(20, [])
        });
        rebakeSceneLighting(scene);
        const history = new ProjectHistory(createProject(scene));
        const original = cells.west.baked;
        const adjacent = cells.east.baked;
        const remote = cells.remote.baked;
        expect(original?.asset.lightmaps[0]).toMatchObject({ id: 'ground', width: 8, height: 8 });
        expect(original?.asset.dimensions).toEqual([4, 3, 4]);
        expect(selectSceneLightingCells(cells, [-3, 1, 0])).toEqual(['west', 'east']);
        expect(selectSceneLightingCells(cells, [22, 1, 0])).toEqual(['remote']);
        rebakeSceneLighting(scene);
        expect(cells.west.baked).toBe(original);
        const material = scene.materials['sand'];
        if (!material) throw new Error('Missing source material');
        material.emissiveColor = '#ff210c';
        rebakeSceneLighting(scene);
        expect(cells.west.baked?.key).not.toBe(original?.key);
        expect(cells.east.baked?.key).not.toBe(adjacent?.key);
        expect(cells.remote.baked).toBe(remote);
        history.commit(scene);
        expect(history.undo().lightingCells?.['west']?.baked).toEqual(original);
        const restored = await importProjectArchive(
            await exportProjectArchive(createProject(scene))
        );
        const active = restored.scenes[restored.activeSceneId];
        if (!active) throw new Error('Missing restored scene');
        expect(serializeScene(active)).toBe(serializeScene(scene));
    });

    it('rebakes bounce lighting in the affected cells when only the authored lamp range changes', () => {
        const scene = createDefaultScene();
        const lamp = scene.nodes['key-light'];
        if (!lamp) throw new Error('Missing light fixture');
        lamp.transform.position = { x: 0, y: 2, z: 0 };
        lamp.light = { kind: 'point', intensity: 12, color: '#ff0000', shadows: false, range: 0.1 };
        const cells = (scene.lightingCells = {
            west: cell(-4, ['key-light', 'ground']),
            east: cell(0, []),
            remote: cell(20, [])
        });
        for (const c of Object.values(cells)) c.sky = [0, 0, 0];
        rebakeSceneLighting(scene);
        const near = cells.west.baked,
            neighbor = cells.east.baked,
            remote = cells.remote.baked;
        if (!near || !neighbor) throw new Error('Expected cooked probe grids');
        expect(Math.max(...near.asset.irradiance)).toBe(0);
        expect(Math.max(...neighbor.asset.irradiance)).toBe(0);
        lamp.light.range = 8;
        rebakeSceneLighting(scene);
        expect(cells.west.baked?.key).not.toBe(near.key);
        expect(cells.east.baked?.key).not.toBe(neighbor.key);
        expect(cells.remote.baked).toBe(remote);
        expect(Math.max(...(cells.west.baked?.asset.irradiance ?? []))).toBeGreaterThan(0.001);
        expect(Math.max(...(cells.east.baked?.asset.irradiance ?? []))).toBeGreaterThan(0.001);
    });

    it('rejects incompatible shape, missing source ownership, broken baked data and older version claims', () => {
        const scene = createDefaultScene();
        scene.lightingCells = { west: cell(-4, ['ground']), east: cell(0, ['ground']) };
        expect(() => parseScene(JSON.stringify(scene))).toThrow('duplicate cell source');
        scene.lightingCells['east'] = cell(0, ['hero-sphere']);
        expect(() => parseScene(JSON.stringify(scene))).toThrow('expected a static cube');
        scene.lightingCells['east'] = cell(0, []);
        rebakeSceneLighting(scene);
        expect(() => parseScene(JSON.stringify({ ...scene, version: 2 }))).toThrow(
            'require scene version 3'
        );
        const west = scene.lightingCells['west'];
        if (!west?.baked) throw new Error('Missing baked cell');
        const baked = west.baked;
        west.baked = {
            ...baked,
            asset: { ...baked.asset, visibility: [0] }
        };
        expect(() => parseScene(JSON.stringify(scene))).toThrow('payload length');
    });
});

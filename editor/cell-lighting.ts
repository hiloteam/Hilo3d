import { neighboringLightingCells } from './cell-lighting-selection';
import { mat4, quat, vec3 } from 'gl-matrix';
import {
    bakeCellLightingWorld,
    type CellLightingBakeInput,
    type CellLightingBakeRecord,
    type CellLightingSurface,
    type CellLightingTriangle
} from '../src/render/lighting/BakeCellLighting';
import type { BakedLightingVec3 } from '../src/render/lighting/BakedCellLighting';
import type { SceneDocument, SceneNode } from './scene';

export interface SceneLightingCell {
    min: BakedLightingVec3;
    max: BakedLightingVec3;
    sky: BakedLightingVec3;
    nodes: string[];
    baked?: CellLightingBakeRecord;
}

/** The Studio baker accepts explicit static primitives and constant point lights. */
export function isBakeSource(node: SceneNode): boolean {
    return node.geometry === 'plane' || node.geometry === 'cube' || node.light?.kind === 'point';
}

function linearColor(hex: string): BakedLightingVec3 {
    const channel = (start: number): number => {
        const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    };
    return [channel(1), channel(3), channel(5)];
}

function components(vector: vec3): BakedLightingVec3 {
    return [vector[0], vector[1], vector[2]];
}

/** Produce world-space sources with the same ZYX transform order as the viewport. */
function cellInput(
    scene: SceneDocument,
    id: string,
    cell: SceneLightingCell
): CellLightingBakeInput {
    const triangles: CellLightingTriangle[] = [];
    const lights: CellLightingBakeInput['lights'][number][] = [];
    const surfaces: CellLightingSurface[] = [];
    for (const nodeId of cell.nodes) {
        const node = scene.nodes[nodeId];
        if (!node || !isBakeSource(node))
            throw new Error(`Unsupported cell lighting source: ${nodeId}`);
        const parents: SceneNode[] = [];
        for (
            let ancestor: SceneNode | undefined = node;
            ancestor;
            ancestor = ancestor.parent ? scene.nodes[ancestor.parent] : undefined
        )
            parents.push(ancestor);
        if (parents.some(item => !item.visible)) continue;
        const world = mat4.create();
        for (const { transform } of parents.reverse()) {
            const { position: p, rotation: r, scale: s } = transform;
            const rotation = quat.fromEuler(quat.create(), r.x, r.y, r.z, 'zyx');
            mat4.multiply(
                world,
                world,
                mat4.fromRotationTranslationScale(
                    mat4.create(),
                    rotation,
                    [p.x, p.y, p.z],
                    [s.x, s.y, s.z]
                )
            );
        }
        const point = (local: BakedLightingVec3): BakedLightingVec3 =>
            components(vec3.transformMat4(vec3.create(), local, world));
        if (node.light?.kind === 'point') {
            const intensity = vec3.scale(
                vec3.create(),
                linearColor(node.light.color),
                node.light.intensity
            );
            lights.push({
                position: point([0, 0, 0]),
                intensity: components(intensity),
                range: node.light.range
            });
            continue;
        }
        const material = scene.materials[node.material ?? ''];
        if (!material) throw new Error(`Missing bake material: ${nodeId}`);
        const albedo = components(
            vec3.scale(vec3.create(), linearColor(material.color), 1 - material.metallic)
        );
        const emission = linearColor(material.emissiveColor ?? '#000000');
        const quad = (
            a: BakedLightingVec3,
            b: BakedLightingVec3,
            c: BakedLightingVec3,
            d: BakedLightingVec3
        ): void => {
            triangles.push({ a, b, c, albedo, emission }, { a, b: c, c: d, albedo, emission });
        };
        if (node.geometry === 'plane') {
            const origin = point([-0.5, 0, 0.5]);
            const right = point([0.5, 0, 0.5]);
            const far = point([-0.5, 0, -0.5]);
            quad(origin, right, point([0.5, 0, -0.5]), far);
            const u = vec3.subtract(vec3.create(), right, origin),
                v = vec3.subtract(vec3.create(), far, origin);
            const normal = vec3.cross(vec3.create(), u, v);
            surfaces.push({
                id: nodeId,
                origin,
                u: components(u),
                v: components(v),
                normal: components(vec3.normalize(normal, normal)),
                width: 8,
                height: 8
            });
        } else {
            const corner = (i: number): BakedLightingVec3 =>
                point([(i & 1) - 0.5, ((i >> 1) & 1) - 0.5, ((i >> 2) & 1) - 0.5]);
            const corners = [
                corner(0),
                corner(1),
                corner(2),
                corner(3),
                corner(4),
                corner(5),
                corner(6),
                corner(7)
            ] as const;
            for (const [a, b, c, d] of [
                [0, 2, 3, 1],
                [4, 5, 7, 6],
                [0, 4, 6, 2],
                [1, 3, 7, 5],
                [0, 1, 5, 4],
                [2, 6, 7, 3]
            ] as const)
                quad(corners[a], corners[b], corners[c], corners[d]);
        }
    }
    return {
        id,
        min: cell.min,
        max: cell.max,
        sky: cell.sky,
        dimensions: [4, 3, 4],
        neighbors: Object.entries(scene.lightingCells ?? {})
            .filter(
                ([other, otherCell]) => other !== id && neighboringLightingCells(cell, otherCell)
            )
            .map(([other]) => other),
        triangles,
        lights,
        surfaces,
        samples: 8,
        maxDistance: Math.min(65504, Math.max(1, vec3.distance(cell.min, cell.max) * 2))
    };
}

/** Reuse unchanged cell outputs and rebake changed inputs and their declared borders together. */
export function rebakeSceneLighting(scene: SceneDocument): void {
    const cells = Object.entries(scene.lightingCells ?? {});
    const previous = new Map<string, CellLightingBakeRecord>();
    for (const [id, cell] of cells) if (cell.baked) previous.set(id, cell.baked);
    const baked = bakeCellLightingWorld(
        cells.map(([id, cell]) => cellInput(scene, id, cell)),
        previous
    );
    for (const [id, cell] of cells) {
        const result = baked.get(id);
        if (!result) throw new Error(`Missing baked lighting cell: ${id}`);
        cell.baked = result;
    }
}

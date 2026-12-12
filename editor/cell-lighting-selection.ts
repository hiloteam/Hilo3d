import type { BakedLightingVec3 } from '../src/render/lighting/BakedCellLighting';
import type { SceneLightingCell } from './cell-lighting';

export const MAX_SCENE_LIGHTING_CELLS = 64;
const axes = [0, 1, 2] as const;

/** Cells share transport through a face or overlapping volume. Touching corners and edges are excluded. */
export function neighboringLightingCells(a: SceneLightingCell, b: SceneLightingCell): boolean {
    let sharedAxes = 0;
    for (const axis of axes) {
        const overlap = Math.min(a.max[axis], b.max[axis]) - Math.max(a.min[axis], b.min[axis]);
        if (overlap < -1e-6) return false;
        if (overlap > 1e-6) sharedAxes++;
    }
    return sharedAxes >= 2;
}

/** Select the nearest baked volume and its nearest adjoining baked neighbor. Break ties by stable ID. */
export function selectSceneLightingCells(
    cells: Readonly<Record<string, SceneLightingCell>>,
    point: BakedLightingVec3
): string[] {
    const sorted = Object.entries(cells)
        .filter(([, cell]) => cell.baked)
        .map(([id, cell]) => {
            let distance = 0;
            let centerDistance = 0;
            for (const axis of axes) {
                distance +=
                    Math.max(cell.min[axis] - point[axis], point[axis] - cell.max[axis], 0) ** 2;
                centerDistance += (point[axis] - (cell.min[axis] + cell.max[axis]) * 0.5) ** 2;
            }
            return { id, cell, distance, centerDistance };
        })
        .sort(
            (a, b) =>
                a.distance - b.distance ||
                a.centerDistance - b.centerDistance ||
                (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
        );
    const primary = sorted[0];
    if (!primary) return [];
    const adjacent = sorted.find(
        candidate => candidate !== primary && neighboringLightingCells(primary.cell, candidate.cell)
    );
    return adjacent ? [primary.id, adjacent.id] : [primary.id];
}

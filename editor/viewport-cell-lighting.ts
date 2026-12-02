import type { BakedCellLighting } from '../src/render/lighting/BakedCellLighting';

function equalNumbers(a: readonly number[], b: readonly number[]): boolean {
    return a === b || (a.length === b.length && a.every((value, i) => value === b[i]));
}

/** Authoring history detaches source data. Reuse equivalent resident textures without serializing the arrays. */
export function sameProbeContent(a: BakedCellLighting, b: BakedCellLighting): boolean {
    return (
        a === b ||
        (a.id === b.id &&
            equalNumbers(a.min, b.min) &&
            equalNumbers(a.max, b.max) &&
            equalNumbers(a.dimensions, b.dimensions) &&
            equalNumbers(a.irradiance, b.irradiance) &&
            equalNumbers(a.visibility, b.visibility) &&
            a.lightmaps.length === b.lightmaps.length &&
            a.lightmaps.every((map, i) => {
                const other = b.lightmaps[i];
                return (
                    other?.id === map.id &&
                    other.width === map.width &&
                    other.height === map.height &&
                    equalNumbers(map.rgbd, other.rgbd)
                );
            }))
    );
}

/** World-space bounds and six axial segments for each probe, shortened by its first blocker. */
export function lightingProbeLines(asset: BakedCellLighting): number[] {
    const positions: number[] = [];
    const axes = [0, 1, 2] as const;
    for (let corner = 0; corner < 8; corner++)
        for (const axis of axes) {
            if (corner & (1 << axis)) continue;
            for (const mask of [corner, corner | (1 << axis)])
                for (const a of axes) positions.push(mask & (1 << a) ? asset.max[a] : asset.min[a]);
        }
    const spacing = axes.map(a => (asset.max[a] - asset.min[a]) / (asset.dimensions[a] - 1));
    const length = Math.min(...spacing) * 0.18;
    const [nx, ny, nz] = asset.dimensions;
    for (let z = 0; z < nz; z++)
        for (let y = 0; y < ny; y++)
            for (let x = 0; x < nx; x++) {
                const coord = [x, y, z];
                const point = axes.map(a => asset.min[a] + (coord[a] ?? 0) * (spacing[a] ?? 0));
                const probe = x + nx * (y + ny * z);
                for (const a of axes) {
                    const min = [...point],
                        max = [...point];
                    min[a] =
                        (point[a] ?? 0) -
                        Math.min(length, asset.visibility[probe * 6 + a * 2 + 1] ?? 0);
                    max[a] =
                        (point[a] ?? 0) +
                        Math.min(length, asset.visibility[probe * 6 + a * 2] ?? 0);
                    positions.push(...min, ...max);
                }
            }
    return positions;
}

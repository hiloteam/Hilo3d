import { describe, expect, it } from 'vitest';
import { PlayerCellResidency } from '../../../editor/player-cell-residency';
import type { PlayerLightingDetail } from '../../../editor/player-content';
import type { BakedCellLighting } from '../../../src/render/lighting/BakedCellLighting';

function source(cellId: string): {
    readonly detail: PlayerLightingDetail;
    readonly requests: { signal: AbortSignal; finish(): void; fail(): void }[];
} {
    const asset: BakedCellLighting = {
        version: 1,
        id: cellId,
        min: [0, 0, 0],
        max: [1, 1, 1],
        dimensions: [2, 2, 2],
        irradiance: Array<number>(144).fill(1),
        visibility: Array<number>(48).fill(1),
        lightmaps: []
    };
    const requests: { signal: AbortSignal; finish(): void; fail(): void }[] = [];
    return {
        requests,
        detail: {
            cellId,
            load(signal) {
                return new Promise((resolve, reject) => {
                    requests.push({
                        signal,
                        finish: () => {
                            resolve(asset);
                        },
                        fail: () => {
                            reject(new Error('Bad digest'));
                        }
                    });
                });
            }
        }
    };
}

describe('Player cell detail residency', () => {
    it('keeps cancelled loads charged and cannot install their late payload over a revisited scene', async () => {
        const a = source('a'),
            b = source('b'),
            c = source('c');
        const installed: string[] = [];
        const states: string[] = [];
        const residency = new PlayerCellResidency(state => {
            if (state) states.push(state);
        });
        residency.install([a.detail, b.detail, c.detail], (id, asset) =>
            installed.push(asset ? id : `-${id}`)
        );
        residency.select(['a', 'b']);
        residency.select(['b', 'c']);
        expect(a.requests[0]?.signal.aborted).toBe(true);
        expect(c.requests).toHaveLength(0);
        b.requests[0]?.finish();
        await Promise.resolve();
        expect(c.requests).toHaveLength(1);
        expect(states.at(-1)).toBe('partial');
        a.requests[0]?.finish();
        c.requests[0]?.finish();
        await Promise.resolve();
        expect(installed).toEqual(['b', 'c']);
        expect(states.at(-1)).toBe('detail');
        residency.select(['a']);
        expect(installed).toEqual(['b', 'c', '-b', '-c']);
        residency.reset();
        residency.install([a.detail], () => installed.push('new a'));
        residency.select(['a']);
        a.requests[1]?.finish();
        await Promise.resolve();
        expect(installed).not.toContain('new a');
        a.requests[2]?.finish();
        await Promise.resolve();
        expect(installed.at(-1)).toBe('new a');
    });

    it('preserves the coarse fallback after a failed transfer and retries on reentry', async () => {
        const entry = source('entry');
        const logs: (string | null)[] = [];
        const renders: string[] = [];
        const residency = new PlayerCellResidency((_state, error) => logs.push(error));
        residency.install([entry.detail], id => renders.push(id));
        residency.select(['entry']);
        entry.requests[0]?.fail();
        await Promise.resolve();
        expect(logs.at(-1)).toBe('Bad digest');
        residency.select(['entry']);
        expect(entry.requests).toHaveLength(1);
        expect(renders).toHaveLength(0);
        residency.select([]);
        residency.select(['entry']);
        entry.requests[1]?.finish();
        await Promise.resolve();
        expect(renders).toEqual(['entry']);
        expect(logs.at(-1)).toBeNull();
    });
});

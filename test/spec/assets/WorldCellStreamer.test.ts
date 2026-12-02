import { describe, expect, it } from 'vitest';
import {
    fetchWorldCellDetail,
    WorldCellStreamer,
    type WorldCellSource,
    type WorldCellView
} from '../../../addon-assets/src/WorldCellStreamer';
import { readExactResponse } from '../../../addon-assets/src/readExactResponse';

function cell(id: string, x = 0): WorldCellSource {
    return {
        id,
        center: [x, 0, 0],
        radius: 1,
        geometricError: 1,
        detailBytes: 8,
        detailUrl: `./${id}.glb`
    };
}

function view(x: number, height = 100): WorldCellView {
    return { position: { x, y: 0, z: 0 }, verticalFovRadians: Math.PI / 2, viewportHeight: height };
}

interface Job {
    signal: AbortSignal;
    resolve(detail: { name: string }): void;
    reject(reason: Error): void;
}

function harness(cells = [cell('A'), cell('B', 40)], maxDetailBytes = 8, maxConcurrentLoads = 1) {
    const jobs = new Map<string, Job>();
    const visible = new Map<string, string>();
    const disposed: string[] = [];
    const streamer = new WorldCellStreamer<{ name: string }>(cells, {
        maxConcurrentLoads,
        maxDetailBytes,
        enterPixels: 5,
        exitPixels: 2.5,
        load(source, signal) {
            return new Promise((resolve, reject) => {
                jobs.set(source.id, { signal, resolve, reject });
            });
        },
        show(source, detail) {
            if (detail?.name === 'invalid') throw new Error('Unusable instance');
            visible.set(source.id, detail?.name ?? 'proxy');
        },
        dispose(detail) {
            disposed.push(detail.name);
        }
    });
    function job(id: string): Job {
        const result = jobs.get(id);
        if (!result) throw new Error(`Missing job ${id}`);
        return result;
    }
    return { streamer, jobs, job, visible, disposed };
}

describe('world cell HLOD streaming', () => {
    it('keeps a complete proxy until update and uses separate entry/exit thresholds', async () => {
        const { streamer, jobs, job, disposed, visible } = harness();
        streamer.update(view(14));
        expect(jobs.size).toBe(0);
        streamer.update(view(10));
        expect(streamer.getDiagnostics()).toMatchObject({ loadingCells: 1, reservedBytes: 8 });
        job('A').resolve({ name: 'A detail' });
        await Promise.resolve();
        expect(visible.size).toBe(0);
        expect(streamer.getDiagnostics()).toMatchObject({ loadingCells: 0, reservedBytes: 8 });
        streamer.update(view(16));
        expect(visible.get('A')).toBe('A detail');
        expect(streamer.getDiagnostics()).toMatchObject({ residentBytes: 8, reservedBytes: 0 });
        streamer.update(view(25));
        expect(visible.get('A')).toBe('proxy');
        expect(disposed).toEqual(['A detail']);
        streamer.update(view(25, 200));
        expect(job('B').signal.aborted).toBe(false);
        streamer.destroy();
        expect(job('B').signal.aborted).toBe(true);
    });

    it('charges cancelled loads until they settle even across a return trip', async () => {
        const { streamer, visible, disposed, jobs, job } = harness();
        streamer.update(view(0));
        const stale = job('A');
        streamer.update(view(40));
        expect(stale.signal.aborted).toBe(true);
        expect(jobs.has('B')).toBe(false);
        expect(streamer.getDiagnostics()).toMatchObject({ loadingCells: 1, reservedBytes: 8 });
        streamer.update(view(0));
        stale.resolve({ name: 'late' });
        await Promise.resolve();
        streamer.update(view(0));
        expect(disposed).toEqual(['late']);
        expect(visible.size).toBe(0);
        expect(job('A')).not.toBe(stale);
        streamer.destroy();
        streamer.destroy();
        job('A').resolve({ name: 'after teardown' });
        await Promise.resolve();
        expect(disposed).toEqual(['late', 'after teardown']);
        expect(streamer.getDiagnostics()).toMatchObject({
            residentBytes: 0,
            reservedBytes: 0,
            loadingCells: 0
        });
    });

    it('admits the most important cells and restores proxies before reusing the budget', async () => {
        const { streamer, visible, disposed, jobs, job } = harness(
            [cell('A'), cell('B', 5), cell('C', 9)],
            16,
            2
        );
        streamer.update(view(0));
        expect([...jobs.keys()]).toEqual(['A', 'B']);
        expect(streamer.getDiagnostics().budgetLimitedCells).toBe(1);
        job('A').resolve({ name: 'A detail' });
        job('B').resolve({ name: 'B detail' });
        await Promise.resolve();
        streamer.update(view(0));
        streamer.update(view(9));
        expect(visible.get('A')).toBe('proxy');
        expect(visible.get('B')).toBe('B detail');
        expect(disposed).toEqual(['A detail']);
        expect(streamer.getDiagnostics()).toMatchObject({ residentBytes: 8, reservedBytes: 8 });
        job('C').resolve({ name: 'C detail' });
        await Promise.resolve();
        streamer.update(view(-1000));
        expect(disposed).toContain('C detail');
        expect(visible.has('C')).toBe(false);
        expect(streamer.getDiagnostics().reservedBytes).toBe(0);
    });

    it('retains failures without re-fetching every frame and retries explicitly or on re-entry', async () => {
        const { streamer, disposed, visible, job } = harness();
        streamer.update(view(0));
        const first = job('A');
        first.reject(new Error('offline'));
        await Promise.resolve();
        streamer.update(view(0));
        expect(streamer.getDiagnostics().errors).toEqual([{ id: 'A', message: 'offline' }]);
        expect(job('A')).toBe(first);
        streamer.retry('A');
        streamer.update(view(0));
        expect(job('A')).not.toBe(first);
        job('A').resolve({ name: 'invalid' });
        await Promise.resolve();
        streamer.update(view(0));
        expect(visible.size).toBe(0);
        expect(disposed).toEqual(['invalid']);
        expect(streamer.getDiagnostics()).toMatchObject({ failedCells: 1, reservedBytes: 0 });
        streamer.update(view(-1000));
        streamer.update(view(0));
        expect(streamer.getDiagnostics()).toMatchObject({ failedCells: 0, loadingCells: 1 });
        streamer.destroy();
        expect(() => {
            streamer.update(view(0));
        }).toThrow('destroyed');
    });

    it('validates manifests, camera input and immutable source data', () => {
        expect(() => harness([cell('A'), cell('A')])).toThrow('duplicate');
        expect(() => harness([], 0)).toThrow('budget');
        const authored = { ...cell('A'), center: [0, 0, 0] as [number, number, number] };
        const { streamer, jobs } = harness([authored]);
        authored.center[0] = 10000;
        streamer.update(view(0));
        expect(jobs.has('A')).toBe(true);
        expect(() => {
            streamer.update(view(NaN));
        }).toThrow('view');
        expect(() => {
            streamer.retry('missing');
        }).toThrow('Unknown');
        streamer.destroy();
    });

    it('fetches exact decoded bytes and rejects oversize, truncated and aborted streams', async () => {
        const bytes = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
        const detailUrl = URL.createObjectURL(new Blob([bytes]));
        const signal = new AbortController().signal;
        try {
            const data = await fetchWorldCellDetail({ ...cell('A'), detailUrl }, signal);
            expect(new Uint8Array(data)).toEqual(bytes);
        } finally {
            URL.revokeObjectURL(detailUrl);
        }
        const gzip = new Response(bytes, {
            headers: { 'content-encoding': 'gzip', 'content-length': '4' }
        });
        expect(await readExactResponse(gzip, 8, signal, 'Cell')).toEqual(bytes);
        await expect(readExactResponse(new Response(bytes), 7, signal, 'Cell')).rejects.toThrow(
            'exceeds'
        );
        await expect(readExactResponse(new Response(bytes), 9, signal, 'Cell')).rejects.toThrow(
            'shorter'
        );
        await expect(
            readExactResponse(
                new Response(bytes, { headers: { 'content-length': '7' } }),
                8,
                signal,
                'Cell'
            )
        ).rejects.toThrow('Content-Length');
        const abort = new AbortController();
        let cancelled = false;
        const pending = readExactResponse(
            new Response(
                new ReadableStream({
                    cancel() {
                        cancelled = true;
                    }
                })
            ),
            8,
            abort.signal,
            'Cell'
        );
        abort.abort();
        await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
        expect(cancelled).toBe(true);
    });
});

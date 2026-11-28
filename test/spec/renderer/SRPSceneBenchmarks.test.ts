import { describe, expect, it, vi } from 'vitest';
import { SceneRenderPass } from '../../../src/render/pipeline/passes/SceneRenderPass';
import { createSRPFixture } from '../../performance/fixtures/srp-production';
import type { SRPWorkload } from '../../../benchmarks/srp/contract';

describe.each(['webgl2', 'webgpu'] as const)('SRP scene benchmarks on %s', backend => {
    async function capture(workload: SRPWorkload, twoFrames = false): Promise<string> {
        const fixture = await createSRPFixture(backend, workload, false);
        try {
            const frame = await fixture.frame();
            expect(frame.draws).toBe(64);
            expect(frame.submissions).toBe(1);
            const pixels = await fixture.pixels();
            if (twoFrames) {
                await fixture.frame();
                expect((await fixture.pixels()).sha256).not.toBe(pixels.sha256);
            }
            return pixels.sha256;
        } finally {
            await fixture.destroy();
        }
    }

    it('swaps the visible masked columns and renders both solid and wireframe cells', async () => {
        await capture('material-cutoffs', true);
        await capture('shared-wireframe');
    });

    it('produces identical pixels with and without the eight unconsumed renderer lists', async () => {
        const setup = vi.spyOn(SceneRenderPass.prototype, 'setup');
        try {
            const control = await capture('renderer-list');
            expect(setup).toHaveBeenCalledTimes(1);
            setup.mockClear();
            expect(await capture('renderer-list-culled')).toBe(control);
            expect(setup).toHaveBeenCalledTimes(9);
        } finally {
            setup.mockRestore();
        }
    });
});

import { expect, it } from 'vitest';
import { projectPass, projectRangePass } from '../../../addon-gaussian-splatting/src/project';
import {
    histogramPass,
    prefixPass,
    basesPass,
    scatterPass
} from '../../../addon-gaussian-splatting/src/radix';
import { drawPass } from '../../../addon-gaussian-splatting/src/raster';
import { WgslComputeShaderCompiler } from '../../../src/render/shader/WgslComputeCompiler';
import { StorageGraphicsShaderCompiler } from '../../../src/render/shader/StorageGraphicsShaderCompiler';

it('validates the projection, radix and storage raster contracts with Naga', async () => {
    const compute = new WgslComputeShaderCompiler();
    const graphics = new StorageGraphicsShaderCompiler();
    await Promise.all([compute.initialize(), graphics.initialize()]);
    for (const pass of [
        projectPass,
        projectRangePass,
        histogramPass,
        prefixPass,
        basesPass,
        scatterPass
    ]) {
        expect(() => compute.compile(pass.kernel.shader), pass.name).not.toThrow();
    }
    expect(() => graphics.compile(drawPass(true).shader, 'webgpu')).not.toThrow();
});

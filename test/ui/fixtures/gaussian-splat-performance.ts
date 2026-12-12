import {
    GaussianSplat,
    loadGaussianSplat,
    parseGaussianSplat
} from '@hilo/addon-gaussian-splatting';
import { ForwardRenderPipelineFactory, Node, PerspectiveCamera, Renderer, Vector3 } from 'hilo3d';
import { registerRendererDiagnostics } from '../../../src/render/diagnostics/RendererDiagnosticsRegistry';

interface CaseResult {
    readonly name: string;
    readonly count: number;
    readonly medianMs: number;
    readonly p95Ms: number;
    readonly dispatches: number;
    readonly indirectDraws: number;
    readonly litPixels: number;
}

function million(): GaussianSplat {
    const bytes = new Uint8Array(1_000_000 * 32);
    const values = new Float32Array(bytes.buffer);
    let seed = 7;
    const coordinate = (): number => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 2147483648 - 1;
    };
    const colorRotation = [200, 130, 90, 150, 255, 128, 128, 128];
    for (let i = 0; i < 1_000_000; i++) {
        const base = 8 * i;
        values[base] = coordinate();
        values[base + 1] = coordinate();
        values[base + 2] = coordinate();
        values[base + 3] = 0.001;
        values[base + 4] = 0.002;
        values[base + 5] = 0.002;
        bytes.set(colorRotation, 32 * i + 24);
    }
    return new GaussianSplat(parseGaussianSplat(bytes));
}

/** Local native smoke timings. Includes queue completion, excludes presentation and readback. */
export async function measureGaussianSplats(): Promise<readonly CaseResult[]> {
    const width = 1280,
        height = 720;
    const canvas = document.createElement('canvas');
    const diagnostics = registerRendererDiagnostics(canvas);
    const renderer = await Renderer.create({
        backend: 'webgpu',
        failIfMajorPerformanceCaveat: true,
        width,
        height,
        antialias: false,
        domElement: canvas,
        renderPipeline: new ForwardRenderPipelineFactory({ sceneColorFormat: 'rgba16float' })
    });
    const target = renderer.createRenderTarget({ width, height });
    const camera = new PerspectiveCamera({
        aspect: width / height,
        fov: 38,
        near: 0.005,
        far: 100
    });
    const origin = new Vector3();
    const scene = new Node();
    const rows: CaseResult[] = [];
    async function measure(
        name: string,
        count: number,
        motion: 'static' | 'orbit' | 'outside',
        zoom = 1
    ): Promise<void> {
        const samples: number[] = [];
        for (let frame = -14; frame < 100; frame++) {
            const angle = motion === 'orbit' ? frame * 0.04 : 0.5;
            camera.setPosition(
                Math.sin(angle) * 2.55 * zoom,
                1.45 * zoom,
                Math.cos(angle) * 2.55 * zoom
            );
            camera.lookAt(origin);
            if (motion === 'outside') camera.x += 32;
            const start = performance.now();
            renderer.renderToTarget(target, scene, camera);
            await renderer.waitForIdle();
            if (frame >= 0) samples.push(performance.now() - start);
        }
        const { dispatches, indirectDraws } = diagnostics.snapshot().frame;
        samples.sort((a, b) => a - b);
        const { data } = await target.readColorAttachment();
        let litPixels = 0;
        for (let i = 0; i < data.length; i += 4) if ((data[i] ?? 0) > 16) litPixels++;
        rows.push({
            name,
            count,
            dispatches,
            indirectDraws,
            litPixels,
            medianMs: samples[49] ?? NaN,
            p95Ms: samples[94] ?? NaN
        });
    }
    try {
        const shell = new GaussianSplat(
            await loadGaussianSplat('/examples/models/Seashell/seashell.spz')
        );
        shell.rotationX = -90;
        scene.addChild(shell);
        await measure('shell-static', shell.data.count, 'static');
        await measure('shell-orbit', shell.data.count, 'orbit');
        await measure('shell-close', shell.data.count, 'orbit', 0.44);
        const other = shell.clone();
        other.x = 0.63;
        scene.addChild(other);
        await measure('two-shells', shell.data.count * 2, 'orbit');
        other.destroy(renderer);
        shell.destroy(renderer);
        const points = million();
        points.rotationX = -90;
        scene.addChild(points);
        await measure('million-static', points.data.count, 'static');
        await measure('million-orbit', points.data.count, 'orbit');
        await measure('million-outside', points.data.count, 'outside');
        return rows;
    } finally {
        scene.destroy(renderer);
        target.destroy();
        renderer.destroy();
    }
}

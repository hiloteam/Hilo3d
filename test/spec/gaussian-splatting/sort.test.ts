import { expect, it } from 'vitest';
import {
    Node,
    PerspectiveCamera,
    Renderer,
    type RenderPipelineFactory,
    type StorageBuffer
} from 'hilo3d';
import { GaussianSort } from '../../../addon-gaussian-splatting/src/Sort';

it('matches a stable 32-bit reference for every GPU key, compacted ID and indirect argument', async () => {
    const count = 65573;
    const input = new Uint32Array(count * 2);
    const visible: number[] = [];
    for (let index = 0; index < count; index++) {
        const random = Math.imul(index + 1, 0x9e3779b1) >>> 0;
        const key = index % 7 === 0 ? 0xffffffff : index % 5 === 0 ? 0x04030201 : random;
        input[2 * index] = key;
        input[2 * index + 1] = index;
        if (key !== 0xffffffff) visible.push(index);
    }
    visible.sort((a, b) => (input[2 * a] ?? 0) - (input[2 * b] ?? 0));
    const sort = new GaussianSort();
    let keys: StorageBuffer;
    let args: StorageBuffer;
    const pipeline: RenderPipelineFactory = {
        name: 'Gaussian sort verification',
        requirements: { requiredCapabilities: ['storage-buffer', 'compute-pass'] },
        create(context) {
            keys = context.createStorageBuffer({
                byteLength: input.byteLength,
                initialData: input,
                usage: ['storage', 'copy-source']
            });
            args = context.createStorageBuffer({
                byteLength: 20,
                usage: ['storage', 'copy-source']
            });
            return {
                name: 'Sort readback',
                record({ graph }) {
                    sort.record(
                        graph,
                        graph.importStorageBuffer(keys),
                        graph.importStorageBuffer(args),
                        count
                    );
                },
                destroy() {
                    keys.destroy();
                    args.destroy();
                }
            };
        }
    };
    const renderer = await Renderer.create({
        backend: 'webgpu',
        domElement: document.createElement('canvas'),
        width: 4,
        height: 4,
        antialias: false,
        renderPipeline: pipeline
    });
    const read = async (getBuffer: () => StorageBuffer): Promise<Uint32Array> => {
        const { data } = await getBuffer().read();
        return new Uint32Array(data.buffer, data.byteOffset, data.byteLength / 4);
    };
    try {
        renderer.render(new Node(), new PerspectiveCamera());
        expect([...(await read(() => args))]).toEqual([6, visible.length, 0, 0, 0]);
        const actual = await read(() => keys);
        expect(actual.length).toBe(2 * count);
        for (let i = 0; i < count; i++) {
            const id = visible[i];
            const key = id === undefined ? 0xffffffff : input[2 * id];
            if (actual[i * 2] !== key || actual[i * 2 + 1] !== (id ?? 0)) {
                throw new Error(`GPU sort mismatch at output ${String(i)}`);
            }
        }
    } finally {
        renderer.destroy();
    }
}, 30000);

import type { RendererContract, StorageBuffer, StorageBufferUsage, UniformBuffer } from 'hilo3d';
import { sourceFor, type GaussianSplatData } from './data.js';

// Share native buffers and their recovery shadows across clones, never across renderers.
const renderers = new WeakMap<RendererContract, Map<GaussianSplatData, CloudBuffers>>();

export const ellipseStride = 48;
export const argumentBytes = 20;

export class CloudBuffers {
    readonly axes: StorageBuffer;
    readonly low: StorageBuffer;
    readonly high: StorageBuffer;
    readonly quad: StorageBuffer;
    #view: ViewBuffers | null = null;
    #cachedUsers = 0;
    get view(): ViewBuffers | null {
        return this.#view;
    }
    readonly #buffers: StorageBuffer[] = [];
    #users = 0;
    static acquire(
        renderer: RendererContract,
        data: GaussianSplatData,
        cache: boolean
    ): CloudBuffers {
        let assets = renderers.get(renderer);
        if (!assets) {
            assets = new Map();
            renderers.set(renderer, assets);
        }
        let resource = assets.get(data);
        if (!resource) {
            resource = new CloudBuffers(renderer, data);
            assets.set(data, resource);
        }
        resource.#users++;
        if (cache) {
            try {
                resource.#view ??= new ViewBuffers(renderer, data.count);
                resource.#cachedUsers++;
            } catch (error) {
                resource.release(false);
                throw error;
            }
        }
        return resource;
    }

    get single(): boolean {
        return this.#users === 1 && renderers.get(this.renderer)?.size === 1;
    }

    private constructor(
        readonly renderer: RendererContract,
        readonly data: GaussianSplatData
    ) {
        const source = sourceFor(data);
        const create = (
            label: string,
            usage: StorageBufferUsage[],
            value: ArrayBufferView
        ): StorageBuffer => {
            const buffer = renderer.createStorageBuffer({
                label,
                usage,
                byteLength: value.byteLength,
                initialData: value
            });
            this.#buffers.push(buffer);
            return buffer;
        };
        // Keep degree-three SH within the default 128 MiB binding limit at 2^21 points.
        const split = Math.ceil(source.harmonics.length / 2);
        try {
            this.axes = create('Gaussian axes and base colors', ['storage'], source.axes);
            this.low = create(
                'Gaussian harmonics A',
                ['storage'],
                source.harmonics.subarray(0, split)
            );
            this.high = create(
                'Gaussian harmonics B',
                ['storage'],
                source.harmonics.subarray(split)
            );
            this.quad = create(
                'Gaussian quad',
                ['storage', 'index'],
                new Uint16Array([0, 1, 2, 2, 1, 3])
            );
        } catch (error) {
            for (const buffer of this.#buffers) buffer.destroy();
            throw error;
        }
    }

    release(cache: boolean): void {
        if (cache && --this.#cachedUsers === 0) {
            this.#view?.destroy();
            this.#view = null;
        }
        if (--this.#users !== 0) return;
        renderers.get(this.renderer)?.delete(this.data);
        for (const buffer of this.#buffers) buffer.destroy();
    }
}

class ViewBuffers {
    readonly ellipses: StorageBuffer;
    readonly order: StorageBuffer;
    readonly args: StorageBuffer;
    #committed: UniformBuffer | null = null;
    #revision = -1;
    #staged: UniformBuffer | null = null;
    #frame = -1;

    constructor(
        readonly renderer: RendererContract,
        count: number
    ) {
        const allocated: StorageBuffer[] = [];
        const create = (
            label: string,
            usage: StorageBufferUsage[],
            byteLength: number
        ): StorageBuffer => {
            const buffer = renderer.createStorageBuffer({
                label,
                usage,
                byteLength,
                recovery: 'reinitialize'
            });
            allocated.push(buffer);
            return buffer;
        };
        try {
            this.ellipses = create('Gaussian view ellipses', ['storage'], count * ellipseStride);
            this.order = create('Gaussian view order', ['storage', 'vertex'], count * 8);
            this.args = create('Gaussian view draw', ['storage', 'indirect'], argumentBytes);
        } catch (error) {
            for (const buffer of allocated) buffer.destroy();
            throw error;
        }
        renderer.on('rhiResourcesReleased', this.#invalidate);
        renderer.on('webgpuDeviceRestored', this.#invalidate);
    }

    // Publish just one primary view per submission. Other views use independent graph scratch.
    begin(frame: number, view: UniformBuffer): 'reuse' | 'populate' | 'transient' {
        if (this.#frame === frame) return 'transient';
        this.#frame = frame;
        if (this.#committed === view && this.#revision === view.revision) return 'reuse';
        this.#staged = view;
        return 'populate';
    }

    finish(frame: number, submitted: boolean): void {
        if (this.#frame !== frame) return;
        if (this.#staged) {
            // A discarded recording may have emitted some GPU writes. Rebuild on next use.
            this.#committed = submitted ? this.#staged : null;
            this.#revision = this.#staged.revision;
        }
        this.#frame = -1;
        this.#staged = null;
    }

    readonly #invalidate = (): void => {
        this.#frame = -1;
        this.#committed = null;
        this.#staged = null;
    };

    destroy(): void {
        this.renderer.off('rhiResourcesReleased', this.#invalidate);
        this.renderer.off('webgpuDeviceRestored', this.#invalidate);
        this.ellipses.destroy();
        this.order.destroy();
        this.args.destroy();
    }
}

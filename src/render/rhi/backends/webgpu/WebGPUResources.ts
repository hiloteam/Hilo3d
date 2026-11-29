import type {
    RHIBuffer,
    RHIBufferMapMode,
    RHIBufferMapState,
    RHINormalizedBufferDescriptor,
    RHINormalizedQuerySetDescriptor,
    RHINormalizedSamplerDescriptor,
    RHINormalizedShaderDescriptor,
    RHINormalizedTextureDescriptor,
    RHINormalizedTextureViewDescriptor,
    RHIQuerySet,
    RHISampler,
    RHIShader,
    RHITexture,
    RHITextureView,
    RHITextureViewDescriptor
} from '../../core/RHIResources';
import { estimateRHITextureByteLength } from '../../core/RHICopyValidation';
import { RHIBufferUsage } from '../../core/RHITypes';
import {
    RHIValidationError,
    assertRHIBufferMapRange,
    assertRHIGetMappedRange,
    normalizeRHITextureViewDescriptor
} from '../../core/RHIValidation';
import { WebGPUDestroyableObject, WebGPUResource } from './WebGPUBase';
import { nativeWebGPUTextureViewDescriptor } from './WebGPUDescriptors';
import type { WebGPUDevice } from './WebGPUDevice';

function isDefaultTextureViewDescriptor(descriptor: Readonly<RHITextureViewDescriptor>): boolean {
    return (
        descriptor.label === undefined &&
        descriptor.format === undefined &&
        descriptor.dimension === undefined &&
        descriptor.aspect === undefined &&
        descriptor.baseMipLevel === undefined &&
        descriptor.mipLevelCount === undefined &&
        descriptor.baseArrayLayer === undefined &&
        descriptor.arrayLayerCount === undefined
    );
}

export class WebGPUBuffer
    extends WebGPUResource<RHINormalizedBufferDescriptor>
    implements RHIBuffer
{
    readonly descriptor: Readonly<RHINormalizedBufferDescriptor>;
    readonly size: number;
    readonly usage: number;
    readonly #nativeHandle: GPUBuffer;
    #mappedOffset = 0;
    #mappedSize = 0;

    constructor(
        owner: WebGPUDevice,
        nativeHandle: GPUBuffer,
        descriptor: Readonly<RHINormalizedBufferDescriptor>
    ) {
        super(owner, descriptor.label, descriptor.lifetime, 'buffer', 'complete');
        this.#nativeHandle = nativeHandle;
        this.descriptor = descriptor;
        this.size = descriptor.size;
        this.usage = descriptor.usage;
        if (descriptor.mappedAtCreation) this.#mappedSize = descriptor.size;
    }

    /** @internal */
    get nativeHandle(): GPUBuffer {
        return this.#nativeHandle;
    }

    get mapState(): RHIBufferMapState {
        return this.#nativeHandle.mapState;
    }

    mapAsync(mode: RHIBufferMapMode, offset = 0, size = this.size - offset): Promise<void> {
        this.owner.assertUsable(this, 'buffer');
        const usage = mode === 'read' ? RHIBufferUsage.MAP_READ : RHIBufferUsage.MAP_WRITE;
        if ((this.usage & usage) === 0) {
            throw new RHIValidationError(
                'invalid-descriptor',
                `buffer lacks MAP_${mode.toUpperCase()} usage`,
                'buffer.usage'
            );
        }
        assertRHIBufferMapRange(this.size, offset, size, 'buffer.map');
        const operation = this.#nativeHandle.mapAsync(mode === 'read' ? 0x1 : 0x2, offset, size);
        return operation.then(
            () => {
                this.#mappedOffset = offset;
                this.#mappedSize = size;
            },
            (error: unknown) => {
                this.#mappedOffset = 0;
                this.#mappedSize = 0;
                throw error;
            }
        );
    }

    getMappedRange(offset = 0, size = this.size - offset): ArrayBuffer {
        this.owner.assertUsable(this, 'buffer');
        if (this.mapState !== 'mapped') {
            throw new RHIValidationError('invalid-state', 'buffer is not mapped', 'buffer');
        }
        assertRHIGetMappedRange(
            this.#mappedOffset,
            this.#mappedSize,
            offset,
            size,
            'buffer.mappedRange'
        );
        return this.#nativeHandle.getMappedRange(offset, size);
    }

    unmap(): void {
        this.owner.assertUsable(this, 'buffer');
        this.#nativeHandle.unmap();
        this.#mappedOffset = 0;
        this.#mappedSize = 0;
    }

    protected override releaseNative(): void {
        this.#mappedOffset = 0;
        this.#mappedSize = 0;
        this.#nativeHandle.destroy();
    }
}

export class WebGPUQuerySet
    extends WebGPUResource<RHINormalizedQuerySetDescriptor>
    implements RHIQuerySet
{
    readonly descriptor: Readonly<RHINormalizedQuerySetDescriptor>;
    readonly type;
    readonly count: number;
    readonly #nativeHandle: GPUQuerySet;

    constructor(
        owner: WebGPUDevice,
        nativeHandle: GPUQuerySet,
        descriptor: Readonly<RHINormalizedQuerySetDescriptor>
    ) {
        super(owner, descriptor.label, descriptor.lifetime);
        this.#nativeHandle = nativeHandle;
        this.descriptor = descriptor;
        this.type = descriptor.type;
        this.count = descriptor.count;
    }

    /** @internal */
    get nativeHandle(): GPUQuerySet {
        return this.#nativeHandle;
    }

    protected override releaseNative(): void {
        this.#nativeHandle.destroy();
    }
}

export class WebGPUTexture
    extends WebGPUResource<RHINormalizedTextureDescriptor>
    implements RHITexture
{
    readonly descriptor: Readonly<RHINormalizedTextureDescriptor>;
    readonly width: number;
    readonly height: number;
    readonly depthOrArrayLayers: number;
    readonly mipLevelCount: number;
    readonly sampleCount: number;
    readonly dimension;
    readonly format;
    readonly usage: number;
    readonly #nativeHandle: GPUTexture;
    readonly #ownsNativeAllocation: boolean;
    #defaultNativeView: GPUTextureView | null = null;

    constructor(
        owner: WebGPUDevice,
        nativeHandle: GPUTexture,
        descriptor: Readonly<RHINormalizedTextureDescriptor>,
        ownsNativeAllocation = true
    ) {
        super(
            owner,
            descriptor.label,
            descriptor.lifetime,
            ownsNativeAllocation ? 'texture' : null,
            ownsNativeAllocation ? 'complete' : null
        );
        this.#nativeHandle = nativeHandle;
        this.#ownsNativeAllocation = ownsNativeAllocation;
        this.descriptor = descriptor;
        this.width = descriptor.size.width;
        this.height = descriptor.size.height;
        this.depthOrArrayLayers = descriptor.size.depthOrArrayLayers;
        this.mipLevelCount = descriptor.mipLevelCount;
        this.sampleCount = descriptor.sampleCount;
        this.dimension = descriptor.dimension;
        this.format = descriptor.format;
        this.usage = descriptor.usage;
    }

    /** @internal */
    get nativeHandle(): GPUTexture {
        return this.#nativeHandle;
    }

    /** @internal Borrowed surface images belong to the compositor. */
    get ownedByteLength(): number {
        return this.#ownsNativeAllocation ? estimateRHITextureByteLength(this.descriptor) : 0;
    }

    createView(descriptor: RHITextureViewDescriptor = {}): WebGPUTextureView {
        this.owner.assertUsable(this, 'texture');
        const normalized = normalizeRHITextureViewDescriptor(this, descriptor);
        const cacheDefault =
            this.lifetime !== 'frame' && isDefaultTextureViewDescriptor(descriptor);
        if (cacheDefault && this.#defaultNativeView !== null) {
            return new WebGPUTextureView(
                this.owner,
                this.#defaultNativeView,
                this,
                normalized,
                false
            );
        }
        const nativeView = this.#nativeHandle.createView(
            nativeWebGPUTextureViewDescriptor(normalized)
        );
        if (cacheDefault) this.#defaultNativeView = nativeView;
        return new WebGPUTextureView(this.owner, nativeView, this, normalized, true);
    }

    protected override releaseNative(): void {
        this.owner.mipmapGenerator.release(this);
        this.#defaultNativeView = null;
        if (this.#ownsNativeAllocation) this.#nativeHandle.destroy();
    }
}

export class WebGPUTextureView extends WebGPUDestroyableObject implements RHITextureView {
    readonly texture: WebGPUTexture;
    readonly descriptor: Readonly<RHINormalizedTextureViewDescriptor>;
    readonly format;
    readonly dimension;
    readonly aspect;
    readonly #nativeHandle: GPUTextureView;

    constructor(
        owner: WebGPUDevice,
        nativeHandle: GPUTextureView,
        texture: WebGPUTexture,
        descriptor: Readonly<RHINormalizedTextureViewDescriptor>,
        recordsNativeCreation = true
    ) {
        super(
            owner,
            descriptor.label,
            recordsNativeCreation ? 'textureView' : null,
            recordsNativeCreation ? 'creation-only' : null
        );
        this.#nativeHandle = nativeHandle;
        this.texture = texture;
        this.descriptor = descriptor;
        this.format = descriptor.format;
        this.dimension = descriptor.dimension;
        this.aspect = descriptor.aspect;
    }

    /** @internal */
    get nativeHandle(): GPUTextureView {
        return this.#nativeHandle;
    }

    protected override releaseNative(): void {
        this.owner.framebufferCache.releaseView(this.id);
    }
}

export class WebGPUSampler
    extends WebGPUResource<RHINormalizedSamplerDescriptor>
    implements RHISampler
{
    readonly descriptor: Readonly<RHINormalizedSamplerDescriptor>;
    readonly #nativeHandle: GPUSampler;

    constructor(
        owner: WebGPUDevice,
        nativeHandle: GPUSampler,
        descriptor: Readonly<RHINormalizedSamplerDescriptor>
    ) {
        super(owner, descriptor.label, descriptor.lifetime, 'sampler', 'creation-only');
        this.#nativeHandle = nativeHandle;
        this.descriptor = descriptor;
    }

    /** @internal */
    get nativeHandle(): GPUSampler {
        return this.#nativeHandle;
    }
}

export class WebGPUShader
    extends WebGPUResource<RHINormalizedShaderDescriptor>
    implements RHIShader
{
    readonly descriptor: Readonly<RHINormalizedShaderDescriptor>;
    readonly artifact;
    readonly stage;
    readonly #nativeHandle: GPUShaderModule;

    constructor(
        owner: WebGPUDevice,
        nativeHandle: GPUShaderModule,
        descriptor: Readonly<RHINormalizedShaderDescriptor>
    ) {
        super(owner, descriptor.label, descriptor.lifetime, 'shaderModule', 'creation-only');
        this.#nativeHandle = nativeHandle;
        this.descriptor = descriptor;
        this.artifact = descriptor.artifact;
        this.stage = descriptor.artifact.stage;
    }

    /** @internal */
    get nativeHandle(): GPUShaderModule {
        return this.#nativeHandle;
    }
}

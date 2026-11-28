import type Camera from '../../camera/Camera';
import PerspectiveCamera from '../../camera/PerspectiveCamera';
import { RenderGraphFrame, type RenderGraphFrameBuildScope } from '../frame/RenderGraphFrame';
import type { RenderGraphFrameContext } from '../frame/RenderGraphFrameContext';
import type { RGExecutionResult } from '../graph/RenderGraphExecutor';
import type {
    RenderGraphTimelineSink,
    RenderGraphTimelineSnapshot
} from '../graph/RenderGraphTimeline';
import type { RHICapabilities } from '../rhi/core';
import type { RenderTarget, RenderTargetParameters } from '../RenderTarget';
import type { RendererScene } from '../RendererCore';
import type { StorageBuffer, StorageBufferDescriptor } from '../StorageBuffer';
import type StorageGraphicsShader from '../compute/StorageGraphicsShader';
import {
    createRenderPipelineCapabilities,
    validateRenderPipelineCapabilitySuperset,
    validateRenderPipelineRequirements
} from '../pipeline/RenderPipelineCapabilities';
import type {
    RenderPipeline,
    RenderPipelineCapabilities,
    RenderPipelineContext,
    RenderPipelineFactory,
    RenderPipelineInvocationPolicy,
    RenderPipelineRequirements,
    StorageGraphicsScenePipelineWarmup
} from '../pipeline/RenderPipeline';
import { snapshotRenderPipelineInvocationPolicy } from '../pipeline/RenderPipelineFactory';
import { assertSynchronousResult } from './ScriptableRenderPipelineValidation';

// Claims survive destruction: a disposed or rejected candidate must never be attached again.
const claimedPipelineRuntimes = new WeakSet();

function isRuntimeObject(candidate: unknown): candidate is object {
    return (typeof candidate === 'object' && candidate !== null) || typeof candidate === 'function';
}

function destroyPipelineCandidate(candidate: object): void {
    const destroy: unknown = Reflect.get(candidate, 'destroy');
    if (typeof destroy !== 'function') return;
    assertSynchronousResult(
        'Render pipeline destroy()',
        Reflect.apply(destroy as (...args: never[]) => unknown, candidate, [])
    );
}

function validatePipelineRuntime(candidate: object): RenderPipeline {
    const name: unknown = Reflect.get(candidate, 'name');
    if (typeof name !== 'string' || name.length === 0) {
        throw new TypeError('Render pipeline runtime name must be non-empty');
    }
    if (
        typeof Reflect.get(candidate, 'record') !== 'function' ||
        typeof Reflect.get(candidate, 'destroy') !== 'function'
    ) {
        throw new TypeError('Render pipeline runtime must implement record() and destroy()');
    }
    for (const hook of ['frameSubmitted', 'frameDiscarded', 'recordRenderGraphTimeline']) {
        const method: unknown = Reflect.get(candidate, hook);
        if (method !== undefined && typeof method !== 'function') {
            throw new TypeError(`Render pipeline ${hook} must be a function`);
        }
    }
    const usesTimeline: unknown = Reflect.get(candidate, 'usesRenderGraphTimeline');
    if (usesTimeline !== undefined && typeof usesTimeline !== 'boolean') {
        throw new TypeError('Render pipeline usesRenderGraphTimeline must be a boolean');
    }
    if (
        usesTimeline === true &&
        typeof Reflect.get(candidate, 'recordRenderGraphTimeline') !== 'function'
    ) {
        throw new TypeError(
            'Render pipeline using the Render Graph timeline must implement recordRenderGraphTimeline()'
        );
    }
    return candidate as RenderPipeline;
}

/** @internal Renderer-owned lifecycle invoked around the single application graph transaction. */
export interface RenderPipelineHostLifecycle {
    createPipelineRenderTarget(parameters: Readonly<RenderTargetParameters>): RenderTarget;
    createFrameContext(frameIndex: number): RenderGraphFrameContext;
    beginFrame(frameIndex: number): void;
    completeFrame(frameIndex: number, execution: RGExecutionResult, uploadCount: number): void;
    failFrame(error: unknown): void;
    endFrame(submitted: boolean): void;
    createPipelineStorageBuffer(descriptor: Readonly<StorageBufferDescriptor>): StorageBuffer;
    warmupStorageGraphicsShaders(
        shaders: readonly StorageGraphicsShader[],
        batchSize?: number,
        pipelines?: readonly StorageGraphicsScenePipelineWarmup[]
    ): Promise<void>;
    createPipelineContext(
        scene: RendererScene,
        camera: Camera,
        target: RenderTarget | null,
        fireEvent: boolean,
        capabilities: RenderPipelineCapabilities,
        runtimeOwner: object
    ): RenderPipelineContext;
    endPipelineInvocation(completed: boolean): void;
    getRenderGraphTimelineSink?(): RenderGraphTimelineSink | null;
    reportTimelineError?(error: unknown): void;
}

/**
 * @internal Owns the renderer's only application Render Graph transaction.
 *
 * Pipeline recording and ordinary Renderer commands share this boundary, so a caught recording
 * failure still poisons the complete frame before the RHI begins command execution.
 */
export class RenderPipelineHost {
    readonly #frame = new RenderGraphFrame();
    readonly #reportTimelineError = (error: unknown): void => {
        if (this.lifecycle.reportTimelineError !== undefined) {
            this.lifecycle.reportTimelineError(error);
        } else {
            queueMicrotask(() => {
                throw error instanceof Error
                    ? error
                    : new Error('Render graph timeline observer failed', { cause: error });
            });
        }
    };
    readonly #abortSignal = Object.freeze({
        throwIfAborted: (): void => {
            if (this.#aborted) throw this.createAbortedError();
        }
    });
    readonly #buildFrame = (scope: RenderGraphFrameBuildScope): void => {
        this.#activeScope = scope;
        try {
            const record = this.#record;
            if (record === null) throw new Error('Renderer frame recorder is unavailable');
            record();
            if (this.#aborted) throw this.createAbortedError();
        } finally {
            this.#activeScope = null;
        }
    };

    #activeScope: RenderGraphFrameBuildScope | null = null;
    #record: (() => void) | null = null;
    #activeFrameIndex: number | null = null;
    #nextFrameIndex = 0;
    #abortReason: unknown;
    #recording = false;
    #aborted = false;
    #destroyed = false;
    #initializing = false;
    #runtime: RenderPipeline | null = null;
    #capabilities: RenderPipelineCapabilities | null = null;
    #minimumCapabilities: RenderPipelineCapabilities | null = null;
    #requirements: Readonly<RenderPipelineRequirements> | null = null;
    #invocationPolicy: Readonly<RenderPipelineInvocationPolicy> | null = null;
    #pipelineInvocationCount = 0;
    #pipelineInvocationActive = false;
    readonly #runtimeOwner = Object.freeze({});

    constructor(readonly lifecycle: RenderPipelineHostLifecycle) {}

    get recording(): boolean {
        return this.#recording;
    }

    get activeFrameIndex(): number | null {
        return this.#activeFrameIndex;
    }

    get active(): boolean {
        return this.#frame.active || this.#recording;
    }

    get initialized(): boolean {
        return this.#runtime !== null && this.#capabilities !== null;
    }

    async initialize(
        factory: RenderPipelineFactory,
        deviceCapabilities: RHICapabilities
    ): Promise<void> {
        this.assertAlive();
        if (this.#runtime !== null || this.#initializing) {
            throw new Error('RenderPipelineHost is already initialized or initializing');
        }
        this.#initializing = true;
        let creationActive = true;
        const assertCreationActive = (): void => {
            this.assertAlive();
            if (!creationActive) {
                throw new Error('Render pipeline creation context is no longer active');
            }
        };
        try {
            const capabilities = createRenderPipelineCapabilities(deviceCapabilities);
            const requirements = factory.requirements ?? {};
            const invocationPolicy = snapshotRenderPipelineInvocationPolicy(
                factory.invocationPolicy
            );
            validateRenderPipelineRequirements(requirements, capabilities, deviceCapabilities);
            let candidate: unknown;
            try {
                candidate = await factory.create(
                    Object.freeze({
                        capabilities,
                        createRenderTarget: (
                            parameters: Readonly<RenderTargetParameters>
                        ): RenderTarget => {
                            assertCreationActive();
                            return this.lifecycle.createPipelineRenderTarget(parameters);
                        },
                        createStorageBuffer: (
                            descriptor: Readonly<StorageBufferDescriptor>
                        ): StorageBuffer => {
                            assertCreationActive();
                            return this.lifecycle.createPipelineStorageBuffer(descriptor);
                        },
                        warmupStorageGraphicsShaders: (
                            shaders: readonly StorageGraphicsShader[],
                            batchSize?: number,
                            pipelines?: readonly StorageGraphicsScenePipelineWarmup[]
                        ): Promise<void> => {
                            assertCreationActive();
                            return this.lifecycle.warmupStorageGraphicsShaders(
                                shaders,
                                batchSize,
                                pipelines
                            );
                        }
                    })
                );
            } finally {
                creationActive = false;
            }
            if (!isRuntimeObject(candidate)) {
                throw new TypeError('Render pipeline factory must create a runtime object');
            }
            // Ownership is checked before getters, cancellation, validation, or cleanup. A late
            // factory must never destroy a singleton already owned by a different host.
            if (claimedPipelineRuntimes.has(candidate)) {
                throw new Error('Render pipeline runtime is already attached to another Renderer');
            }
            claimedPipelineRuntimes.add(candidate);
            let runtime: RenderPipeline;
            try {
                this.assertAlive();
                runtime = validatePipelineRuntime(candidate);
                this.assertAlive();
            } catch (validationError) {
                let cleanupFailed = false;
                let cleanupFailure: unknown;
                try {
                    destroyPipelineCandidate(candidate);
                } catch (error) {
                    cleanupFailed = true;
                    cleanupFailure = error;
                }
                if (cleanupFailed) {
                    throw new AggregateError(
                        [validationError, cleanupFailure],
                        'Render pipeline validation and cleanup both failed',
                        { cause: validationError }
                    );
                }
                throw validationError;
            }
            this.#runtime = runtime;
            this.#capabilities = capabilities;
            this.#minimumCapabilities = capabilities;
            this.#requirements = requirements;
            this.#invocationPolicy = invocationPolicy;
        } finally {
            creationActive = false;
            this.#initializing = false;
        }
    }

    validateReplacementDevice(deviceCapabilities: RHICapabilities): void {
        void this.createValidatedReplacementCapabilities(deviceCapabilities);
    }

    adoptReplacementDevice(deviceCapabilities: RHICapabilities): void {
        this.#capabilities = this.createValidatedReplacementCapabilities(deviceCapabilities);
    }

    /** Frame-owned uploads stay open while live passes prepare, after graph recording ends. */
    get activeUploads(): RenderGraphFrame['uploads'] {
        if (!this.#recording) throw new Error('Renderer uploads require an active frame');
        return this.#frame.uploads;
    }

    requireActiveScope(): RenderGraphFrameBuildScope {
        const scope = this.#activeScope;
        if (scope === null) throw new Error('Renderer graph build requires an active frame');
        return scope;
    }

    recordCommand(command: () => void): void {
        this.assertAlive();
        if (!this.#recording) {
            this.execute(command);
            return;
        }
        if (this.#aborted) throw this.createAbortedError();
        if (this.#activeScope === null) {
            const error = new Error(
                'Renderer commands are not supported during Render Graph prepare or execute'
            );
            this.abort(error);
            throw error;
        }
        try {
            command();
        } catch (error) {
            this.abort(error);
            throw error;
        }
    }

    recordPipeline(
        scene: RendererScene,
        camera: Camera,
        target: RenderTarget | null,
        fireEvent: boolean
    ): void {
        if (!this.#recording) {
            throw new Error('Render pipeline recording requires an active application frame');
        }
        if (this.#aborted) throw this.createAbortedError();
        if (this.#pipelineInvocationActive) {
            const error = new Error(
                'Nested renderer.render() calls from an active render pipeline invocation are not supported'
            );
            this.abort(error);
            throw error;
        }
        const runtime = this.#runtime;
        const capabilities = this.#capabilities;
        if (runtime === null || capabilities === null) {
            throw new Error('Render pipeline runtime is not initialized');
        }
        this.#pipelineInvocationActive = true;
        let completed = false;
        let contextCreated = false;
        try {
            this.validatePipelineInvocation(camera, runtime.name);
            this.#pipelineInvocationCount++;
            const context = this.lifecycle.createPipelineContext(
                scene,
                camera,
                target,
                fireEvent,
                capabilities,
                this.#runtimeOwner
            );
            contextCreated = true;
            assertSynchronousResult('Render pipeline record()', runtime.record(context));
            completed = true;
        } catch (error) {
            this.abort(error);
            throw error;
        } finally {
            try {
                if (contextCreated) this.lifecycle.endPipelineInvocation(completed);
            } finally {
                this.#pipelineInvocationActive = false;
            }
        }
    }

    execute(record: () => void): void {
        this.assertAlive();
        if (this.#recording) {
            const error = new Error('Nested renderer frames are not supported');
            this.abort(error);
            throw error;
        }

        const frameIndex = this.allocateFrameIndex();
        this.#recording = true;
        this.#activeFrameIndex = frameIndex;
        this.#pipelineInvocationCount = 0;
        this.#aborted = false;
        this.#abortReason = undefined;
        this.#record = record;
        let firstFailure: unknown;
        let additionalFailures: unknown[] | null = null;
        let failureCount = 0;
        let submitted = false;
        let submissionSucceeded = false;
        let lifecycleStarted = false;
        try {
            lifecycleStarted = true;
            this.lifecycle.beginFrame(frameIndex);
            const context = this.lifecycle.createFrameContext(frameIndex);
            const diagnosticTimelineSink = this.lifecycle.getRenderGraphTimelineSink?.() ?? null;
            const runtime = this.#runtime;
            const adaptiveTimelineEnabled = runtime?.usesRenderGraphTimeline === true;
            const timelineSink: RenderGraphTimelineSink | null =
                diagnosticTimelineSink === null && !adaptiveTimelineEnabled
                    ? null
                    : Object.freeze({
                          recordRenderGraphTimeline: (
                              snapshot: Readonly<RenderGraphTimelineSnapshot>
                          ) => {
                              let failed = false;
                              let failure: unknown;
                              try {
                                  this.notifyTimelineConsumer(diagnosticTimelineSink, snapshot);
                              } catch (error) {
                                  failed = true;
                                  failure = error;
                              }
                              try {
                                  this.notifyTimelineConsumer(runtime, snapshot);
                              } catch (error) {
                                  if (failed) {
                                      throw new AggregateError(
                                          [failure, error],
                                          'Render graph timeline consumers failed',
                                          { cause: error }
                                      );
                                  }
                                  throw error;
                              }
                              if (failed) throw failure;
                          }
                      });
            const execution = this.#frame.execute(
                context,
                this.#buildFrame,
                this.#abortSignal,
                timelineSink,
                this.#reportTimelineError
            );
            let completionFailures: unknown[] | undefined;
            submitted = true;
            submissionSucceeded = execution.submission.status !== 'failed';
            try {
                if (submissionSucceeded) {
                    assertSynchronousResult(
                        'Render pipeline frameSubmitted()',
                        this.#runtime?.frameSubmitted?.(frameIndex)
                    );
                } else {
                    assertSynchronousResult(
                        'Render pipeline frameDiscarded()',
                        this.#runtime?.frameDiscarded?.(frameIndex)
                    );
                }
            } catch (error) {
                (completionFailures ??= []).push(error);
            }
            try {
                this.lifecycle.completeFrame(
                    frameIndex,
                    execution,
                    this.#frame.uploads.pendingCount
                );
            } catch (error) {
                (completionFailures ??= []).push(error);
            }
            try {
                execution.throwCompletionError();
            } catch (error) {
                (completionFailures ??= []).push(error);
            }
            if (completionFailures?.length === 1) throw completionFailures[0];
            if (completionFailures !== undefined) {
                throw new AggregateError(
                    completionFailures,
                    'Submitted frame completion callbacks failed',
                    {
                        cause: completionFailures[0]
                    }
                );
            }
        } catch (error) {
            firstFailure = error;
            failureCount = 1;
            if (lifecycleStarted) {
                if (!submitted) {
                    try {
                        assertSynchronousResult(
                            'Render pipeline frameDiscarded()',
                            this.#runtime?.frameDiscarded?.(frameIndex)
                        );
                    } catch (cleanupError) {
                        additionalFailures = [error, cleanupError];
                        failureCount++;
                    }
                }
                try {
                    this.lifecycle.failFrame(error);
                } catch (cleanupError) {
                    additionalFailures ??= [error];
                    additionalFailures.push(cleanupError);
                    failureCount++;
                }
            }
        } finally {
            this.#activeScope = null;
            if (lifecycleStarted) {
                try {
                    this.lifecycle.endFrame(submissionSucceeded);
                } catch (cleanupError) {
                    if (failureCount === 0) {
                        firstFailure = cleanupError;
                        failureCount = 1;
                    } else {
                        additionalFailures ??= [firstFailure];
                        additionalFailures.push(cleanupError);
                        failureCount++;
                    }
                }
            }
            this.#record = null;
            this.#recording = false;
            this.#activeFrameIndex = null;
            this.#aborted = false;
            this.#abortReason = undefined;
        }
        if (failureCount === 1) throw firstFailure;
        if (failureCount > 1) {
            if (additionalFailures === null) {
                throw new Error('Renderer frame failure aggregation is inconsistent');
            }
            throw new AggregateError(
                additionalFailures,
                'Renderer frame and lifecycle cleanup both failed',
                {
                    cause: firstFailure
                }
            );
        }
    }

    abort(reason: unknown): void {
        if (!this.#recording || this.#aborted) return;
        this.#aborted = true;
        this.#abortReason = reason;
    }

    destroy(): void {
        if (this.active) throw new Error('Cannot destroy an active RenderPipelineHost');
        if (this.#destroyed) return;
        this.#destroyed = true;
        const runtime = this.#runtime;
        this.#runtime = null;
        this.#capabilities = null;
        this.#minimumCapabilities = null;
        this.#requirements = null;
        this.#invocationPolicy = null;
        this.#pipelineInvocationCount = 0;
        this.#pipelineInvocationActive = false;
        const failures: unknown[] = [];
        try {
            assertSynchronousResult('Render pipeline destroy()', runtime?.destroy());
        } catch (error) {
            failures.push(error);
        }
        try {
            this.#frame.destroy();
        } catch (error) {
            failures.push(error);
        }
        if (failures.length !== 0) {
            throw new AggregateError(
                failures,
                'Render pipeline host failed while being destroyed',
                {
                    cause: failures[0]
                }
            );
        }
    }

    allocateFrameIndex(): number {
        if (this.#nextFrameIndex === Number.MAX_SAFE_INTEGER) {
            throw new RangeError('Renderer frame index space is exhausted');
        }
        return this.#nextFrameIndex++;
    }

    private createAbortedError(): Error {
        return new Error('Renderer frame recording was aborted after a command failed', {
            cause: this.#abortReason
        });
    }

    private validatePipelineInvocation(camera: Camera, name: string): void {
        const policy = this.#invocationPolicy;
        if (policy === null)
            throw new Error('Render pipeline invocation policy is not initialized');
        if (policy.cameraType === 'perspective' && !(camera instanceof PerspectiveCamera)) {
            throw new TypeError(`Render pipeline ${name} requires a PerspectiveCamera`);
        }
        const maximum = policy.maxInvocationsPerFrame;
        if (maximum !== null && this.#pipelineInvocationCount >= maximum) {
            throw new Error(
                `Render pipeline ${name} supports at most ${String(maximum)} invocation(s) per application frame`
            );
        }
    }

    private notifyTimelineConsumer(
        consumer: RenderGraphTimelineSink | RenderPipeline | null,
        snapshot: Readonly<RenderGraphTimelineSnapshot>
    ): void {
        const source: {
            recordRenderGraphTimeline?(snapshot: Readonly<RenderGraphTimelineSnapshot>): unknown;
        } | null = consumer;
        const notification = source?.recordRenderGraphTimeline?.(snapshot);
        if (notification !== undefined) {
            void Promise.resolve(notification).catch(this.#reportTimelineError);
        }
    }

    private createValidatedReplacementCapabilities(
        deviceCapabilities: RHICapabilities
    ): RenderPipelineCapabilities {
        const minimum = this.#minimumCapabilities;
        const requirements = this.#requirements;
        if (minimum === null || requirements === null) {
            throw new Error('Render pipeline runtime is not initialized');
        }
        const capabilities = createRenderPipelineCapabilities(deviceCapabilities);
        validateRenderPipelineRequirements(requirements, capabilities, deviceCapabilities);
        validateRenderPipelineCapabilitySuperset(minimum, capabilities);
        return capabilities;
    }

    private assertAlive(): void {
        if (this.#destroyed) throw new Error('Cannot use a destroyed RenderPipelineHost');
    }
}

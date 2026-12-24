import type {
    MuTracerAOV,
    MuTracerCaustics,
    MuTracerDisplaySettings,
    MuTracerImageOptions,
    MuTracerPixels
} from './options.js';
import { validateCaustics, validateDisplay } from './validate.js';
import { runtimes } from './runtime.js';
import * as Mu from '@meimu/mutracer';
import type { StageSystemRuntime, StageSystemService, StageSystemSetupContext } from 'hilo3d';
import type { MuTracerOptions, MuTracerPreview, MuTracerStatus } from './index.js';
import { environmentLight } from './environment.js';
import { HiloSync } from './HiloSync.js';

type Settings = MuTracerOptions &
    Required<
        Pick<
            MuTracerOptions,
            'maxSamples' | 'bounces' | 'resolutionScale' | 'denoiser' | 'idleDelayMs'
        >
    >;

export async function installPreview(
    context: StageSystemSetupContext,
    settings: Settings,
    token: StageSystemService<MuTracerPreview>
): Promise<StageSystemRuntime> {
    const { stage } = context;
    const {
        canvas,
        denoiser,
        resolutionScale,
        idleDelayMs,
        engine: config,
        display,
        lens,
        background,
        environment,
        onError,
        denoiseSchedule = 'converged',
        oidnModel = 'standard',
        ...sampling
    } = settings;
    const { textureBinding = 'atlas', shaderPrefetch = 'off', ...acceleration } = config ?? {};
    const { visibility, pointerEvents } = canvas.style;
    const engine = new Mu.Engine({
        canvas,
        textureBinding,
        shaderPrefetch,
        backend: 'webgpu'
    });
    let sync: HiloSync | undefined;
    let status: MuTracerStatus = 'realtime';
    let error: Error | null = null;
    let enabled = true;
    let idleAt = 0;
    const hide = (): void => {
        canvas.style.visibility = 'hidden';
        status = 'realtime';
        idleAt = performance.now() + idleDelayMs;
    };
    const failed = (): boolean => error !== null;
    const fail = (cause: unknown): void => {
        if (status === 'disposed' || error) return;
        error = cause instanceof Error ? cause : new Error(String(cause));
        canvas.style.visibility = 'hidden';
        status = 'error';
        onError?.(error);
    };
    const destroy = (): void => {
        status = 'disposed';
        canvas.style.visibility = visibility;
        canvas.style.pointerEvents = pointerEvents;
        sync?.dispose();
        engine.dispose();
    };
    try {
        canvas.style.pointerEvents = 'none';
        hide();
        await engine.init();
        Object.assign(engine, acceleration);
        Object.assign(engine.display, display);
        const source = new HiloSync(engine, stage, background);
        sync = source;
        if (environment) source.environment = await environmentLight(environment);
        if (engine.camera) Object.assign(engine.camera, lens);
        const render = new Mu.Render(engine, sampling);
        if (denoiser === 'oidn')
            await render.setDenoiser({ type: 'oidn', model: oidnModel, schedule: denoiseSchedule });
        if (denoiser === 'jnlm')
            await render.setDenoiser({ type: 'jnlm', schedule: denoiseSchedule });
        engine.on('error', fail);
        engine.on('devicelost', event => {
            if (!event.recovering) fail(new Error(`MuTracer device lost: ${event.reason}`));
            else if (!error && status !== 'disposed') hide();
        });
        const assertLive = (): void => {
            if (status === 'disposed') throw new Error('MuTracer preview is disposed');
            if (error) throw error;
        };
        const assertImage = (): void => {
            if (error) throw error;
            if (
                status === 'disposed' ||
                status === 'realtime' ||
                status === 'preparing' ||
                render.samples === 0
            )
                throw new Error('MuTracer has no current image');
        };
        type FloatOutput = 'hdr' | 'denoised' | 'albedo' | 'normal' | Exclude<MuTracerAOV, 'id'>;
        function readPixels(kind: 'id'): Promise<MuTracerPixels<Uint32Array>>;
        function readPixels(kind: FloatOutput): Promise<MuTracerPixels>;
        async function readPixels(
            kind: FloatOutput | 'id'
        ): Promise<MuTracerPixels<Float32Array | Uint32Array>> {
            assertImage();
            return render.readPixels(kind);
        }
        async function exportImage(options?: MuTracerImageOptions): Promise<Blob> {
            assertImage();
            return engine.display.toBlob(render, options);
        }
        const preview: MuTracerPreview = {
            get enabled(): boolean {
                return enabled;
            },
            set enabled(value: boolean) {
                assertLive();
                if (enabled === value) return;
                enabled = value;
                hide();
                render.restart();
            },
            get status(): MuTracerStatus {
                return status;
            },
            get error(): Error | null {
                return error;
            },
            get samples(): number {
                return status === 'realtime' || status === 'disposed' || status === 'error'
                    ? 0
                    : render.samples;
            },
            get maxSamples(): number {
                return render.maxSamples;
            },
            restart(): void {
                assertLive();
                hide();
                render.restart();
            },
            setCaustics(changes?: MuTracerCaustics): void {
                assertLive();
                validateCaustics(changes);
                if (changes) render.caustics = changes;
                else delete render.caustics;
                preview.restart();
            },
            setDisplay(changes: MuTracerDisplaySettings): void {
                assertLive();
                validateDisplay(changes, render.aovs);
                Object.assign(engine.display, changes);
                if (canvas.style.visibility === 'visible' && render.samples > 0)
                    engine.display.present(render);
            },
            readPixels,
            exportImage,
            exportPNG(): Promise<Blob> {
                return exportImage();
            },
            readHDR(): Promise<MuTracerPixels> {
                return readPixels('hdr');
            }
        };
        context.provide(token, preview);
        runtimes.set(preview, { engine, render, sync, display: engine.display, api: Mu });
        return {
            afterRender(): void {
                if (!enabled || error) return;
                try {
                    const width = Math.max(1, Math.round(stage.canvas.width * resolutionScale));
                    const height = Math.max(1, Math.round(stage.canvas.height * resolutionScale));
                    if (canvas.width !== width || canvas.height !== height) {
                        hide();
                        engine.display.setSize(width, height);
                        render.restart();
                    }
                    source.update();
                    const changed = engine.update();
                    if (failed()) return;
                    if (changed || source.meshCount === 0 || stage.canvas.matches(':active')) {
                        hide();
                        return;
                    }
                    if (
                        performance.now() < idleAt ||
                        (status === 'finished' && render.status === 'finished' && render.converged)
                    )
                        return;
                    const phase = render.refine();
                    if (failed()) return;
                    if (phase === 'error') throw new Error('MuTracer failed to refine this view');
                    if (render.samples === 0 || !engine.display.present(render)) {
                        status = 'preparing';
                        return;
                    }
                    canvas.style.visibility = 'visible';
                    status =
                        phase === 'finished'
                            ? 'finished'
                            : phase === 'denoising'
                              ? 'denoising'
                              : 'tracing';
                } catch (cause) {
                    fail(cause);
                }
            },
            destroy(): void {
                runtimes.delete(preview);
                destroy();
            }
        };
    } catch (cause) {
        destroy();
        throw cause;
    }
}

import type { Scene, Spectrum } from './scene';

const ambientInterval = 1000 / 30;

/** Load only while visible. The static frame remains usable with motion or GPU access disabled. */
export function setupSimulation(): void {
    const root = document.querySelector<HTMLElement>('.simulation');
    const canvas = root?.querySelector('canvas');
    const controls = root?.querySelector<HTMLElement>('.simulation-controls');
    const motion = controls?.querySelector<HTMLButtonElement>('.motion');
    const fullscreen = controls?.querySelector<HTMLButtonElement>('.fullscreen');
    const label = controls?.querySelector<HTMLElement>('.render-label');
    const backend = label?.querySelector('.backend');
    const unavailable = root?.querySelector<HTMLElement>('.unavailable');
    if (!root || !canvas || !controls || !motion || !fullscreen || !label || !backend) return;

    const lifetime = new AbortController();
    const { signal } = lifetime;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const narrow = matchMedia('(max-width: 700px)');
    let playing = !reduced.matches;
    let visible = false;
    let suspended = false;
    let lost = false;
    let initializing = false;
    let scene: Scene | undefined;
    let spectrum: Spectrum = 'ion';
    let raf = 0;
    let lastFrame = 0;
    let remainder = 0;
    let elapsed = 0;
    let x = 0;
    let y = 0;
    let targetX = 0;
    let targetY = 0;
    let dirty = true;
    let lateFrames = 0;
    let quality = 1;

    const stop = (): void => {
        cancelAnimationFrame(raf);
        raf = 0;
        lastFrame = 0;
        remainder = 0;
    };
    const dispose = (): void => {
        stop();
        lifetime.abort();
        intersection.disconnect();
        resize.disconnect();
        scene?.stage.destroy();
        scene = undefined;
    };
    const fail = (error: unknown): void => {
        console.warn('Hilo3D homepage shader unavailable', error);
        root.classList.remove('ready', 'running');
        delete document.documentElement.dataset['spectrum'];
        controls.hidden = true;
        if (unavailable) unavailable.hidden = false;
        if (document.fullscreenElement === root) void document.exitFullscreen();
        dispose();
    };

    const render = (now: number): void => {
        raf = 0;
        if (!scene) return;
        const delta = lastFrame ? now - lastFrame : 0;
        const interactive = Math.abs(targetX - x) + Math.abs(targetY - y) > 0.003;
        const interval = interactive && !narrow.matches ? 1000 / 60 : ambientInterval;
        // Preserve fractional refresh intervals without replaying missed frames
        // after a slow submission or a background tab.
        const lag = delta + remainder - interval;
        if (!dirty && lastFrame && lag < -1) {
            raf = requestAnimationFrame(render);
            return;
        }
        remainder = dirty || !lastFrame ? 0 : Math.min(lag, interval * 0.5);
        // Only downshift after sustained missed deadlines. Do not keep reallocating
        // the surface when timings fluctuate close to the target.
        lateFrames = delta > 45 ? lateFrames + 1 : Math.max(0, lateFrames - 1);
        if (lateFrames >= 10 && quality > 0.6) {
            quality *= 0.76;
            lateFrames = 0;
            dirty = true;
        }
        const dt = playing ? Math.min(0.08, delta / 1000) : 0;
        elapsed += dt;
        const ease = 1 - Math.exp(-dt * 6);
        x += ease * (targetX - x);
        y += ease * (targetY - y);
        try {
            if (dirty) {
                const { clientWidth: width, clientHeight: height } = root;
                if (!width || !height) return;
                const budget = narrow.matches ? 320_000 : 960_000;
                const scale = Math.min(devicePixelRatio, 1.6, Math.sqrt(budget / (width * height)));
                scene.stage.resize(width, height, scale * quality);
            }
            scene.draw(
                elapsed,
                x,
                y,
                narrow.matches || document.fullscreenElement === root,
                spectrum
            );
        } catch (error) {
            fail(error);
            return;
        }
        if (dirty) {
            root.classList.add('ready');
            label.hidden = false;
            dirty = false;
        }
        lastFrame = now;
        if (playing) raf = requestAnimationFrame(render);
    };

    const start = async (): Promise<void> => {
        initializing = true;
        try {
            const module = await import('./scene');
            if (signal.aborted || !visible || suspended || document.hidden) return;
            // Default to the raster backend that doesn't require a Naga download.
            const requested = new URLSearchParams(location.search).get('backend');
            const instance = await module.createScene(
                canvas,
                requested === 'webgpu' ? 'webgpu' : 'webgl2'
            );
            if (lifetime.signal.aborted) {
                instance.stage.destroy();
                return;
            }
            scene = instance;
            const { renderer } = scene.stage;
            backend.textContent = renderer.backend === 'webgpu' ? 'WebGPU' : 'WebGL 2';
            renderer.on('rhiDeviceLost', () => {
                lost = true;
                root.classList.remove('ready');
                label.hidden = true;
                stop();
            });
            renderer.on('rhiDeviceRestored', () => {
                lost = false;
                invalidate();
            });
            renderer.on('rhiDeviceRecoveryFailed', fail);
            invalidate();
        } catch (error) {
            if (!signal.aborted) fail(error);
        } finally {
            initializing = false;
        }
    };
    const sync = (): void => {
        if (signal.aborted || suspended || lost || !visible || document.hidden) {
            stop();
            return;
        }
        if (!scene) {
            // A palette selection can request a single still frame in reduced motion.
            if ((playing || spectrum !== 'ion') && !initializing) void start();
            return;
        }
        if (!playing && !dirty) stop();
        else if (!raf) raf = requestAnimationFrame(render);
    };
    const invalidate = (): void => {
        dirty = true;
        sync();
    };
    const setPlaying = (enabled: boolean): void => {
        playing = enabled;
        root.classList.toggle('running', playing);
        sync();
    };

    controls.addEventListener(
        'change',
        event => {
            const input = event.target;
            if (!(input instanceof HTMLInputElement) || !input.checked) return;
            const value = input.value;
            if (value !== 'solar' && value !== 'ion' && value !== 'nova') return;
            spectrum = value;
            document.documentElement.dataset['spectrum'] = spectrum;
            invalidate();
        },
        { signal }
    );

    const intersection = new IntersectionObserver(entries => {
        visible = entries.at(-1)?.isIntersecting ?? false;
        sync();
    });
    const resize = new ResizeObserver(invalidate);
    intersection.observe(root);
    resize.observe(root);
    document.addEventListener('visibilitychange', sync, { signal });
    window.addEventListener(
        'pagehide',
        event => {
            suspended = true;
            if (event.persisted) stop();
            else dispose();
        },
        { signal }
    );
    window.addEventListener(
        'pageshow',
        event => {
            if (!event.persisted) return;
            suspended = false;
            invalidate();
        },
        { signal }
    );
    reduced.addEventListener(
        'change',
        () => {
            if (reduced.matches) setPlaying(false);
        },
        { signal }
    );
    root.addEventListener(
        'pointermove',
        event => {
            if (!playing || event.pointerType === 'touch') return;
            const rect = root.getBoundingClientRect();
            targetX = ((event.clientX - rect.left) * 2) / rect.width - 1;
            targetY = ((event.clientY - rect.top) * 2) / rect.height - 1;
        },
        { signal, passive: true }
    );
    root.addEventListener(
        'pointerleave',
        () => {
            targetX = targetY = 0;
        },
        { signal }
    );
    fullscreen.hidden = !document.fullscreenEnabled;
    fullscreen.addEventListener(
        'click',
        () => {
            const request = document.fullscreenElement
                ? document.exitFullscreen()
                : root.requestFullscreen();
            void request.catch(() => {
                fullscreen.hidden = true;
            });
        },
        { signal }
    );
    document.addEventListener('fullscreenchange', invalidate, { signal });
    motion.addEventListener(
        'click',
        () => {
            setPlaying(!playing);
        },
        { signal }
    );
    controls.hidden = false;
    setPlaying(playing);
}

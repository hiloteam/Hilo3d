import * as Hilo3d from '../src/Hilo3d';
import { FullscreenPass } from './shared/FullscreenPass';
import { createExampleContext } from './shared/init';
import {
    changedReadbackPixelCount,
    exactReadbackPixelCount,
    hashReadback
} from './shared/readbackDiagnostics';

const CELL_SCALE = 8;
const width = Math.max(1, Math.floor(window.innerWidth / CELL_SCALE));
const height = Math.max(1, Math.floor(window.innerHeight / CELL_SCALE));

Hilo3d.registerUniformBlockBinding('LifeGameBlock');
const lifeLayout = Hilo3d.createStd140Layout({ u_size: 'vec2' });
const lifeBlock = Hilo3d.UniformBuffer.fromSchema(lifeLayout, {
    u_size: [width, height]
});

const initialData = new Float32Array(width * height * 4);
for (let index = 0; index < width * height; index++) {
    // Mirror one seeded quadrant so the local rules reveal a symmetric pattern.
    const x = Math.abs(2 * (index % width) - width + 1);
    const y = Math.abs(2 * Math.floor(index / width) - height + 1);
    const hash = Math.sin(x * 23.72 + y * 13.125) * 12347.126;
    const alive = hash - Math.floor(hash) < 0.41 ? 1 : 0;
    initialData[index * 4 + 2] = alive;
    initialData[index * 4 + 3] = 1;
}
const initialState = new Hilo3d.DataTexture({
    data: initialData,
    width,
    height,
    minFilter: Hilo3d.constants.NEAREST,
    magFilter: Hilo3d.constants.NEAREST,
    wrapS: Hilo3d.constants.CLAMP_TO_EDGE,
    wrapT: Hilo3d.constants.CLAMP_TO_EDGE
});

const context = await createExampleContext({
    autoStart: false,
    stage: { renderPipeline: new Hilo3d.ForwardRenderPipelineFactory() }
});
const { renderer, stage, ticker } = context;
const createLifeTarget = (label: string): Hilo3d.RenderTarget =>
    renderer.createRenderTarget({
        width,
        height,
        colorAttachments: [{ format: 'rgba8unorm' }],
        depthStencilAttachment: false,
        label
    });

let currentTarget = createLifeTarget('Life game current');
let nextTarget = createLifeTarget('Life game next');
context.onDispose(() => {
    currentTarget.destroy();
});
context.onDispose(() => {
    nextTarget.destroy();
});
for (const target of [currentTarget, nextTarget]) {
    const texture = target.getColorTexture();
    texture.minFilter = Hilo3d.constants.NEAREST;
    texture.magFilter = Hilo3d.constants.NEAREST;
    texture.wrapS = Hilo3d.constants.CLAMP_TO_EDGE;
    texture.wrapT = Hilo3d.constants.CLAMP_TO_EDGE;
}

const screenFragment = Hilo3d.Shader.shaders['screen.frag'];
if (!screenFragment) throw new Error('Built-in fullscreen fragment shader is unavailable.');
const portableCoordinateShader = Hilo3d.Shader.shaders['method/portableCoordinates.glsl'];
if (!portableCoordinateShader) {
    throw new Error('Portable coordinate shader helpers are unavailable.');
}
const copyPass = new FullscreenPass({
    renderer,
    fragmentShader: screenFragment,
    samplers: { u_diffuse: () => initialState },
    label: 'Life game copy'
});
context.onDispose(() => {
    copyPass.destroy();
});

const lifePass = new FullscreenPass({
    renderer,
    label: 'Life game simulation',
    samplers: { u_diffuse: () => currentTarget.getColorTexture() },
    uniformBlocks: { LifeGameBlock: lifeBlock },
    fragmentShader: `#version 300 es
        precision highp float;
        in vec2 v_texcoord0;
        uniform sampler2D u_diffuse;
        layout(std140) uniform LifeGameBlock {
            vec2 u_size;
        };
        layout(location = 0) out vec4 fragmentColor;
        ${portableCoordinateShader}

        int getCell(int x, int y) {
            vec2 bottomLeftCoord = hiloBottomLeftFragCoord(gl_FragCoord.xy, u_size);
            vec2 coordinates = hiloRenderTargetUV(
                (bottomLeftCoord + vec2(x, y)) / u_size
            );
            return int(round(texture(u_diffuse, coordinates).b));
        }

        void main(void) {
            int neighbors = getCell(-1, -1) +
                            getCell(-1,  0) +
                            getCell(-1,  1) +
                            getCell( 0, -1) +
                            getCell( 0,  1) +
                            getCell( 1, -1) +
                            getCell( 1,  0) +
                            getCell( 1,  1);
            float alive = neighbors == 3 || (neighbors == 2 && getCell(0, 0) == 1) ? 1.0 : 0.0;
            fragmentColor = vec4(alive, alive, alive, 1.0);
        }
    `
});
context.onDispose(() => {
    lifePass.destroy();
});

// Preserve exact binary state in both simulation targets. Only the display
// pass adds color and a fading outline from the previous generation.
context.stats.dispose();
const display = new FullscreenPass({
    renderer,
    label: 'Life game luminous cells',
    samplers: {
        u_live: () => currentTarget.getColorTexture(),
        u_past: () => nextTarget.getColorTexture()
    },
    uniformBlocks: { LifeGameBlock: lifeBlock },
    fragmentShader: `#version 300 es
        precision highp float;
        in vec2 v_texcoord0;
        uniform sampler2D u_live;
        uniform sampler2D u_past;
        layout(std140) uniform LifeGameBlock { vec2 u_size; };
        layout(location=0) out vec4 fragmentColor;
        void main(){
            // screen.vert already converts the two render-target UVs.
            float alive=texture(u_live,v_texcoord0).b;
            float past=texture(u_past,v_texcoord0).b;
            vec2 p=v_texcoord0*u_size;
            vec2 q=(floor(p)+0.5)/u_size-0.5;
            float radius=length(q);
            float d=length(fract(p)-0.5);
            float mask=1.0-smoothstep(0.25,0.47,d);
            vec3 ink=mix(vec3(0.12,0.88,1.0),vec3(0.92,0.19,0.62),smoothstep(0.13,0.51,radius));
            vec3 floorColor=vec3(0.003,0.008,0.027)+ink*(0.010+0.015*mask);
            vec3 light=ink*(0.16*past+alive*(0.15+0.74*mask))+0.45*alive*mask*mask;
            fragmentColor=vec4(floorColor+light,1);
        }`
});
context.onDispose(() => {
    display.destroy();
});
copyPass.render(currentTarget);
copyPass.render(nextTarget);
display.render();
initialState.destroy();

const lifeFrame: Hilo3d.Tickable = {
    tick(deltaTime): void {
        stage.traverseUpdate(deltaTime);
        lifePass.render(nextTarget);
        [currentTarget, nextTarget] = [nextTarget, currentTarget];
        display.render();
    }
};
ticker.removeTick(stage);
ticker.addTick(lifeFrame);
ticker.targetFPS = 24;
ticker.start();

async function captureBlinker(): Promise<readonly (readonly number[])[]> {
    requireActivePage();
    if (width < 5 || height < 5)
        throw new RangeError('Blinker capture requires at least 5×5 cells.');
    ticker.stop();
    try {
        await renderer.waitForIdle();
        requireActivePage();
        const centerX = Math.floor(width / 2);
        const centerY = Math.floor(height / 2);
        const seed = new ImageData(width, height);
        for (let offset = 3; offset < seed.data.length; offset += 4) seed.data[offset] = 255;
        for (let x = centerX - 1; x <= centerX + 1; x++) {
            const offset = (centerY * width + x) * 4;
            seed.data.fill(255, offset, offset + 4);
        }
        currentTarget.getColorTexture().updateSubTexture({
            mipLevel: 0,
            x: 0,
            y: 0,
            width,
            height,
            image: seed
        });

        const generations: number[][] = [];
        for (let generation = 0; generation < 2; generation++) {
            lifePass.render(nextTarget);
            [currentTarget, nextTarget] = [nextTarget, currentTarget];
            const readback = await currentTarget.readColorAttachment();
            requireActivePage();
            const pixels: number[] = [];
            for (let y = centerY - 2; y <= centerY + 2; y++) {
                const offset = (y * width + centerX - 2) * 4;
                pixels.push(...readback.data.subarray(offset, offset + 5 * 4));
            }
            generations.push(pixels);
        }
        display.render();
        return generations;
    } finally {
        if (!context.lifecycle.disposed) ticker.start();
    }
}

if (new URLSearchParams(location.search).get('test') === '1') {
    window.__HILO3D_LIFE_GAME_TEST_API__ = { blinker: captureBlinker };
}

const injectedLiveCell = new ImageData(new Uint8ClampedArray([255, 0, 255, 255]), 1, 1);
let injectionSequence = 0;
let injectionQueue = Promise.resolve();

function reportAsyncError(error: unknown): void {
    if (context.lifecycle.disposed) return;
    queueMicrotask(() => {
        throw error;
    });
}

function requireActivePage(): void {
    if (!context.lifecycle.active) {
        throw new DOMException('Life game capture requires an active page.', 'AbortError');
    }
}

function pageIsActive(): boolean {
    return context.lifecycle.active;
}

async function injectLiveCell(x: number, y: number): Promise<void> {
    if (!pageIsActive()) return;
    ticker.stop();
    try {
        const before = await currentTarget.readColorAttachment();
        if (!pageIsActive()) return;
        const update = {
            mipLevel: 0,
            x,
            y,
            width: 1,
            height: 1,
            image: injectedLiveCell
        } as const;
        currentTarget.getColorTexture().updateSubTexture(update);
        nextTarget.getColorTexture().updateSubTexture(update);
        display.render();
        const after = await currentTarget.readColorAttachment();
        if (!pageIsActive()) return;
        window.__HILO3D_LIFE_GAME_INTERACTION_RESULT__ = {
            backend: renderer.backend,
            sequence: ++injectionSequence,
            beforeHash: hashReadback(before.data),
            afterHash: hashReadback(after.data),
            changedPixelCount: changedReadbackPixelCount(before.data, after.data),
            injectedPixelCount: exactReadbackPixelCount(after.data, [255, 0, 255, 255])
        };
    } finally {
        if (!context.lifecycle.disposed) ticker.start();
    }
}

function handleClick(event: MouseEvent): void {
    if (!context.lifecycle.active) return;
    const canvas = renderer.domElement;
    if (!canvas) return;
    const bounds = canvas.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) return;
    const x = Math.max(
        0,
        Math.min(width - 1, Math.floor(((event.clientX - bounds.left) / bounds.width) * width))
    );
    const y = Math.max(
        0,
        Math.min(height - 1, Math.floor(((event.clientY - bounds.top) / bounds.height) * height))
    );
    injectionQueue = injectionQueue.then(() => injectLiveCell(x, y));
    void injectionQueue.catch(reportAsyncError);
}
document.addEventListener('click', handleClick);
context.onDispose(() => {
    document.removeEventListener('click', handleClick);
    delete window.__HILO3D_LIFE_GAME_TEST_API__;
    delete window.__HILO3D_LIFE_GAME_INTERACTION_RESULT__;
});

declare global {
    interface Window {
        __HILO3D_LIFE_GAME_TEST_API__?: {
            blinker(): Promise<readonly (readonly number[])[]>;
        };
        __HILO3D_LIFE_GAME_INTERACTION_RESULT__?: {
            readonly backend: Hilo3d.RendererBackend;
            readonly sequence: number;
            readonly beforeHash: string;
            readonly afterHash: string;
            readonly changedPixelCount: number;
            readonly injectedPixelCount: number;
        };
    }
}

import {
    Geometry,
    GeometryData,
    MaterialAttributeSemantic,
    Mesh,
    PerspectiveCamera,
    type RendererBackend,
    ShaderMaterial,
    Stage,
    UniformBuffer,
    createStd140Layout,
    registerUniformBlockBinding
} from '../../src/Hilo3d';
import fragment from './accretion.frag?raw';

const vertex = `#version 300 es
precision highp float;
in vec2 a_position;
out vec2 v_uv;
void main() {
    v_uv = a_position * 0.5 + 0.5;
    gl_Position = vec4(a_position, 0.0, 1.0);
}`;

const spectra = {
    solar: [5.2, 1.18, 0.29, 0.08, 0.36, 0.66, 1.0, 0.8],
    ion: [0.24, 1.55, 5.5, 0.2, 0.15, 1.0, 0.93, 0.9],
    nova: [2.05, 0.42, 4.1, 0.15, 1.0, 0.2, 0.48, 0.95]
} as const;
export type Spectrum = keyof typeof spectra;

export interface Scene {
    readonly stage: Stage;
    draw(time: number, x: number, y: number, centered: boolean, spectrum?: Spectrum): void;
}

/** A single oversized triangle covers the viewport without a diagonal seam. */
export async function createScene(
    canvas: HTMLCanvasElement,
    backend: RendererBackend
): Promise<Scene> {
    registerUniformBlockBinding('AccretionBlock');
    const block = UniformBuffer.fromSchema(
        createStd140Layout({
            u_view: 'vec4',
            u_orbit: 'vec4',
            u_disk: 'vec4',
            u_halo: 'vec4'
        })
    );
    const mesh = new Mesh({
        frustumTest: false,
        geometry: new Geometry({
            vertices: new GeometryData(new Float32Array([-1, -1, 3, -1, -1, 3]), 2)
        }),
        material: new ShaderMaterial({
            vs: vertex,
            fs: fragment,
            state: { depthTest: false, depthWrite: false, cullMode: 'none' },
            attributes: { a_position: MaterialAttributeSemantic.POSITION },
            uniformBlocks: { AccretionBlock: block }
        })
    });
    const stage = await Stage.create({
        canvas,
        camera: new PerspectiveCamera({ z: 2 }),
        backend,
        width: 1,
        height: 1,
        pixelRatio: 1,
        antialias: false,
        alpha: false
    });
    stage.addChild(mesh);
    const view = new Float32Array(4);
    const orbit = new Float32Array(4);
    const colors = new Float32Array(spectra.ion);
    const disk = colors.subarray(0, 4);
    const halo = colors.subarray(4);
    let previousTime = 0;
    let settled: Spectrum | undefined;
    return {
        stage,
        draw(time, x, y, centered, spectrum = 'ion') {
            const { width, height } = stage;
            view[0] = centered ? 0.5 : 0.5 + Math.min(0.23, 380 / width);
            view[1] = 0.51;
            view[2] = width / height;
            view[3] = Math.max(3.67, (centered ? 3.35 : 6.7) / view[2]);
            const tilt = 0.293 + x * 0.15 + 0.034 * Math.sin(time * 0.36);
            orbit[0] = time;
            orbit[1] = Math.sin(tilt);
            orbit[2] = Math.cos(tilt);
            orbit[3] = 0.187 + y * 0.09 + 0.015 * Math.sin(time * 0.5);
            // A paused frame has no time step. Apply its palette in one draw.
            if (settled !== spectrum) {
                const remaining = time > previousTime ? Math.exp(-10 * (time - previousTime)) : 0;
                const target = spectra[spectrum];
                settled = spectrum;
                for (let i = 0; i < target.length; i++) {
                    const value = target[i] ?? 0;
                    const delta = ((colors[i] ?? value) - value) * remaining;
                    if (Math.abs(delta) > 0.001) {
                        colors[i] = value + delta;
                        settled = undefined;
                    } else colors[i] = value;
                }
                block.set('u_disk', disk);
                block.set('u_halo', halo);
            }
            previousTime = time;
            block.set('u_view', view);
            block.set('u_orbit', orbit);
            stage.tick(0);
        }
    };
}

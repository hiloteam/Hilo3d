import * as Hilo3d from '../../../src/Hilo3d';
import { createExampleContext } from '../../shared/init';

const context = await createExampleContext({
    camera: { z: 4.3 },
    controls: { minDistance: 2, maxDistance: 8 },
    stage: {
        clearColor: new Hilo3d.Color(0.003, 0.006, 0.017),
        antialias: true,
        renderPipeline: new Hilo3d.PostProcessRenderPipelineFactory({
            bloom: { threshold: 0.87, intensity: 0.35 },
            opaqueTexture: false,
            colorUber: { toneMapping: 'aces', exposure: -0.3, vignetteIntensity: 0.42 }
        })
    }
});
const { stage, camera, lifecycle, stats } = context;
stats.dispose();
const fit = (): void => {
    camera.fov = (360 / Math.PI) * Math.atan(Math.max(0.39, 0.43 / camera.aspect));
};
fit();
window.addEventListener('resize', fit);
context.onDispose(() => {
    window.removeEventListener('resize', fit);
});

// A one-dimensional color ramp keeps art direction separate from the
// external GLSL files that curve the strip and light the filament edges.
const palette = document.createElement('canvas');
palette.width = 256;
palette.height = 2;
const pen = palette.getContext('2d');
if (!pen) throw new Error('Missing gradient canvas');
const ramp = pen.createLinearGradient(0, 0, 256, 0);
ramp.addColorStop(0, '#22daff');
ramp.addColorStop(0.25, '#4269fa');
ramp.addColorStop(0.48, '#fb3385');
ramp.addColorStop(0.68, '#ff982d');
ramp.addColorStop(0.87, '#a340f4');
ramp.addColorStop(1, '#22daff');
pen.fillStyle = ramp;
pen.fillRect(0, 0, 256, 2);
const diffuseTexture = new Hilo3d.Texture({ image: palette });
const loader = new Hilo3d.ShaderMaterialLoader();
context.onDispose(() => {
    diffuseTexture.destroy();
});
Hilo3d.registerUniformBlockBinding('ShaderLoaderBlock');
const shaderLayout = Hilo3d.createStd140Layout({ u_mat: 'mat4', u_diff: 'float' });
const shaderBlock = Hilo3d.UniformBuffer.fromSchema(shaderLayout);
const modelViewProjection = new Hilo3d.Matrix4();
void loader
    .load({
        fs: './test.frag',
        vs: './test.vert',
        attributes: {
            a_pos: Hilo3d.MaterialAttributeSemantic.POSITION,
            a_uv: Hilo3d.MaterialAttributeSemantic.TEXCOORD_0
        },
        uniforms: {
            u_diffuse: {
                get: (_mesh, _material, _programInfo) =>
                    Hilo3d.semantic.handlerTexture(diffuseTexture)
            }
        },
        uniformBlocks: { ShaderLoaderBlock: shaderBlock },
        cullMode: 'none'
    })
    .then(function (material) {
        if (lifecycle.disposed) return;
        const geometry = new Hilo3d.PlaneGeometry({
            heightSegments: 12,
            widthSegments: 240
        });
        const plane = new Hilo3d.Mesh({
            material,
            geometry,
            frustumTest: false
        });
        let elapsed = 0;
        plane.onUpdate = dt => {
            elapsed += dt * 0.00052;
            plane.rotationZ = elapsed * 16;
        };
        plane.on('beforeRender', () => {
            camera.getModelProjectionMatrix(plane, modelViewProjection);
            shaderBlock.set('u_mat', modelViewProjection.elements);
            shaderBlock.set('u_diff', elapsed);
        });
        stage.addChild(plane);
    })
    .catch((error: unknown) => {
        if (lifecycle.disposed) return;
        console.error('Failed to load shader material', error);
    });

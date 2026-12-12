import * as Hilo3d from '../src/Hilo3d';
import { createExampleContext } from './shared/init';

const { camera, stage, stats, onDispose } = await createExampleContext({
    camera: { z: 3 },
    controls: { minDistance: 0.75, maxDistance: 7 },
    stage: { clearColor: new Hilo3d.Color(0.014, 0.038, 0.048) }
});
stats.dispose();
const fit = (): void => {
    camera.fov = (360 / Math.PI) * Math.atan(Math.max(0.265, 0.37 / camera.aspect));
};
fit();
window.addEventListener('resize', fit);
onDispose(() => {
    window.removeEventListener('resize', fit);
});
const geometry = new Hilo3d.PlaneGeometry({ width: 2, height: (2 * 941) / 1672 });
// The artwork uses top-left logical UVs, just like the Canvas postcard.
geometry.uvs = new Hilo3d.GeometryData(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), 2);
const diffuseTexture = new Hilo3d.LazyTexture({
    src: new URL('./image/2d/moonlit-conservatory.png', import.meta.url).href,
    minFilter: Hilo3d.constants.LINEAR_MIPMAP_LINEAR
});
onDispose(() => {
    diffuseTexture.destroy();
});
const portableCoordinateShader = Hilo3d.Shader.shaders['method/portableCoordinates.glsl'];
if (portableCoordinateShader === undefined) {
    throw new Error('Portable coordinate shader helpers are unavailable');
}
Hilo3d.registerUniformBlockBinding('TextureLodModelBlock');
Hilo3d.registerUniformBlockBinding('TextureLodMaterialBlock');
const modelLayout = Hilo3d.createStd140Layout({ u_modelViewProjectionMatrix: 'mat4' });
const materialLayout = Hilo3d.createStd140Layout({ u_level: 'float' });
const modelBlock = Hilo3d.UniformBuffer.fromSchema(modelLayout);
const materialBlock = Hilo3d.UniformBuffer.fromSchema(materialLayout, { u_level: 0 });
const modelViewProjection = new Hilo3d.Matrix4();
const mesh = new Hilo3d.Mesh({
    geometry,
    material: new Hilo3d.ShaderMaterial({
        sourceRevision: 'ConservatoryLOD',
        cullMode: 'none',
        defines: { USE_SHADER_TEXTURE_LOD: 1 },
        uniforms: {
            u_diffuse: {
                get: (_mesh, _material, _programInfo) =>
                    Hilo3d.semantic.handlerTexture(diffuseTexture)
            }
        },
        uniformBlocks: {
            TextureLodModelBlock: modelBlock,
            TextureLodMaterialBlock: materialBlock
        },
        attributes: {
            a_position: Hilo3d.MaterialAttributeSemantic.POSITION,
            a_texcoord0: Hilo3d.MaterialAttributeSemantic.TEXCOORD_0
        },
        fs: `#version 300 es
                precision highp float;
                ${portableCoordinateShader}
                in vec2 v_texcoord0;
                uniform sampler2D u_diffuse;
                layout(std140) uniform TextureLodMaterialBlock {
                    float u_level;
                };
                layout(location = 0) out vec4 fragmentColor;

                void main(void) {
                    fragmentColor = textureLod(u_diffuse, hiloTextureUV(v_texcoord0), u_level);
                }
            `,
        vs: `#version 300 es
                precision highp float;
                in vec3 a_position;
                in vec2 a_texcoord0;
                layout(std140) uniform TextureLodModelBlock {
                    mat4 u_modelViewProjectionMatrix;
                };
                out vec2 v_texcoord0;

                void main(void) {
                    vec4 pos = vec4(a_position, 1.0);
                    gl_Position = u_modelViewProjectionMatrix * pos;
                    v_texcoord0 = a_texcoord0;
                }
            `
    })
});
const level = document.querySelector<HTMLInputElement>('#level');
const readout = document.querySelector<HTMLOutputElement>('#levelValue');
if (!level || !readout) throw new Error('Missing mip selector');
const update = (): void => {
    const value = level.valueAsNumber;
    materialBlock.set('u_level', value);
    readout.value = value.toFixed(1);
};
level.addEventListener('input', update);
onDispose(() => {
    level.removeEventListener('input', update);
});
update();
mesh.on('beforeRender', () => {
    camera.getModelProjectionMatrix(mesh, modelViewProjection);
    modelBlock.set('u_modelViewProjectionMatrix', modelViewProjection.elements);
});

stage.addChild(mesh);

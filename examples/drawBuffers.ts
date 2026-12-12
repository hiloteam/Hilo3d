import * as Hilo3d from '../src/Hilo3d';
import { createExampleContext } from './shared/init';
import { createTexturePreview } from './shared/ScreenMesh';

const context = await createExampleContext({
    camera: { z: 7, y: 0.85 },
    controls: { minDistance: 4, maxDistance: 16 },
    stage: { renderPipeline: new Hilo3d.ForwardRenderPipelineFactory() }
});
const { camera, stage, renderer } = context;
function fit(): void {
    camera.fov = (360 / Math.PI) * Math.atan(0.39 / Math.min(1, camera.aspect));
}
fit();
window.addEventListener('resize', fit);
context.onDispose(() => {
    window.removeEventListener('resize', fit);
});

// High-contrast latitudes make the diffuse sampler's orientation easy to inspect.
const swatch = document.createElement('canvas');
swatch.width = swatch.height = 256;
const brush = swatch.getContext('2d');
if (!brush) throw new Error('The sample swatch requires a 2D canvas.');
const paint = brush.createLinearGradient(0, 0, 0, 256);
paint.addColorStop(0, '#b6fff4');
paint.addColorStop(0.5, '#1493d4');
paint.addColorStop(1, '#341378');
brush.fillStyle = paint;
brush.fillRect(0, 0, 256, 256);
brush.fillStyle = '#ff6c20';
brush.fillRect(0, 78, 256, 24);
brush.fillStyle = '#fffabe';
for (const y of [67, 72, 107, 111, 166]) brush.fillRect(0, y, 256, 2);
const diffuseTexture = new Hilo3d.Texture({ image: swatch });

const portableCoordinateShader = Hilo3d.Shader.shaders['method/portableCoordinates.glsl'];
if (portableCoordinateShader === undefined) {
    throw new Error('Portable coordinate shader helpers are unavailable');
}
const vertexShader = `#version 300 es
        precision highp float;
        in vec3 a_position;
        in vec3 a_normal;
        in vec2 a_texcoord0;
        layout(std140) uniform DrawBuffersModelBlock {
            mat4 u_modelViewProjectionMatrix;
            mat4 u_modelMatrix;
            mat3 u_normalMatrix;
        };
        out vec2 v_texcoord0;
        out vec3 v_normal;
        out vec3 v_fragPos;
        void main(void) {
            vec4 worldPosition = u_modelMatrix * vec4(a_position, 1.0);
            v_fragPos = worldPosition.xyz;
            v_normal = normalize(u_normalMatrix * a_normal);
            v_texcoord0 = a_texcoord0;
            gl_Position = u_modelViewProjectionMatrix * vec4(a_position, 1.0);
        }
    `;
const fragmentShader = `#version 300 es
        precision highp float;
        ${portableCoordinateShader}
        uniform sampler2D u_diffuse;
        in vec2 v_texcoord0;
        in vec3 v_normal;
        in vec3 v_fragPos;
        layout(location = 0) out vec4 diffuseOutput;
        layout(location = 1) out vec4 normalOutput;
        layout(location = 2) out vec4 positionOutput;
        layout(location = 3) out vec4 facingOutput;

        void main(void) {
            vec3 diffuse = texture(u_diffuse, hiloTextureUV(v_texcoord0)).rgb;
            diffuseOutput = vec4(diffuse, 1.0);
            // Remap signed vectors into the normalized output range before storage.
            vec3 normal = normalize(v_normal);
            normalOutput = vec4(normal * 0.5 + 0.5, 1.0);
            positionOutput = vec4(v_fragPos * 0.2 + 0.5, 1.0);
            float facing = clamp(normal.z, 0.0, 1.0);
            facingOutput = vec4(mix(vec3(1.0,0.12,0.04),vec3(0.025,0.025,0.10),facing*facing),1.0);
        }
    `;

const modelLayout = Hilo3d.createStd140Layout({
    u_modelViewProjectionMatrix: 'mat4',
    u_modelMatrix: 'mat4',
    u_normalMatrix: 'mat3'
});
Hilo3d.registerUniformBlockBinding('DrawBuffersModelBlock');

function createDrawBufferMaterial(modelBlock: Hilo3d.UniformBuffer): Hilo3d.ShaderMaterial {
    return new Hilo3d.ShaderMaterial({
        sourceRevision: 'HiloDrawBuffers.orbit.v2',
        vs: vertexShader,
        fs: fragmentShader,
        uniformBlocks: { DrawBuffersModelBlock: modelBlock },
        attributes: {
            a_position: Hilo3d.MaterialAttributeSemantic.POSITION,
            a_normal: Hilo3d.MaterialAttributeSemantic.NORMAL,
            a_texcoord0: Hilo3d.MaterialAttributeSemantic.TEXCOORD_0
        },
        uniforms: {
            u_diffuse: {
                get: (_mesh, _material, _programInfo) =>
                    Hilo3d.semantic.handlerTexture(diffuseTexture)
            }
        }
    });
}

const sceneNode = new Hilo3d.Node();
const sphere = new Hilo3d.SphereGeometry({ widthSegments: 48, heightSegments: 32 });
const box = new Hilo3d.BoxGeometry().setAllRectUV([
    [0, 1],
    [1, 1],
    [1, 0],
    [0, 0]
]);
sceneNode.rotationZ = 22;
sceneNode.onUpdate = dt => {
    sceneNode.rotationY += dt * 0.014;
    sceneNode.rotationX = 7 * Math.sin((sceneNode.rotationY * Math.PI) / 180);
};
function place(geometry: Hilo3d.Geometry, x: number, y: number, z: number): Hilo3d.Mesh {
    const modelBlock = Hilo3d.UniformBuffer.fromSchema(modelLayout);
    const modelViewProjection = new Hilo3d.Matrix4();
    const modelView = new Hilo3d.Matrix4();
    const normalMatrix = new Hilo3d.Matrix3();
    const mesh = new Hilo3d.Mesh({
        material: createDrawBufferMaterial(modelBlock),
        geometry,
        x,
        y,
        z
    }).addTo(sceneNode);
    mesh.on('beforeRender', () => {
        camera.getModelProjectionMatrix(mesh, modelViewProjection);
        camera.getModelViewMatrix(mesh, modelView);
        normalMatrix.normalFromMat4(modelView);
        modelBlock.set('u_modelViewProjectionMatrix', modelViewProjection.elements);
        modelBlock.set('u_modelMatrix', mesh.worldMatrix.elements);
        modelBlock.set('u_normalMatrix', normalMatrix.elements);
    });
    return mesh;
}
place(sphere, 0, 0, 0).setScale(1.23);
const segments = 36;
for (let i = 0; i < segments; i++) {
    const angle = (i / segments) * Math.PI * 2;
    const x = Math.cos(angle),
        z = Math.sin(angle);
    const tile = place(box, x * 1.82, 0, z * 1.82);
    tile.rotationY = (-angle * 180) / Math.PI;
    tile.setScale(0.56, 0.15, 0.25);
}
place(sphere, 1.68, 1.1, 0.4).setScale(0.35);
place(sphere, -1.29, -1.23, -0.3).setScale(0.48);

const renderTarget = renderer.createRenderTarget({
    width: renderer.width,
    height: renderer.height,
    colorAttachments: Array.from({ length: 4 }, () => ({
        format: 'rgba8unorm' as const,
        clearValue: { r: 0.003, g: 0.005, b: 0.019, a: 1 }
    })),
    label: 'DrawBuffers.gbuffer'
});
context.onDispose(() => {
    renderTarget.destroy();
    sceneNode.destroy(renderer, true);
    diffuseTexture.destroy();
});

// ScreenRect's origin is at the bottom left. Show the four attachments in reading order.
const previewRects = [
    { x: 0, y: 0.5, width: 0.5, height: 0.5 },
    { x: 0.5, y: 0.5, width: 0.5, height: 0.5 },
    { x: 0, y: 0, width: 0.5, height: 0.5 },
    { x: 0.5, y: 0, width: 0.5, height: 0.5 }
] as const;
previewRects.forEach((rect, index) => {
    stage.addChild(
        createTexturePreview(
            () => renderTarget.getColorTexture(index),
            rect,
            `DrawBuffers.preview.${String(index)}`
        )
    );
});

stage.onUpdate = deltaTime => {
    if (renderTarget.width !== renderer.width || renderTarget.height !== renderer.height) {
        renderTarget.resize(renderer.width, renderer.height);
    }
    sceneNode.traverseUpdate(deltaTime);
    // Enable per-mesh beforeRender hooks so every draw receives its model block.
    renderer.renderToTarget(renderTarget, sceneNode, camera, true);
};

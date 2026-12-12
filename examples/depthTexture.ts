import * as Hilo3d from '../src/Hilo3d';
import { createExampleContext } from './shared/init';
import { createScreenMesh } from './shared/ScreenMesh';

const near = 1,
    far = 21;
const context = await createExampleContext({
    camera: { z: 10, near, far },
    controls: { minDistance: 8, maxDistance: 12 },
    stage: { useInstanced: true, renderPipeline: new Hilo3d.ForwardRenderPipelineFactory() }
});
const { camera, stage, renderer } = context;
function fit(): void {
    camera.fov = (360 / Math.PI) * Math.atan(Math.max(0.565, 0.63 / camera.aspect));
}
fit();
window.addEventListener('resize', fit);
context.onDispose(() => {
    window.removeEventListener('resize', fit);
});

// A spiral staircase recedes from the near side to the far side of the view.
// A row of beads makes the same depth gradient visible on curved surfaces.
const step = new Hilo3d.BoxGeometry({ width: 1.68, height: 0.22, depth: 0.425 });
const bead = new Hilo3d.SphereGeometry({ radius: 0.138, heightSegments: 12, widthSegments: 18 });
const material = new Hilo3d.BasicMaterial({ lightType: 'NONE' });
const depthNode = new Hilo3d.Node({ rotationY: 17, rotationX: 9, rotationZ: 113 });
const count = 72;
for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const angle = t * Math.PI * 4.5;
    const z = 3.65 - t * 8.7;
    const x = Math.cos(angle),
        y = Math.sin(angle);
    new Hilo3d.Mesh({
        useInstanced: true,
        material,
        geometry: step,
        x: x * 1.7,
        y: y * 1.7,
        z,
        rotationZ: (angle * 180) / Math.PI,
        rotationY: 21
    }).addTo(depthNode);
    new Hilo3d.Mesh({
        useInstanced: true,
        material,
        geometry: bead,
        x: x * 2.72,
        y: y * 2.72,
        z: z - 0.25
    }).addTo(depthNode);
}
depthNode.onUpdate = dt => {
    depthNode.rotationZ += dt * 0.008;
};

const depthTarget = renderer.createRenderTarget({
    width: renderer.width,
    height: renderer.height,
    colorAttachments: [
        {
            format: 'rgba8unorm',
            storeOp: 'discard'
        }
    ],
    depthStencilAttachment: {
        format: 'depth24plus',
        sampled: true,
        compare: 'less-equal'
    },
    label: 'DepthTexture.scene'
});
const sampledDepthTexture = depthTarget.getDepthTexture();
context.onDispose(() => {
    depthTarget.destroy();
    depthNode.destroy(renderer);
});
if (!sampledDepthTexture) throw new Error('Depth target has no sampleable attachment.');
sampledDepthTexture.minFilter = Hilo3d.constants.NEAREST;
sampledDepthTexture.magFilter = Hilo3d.constants.NEAREST;

stage.addChild(
    createScreenMesh({
        label: 'DepthTexture.preview',
        samplers: {
            u_depth: () => sampledDepthTexture
        },
        fragmentShader: `#version 300 es
            precision highp float;
            in vec2 v_texcoord0;
            uniform highp sampler2D u_depth;
            layout(location = 0) out vec4 fragmentColor;
            void main(void) {
                // screen.vert has normalized the attachment coordinates. Reconstruct
                // view-space distance before mapping it to the near/far legend.
                float depth = texture(u_depth, v_texcoord0).r;
                const float n = ${near.toFixed(1)};
                const float f = ${far.toFixed(1)};
                float distanceZ = n*f / (f - depth*(f-n));
                float t = clamp((distanceZ-5.8)/8.4,0.0,1.0);
                vec3 ramp = mix(vec3(1.0,0.77,0.23),vec3(0.98,0.04,0.29),smoothstep(0.0,0.35,t));
                ramp = mix(ramp,vec3(0.28,0.042,0.92),smoothstep(0.32,0.68,t));
                ramp = mix(ramp,vec3(0.015,0.46,0.92),smoothstep(0.65,1.0,t));
                // Let the slope of the sampled depth separate risers from treads.
                float slope = fwidth(distanceZ) / max(fwidth(v_texcoord0.y),0.0001);
                float shade = 1.0 - 0.72*smoothstep(2.0,28.0,slope);
                fragmentColor = vec4(depth < 1.0 ? ramp * shade : vec3(0.002,0.004,0.018),1.0);
            }
        `
    })
);

stage.onUpdate = function (deltaTime) {
    if (depthTarget.width !== renderer.width || depthTarget.height !== renderer.height) {
        depthTarget.resize(renderer.width, renderer.height);
    }
    depthNode.traverseUpdate(deltaTime);
    renderer.renderToTarget(depthTarget, depthNode, camera, false);
};

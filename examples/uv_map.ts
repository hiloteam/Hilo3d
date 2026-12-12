import * as H from '../src/Hilo3d';
import { createExampleContext } from './shared/init';

const { stage, camera, lifecycle, stats, ambientLight, ticker } = await createExampleContext({
    camera: { z: 3, fov: 40 },
    controls: { minDistance: 1.8, maxDistance: 8, enablePan: false },
    stage: { antialias: true, clearColor: new H.Color(0.037, 0.07, 0.113) },
    autoStart: false
});
stats.dispose();
ambientLight.amount = 1.3;
H.registerUniformBlockBinding('AtlasPlacement');
const placement = H.UniformBuffer.fromSchema(H.createStd140Layout({ u_rect: 'vec4' }));
// Both meshes take the same path from glTF UVs (origin at the top left)
// to a square in clip space. Only the sampler needs a native UV conversion.
const vertex = `#version 300 es
    precision highp float;
    in vec2 a_texcoord0;
    out vec2 v_uv;
    layout(std140) uniform AtlasPlacement { vec4 u_rect; };
    void main() {
        v_uv = a_texcoord0;
        vec2 local = (v_uv*2.0-1.0)*vec2(1.0,-1.0);
        gl_Position = vec4(u_rect.xy + u_rect.zw * local,0.0,1.0);
    }`;
const common = {
    vs: vertex,
    uniformBlocks: { AtlasPlacement: placement },
    attributes: { a_texcoord0: H.MaterialAttributeSemantic.TEXCOORD_0 },
    cullMode: 'none' as const
};

async function inspect(): Promise<void> {
    const coordinates = H.Shader.shaders['method/portableCoordinates.glsl'];
    if (!coordinates) throw new Error('Missing portable texture coordinates');

    const disposed = (): boolean => lifecycle.disposed;
    const model = await new H.GLTFLoader().load({ src: './models/Tmall/Tmall.gltf' });
    lifecycle.onDispose(() => {
        model.anim?.destroy();
        model.node.destroy(stage.renderer);
        for (const texture of model.textures) texture.destroy();
    });
    if (disposed()) return;
    await model.ready;
    if (disposed()) return;
    new H.PointLight({
        x: 0.7,
        y: 1.4,
        z: 1.1,
        range: 5,
        amount: 12,
        color: new H.Color(0.8, 0.95, 1)
    }).addTo(stage);
    const source = model.meshes[0];
    const material = source?.material;
    const atlas =
        material instanceof H.PBRMaterial
            ? material.baseColorMap
            : material instanceof H.BasicMaterial && material.diffuse instanceof H.Texture
              ? material.diffuse
              : null;
    if (!source?.geometry?.uvs || !atlas) throw new Error('Expected UVs and a base color map.');

    const srgb = document.querySelector<HTMLInputElement>('#srgb');
    if (!srgb) throw new Error('Missing atlas color space control');
    const quad = new H.PlaneGeometry();
    quad.uvs = new H.GeometryData(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), 2);
    H.registerUniformBlockBinding('AtlasColor');
    const decode = H.UniformBuffer.fromSchema(H.createStd140Layout({ u_decode: 'vec4' }));
    new H.Mesh({
        geometry: quad,
        frustumTest: false,
        renderOrder: 1000,
        material: new H.ShaderMaterial({
            ...common,
            uniformBlocks: { ...common.uniformBlocks, AtlasColor: decode },
            state: { depthTest: false, depthWrite: false },
            uniforms: { u_diffuse: { get: () => H.semantic.handlerTexture(atlas) } },
            fs: `#version 300 es
                precision highp float;
                ${coordinates}
                layout(std140) uniform AtlasColor { vec4 u_decode; };
                uniform sampler2D u_diffuse;
                in vec2 v_uv;
                layout(location=0) out vec4 fragmentColor;
                void main(){
                    vec3 color = texture(u_diffuse, hiloTextureUV(v_uv)).rgb;
                    vec3 linear=mix(pow((color+0.055)/1.055,vec3(2.4)),color/12.92,lessThanEqual(color,vec3(0.04045)));
                    fragmentColor=vec4(mix(color,linear,u_decode.x)+vec3(0.005,0.009,0.017),1.0);
                }`
        })
    }).addTo(stage);

    const edges = new H.Mesh({
        geometry: source.geometry,
        frustumTest: false,
        renderOrder: 1001,
        material: new H.ShaderMaterial({
            ...common,
            state: { depthTest: false, depthWrite: false, wireframe: true },
            compositing: { mode: 'alpha-blend', premultiplied: false },
            fs: `#version 300 es
                precision highp float;
                in vec2 v_uv;
                layout(location=0) out vec4 fragmentColor;
                void main(){
                    fragmentColor=vec4(0.11,0.92,0.87,0.42);
                }`
        })
    }).addTo(stage);
    const toggle = document.querySelector<HTMLInputElement>('#uvEdges');
    if (!toggle) throw new Error('Missing UV toggle');
    const update = (): void => {
        edges.visible = toggle.checked;
        decode.set('u_decode', new Float32Array([Number(srgb.checked), 0, 0, 0]));
    };
    update();
    toggle.addEventListener('change', update);
    srgb.addEventListener('change', update);
    lifecycle.onDispose(() => {
        toggle.removeEventListener('change', update);
        srgb.removeEventListener('change', update);
    });

    // Preserve the animated skeleton. Offset its parent along the camera's
    // right/up axes so dragging to orbit leaves the atlas stationary.
    const holder = new H.Node().addTo(stage);
    model.node.addTo(holder);
    const offset = new H.Vector3();
    const rect = new Float32Array(4);
    const layout = (): void => {
        const aspect = innerWidth / innerHeight;
        const portrait = aspect <= 1;
        const side = portrait
            ? Math.min(innerWidth * 0.77, innerHeight * 0.34)
            : Math.min(innerWidth * 0.39, innerHeight * 0.64);
        rect.set([
            portrait ? 0 : -0.49,
            portrait ? -0.44 : 0,
            side / innerWidth,
            side / innerHeight
        ]);
        placement.set('u_rect', rect);
        model.node.setScale(
            (portrait ? 0.00095 : 0.0016) * Math.min(1, aspect * (portrait ? 1.6 : 0.69))
        );
    };
    holder.onUpdate = () => {
        const half = camera.position.length() * Math.tan((camera.fov * Math.PI) / 360);
        offset
            .set(-(rect[0] ?? 0) * camera.aspect * half, -(rect[1] ?? 0) * half, 0)
            .transformQuat(camera.quaternion);
        holder.setPosition(offset.x, offset.y, offset.z);
    };
    layout();
    window.addEventListener('resize', layout);
    lifecycle.onDispose(() => {
        window.removeEventListener('resize', layout);
    });
    ticker.start();
}
await inspect().catch((error: unknown) => {
    if (lifecycle.disposed) return;
    lifecycle.dispose();
    throw error;
});

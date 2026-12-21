import * as H from '../../src/Hilo3d';
import { chunk, windmereVertex, outdoorSurface } from './windmere-surface';
import { linear } from './windmere-forms';

const vs = `${windmereVertex}
layout(std140) uniform MeadowBlock {
    vec4 u_meadowTime;
};
in vec4 a_color;
in vec2 a_texcoord0;
#if !defined(HILO_MOTION_VECTOR_PASS) && !defined(HILO_DEPTH_ONLY_PASS)
out vec3 v_grass;
out vec3 v_eye;
#endif

// The same travelling front bends and lights nearby blades. A second, oblique
// front and a small high frequency flutter keep the tips from moving in lockstep.
vec2 gust(vec2 p,float t){
    float ridge=1.17*p.x+0.41*p.y-1.92*t+1.44*sin(0.613*p.y+0.26*t);
    float middle=sin(ridge*1.69+0.81*p.y-1.13*t);
    float edge=smoothstep(0.08,1.0,sin(ridge)*0.82+middle*0.18);
    return vec2(0.116+0.68*edge+0.183*middle+0.069*sin(7.2*p.x-3.1*t+p.y),edge);
}
vec4 blade(mat4 model,mat4 inverseView,vec2 wind) {
    vec4 p=model*vec4(a_position,1.0);
    vec2 side=inverseView[0].xz;
    // a_texcoord0.x is the signed width, a_color.a is the flexural weight.
    float flex=a_color.a*(0.87+0.155*sin(dot(p.xz,vec2(42.3,27.5))));
    p.xz+=side*a_texcoord0.x;
    p.xz+=vec2(0.151,0.067)*wind.x*flex;
    p.y-=0.061*wind.x*wind.x*flex;
    return p;
}
void main() {
    vec4 point=u_modelMatrix*vec4(a_position,1.0);
    vec2 p=point.xz+u_renderOrigin.xz;
    vec2 wind=gust(p,u_meadowTime.x);
    vec4 world=blade(u_modelMatrix,u_viewInverseMatrix,wind);
    gl_Position=u_viewProjectionMatrix*world;
    #ifdef HILO_MOTION_VECTOR_PASS
        vec2 last=gust((u_previousModelMatrix*vec4(a_position,1.0)).xz+u_previousRenderOrigin.xz,u_meadowTime.y);
        writeMotion(world,blade(u_previousModelMatrix,u_previousViewInverseMatrix,last));
    #elif !defined(HILO_DEPTH_ONLY_PASS)
        v_eye=(u_viewMatrix*world).xyz;
        float field=0.5+0.29*sin(p.x*0.76+p.y*0.41)+0.19*cos(p.y*1.63-p.x*0.65);
        float sunlight=mix(0.79,1.10,smoothstep(0.07,0.87,field));
        vec3 color=a_color.rgb*mix(vec3(0.43,0.849,1.32),vec3(1.21,1.016,0.67),field);
        color*=sunlight;
        float crest=smoothstep(0.37,0.996,wind.y);
        color+=vec3(0.359,0.288,0.148)*a_texcoord0.y*crest;
        color*=0.9+0.1*wind.x;
        v_grass=mix(color*vec3(0.86,0.956,1.0),color,u_meadowTime.z);
    #endif
}`;
const fs = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DShadow;
${chunk('chunk/uniformBlocks.glsl')}
in vec3 v_grass;
in vec3 v_eye;
layout(location = 0) out vec4 color;
#if defined(HILO_SHADOW_ATLAS) && defined(HILO_DIRECTIONAL_LIGHTS_SMC)
uniform highp sampler2DShadow u_shadowAtlas;
${chunk('method/getShadow.glsl')}
#endif
void main(){
    // Shade the entire patch as a soft, upward-facing canopy.
    vec3 incident=vec3(0.0);
    #ifdef HILO_AMBIENT_LIGHTS
        incident+=u_ambientLightsColor;
    #endif
    #ifdef HILO_DIRECTIONAL_LIGHTS
        float shadow=1.0;
        #if defined(HILO_SHADOW_ATLAS) && defined(HILO_DIRECTIONAL_LIGHTS_SMC)
            shadow=getDirectionalShadowAtlas(0,u_directionalLightsShadowBias[0].x,v_eye);
        #endif
        incident+=0.52*u_directionalLightsColor[0]*shadow;
    #endif
    color=vec4(v_grass*incident,1.0);
}`;

function meadowBladeCluster(): H.Geometry {
    const xyz: number[] = [],
        normals: number[] = [],
        colors: number[] = [],
        uv: number[] = [],
        indices: number[] = [];
    for (let i = 0; i < 9; i++) {
        const angle = i * 2.4,
            r = 0.194 * Math.sqrt(i / 9);
        const x = Math.cos(angle) * r,
            z = Math.sin(angle) * r;
        const height = 0.223 + 0.046 * Math.sin(i * 2.83) + 0.045 * Math.cos(i * 4.14);
        const width = 0.014 + 0.0047 * Math.cos(angle),
            lean = 0.052 * Math.sin(angle) + 0.032;
        const push = (t: number, side: number, tone: number): void => {
            xyz.push(x + lean * t * t, height * t, z + t * 0.033 * Math.cos(angle));
            normals.push(0, 1, 0);
            uv.push(side * width, t);
            colors.push(...linear(tone), t * t);
        };
        const k = xyz.length / 3;
        push(0, -1, 0x629344);
        push(0, 1, 0x629344);
        push(0.56, -0.71, 0x87b643);
        push(0.56, 0.71, 0x87b643);
        push(1, 0, i % 4 === 0 ? 0xcedd68 : 0xb2d558);
        indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4);
    }
    return new H.Geometry({
        vertices: new H.GeometryData(new Float32Array(xyz), 3),
        normals: new H.GeometryData(new Float32Array(normals), 3),
        colors: new H.GeometryData(new Float32Array(colors), 4),
        uvs: new H.GeometryData(new Float32Array(uv), 2),
        indices: new H.GeometryData(new Uint16Array(indices), 1)
    });
}

export function plantMeadow(terrain: H.HeightfieldTerrain): {
    count: number;
    tick(time: number, previous: number): void;
    style(toon: boolean, visible: boolean): void;
} {
    H.registerUniformBlockBinding('MeadowBlock');
    const params = H.UniformBuffer.fromSchema(H.createStd140Layout({ u_meadowTime: 'vec4' }));
    const material = new H.MaterialInstance(outdoorSurface('meadow', vs, fs, true), {
        uniformBlocks: { MeadowBlock: params },
        temporalReactiveFactor: 0.23
    });
    const field = new H.Node().addTo(terrain.root);
    const geometry = meadowBladeCluster();
    const count = terrain.scatter({
        seed: 310,
        count: 87500,
        geometry,
        material,
        scale: [0.79, 1.21],
        thinDistance: 22,
        maxDistance: 32,
        density(x, z, h, slope) {
            if (h < 0.32 || z > 14 || z < -10 || Math.abs(x) > 15 || slope > 1.17) return 0;
            const path = Math.abs(x - 3.84 + Math.sin((z + 2.46) * 0.99) * 0.76);
            if (
                (z > -2.46 && z < 0.6 && path < 0.59) ||
                (z > -4.08 && z <= -2.46 && Math.abs(x - 3.8) < 0.74)
            )
                return 0;
            return Math.min(1, (h - 0.32) * 7);
        }
    });
    // A short, dense understorey covers the close ridge. Its independent seed
    // avoids repeating the larger clusters, and it drops out before the far bank.
    const close = terrain.scatter({
        seed: 174895,
        count: 86200,
        geometry,
        material,
        scale: [0.53, 0.87],
        thinDistance: 8,
        maxDistance: 13,
        density: (x, z, h, slope) =>
            x < -4 && x > -12 && z > 6.5 && z < 14.6 && slope < 1.1 && h > 0.42 ? 1 : 0
    });
    for (const tile of [...terrain.root.children])
        if (tile instanceof H.Mesh && tile.material === material) {
            tile.layer = 2;
            // Scatter places a cluster at a single elevation. Root each blade at its
            // own height before the first upload, especially along steep banks.
            const stream = tile.geometry?.vertices;
            if (stream) {
                const data = stream.data;
                for (let start = 0; start < data.length; start += 15) {
                    const x = data[start] ?? 0,
                        z = data[start + 2] ?? 0;
                    const dy = terrain.heightAt(x, z) - (data[start + 1] ?? 0) - 0.012;
                    for (let k = 0; k < 5; k++) {
                        const offset = start + k * 3 + 1;
                        data[offset] = (data[offset] ?? 0) + dy;
                    }
                }
            }
            const bounds = tile.geometry?.getLocalSphereBounds(true);
            if (bounds) bounds.radius += 0.26;
            tile.addTo(field);
        }
    const values = new Float32Array([0, 0, 1, 0]);
    return {
        count: count + close,
        style(toon, visible) {
            values[2] = toon ? 1 : 0;
            field.visible = visible;
        },
        tick(time, previous) {
            values[0] = time;
            values[1] = previous;
            params.set('u_meadowTime', values);
        }
    };
}

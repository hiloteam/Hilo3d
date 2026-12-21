import * as H from '../../src/Hilo3d';
import { chunk, outdoorSurface, windmereVertex } from './windmere-surface';

const side = 144,
    rows = 48,
    slice = side * rows;
// The cloud volume stores signed distance, light transmission and two periodic
// detail channels. The CPU builds the field once. Only the wind clock changes.
function cloudField(): H.Texture<Uint8Array> {
    const distance = new Float32Array(slice * side).fill(-0.2);
    let seed = 23838;
    const random = (): number => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
    };
    const wrap = (x: number): number => ((x % side) + side) % side;
    const at = (x: number, y: number, z: number): number =>
        wrap(x) + Math.min(rows - 1, Math.max(0, y)) * side + wrap(z) * slice;
    const puff = (x: number, y: number, z: number, r: number, squash: number): void => {
        const cx = (x / 6 + 0.5) * side,
            cy = (y * rows) / 1.44,
            cz = (z / 6 + 0.5) * side;
        const dx = Math.ceil(((r + 0.145) * side) / 6),
            dy = Math.ceil(((r + 0.145) * squash * rows) / 1.44);
        for (let k = Math.floor(cz) - dx; k <= cz + dx; k++)
            for (let j = Math.max(0, Math.floor(cy) - dy); j <= Math.min(rows - 1, cy + dy); j++) {
                const height = ((j + 0.5 - cy) * 1.44) / rows / squash;
                const yz = height ** 2 + (((k + 0.5 - cz) * 6) / side) ** 2;
                if (yz > (r + 0.145) ** 2) continue;
                for (let i = Math.floor(cx) - dx; i <= cx + dx; i++) {
                    const d = r - Math.sqrt(yz + (((i + 0.5 - cx) * 6) / side) ** 2);
                    const idx = at(i, j, k);
                    distance[idx] = Math.max(distance[idx] ?? -0.2, d * Math.min(1, squash));
                }
            }
    };
    const bank = (x: number, z: number, size: number, height: number, base: number): void => {
        puff(x, base + 0.07, z, size * 0.86, 0.16);
        for (let i = 0; i < 14; i++) {
            const offset = random() * 2 - 1;
            const px = x + offset * size,
                pz = z + size * 0.31 * (random() - 0.5);
            const r = (0.09 + 0.226 * random()) * size;
            const scale = (1 - 0.68 * Math.abs(offset)) * height;
            const py = base + 0.034 + scale * (0.35 + random() * 0.49);
            puff(px, py, pz, r, 0.84);
            puff(px, (base + py) * 0.5, pz, r * 0.93, 0.75);
            for (let j = 0; j < 6; j++) {
                const a = random() * Math.PI * 2;
                puff(
                    px + Math.cos(a) * r * 0.88,
                    py + Math.sin(a) * r * 0.71,
                    pz - r * (0.29 - random()),
                    r * (0.29 + 0.39 * random()),
                    0.85
                );
            }
        }
    };
    // A low cloud street on the horizon, with a clear gap over the village.
    bank(-1.39, -2.46, 0.734, 0.469, 0.337);
    bank(1.27, -2.34, 0.63, 0.306, 0.384);
    bank(-0.423, -2.52, 0.351, 0.151, 0.33);
    bank(0.48, -2.675, 0.243, 0.134, 0.355);
    bank(0.13, -1.34, 0.233, 0.076, 0.69);
    bank(-1.28, -0.33, 0.532, 0.13, 0.542);
    bank(2.21, 0.328, 1.22, 0.37, 0.364);
    bank(-1.34, 1.99, 0.91, 0.315, 0.29);
    bank(0.763, 1.87, 0.641, 0.341, 0.382);
    const noise = new Float32Array(32 ** 3);
    for (let i = 0; i < noise.length; i++) noise[i] = random();
    function field(x: number, y: number, z: number): number {
        const u = Math.floor(x),
            v = Math.floor(y),
            w = Math.floor(z);
        const f = (t: number): number => t * t * (3 - 2 * t);
        const a = f(x - u),
            b = f(y - v),
            c = f(z - w);
        const pair = (j: number, k: number): number => {
            const first = (j & 31) * 32 + (k & 31) * 1024;
            return (
                (noise[first + (u & 31)] ?? 0) * (1 - a) + (noise[first + ((u + 1) & 31)] ?? 0) * a
            );
        };
        return (
            (1 - c) * ((1 - b) * pair(v, w) + b * pair(v + 1, w)) +
            c * ((1 - b) * pair(v, w + 1) + b * pair(v + 1, w + 1))
        );
    }
    const data = new Uint8Array(slice * side * 4);
    for (let z = 0; z < side; z++)
        for (let y = 0; y < rows; y++)
            for (let x = 0; x < side; x++) {
                const i = x + y * side + z * slice;
                data[i * 4 + 2] = Math.floor(random() * 256);
                data[i * 4 + 3] = Math.floor(random() * 256);
                const d = distance[i] ?? -0.2;
                if (d <= -0.136) continue;
                const low = field((x * 2) / 9, y / 6, (z * 2) / 9) - 0.5;
                const high = field((x * 4) / 9, y / 3, (z * 4) / 9) - 0.5;
                const v = d + low * 0.153 + high * 0.092;
                distance[i] = Math.min(v, ((y + 0.5) * 0.03 - 0.291) * 0.76 + low * 0.019);
            }
    for (let z = 0; z < side; z++)
        for (let y = 0; y < rows; y++)
            for (let x = 0; x < side; x++) {
                const i = x + y * side + z * slice;
                const d = distance[i] ?? -0.2;
                if (d <= -0.126) continue;
                let shadow = 0;
                for (let step = 1; step < 12; step++) {
                    const ray =
                        distance[
                            at(x - step, y + Math.round(0.59 * step), z - Math.round(step * 0.4))
                        ] ?? -0.2;
                    shadow += Math.max(0, Math.min(1, ray * 19 + 0.39));
                }
                data[i * 4] = Math.round(255 * Math.min(1, Math.max(0, d * 3.75 + 0.5)));
                data[i * 4 + 1] = Math.round(255 * Math.exp(-0.52 * shadow));
            }
    const { RGBA, RGBA8, UNSIGNED_BYTE, LINEAR, REPEAT, CLAMP_TO_EDGE, TEXTURE_3D } = H.constants;
    return new H.Texture({
        image: data,
        width: side,
        height: rows,
        depth: side,
        target: TEXTURE_3D,
        type: UNSIGNED_BYTE,
        format: RGBA,
        internalFormat: RGBA8,
        wrapS: REPEAT,
        wrapT: CLAMP_TO_EDGE,
        wrapR: REPEAT,
        minFilter: LINEAR,
        magFilter: LINEAR
    });
}
const vs = `${windmereVertex}
#if !defined(HILO_MOTION_VECTOR_PASS) && !defined(HILO_DEPTH_ONLY_PASS)
out vec3 v_skyRay;
#endif
void main(){
    vec4 world=u_modelMatrix*vec4(a_position,1.0);
    gl_Position=u_viewProjectionMatrix*world;
    #ifdef HILO_MOTION_VECTOR_PASS
        writeMotion(world,u_previousModelMatrix*vec4(a_position,1.0));
    #elif !defined(HILO_DEPTH_ONLY_PASS)
        v_skyRay = world.xyz-u_cameraPosition;
    #endif
}`;
const fs = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler3D;
${chunk('method/portableCoordinates.glsl')}
in vec3 v_skyRay;
uniform sampler2D u_ridges;
uniform sampler3D u_cloud;
layout(std140) uniform WindmereSkyBlock {
    vec4 u_skyFlow;
};
layout(location = 0) out vec4 color;

// Each managed volume slice has the engine's normal image orientation.
vec4 weather(vec3 p) {
    return textureLod(u_cloud,vec3(hiloTextureUV(p.xy),p.z),0.0);
}
void main(){
    vec3 d=normalize(v_skyRay);
    vec3 sun=normalize(vec3(-0.458,0.253,-1.0));
    float edge=max(0.0,dot(d,sun));
    float h=clamp(d.y,0.0,1.0);
    vec3 blue=mix(vec3(0.638,0.875,1.0),vec3(0.013,0.342,0.872),smoothstep(0.085,0.303,h));
    blue=mix(blue,vec3(0.012,0.15,0.506),smoothstep(0.281,0.77,h));
    vec3 sky=blue+vec3(0.27,0.137,0.067)*pow(edge,23.0)+vec3(1.68,1.07,0.45)*pow(edge,480.0);
    // Thin high cirrus drift above the lower cumulus field.
    vec3 high=vec3(d.xz/max(0.14,h),u_skyFlow.x*0.057);
    vec3 streak=high*vec3(0.037,0.23,0.19)+vec3(0.6,0.68,0.1);
    float wisps=weather(fract(streak)).b*0.57+weather(fract(streak*1.87)).a*0.43;
    sky+=vec3(0.123,0.113,0.084)*smoothstep(0.52,0.84,wisps)*smoothstep(0.16,0.4,h)*u_skyFlow.y;
    float start=max(0.56,0.22/max(h,0.001));
    float stop=min(3.22,1.19/max(h,0.001));
    if(start<stop && u_skyFlow.y>0.5){
        float stepSize=(stop-start)/26.0;
        vec3 advection=vec3(-u_skyFlow.x*0.008,0.0,u_skyFlow.x*0.0018);
        float trans=1.0;
        vec3 scatter=vec3(0.0);
        for(int i=0;i<26;i++){
            float depth=start+(float(i)+0.5)*stepSize;
            vec3 p=d*depth+advection;
            vec3 uv=p*vec3(1.0/6.0,1.0/1.44,1.0/6.0)+vec3(0.5,0.0,0.5);
            vec4 field=weather(uv);
            if(field.r<0.245)continue;
            vec2 detail=weather(fract(uv*2.91+vec3(0.0,0.009*u_skyFlow.x,0.0))).ba;
            float volume=field.r+dot(field.ba-0.5,vec2(0.125,0.074))+dot(detail-0.5,vec2(0.105,0.048));
            float density=smoothstep(0.445,0.624,volume);
            float absorption=1.0-exp(-density*stepSize*21.0);
            float bounce=smoothstep(0.27,0.79,p.y);
            vec3 indirect=mix(vec3(0.252,0.319,0.553),vec3(0.615,0.689,0.93),bounce);
            float exposure=clamp(field.g+(0.5-volume)*0.66+0.31*(detail.x-0.5),0.0,1.0);
            vec3 light=mix(indirect,vec3(0.994,0.792,0.704),smoothstep(0.04,0.55,exposure));
            light=mix(light,vec3(1.58,1.413,1.24),smoothstep(0.54,0.965,exposure));
            float fringe=(1.0-smoothstep(0.38,0.636,volume))*field.g;
            light+=vec3(1.0,0.63,0.23)*(0.42+pow(edge,24.0))*fringe;
            scatter+=light*(absorption*trans);
            trans*=1.0-absorption;
            if(trans<0.016)break;
        }
        sky=sky*trans+scatter;
    }
    // Keep only the painted alpine ridgeline. Everything above it comes from the volume.
    float v=clamp(0.964-d.y*1.66,0.705,1.0);
    float u=1.0-abs(1.0-2.0*fract(0.25+atan(d.x,-d.z)*0.401));
    vec3 mountains=textureLod(u_ridges,hiloTextureUV(vec2(u,v)),0.0).rgb;
    sky=mix(sky,pow(max(mountains,vec3(0.0)),vec3(2.2)),smoothstep(0.705,0.79,v));
    sky=mix(vec3(0.092,0.292,0.36),sky,smoothstep(-0.032,0.028,d.y));
    color=vec4(sky,1.0);
}`;

export function createSky(
    stage: H.Stage,
    ridges: H.Texture<HTMLImageElement>
): { tick(time: number, visible: boolean): void; destroy(): void } {
    H.registerUniformBlockBinding('WindmereSkyBlock');
    const params = H.UniformBuffer.fromSchema(H.createStd140Layout({ u_skyFlow: 'vec4' }));
    const volume = cloudField();
    const sky = new H.MaterialInstance(outdoorSurface('cumulus', vs, fs, false), {
        uniformBlocks: { WindmereSkyBlock: params },
        temporalReactiveFactor: 0.17
    });
    sky.uniforms['u_ridges'] = { get: () => ridges };
    sky.uniforms['u_cloud'] = { get: () => volume };
    const geometry = new H.SphereGeometry({ radius: 128, widthSegments: 32, heightSegments: 20 });
    new H.Mesh({
        geometry,
        material: sky,
        renderOrder: 2000,
        castShadows: false,
        receiveShadows: false,
        frustumTest: false
    }).addTo(stage);
    const clock = new Float32Array(4);
    return {
        tick(time, visible) {
            clock[0] = time;
            clock[1] = visible ? 1 : 0;
            params.set('u_skyFlow', clock);
        },
        destroy() {
            volume.destroy();
        }
    };
}

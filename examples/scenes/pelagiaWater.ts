import {
    Bloom,
    Mesh,
    MaterialAttributeSemantic,
    PlaneGeometry,
    ShaderMaterial,
    UniformBuffer,
    createStd140Layout,
    registerUniformBlockBinding,
    type ForwardRenderPipelineFeature
} from '../../src/Hilo3d';
import type { Water } from './pelagia';

registerUniformBlockBinding('PelagiaWaterBlock');
const layout = createStd140Layout({ u_waterTime: 'vec4', u_shallow: 'vec4', u_deep: 'vec4' });

const vertex = `#version 300 es
precision highp float;
in vec3 a_position;
out vec2 v_uv;
void main() {
    v_uv = vec2(0.5 + a_position.x * 0.5, 0.5 - a_position.y * 0.5);
    gl_Position = vec4(a_position.xy, 0.9999, 1.0);
}`;

const fragment = `#version 300 es
precision highp float;
in vec2 v_uv;
layout(std140) uniform PelagiaWaterBlock {
    vec4 u_waterTime;
    vec4 u_shallow;
    vec4 u_deep;
};
layout(location = 0) out vec4 outColor;

float grain(vec2 p){
    vec3 k=fract(p.xyx*vec3(0.1031,0.1030,0.0973));
    k+=dot(k,k.yxz+33.33);
    return fract((k.x+k.y)*k.z);
}
float wave(vec2 p){
    vec2 cell=floor(p);
    vec2 st=fract(p);
    st=st*st*(3.0-2.0*st);
    return mix(mix(grain(cell),grain(cell+vec2(1.0,0.0)),st.x),
               mix(grain(cell+vec2(0.0,1.0)),grain(cell+1.0),st.x),st.y);
}

void main(){
    float t=u_waterTime.x;
    float aspect=u_waterTime.y;
    float strength=u_waterTime.z;
    vec2 p=vec2((v_uv.x-0.5)*aspect,v_uv.y);
    float x=p.x-min(0.44,aspect*0.24);
    float y=p.y;
    float d=length(vec2(x,y+0.14));
    float haze=wave(p*vec2(4.0,5.0)+t*0.04)*0.7+wave(p*10.0-t*0.04)*0.3;
    float a=(x-0.09)/(0.53+y);
    float w=wave(vec2(a*8.0,t*0.16));
    float b=wave(vec2(a*29.0,t*0.21+16.0));
    float caustic=wave(vec2(a*82.0+t*0.12,t*0.22+9.0));
    float beams=pow(w*0.55+b*0.34+caustic*0.11,3.0)*1.9;
    float rim=exp(-5.0*d);
    // Perspective-compressed water ridges break up the opening above the subject.
    float surf=0.0;
    if(y<0.31) {
        vec2 q=vec2(x*2.0,1.6)/(y+0.19);
        float f=wave(q*vec2(1.4,3.5)+vec2(t*0.25,t*0.42));
        float r=wave(q*vec2(3.4,6.8)+f*1.7-vec2(t*0.17,t*0.27));
        surf=(0.26*f+0.74*r)*pow(1.0-y/0.31,3.0);
    }
    vec3 sea=vec3(0.0004,0.0012,0.0060);
    sea+=u_deep.rgb*(0.34+0.76*haze)*exp(-1.9*d);
    sea+=u_shallow.rgb*(0.54+beams+1.9*surf)*exp(-3.3*d)*(0.53+0.84*haze);
    sea+=u_shallow.rgb*(surf*surf*2.1+beams*0.75)*rim;
    sea+=u_deep.rgb*0.25*exp(-6.0*length(p-vec2(-0.35,0.83)));
    sea*=1.0-0.56*smoothstep(0.35,1.03,length(p-vec2(0.0,0.46)));
    outColor=vec4(mix(vec3(0.0006,0.0018,0.005),sea,strength),1.0);
}`;

const palettes = {
    aurora: { shallow: [0.013, 0.32, 0.51, 1], deep: [0.007, 0.031, 0.17, 1] },
    coral: { shallow: [0.58, 0.17, 0.088, 1], deep: [0.084, 0.009, 0.116, 1] },
    lagoon: { shallow: [0.009, 0.42, 0.3, 1], deep: [0.002, 0.094, 0.11, 1] }
};

export class PelagiaWater {
    readonly #frame = new UniformBuffer(layout);
    readonly #values = new Float32Array(4);
    readonly mesh = new Mesh({
        name: 'Pelagia surface light',
        geometry: new PlaneGeometry({ width: 2, height: 2 }),
        material: new ShaderMaterial({
            vs: vertex,
            fs: fragment,
            attributes: { a_position: MaterialAttributeSemantic.POSITION },
            uniformBlocks: { PelagiaWaterBlock: this.#frame },
            state: { depthTest: false, depthWrite: false, cullMode: 'none' }
        }),
        frustumTest: false,
        renderOrder: -10000,
        castShadows: false,
        receiveShadows: false,
        pointerEnabled: false,
        contributeToGlobalIllumination: false
    });

    update(t: number, aspect: number, water: Water, points: boolean): void {
        this.#values[0] = t;
        this.#values[1] = aspect;
        this.#values[2] = points ? 0.18 : 1;
        this.#frame.set('u_waterTime', this.#values);
        this.#frame.set('u_shallow', palettes[water].shallow);
        this.#frame.set('u_deep', palettes[water].deep);
    }
}

/** Local files and the reference scan retain neutral scene-linear composition. */
export function pelagiaBloom(enabled: () => boolean): ForwardRenderPipelineFeature {
    const bloom = new Bloom({
        threshold: 0.37,
        knee: 0.24,
        scatter: 0.83,
        intensity: 0.29,
        maxLevels: 5
    });
    return {
        name: 'Pelagia glow',
        injectionPoint: bloom.injectionPoint,
        requirements: bloom.requirements,
        create() {
            const effect = bloom.create();
            return {
                record(context) {
                    if (enabled()) effect.record(context);
                },
                destroy() {
                    effect.destroy();
                }
            };
        }
    };
}

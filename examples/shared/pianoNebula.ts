import * as H from '../../src/Hilo3d';

H.registerUniformBlockBinding('PianoNebulaBlock');
/** Example-owned, 16-byte std140 frame block: seconds, note energy, projected key X, aspect. */
export const PIANO_NEBULA_LAYOUT = H.createStd140Layout({ u_nebula: 'vec4' });

export const PIANO_NEBULA_VERTEX_SOURCE = `#version 300 es
precision highp float;
in vec3 a_position;
in vec2 a_texcoord0;
out vec2 v_uv;
void main() {
    // Procedural coordinates are top-left logical image coordinates; no textures are sampled.
    v_uv = vec2(a_texcoord0.x, 1.0 - a_texcoord0.y);
    gl_Position = vec4(a_position.xy, 0.999, 1.0);
}`;

export const PIANO_NEBULA_FRAGMENT_SOURCE = `#version 300 es
precision highp float;
in vec2 v_uv;
layout(std140) uniform PianoNebulaBlock {
    vec4 u_nebula;
};
layout(location = 0) out vec4 fragmentColor;

float hash21(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
}
float noise(vec2 p) {
    vec2 cell = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(cell), hash21(cell + vec2(1.0, 0.0)), f.x),
               mix(hash21(cell + vec2(0.0, 1.0)), hash21(cell + vec2(1.0)), f.x), f.y);
}
float fbm(vec2 p) {
    float value = 0.0;
    float amplitude = 0.52;
    const mat2 turn = mat2(1.62, 1.17, -1.17, 1.62);
    for (int octave = 0; octave < 4; octave++) {
        value += noise(p) * amplitude;
        p = turn * p + vec2(7.3, 4.1);
        amplitude *= 0.48;
    }
    return value;
}
// Angular coordinates for the distant sky. Offset each star within its cell so even
// long, quiet passages have an irregular mixture of pinpoints and diffraction spikes.
float starlight(vec2 grid, float seconds) {
    vec2 cell = floor(grid);
    float seed = hash21(cell);
    vec2 q = fract(grid) - (0.2 + 0.6 * fract(vec2(37.3, 97.1) * seed));
    float pulse = 0.87 + 0.13 * sin(seed * 360.0 + seconds * 1.4);
    float pin = exp2(-dot(q,q) * 1300.0);
    vec2 axis = abs(q);
    float flare = exp2(-min(axis.x,axis.y) * 105.0 - max(axis.x,axis.y) * 20.0);
    return pulse * (smoothstep(0.78,1.0,seed) * pin + step(0.978,seed) * flare * 1.4);
}

float ridge(vec2 p, float phase) {
    float rock = noise(vec2(p.x * 7.0,phase)) * 0.085;
    rock += noise(vec2(p.x * 21.0,phase)) * 0.03;
    rock += noise(vec2(p.x * 65.0,phase)) * 0.011;
    rock += noise(vec2(p.x * 184.0,phase)) * 0.004;
    return smoothstep(-0.001,0.001,p.y + rock);
}

vec3 crescent(vec2 p, float size) {
    vec2 q = p / size;
    float radius = length(q);
    float face = 1.0 - smoothstep(0.983,1.017,radius);
    float lit = smoothstep(1.02,1.075,length(q-vec2(0.36,-0.25)));
    float rim = exp2(-abs(radius-1.0)*37.0);
    vec3 pearl = vec3(2.0,1.67,1.23);
    return pearl * face * lit + vec3(0.047,0.07,0.14)*rim
        + vec3(0.13,0.20,0.36)*exp2(-radius*1.18)*(1.0-0.89*face);
}

// Five strands share a slowly undulating staff. Faster highlights travel along
// the strands while their spacing opens up near the active keys.
vec3 staff(vec2 uv, float time, float light, float mist) {
    float beat = uv.x * 8.0 - time * 0.14;
    float line = uv.y - 0.38 + 0.086*sin(uv.x*6.8-2.3) + 0.024*sin(beat+0.7);
    float spread = 0.009 + 0.014*sin(beat*0.7+0.2) + 0.007*light;
    float id = clamp(floor(line/max(0.001,abs(spread))+0.5),-2.0,2.0);
    float d = abs(line - id*abs(spread));
    float width = max(0.00085, fwidth(uv.y)*0.75);
    float spark = sin(beat*1.65 - time*0.3 + id*0.7);
    float silk = exp2(-d/width) * (0.05 + 0.16*spark*spark) + 0.037*exp2(-d*65.0);
    float veil = (0.18+smoothstep(0.18,0.88,mist)) * (0.48+light);
    return mix(vec3(0.15,0.54,1.0),vec3(0.82,0.36,0.95),uv.x)*silk*veil;
}

void main() {
    float t = u_nebula.x;
    float energy = clamp(u_nebula.y,0.0,1.0);
    float aspect = u_nebula.w;
    vec2 uv = v_uv;
    float narrow = 1.0-smoothstep(0.72,1.28,aspect);
    vec2 p = vec2((uv.x-0.5)*aspect,uv.y);
    vec2 moon = vec2(mix(0.88,0.79,narrow),mix(0.175,0.184,narrow));
    vec2 lunar = (uv - moon)*vec2(aspect,1.0);
    vec2 drift = vec2(t*0.0012,-t*0.0007);
    float focus = uv.x - u_nebula.z;
    float song = energy*energy;
    float light = song*exp2(-focus*focus*93.0);
    float quiet = mix(0.35,1.0,smoothstep(0.07,0.45,uv.x));

    // A slow drift in the outer folds keeps their silhouette distinct from the
    // much faster, world-space wisps attached to each key.
    vec2 sky = vec2(p.x, p.y + 0.09*sin(3.8*p.x+0.7));
    float folds = fbm(sky*3.2 + drift);
    float cloud = fbm(sky*vec2(7.0,13.0) + 2.7*folds - drift);
    float grain = noise(p*vec2(56.0,103.0) + cloud*3.1);
    float depth = 0.57 - p.y;
    float horizon = exp2(-depth*depth*29.0);
    float trail = sky.y - 0.335 + 0.11*sin(p.x*5.4-1.0) + 0.11*(folds-0.5);
    float lane = exp2(-abs(trail)*10.0);
    float mist = smoothstep(0.22,0.78,cloud + 0.23*(folds-0.5) + (grain-0.5)*0.2);
    float violet = 0.5 + 0.5*sin(p.x*6.0 - sky.y*4.0 + 1.5);
    vec3 veil = mix(vec3(0.019,0.22,0.36),vec3(0.20,0.064,0.38),violet);
    vec3 color = vec3(0.0028,0.005,0.017);
    color += vec3(0.017,0.033,0.085)*horizon*(0.42+mist);
    color += veil * (lane*(0.035+mist*mist*0.24) + 0.018*mist);
    color += vec3(0.31,0.5,0.95)*exp2(-abs(trail)*58.0) * mist * mist * 0.11;
    color += staff(uv,t,light,mist);
    float stars = starlight(p*26.0,t) + 0.54*starlight(p*69.0+17.0,t);
    color += vec3(0.64,0.8,1.0)*stars*(0.66+lane*1.8);
    color *= 1.0-0.82*smoothstep(0.48,0.58,p.y);
    float moonRadius = mix(0.048,0.034,narrow);
    color *= smoothstep(0.91,1.0,length(lunar)/moonRadius);
    color += crescent(lunar,moonRadius);
    color += vec3(0.020,0.065,0.23)*light*(0.28+mist+lane);

    // Backlit ridges recede into the horizon. Reflections use compressed,
    // wind-displaced coordinates under the moon, without a floor decal or rings.
    float farShore = ridge(p-vec2(0,0.573),2.37);
    float nearShore = ridge(p-vec2(0,0.611),8.71);
    color = mix(color,vec3(0.009,0.015,0.044)*(0.42+mist),farShore);
    color = mix(color,vec3(0.002,0.004,0.018),nearShore);
    float silver = exp2(-abs(lunar.x)*14.0);
    color += vec3(0.035,0.06,0.136)*exp2(-abs(depth)*37.0)*(0.27+silver);
    if (depth < 0.0) {
        float dist = -depth;
        float wind = noise(vec2(p.x*67.0,p.y*410.0-t*0.38));
        float crest = noise(vec2(p.x*27.0 + wind, p.y*266.0+t*0.32));
        float path = exp2(-abs(lunar.x+(wind-0.5)*(0.03+dist))*23.0);
        vec3 water = vec3(0.002,0.005,0.016) + veil*0.086*wind;
        water += vec3(0.18,0.34,0.65)*path*(0.25+smoothstep(0.61,0.9,crest)*2.4);
        water += vec3(0.16,0.32,0.66)*light*(0.18+1.6*wind*crest);
        color = mix(color,water*exp2(-dist*8.0),smoothstep(0.0,0.009,dist));
    }
    float reflection = smoothstep(0.53,0.67,p.y) * song;
    color += vec3(0.095,0.21,0.50)*max(light,reflection)*exp2(-abs(depth)*6.0)*(0.4+mist);
    fragmentColor = vec4(color*quiet, 1.0);
}`;

export interface PianoNebula {
    update(seconds: number, energy: number, focusX?: number): void;
    setEnabled(enabled: boolean): void;
    dispose(): void;
}

/** One ordinary scene draw, before opaque objects, through the shared Render Graph/RHI. */
export function createPianoNebula(stage: H.Stage, camera: H.PerspectiveCamera): PianoNebula {
    const frame = H.UniformBuffer.fromSchema(PIANO_NEBULA_LAYOUT);
    const parameters = new Float32Array([0, 0, 0.6, camera.aspect]);
    const mesh = new H.Mesh({
        name: 'NOCTURNE procedural nebula',
        geometry: new H.PlaneGeometry({ width: 2, height: 2 }),
        material: new H.ShaderMaterial({
            sourceRevision: 'piano-moonlit-nebula-v2',
            vs: PIANO_NEBULA_VERTEX_SOURCE,
            fs: PIANO_NEBULA_FRAGMENT_SOURCE,
            attributes: {
                a_position: H.MaterialAttributeSemantic.POSITION,
                a_texcoord0: H.MaterialAttributeSemantic.TEXCOORD_0
            },
            uniformBlocks: { PianoNebulaBlock: frame },
            state: { depthTest: false, depthWrite: false, cullMode: 'none' }
        }),
        renderOrder: -100000,
        frustumTest: false,
        castShadows: false,
        receiveShadows: false
    }).addTo(stage);
    frame.set('u_nebula', parameters);
    let disposed = false;
    return {
        update(seconds, energy, focusX = 0.6): void {
            if (disposed) return;
            parameters[0] = seconds;
            parameters[1] = energy;
            parameters[2] = focusX;
            parameters[3] = camera.aspect;
            // UniformBuffer only commits dirty bytes; the backing array is reused each frame.
            frame.set('u_nebula', parameters);
        },
        setEnabled(enabled): void {
            if (disposed) return;
            mesh.visible = enabled;
        },
        dispose(): void {
            if (disposed) return;
            disposed = true;
            mesh.destroy(stage.renderer);
        }
    };
}

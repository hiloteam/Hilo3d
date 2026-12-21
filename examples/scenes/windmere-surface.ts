import * as H from '../../src/Hilo3d';

/** Use the scene's normal Forward queues and shared motion ABI for both animated surfaces. */
export function chunk(path: string): string {
    const text = H.Shader.shaders[path];
    if (!text) throw new Error(`Missing shader chunk ${path}`);
    return text;
}
export const windmereVertex = `#version 300 es
precision highp float;
precision highp int;
#define HILO_VERTEX_SHADER
${chunk('chunk/uniformBlocks.glsl')}
invariant gl_Position;
in vec3 a_position;
#ifdef HILO_MOTION_VECTOR_PASS
out vec4 v_currentClipPosition;
out vec4 v_previousClipPosition;
out float v_currentViewDepth;
out float v_previousViewDepth;
flat out float v_motionHistoryValid;
void writeMotion(vec4 world,vec4 last) {
    v_currentClipPosition=u_viewProjectionMatrix*world;
    v_previousClipPosition=u_previousViewProjectionMatrix*last;
    v_currentViewDepth=abs((u_viewMatrix*world).z);
    v_previousViewDepth=abs((u_previousViewMatrix*last).z);
    v_motionHistoryValid=min(u_cameraHistoryValid,u_modelHistoryValid);
}
#endif
`;

export function outdoorSurface(
    name: string,
    vs: string,
    fs: string,
    lit: boolean
): H.MaterialDefinition {
    const motion = `#version 300 es
precision highp float;
precision highp int;
${chunk('chunk/uniformBlocks.glsl')}
layout(location = 0) out vec4 color;
${chunk('chunk/motionVector.frag')}
void main(){
    color=hiloMotionData();
    hiloWriteTemporalReactiveMask();
}`;
    const depth = `#version 300 es
precision highp float;
void main() {}`;
    const state = { ...H.DEFAULT_MATERIAL_PIPELINE_STATE, cullMode: 'none' as const };
    const module = (fragmentSource: string): H.MaterialPassDefinition['shader'] => ({
        kind: 'glsl',
        vertexSource: vs,
        fragmentSource,
        sourceRevision: name
    });
    return new H.MaterialDefinition({
        family: 'custom',
        id: `windmere-${name}`,
        shaderRevision: name,
        staticFeatures: { LIGHT_MODEL: lit ? 1 : 0 },
        passes: [
            {
                role: 'forward',
                shader: module(fs),
                fragmentOutput: 'color',
                state,
                fallback: 'required'
            },
            {
                role: 'depth-only',
                shader: module(depth),
                fragmentOutput: 'depth-only',
                state,
                fallback: 'required'
            },
            {
                role: 'motion-vector',
                shader: module(motion),
                fragmentOutput: 'motion-vector',
                state: { ...state, depthWrite: false, depthCompare: 'equal' },
                fallback: 'required'
            }
        ]
    });
}

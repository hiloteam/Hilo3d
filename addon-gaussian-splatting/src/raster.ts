import {
    DEFAULT_MATERIAL_PIPELINE_STATE,
    GPUDrivenRenderPass,
    MaterialBlendPreset,
    StorageGraphicsShader
} from 'hilo3d';

const shader = new StorageGraphicsShader({
    label: 'Projected Gaussian ellipses',
    vertexSource: `#version 310 es
precision highp float;
precision highp int;
layout(std430) readonly buffer Ellipses {
    vec4 values[];
} ellipses;
layout(std140) uniform SplatScreen {
    vec4 u_pixelToClip;
};
in uint a_splatId;
out vec3 v_local;
out vec4 v_color;
void main() {
    uint index = a_splatId * 3u;
    vec2 corner = vec2((gl_VertexID & 1) == 0 ? -1.0 : 1.0, gl_VertexID < 2 ? -1.0 : 1.0);
    vec4 center = ellipses.values[index];
    vec4 axes = ellipses.values[index + 1u];
    v_color = ellipses.values[index + 2u];
    if (center.w < 0.0) {
        float extent = length(axes.xy);
        vec2 radii = axes.zw * extent;
        corner *= min(vec2(1.0), vec2(-center.w) / radii);
        axes = vec4(axes.xy * axes.z, vec2(-axes.y, axes.x) * axes.w) * u_pixelToClip.xyxy;
        center.w = extent;
    }
    v_local = vec3(corner, center.w);
    gl_Position = vec4(center.xy + axes.xy * corner.x + axes.zw * corner.y, center.z, 1.0);
}`,
    fragmentSource: `#version 310 es
precision highp float;
in vec3 v_local;
in vec4 v_color;
layout(location = 0) out vec4 color;
void main() {
    float radius2 = dot(v_local.xy, v_local.xy);
    if (radius2 > 1.0) discard;
    float alpha = min(0.99, v_color.a * exp(-0.5 * radius2 * v_local.z * v_local.z));
    color = vec4(v_color.rgb * alpha, alpha);
}`,
    bindings: [
        {
            name: 'ellipses',
            group: 0,
            binding: 0,
            kind: 'read-only-storage-buffer',
            minBindingSize: 48
        },
        { name: 'SplatScreen', group: 0, binding: 1, kind: 'uniform-buffer', minBindingSize: 16 }
    ]
});

export function drawPass(depthTest: boolean): GPUDrivenRenderPass {
    return new GPUDrivenRenderPass({
        name: 'Gaussian indirect alpha blend',
        shader,
        indexFormat: 'uint16',
        vertexLayouts: [
            {
                arrayStride: 8,
                stepMode: 'instance',
                attributes: [{ shaderLocation: 0, format: 'uint32', byteOffset: 4 }]
            }
        ],
        pipelineState: {
            ...DEFAULT_MATERIAL_PIPELINE_STATE,
            depthTest,
            depthWrite: false,
            depthCompare: 'less-equal',
            cullMode: 'none',
            blend: MaterialBlendPreset.PREMULTIPLIED_ALPHA
        }
    });
}

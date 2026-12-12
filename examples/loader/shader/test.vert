#version 300 es
precision highp float;
in vec3 a_pos;
in vec2 a_uv;
out vec2 v_uv;
layout(std140) uniform ShaderLoaderBlock {
    mat4 u_mat;
    float u_diff;
};
void main(void) {
    float a = (a_pos.x + 0.5) * 6.2831853;
    float t = a * 3.0 + u_diff;
    float twist = a * 2.0 - u_diff;
    float radius = 1.02 + 0.36 * cos(t) + a_pos.y * 0.60 * cos(twist);
    vec3 pos = vec3(radius * cos(a), radius * sin(a),
                    0.44 * sin(t) + a_pos.y * 0.60 * sin(twist));
    v_uv = vec2(a_uv.x + u_diff * 0.1, a_uv.y);
    gl_Position = u_mat * vec4(pos, 1.0);
}

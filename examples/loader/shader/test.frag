#version 300 es
precision highp float;
// Fetched as standalone GLSL by ShaderMaterialLoader, without build-time includes. This is the
// same managed-image boundary as src/shader/method/portableCoordinates.glsl: logical row 0 is top.
vec2 hiloTextureUV(vec2 uv) {
#ifdef HILO_WEBGPU
    return uv;
#else
    return vec2(uv.x, 1.0 - uv.y);
#endif
}
uniform sampler2D u_diffuse;
in vec2 v_uv;
layout(location = 0) out vec4 fragmentColor;
void main(void) {
    vec3 ink = texture(u_diffuse, hiloTextureUV(vec2(fract(v_uv.x), 0.5))).rgb;
    float across = v_uv.y;
    float silk = 0.5 + 0.5 * cos(100.531 * across);
    float edge = pow(abs(2.0 * across - 1.0), 18.0);
    float glint = pow(0.5 + 0.5 * cos(25.1327 * v_uv.x + across * 2.0), 10.0);
    vec3 light = ink * ink * (0.15 + 0.6 * silk + 3.0 * edge + 2.4 * glint);
    fragmentColor = vec4(light + vec3(0.6 * edge * glint), 1.0);
}

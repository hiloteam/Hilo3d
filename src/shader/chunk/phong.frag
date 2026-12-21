#include "../method/textureEnvMap.glsl"
#include "./fixMathCrash.glsl"

#ifdef HILO_TOON
layout(std140) uniform ToonBlock {
    vec4 u_toonShade;
    vec4 u_toonRim;
    vec4 u_toonBands;
};
vec3 toonIrradiance(vec3 irradiance) {
    float peak = max(irradiance.r, max(irradiance.g, irradiance.b));
    float level = min(peak, 1.0) * u_toonBands.x;
    float width = clamp(max(u_toonBands.y, fwidth(level) * 0.5), 0.001, 0.5);
    float band = (floor(level) + smoothstep(0.5 - width, 0.5 + width, fract(level))) / u_toonBands.x;
    return irradiance * (band + max(0.0, peak - 1.0)) / max(peak, 0.0001);
}
#endif

#ifdef HILO_HAS_LIGHT
    #ifdef HILO_HAS_SPECULAR
        #ifdef HILO_SPECULAR_MAP
            uniform sampler2D u_specular;
        #else
        #endif
    #endif
    #ifdef HILO_EMISSION_MAP
        uniform sampler2D u_emission;
    #else
    #endif
    #ifdef HILO_AMBIENT_MAP
        uniform sampler2D u_ambient;
    #endif
    #ifdef HILO_SPECULAR_ENV_MAP
        #ifdef HILO_SPECULAR_ENV_MAP_CUBE
            uniform samplerCube u_specularEnvMap;
        #else
            uniform sampler2D u_specularEnvMap;
        #endif
    #endif
#endif

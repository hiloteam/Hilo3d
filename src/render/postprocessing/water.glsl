#version 300 es
precision highp float;
precision highp int;
#include "../../shader/method/portableCoordinates.glsl"
in vec2 v_screen;
uniform sampler2D u_source;
uniform sampler2D u_depth;
#ifdef WATER_REFLECTION
uniform sampler2D u_mirror;
#endif
layout(std140) uniform WaterBlock {
    mat4 u_worldFromClip;
    mat4 u_clipFromWorld;
    vec4 u_eyeLevel;
    vec4 u_waves;
    vec4 u_shallow;
    vec4 u_deep;
    vec4 u_sun;
    vec4 u_region;
};
layout(location=0) out vec4 color;

vec3 reconstruct(vec2 uv, float depth) {
    vec4 p = u_worldFromClip * vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
    return p.xyz / max(p.w, 0.000001);
}

// Height and analytic slope of three deep-water sinusoidal waves. Band-limit distant ripples.
vec3 waves(vec2 p, float t, float fade) {
    vec3 k = vec3(dot(p,vec2(1.71,0.64)),dot(p,vec2(-0.86,3.1)),dot(p,vec2(5.9,4.4)));
    k -= vec3(2.1,2.74,4.13)*t;
    vec3 gain = vec3(0.56,0.30,0.14)*vec3(1.0,fade,fade*fade)*u_waves.y;
    vec3 d = cos(k)*gain;
    return vec3(dot(sin(k),gain),dot(d,vec3(1.71,-0.86,5.9)),dot(d,vec3(0.64,3.1,4.4)));
}

float caustic(vec2 p, float t) {
    vec2 q = p*3.7;
    q += sin(q.yx*1.36 + t)*0.49 + cos(q.yx*0.63 - t*0.67)*0.82;
    float field = sin(q.x)+sin(q.y)+0.61*sin(q.x+q.y+t*0.68);
    return exp(-15.0*abs(field));
}

void main() {
    vec2 uv = hiloRenderTargetUV(v_screen);
    float raw = texture(u_depth,uv).r;
    vec4 opaque = texture(u_source,uv);
    color = opaque;
    gl_FragDepth = raw;
    vec3 eye = u_eyeLevel.xyz;
    vec3 hit = reconstruct(v_screen,raw);
    vec3 delta = hit - eye;
    float distanceToScene = max(length(delta),0.0001);
    vec3 ray = delta/distanceToScene;
    float level = u_eyeLevel.w;
    float t = u_waves.x;
    bool submerged = eye.y < level && all(lessThanEqual(abs(eye.xz-u_region.xy),u_region.zw));
    if (submerged) {
        float exitDistance = ray.y > 0.00001 ? (level-eye.y)/ray.y : distanceToScene;
        vec2 sideDistance = (u_region.zw - sign(ray.xz)*(eye.xz-u_region.xy))/max(abs(ray.xz),vec2(0.000001));
        float path = min(min(exitDistance, distanceToScene), min(sideDistance.x,sideDistance.y));
        vec2 bend = vec2(sin(v_screen.y*26.0+t),cos(v_screen.x*18.0-t))*u_waves.y*0.03;
        vec3 through = textureLod(u_source,hiloRenderTargetUV(clamp(v_screen+bend,vec2(0.0),vec2(1.0))),0.0).rgb;
        float light = caustic(hit.xz,t)*u_deep.a*exp(-0.25*path)*step(hit.y,level);
        vec3 transmittance = exp(-path*u_waves.z*vec3(0.54,0.31,0.24));
        vec3 medium = u_deep.rgb+u_shallow.rgb*max(ray.y,0.0)*0.45;
        if(exitDistance<distanceToScene && exitDistance<=path){
            // Smooth the critical-angle transition. The screen has no radiance behind
            // the eye, so use an attenuated underwater lobe outside Snell's window.
            vec3 surfaceWave=waves((eye+ray*path).xz,t,1.0);
            float incidence=dot(normalize(vec3(-surfaceWave.y,1.0,-surfaceWave.z)),ray);
            float windowWeight=smoothstep(0.6,0.71,incidence);
            through=mix(medium+u_shallow.rgb*(0.22+0.13*surfaceWave.y),through,windowWeight);
        }
        vec2 shaft=(eye+ray*(0.55*path)).xz;
        float shimmer=sin(dot(shaft,vec2(3.3,1.1))+t)+sin(dot(shaft,vec2(6.1,-0.75))-t*0.6);
        medium+=vec3(0.055,0.15,0.115)*smoothstep(0.0,2.0,shimmer);
        color.rgb = mix(medium,through*(1.0+light),transmittance);
        return;
    }
    if (ray.y >= -0.00001 || eye.y <= level || hit.y > level+u_waves.y) return;
    float distanceToWater = (level-eye.y)/ray.y;
    float fade = 1.0 - smoothstep(12.0,90.0,distanceToWater);
    vec3 point = eye + ray*distanceToWater;
    if (any(greaterThan(abs(point.xz-u_region.xy),u_region.zw))) return;
    vec3 wave = waves(point.xz,t,fade);
    distanceToWater -= wave.x/max(0.15,-ray.y);
    if(distanceToWater <= 0.0 || distanceToWater >= distanceToScene) return;
    point = eye+ray*distanceToWater;
    float path = distanceToScene-distanceToWater;
    vec4 clip = u_clipFromWorld*vec4(point,1.0);
    gl_FragDepth = clamp(clip.z / clip.w*0.5+0.5,0.0,1.0);
    vec2 ripple = wave.yz + u_waves.y*fade*vec2(sin(point.x*13.0+point.z*11.0-t*4.5),cos(point.z*17.0+t*3.2))*0.31;
    vec3 normal = normalize(vec3(-ripple.x,1.0,-ripple.y));
    vec2 distortion = (mat3(u_clipFromWorld)*vec3(ripple.x,0.0,ripple.y)).xy * u_waves.w;
    vec2 refracted = clamp(v_screen+distortion*min(path,1.0),vec2(0.001),vec2(0.999));
    float neighbor = texelFetch(u_depth,clamp(ivec2(hiloRenderTargetUV(refracted)*vec2(textureSize(u_depth,0))),ivec2(0),textureSize(u_depth,0)-1),0).r;
    vec3 bottom = reconstruct(refracted,neighbor);
    if(bottom.y > level || length(bottom-eye)<distanceToWater) {refracted=v_screen;bottom=hit;}
    vec3 transmission = textureLod(u_source,hiloRenderTargetUV(refracted),0.0).rgb;
    float depth = max(level-bottom.y,0.0);
    float caustics = caustic(bottom.xz,t)*u_deep.a*fade*exp(-depth*0.75);
    vec3 medium = mix(u_shallow.rgb,u_deep.rgb,1.0-exp(-depth*u_waves.z));
    vec3 attenuation = exp(-u_waves.z*path*vec3(1.9,1.05,0.81));
    vec3 body = mix(medium,transmission*(1.0+caustics),attenuation);
    vec3 reflected = vec3(0.67,0.84,0.98);
    #ifdef WATER_REFLECTION
        vec2 reflectedUV=clamp(vec2(v_screen.x,1.0-v_screen.y)+distortion*vec2(1.6,-2.6),vec2(0.001),vec2(0.999));
        reflected = textureLod(u_mirror,hiloRenderTargetUV(reflectedUV),0.0).rgb;
    #endif
    float facing = clamp(dot(-ray,normal),0.0,1.0);
    float fresnel = 0.021 + 0.979*pow(1.0-facing,5.0);
    float sun = max(dot(reflect(ray,normal),u_sun.xyz),0.0);
    vec3 result = mix(body,reflected,clamp(fresnel*u_shallow.a,0.0,1.0));
    result += vec3(1.0,0.84,0.55)*u_sun.w*(pow(sun,420.0)+pow(sun,36.0)*0.12);
    float foam = 1.0-smoothstep(0.02,0.28,depth+wave.x);
    float lace = sin(depth*43.0-t*1.8+sin(point.x*5.0)+sin(point.z*6.4));
    result = mix(result,vec3(0.9,1.1,1.04),foam*(0.25+0.66*smoothstep(0.4,0.86,lace))*fade);
    color=vec4(result,1.0);
}

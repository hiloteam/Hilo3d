#version 300 es
precision highp float;
precision highp int;
#include "../../shader/method/portableCoordinates.glsl"
in vec2 v_screen;
uniform sampler2D u_source;
uniform sampler2D u_depth;
#ifdef LENS_MOTION
uniform sampler2D u_motion;
#endif
#ifdef LENS_LUT
uniform sampler2D u_lut;
#endif
layout(std140) uniform CinematicBlock {
    vec4 u_optics;
    vec4 u_grade;
    vec4 u_lensDepth;
    vec4 u_ink;
    vec4 u_haze;
    vec4 u_motionParams;
};
layout(location=0) out vec4 color;

vec3 radiance(vec2 point) {
    return textureLod(u_source,hiloRenderTargetUV(clamp(point,vec2(0.0),vec2(1.0))),0.0).rgb;
}
float viewDepth(vec2 point) {
    float d=texelFetch(u_depth,clamp(ivec2(hiloRenderTargetUV(point)*vec2(textureSize(u_depth,0))),ivec2(0),textureSize(u_depth,0)-1),0).r;
    return abs(u_lensDepth.y) / max(abs(2.0*d-1.0+u_lensDepth.x),1e-7);
}
#ifdef LENS_LUT
// RGB cube, R fastest. Flatten B slices horizontally with texel-center coordinates.
vec3 gradeCube(vec3 c) {
    float n=float(textureSize(u_lut,0).y);
    vec3 v=clamp(c,vec3(0.0),vec3(1.0))*(n-1.0);
    vec2 uv=(v.xy+0.5)/vec2(n*n,n);
    float z=floor(v.z);
    vec3 a=texture(u_lut,hiloTextureUV(uv+vec2(z/n,0.0))).rgb;
    vec3 b=texture(u_lut,hiloTextureUV(uv+vec2(min(z+1.0,n-1.0)/n,0.0))).rgb;
    return mix(a,b,fract(v.z))+max(c-1.0,vec3(0.0));
}
#endif
void main() {
    vec2 px=1.0/vec2(textureSize(u_source,0));
    vec2 p=v_screen;
    float z=viewDepth(p);
    vec4 source=texture(u_source,hiloRenderTargetUV(p));
    vec3 result=source.rgb;
    float coc=u_optics.z*clamp((abs(z-u_optics.x)-u_optics.y)/max(z,0.05),0.0,1.0);
    vec2 velocity=vec2(0.0);
    #ifdef LENS_MOTION
        vec4 info=texture(u_motion,hiloRenderTargetUV(p));
        // Motion vectors are native UV deltas. Undo the orientation and subtract raster jitter.
        vec2 raster=info.xy*(hiloRenderTargetUV(vec2(1.0))-hiloRenderTargetUV(vec2(0.0)));
        if(info.z>=0.0 && abs(exp2(info.w)-1.0-z)<0.05*max(z,1.0)){
            velocity=(raster-u_motionParams.xy)*u_optics.w/px;
            velocity*=min(1.0,32.0/max(length(velocity),0.0001));
        }
    #endif
    // Gather a golden-angle disc and the shutter interval together. Reject nearer
    // foreground samples outside the focus plane, with soft weights at intersections.
    if(max(coc,length(velocity))>0.55) {
        vec3 accum=result;
        float total=1.0;
        vec2 angle=vec2(1.0,0.0);
        for(int i=0;i<LENS_SAMPLES;i++){
            float f=(float(i)+0.5)/float(LENS_SAMPLES);
            vec2 offset=(angle*(sqrt(f)*coc)+velocity*(fract(f*5.0)-0.5))*px;
            float tapZ=viewDepth(p+offset);
            float separation=abs(tapZ-z)/max(z,0.05);
            float weight=1.0-smoothstep(0.02,0.16,separation);
            if(z<u_optics.x && tapZ>z) weight=max(weight,smoothstep(0.5,4.0,coc));
            accum+=radiance(p+offset)*weight;
            total+=weight;
            angle=mat2(-0.737369,0.675490,-0.675490,-0.737369)*angle;
        }
        result=accum/total;
    }
    if(u_ink.w>0.0){
        vec2 h=px*u_ink.w;
        float nearest=min(min(viewDepth(p+vec2(h.x,0.0)),viewDepth(p-vec2(h.x,0.0))),
            min(viewDepth(p+vec2(0.0,h.y)),viewDepth(p-vec2(0.0,h.y))));
        float edge=smoothstep(0.035,0.12,(z-nearest)/max(z,0.01))*(1.0-smoothstep(1.0,4.0,coc));
        result=mix(result,u_ink.rgb,edge);
    }
    result = mix(result,u_haze.rgb,u_haze.w*smoothstep(u_lensDepth.z,u_lensDepth.w,z));
    if(u_motionParams.w>0.0){
        vec2 axis=0.5-p;
        vec3 ghosts=vec3(0.0);
        for(int i=0;i<3;i++){
            vec2 q=axis*(0.55+float(i)*0.53);
            vec3 light=radiance(0.5+q);
            float luma=dot(light,vec3(0.2126,0.7152,0.0722));
            float feather=1.0-smoothstep(0.39,0.5,max(abs(q.x),abs(q.y)));
            ghosts+=light*max(0.0,1.0-1.0/max(luma,1.0))*feather
                *mix(vec3(0.28,0.61,1.0),vec3(1.0,0.55,0.21),float(i)*0.5);
        }
        result+=min(ghosts,vec3(4.0))*u_motionParams.w;
    }
    if(u_grade.x>0.0) {
        vec2 r=2.0*p-1.0;
        float amount=dot(r,r)*u_grade.x;
        vec2 shift=r*amount*px;
        result.rb+=0.5*(vec2(radiance(p+shift).r,radiance(p-shift).b)-source.rb);
    }
    if(u_grade.y>0.0){
        float grain=fract(52.982*fract(dot(p/px+u_motionParams.z,vec2(0.06711056,0.00583715))))-0.5;
        result+=grain*u_grade.y*sqrt(max(result,vec3(0.0)));
    }
    #ifdef LENS_LUT
        result=mix(result,gradeCube(result),u_grade.z);
    #endif
    color=vec4(clamp(result*exp2(u_grade.w),vec3(0.0),vec3(65504.0)),source.a);
}

#version 300 es
precision highp float;

layout(std140) uniform AccretionBlock {
    vec4 u_view;  // origin (in UV), aspect, inverse apparent radius
    vec4 u_orbit; // seconds, sine and cosine of tilt, inclination
    vec4 u_disk;  // channel response and hot-edge tint
    vec4 u_halo;  // scattered starlight and halo strength
};
in vec2 v_uv;
layout(location = 0) out vec4 fragmentColor;

float hash(vec2 cell) {
    vec3 p = fract(cell.xyx * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
}

float noise(vec2 point, float period) {
    vec2 i = floor(point);
    vec2 f = fract(point);
    f = f*f*(3.0-2.0*f);
    vec2 cols = mod(i.xx + vec2(0.0,1.0), period);
    return mix(mix(hash(vec2(cols.x,i.y)),hash(vec2(cols.y,i.y)),f.x),
               mix(hash(vec2(cols.x,i.y+1.0)),hash(vec2(cols.y,i.y+1.0)),f.x),f.y);
}

float dust(vec2 point, float t) {
    vec2 cell = floor(point);
    float seed = hash(cell);
    vec2 offset = fract(vec2(79.2, 37.7) * seed);
    vec2 q = fract(point) - 0.15 - 0.7*offset;
    float flare = 0.7 + 0.3*sin(t*1.7+seed*310.0);
    float s = dot(q,q);
    return smoothstep(0.83, 1.0, seed)*flare*(exp2(-s*365.0)+0.13*exp2(-s*50.0));
}

// Wrap the noise lattice over one turn so the atan seam stays invisible.
// Suppress subpixel detail where the disk is seen edge-on.
float plasma(float radius, float azimuth, float t, float footprint) {
    float turn = azimuth*(16.0/6.2831853) + 2.8*log(radius);
    float streak = radius*3.1;
    float warp = noise(vec2(turn - t*1.6, streak*1.5),16.0) - 0.5;
    streak += warp*0.2;
    float turbulence = noise(vec2(turn*2.0 - 3.8*t, streak*2.2),32.0)-0.5;
    float strand = streak + 0.085*turbulence;
    float filaments = noise(vec2(turn*2.0 - 2.4*t, strand*4.1),32.0)-0.5;
    float wisps = noise(vec2(turn*6.0 - 10.0*t, strand*10.0),96.0)-0.5;
    float energy = 1.65*warp + 1.8*turbulence;
    energy += 2.45*filaments*(1.0-smoothstep(0.04,0.1,footprint));
    energy += 1.75*wisps*(1.0-smoothstep(0.014,0.05,footprint));
    return exp2(energy);
}

// Analytic projected disk. The far side bends around the shadow, while
// the nearer sheet crosses in front of it. No ray-march or history buffer.
float disk(vec2 p, float t, float tilt) {
    float r2 = dot(p,p);
    float lens = max(0.0, 1.0 - 1.0/max(r2, 0.001));
    float height = p.y + 0.04;
    float farSide = smoothstep(-0.05, 0.10, height);
    float z = height * mix(1.0, lens, farSide)/(0.69*tilt);
    float radial = length(vec2(p.x, z));
    float footprint = fwidth(radial);
    float emission = smoothstep(1.17, 1.7, radial)
        * (1.0-smoothstep(2.0, 6.45, radial)) / max(1.0, radial*radial);
    float beam = 1.0 + 0.67*p.x/max(1.0, radial);
    if (emission < 0.0001) return 0.0;
    float phase = atan(z, p.x);
    // Thin, fast filaments above the slower gas. Fade before they alias.
    float turn = phase * (16.0/6.2831853);
    float arcs = noise(vec2(turn - 3.4*t, radial*33.0), 16.0);
    float threads = smoothstep(0.74, 1.0, arcs) * (1.0-smoothstep(0.016, 0.050, footprint));
    return 2.6 * beam * emission * (plasma(radial, phase, t, footprint)+threads*3.5);
}

void main() {
    vec2 screen = (v_uv - u_view.xy)*vec2(u_view.z,1.0)*u_view.w;
    vec2 p = mat2(u_orbit.z,-u_orbit.y,u_orbit.y,u_orbit.z)*screen;
    float t = u_orbit.x;
    float r = length(p);
    float d = r - 1.0;
    float shadow = smoothstep(-0.018, 0.006, d);
    vec2 sky = screen*(1.0-0.65/max(1.0,r*r));
    float stars = dust(sky*17.0 + vec2(t*0.08,0.0),t)
                + 0.5*dust(sky*39.0-vec2(0.0,t*0.04),-t);
    vec2 clouds = mat2(0.93,-0.36,0.36,0.93)*sky;
    float vapor = noise(clouds*vec2(1.6,4.0) + 0.018*t,256.0);
    vapor += 0.5*noise(clouds*vec2(6.0,12.0) + vapor,256.0)
           + 0.25*noise(clouds*38.0,256.0);
    float density = vapor*vapor*exp2(-abs(abs(clouds.y)-0.86)*1.85-r*0.47);
    vec3 space = vec3(0.016,0.020,0.035) + vec3(0.85,0.9,1.0)*stars*1.8;
    space += u_halo.rgb * (0.045*vapor + 0.43*density)*u_halo.w;

    float glow = exp2(-abs(d)*5.0)*0.21 + exp2(-abs(p.y)*3.5-0.75*abs(p.x))*0.32;
    float pixel = fwidth(d);
    float photon = 1.8*exp2(-abs(d)/max(0.006,pixel*0.65))+0.28*exp2(-abs(d)*29.0);
    float echo = 0.0;
    if (d > 0.0 && d < 0.48 && p.y < 0.0) {
        float radius = 1.0 + 9.0*d;
        echo = 1.35*plasma(radius, atan(p.y,p.x),-t,9.0*pixel)
             * exp2(-d*17.0)*smoothstep(0.0,0.034,d)*smoothstep(0.0,0.65,-p.y);
    }
    float gas = disk(p,t,u_orbit.w);
    float flux = gas + photon + echo + glow*mix(0.007,1.0,shadow);
    vec3 hot = u_disk.rgb*flux + u_halo.rgb*(u_disk.a*gas + 0.53*photon);
    vec3 color = 1.0-exp2(-hot) + space*shadow + vec3(0.019,0.014,0.021);
    color += (hash(floor(v_uv*vec2(1711.0,873.0))) - 0.5)*0.014;
    // Return linear light to Hilo3D's display transform.
    fragmentColor = vec4(color*color,1.0);
}

import { compute, input, output, uniform } from './radix.js';

// The projection is evaluated once per splat. Shape axes transform as vectors, including
// nonuniform scale and shear. The quotient derivative works for off-axis and orthographic views.
function projection(partial: boolean) {
    const destination = (name: string, index: number) =>
        partial
            ? {
                  name,
                  group: 0,
                  binding: index,
                  kind: 'storage-buffer' as const,
                  access: 'read-write' as const
              }
            : output(name, index);
    return compute(
        partial ? 'Gaussian batch projection' : 'Gaussian project and cull',
        [
            uniform('view', 0),
            input('cloud', 1),
            input('harmonics', 2),
            input('harmonicsHigh', 3),
            destination('projected', 4),
            destination('keys', 5)
        ],
        `
struct View {
    modelView: mat4x4<f32>,
    projection: mat4x4<f32>,
    eye: vec4<f32>,
    screen: vec4<f32>,
    tuning: vec4<f32>,
    bands: vec4<u32>,
};
struct Gaussian {
    center: vec4<f32>,
    axisX: vec4<f32>,
    axisY: vec4<f32>,
    axisZ: vec4<f32>,
};
struct Ellipse {
    center: vec4<f32>,
    axes: vec4<f32>,
    color: vec4<f32>,
};
@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var<storage, read> cloud: array<Gaussian>;
@group(0) @binding(2) var<storage, read> harmonics: array<u32>;
@group(0) @binding(3) var<storage, read> harmonicsHigh: array<u32>;
@group(0) @binding(4) var<storage, read_write> projected: array<Ellipse>;
@group(0) @binding(5) var<storage, read_write> keys: array<vec2<u32>>;

fn unpackWord(index: u32) -> vec2<f32> {
    let split = arrayLength(&harmonics);
    if (index < split) { return unpack2x16float(harmonics[index]); }
    return unpack2x16float(harmonicsHigh[index - split]);
}

fn sh(base: u32, term: u32) -> vec3<f32> {
    let index = base + term * 3u / 2u;
    let a = unpackWord(index);
    let b = unpackWord(index+1u);
    return select(vec3<f32>(a,b.x), vec3<f32>(a.y,b), (term & 1u) != 0u);
}

fn radiance(id: u32, g: Gaussian) -> vec3<f32> {
    var rgb = vec3<f32>(g.axisX.w,g.axisY.w,g.axisZ.w);
    if (view.bands.x > 0u) {
        let ray = g.center.xyz * view.eye.w - view.eye.xyz;
        let d = ray * inverseSqrt(max(dot(ray,ray),1e-20));
        let x = d.x;
        let y = d.y;
        let z = d.z;
        let base = id * view.bands.y;
        rgb += 0.488602512 * (z*sh(base,1u) - y*sh(base,0u) - x*sh(base,2u));
        if (view.bands.x >= 2u) {
            rgb += 1.092548431 * (x*y*sh(base,3u) - y*z*sh(base,4u) - x*z*sh(base,6u))
                 + 0.315391565 * (3.0*z*z-1.0) * sh(base,5u)
                 + 0.546274215 * (x*x-y*y) * sh(base,7u);
        }
        if (view.bands.x == 3u) {
            rgb += 2.890611443*x*y*z*sh(base,9u)
                 + 0.373176333*z*(5.0*z*z-3.0)*sh(base,11u)
                 + 1.445305721*z*(x*x-y*y)*sh(base,13u)
                 - 0.457045799*(5.0*z*z-1.0)*(y*sh(base,10u)+x*sh(base,12u))
                 - 0.590043590*(y*(3.0*x*x-y*y)*sh(base,8u) + x*(x*x-3.0*y*y)*sh(base,14u));
        }
    }
    rgb = max(rgb,vec3<f32>(0.0));
    if (view.bands.z != 0u) {
        rgb = select(pow((rgb + vec3<f32>(0.055))/1.055, vec3<f32>(2.4)), rgb/12.92,
                     rgb <= vec3<f32>(0.04045));
    }
    return rgb;
}

fn differential(axis: vec3<f32>, ndc: vec2<f32>, factor: vec2<f32>) -> vec2<f32> {
    let v = view.projection * (view.modelView * vec4<f32>(axis,0.0));
    return (v.xy - ndc * v.w) * factor;
}

@compute @workgroup_size(256)
fn main(@builtin(global_invocation_id) tid: vec3<u32>) {
    let id = tid.x;
    if (id >= arrayLength(&cloud)) { return; }
    let slot = u32(view.screen.w) + id;
    keys[slot] = vec2<u32>(0xffffffffu,0u);
    projected[slot] = Ellipse(vec4<f32>(0.0),vec4<f32>(0.0),vec4<f32>(0.0));
    let g = cloud[id];
    var alpha = g.center.w * view.tuning.x;
    if (alpha <= view.tuning.y) { return; }
    let pos = view.modelView * vec4<f32>(g.center.xyz,1.0);
    let clip = view.projection * pos;
    if (clip.w <= 0.0 || abs(clip.z) > clip.w) { return; }
    let center = clip.xyz / clip.w;
    let halfSize = view.screen.xy;
    let factor = halfSize * (view.tuning.z / clip.w);
    let a = differential(g.axisX.xyz,center.xy,factor);
    let b = differential(g.axisY.xyz,center.xy,factor);
    let c = differential(g.axisZ.xyz,center.xy,factor);
    let x = vec3<f32>(a.x,b.x,c.x);
    let y = vec3<f32>(a.y,b.y,c.y);
    let xx = dot(x,x);
    let xy = dot(x,y);
    let yy = dot(y,y);
    let smoothVariance = 0.3;
    let halfTrace = 0.5 * (xx+yy);
    let major = halfTrace + length(vec2<f32>(0.5*(xx-yy),xy));
    // Gram determinant via cross product retains the minor axis of thin, tilted ellipses.
    let normal = cross(x,y);
    let minor = min(major, dot(normal,normal) / max(major,1e-20));
    let variance = vec2<f32>(major,minor) + vec2<f32>(smoothVariance);
    if (view.bands.w != 0u) {
        alpha *= sqrt((major / variance.x) * (minor / variance.y));
    }
    if (alpha <= view.tuning.y) { return; }
    let extent = sqrt(2.0 * log(alpha / view.tuning.y));
    let sigma = sqrt(variance);
    let radii = min(sigma * extent,vec2<f32>(view.tuning.w));
    if (radii.x < view.screen.z) { return; }
    var v = vec2<f32>(major-yy,xy);
    if (yy > xx) { v = vec2<f32>(xy,major-xx); }
    if (dot(v,v) < 1e-20) { v = vec2<f32>(1.0,0.0); }
    let unit = normalize(v);
    let u = unit * radii.x / halfSize;
    let w = vec2<f32>(-unit.y,unit.x) * radii.y / halfSize;
    let clipped = sigma.x * extent > view.tuning.w;
    let bounds = select(sqrt(u*u+w*w),abs(u)+abs(w),clipped);
    if (any(abs(center.xy) > vec2<f32>(1.0)+bounds)) { return; }

    // Limit the rasterized area without shrinking the Gaussian itself. Normal ellipses
    // use precomputed NDC offsets. A negative support stores the pixel cap instead.
    let support = select(extent,-view.tuning.w,clipped);
    let basis = select(vec4<f32>(u,w),vec4<f32>(unit*extent,sigma),clipped);
    projected[slot] = Ellipse(vec4<f32>(center,support),basis,vec4<f32>(radiance(id,g),alpha));
    // Ascending signed view Z = back to front, independent of reversed depth.
    let bits = bitcast<u32>(pos.z);
    let key = bits ^ select(0x80000000u,0xffffffffu,(bits & 0x80000000u)!=0u);
    keys[slot] = vec2<u32>(key,slot);
}`
    );
}

export const projectPass = projection(false);
export const projectRangePass = projection(true);

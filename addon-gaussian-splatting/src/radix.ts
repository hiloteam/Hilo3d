import { ComputeKernel, ComputeRenderPass, ComputeShader, type ComputeShaderBinding } from 'hilo3d';

// One thread per key, one workgroup per block. In each of four stable LSD passes an
// exclusive sum across blocks and a rank within the block determine a unique destination.
// Only the local histogram and bit masks need atomics. Neither defines tie order.
export const BLOCK = 256;

export function compute(
    label: string,
    bindings: readonly ComputeShaderBinding[],
    source: string
): ComputeRenderPass {
    const shader = new ComputeShader({ label, source, bindings, workgroupSize: [BLOCK] });
    return new ComputeRenderPass(new ComputeKernel({ shader, label }));
}

export function input(name: string, binding: number): ComputeShaderBinding {
    return { name, group: 0, binding, kind: 'read-only-storage-buffer' };
}

export function output(name: string, binding: number): ComputeShaderBinding {
    return { name, group: 0, binding, kind: 'storage-buffer', access: 'write-discard' };
}

export function uniform(name: string, binding: number): ComputeShaderBinding {
    return { name, group: 0, binding, kind: 'uniform-buffer' };
}

const digit = `
@group(0) @binding(0) var<uniform> shift: vec4<u32>;
@group(0) @binding(1) var<storage, read> keys: array<vec2<u32>>;
fn bucket(key: u32) -> u32 {
    return (key >> shift.x) & 255u;
}
`;

export const histogramPass = compute(
    'Gaussian radix histogram',
    [uniform('shift', 0), input('keys', 1), output('counts', 2)],
    `${digit}
@group(0) @binding(2) var<storage, read_write> counts: array<u32>;
var<workgroup> bins: array<atomic<u32>, 256>;

@compute @workgroup_size(256)
fn main(@builtin(global_invocation_id) id: vec3<u32>, @builtin(local_invocation_index) lane: u32,
        @builtin(workgroup_id) block: vec3<u32>, @builtin(num_workgroups) groups: vec3<u32>) {
    if (id.x < arrayLength(&keys)) {
        let key = keys[id.x].x;
        if (key != 0xffffffffu) {
            atomicAdd(&bins[bucket(key)], 1u);
        }
    }
    workgroupBarrier();
    counts[lane * groups.x + block.x] = atomicLoad(&bins[lane]);
}`
);

const scan = `
var<workgroup> sums: array<u32, 256>;
fn exclusive(lane: u32, value: u32) -> u32 {
    sums[lane] = value;
    workgroupBarrier();
    for (var stride = 1u; stride < 256u; stride *= 2u) {
        let next = sums[lane] + select(0u, sums[(lane - stride) & 255u], lane >= stride);
        workgroupBarrier();
        sums[lane] = next;
        workgroupBarrier();
    }
    return sums[lane] - value;
}
`;

// Each bucket has one independent workgroup, including when the cloud spans >256 blocks.
export const prefixPass = compute(
    'Gaussian radix block offsets',
    [
        { name: 'counts', group: 0, binding: 0, kind: 'storage-buffer', access: 'read-write' },
        output('totals', 1)
    ],
    `${scan}
@group(0) @binding(0) var<storage, read_write> counts: array<u32>;
@group(0) @binding(1) var<storage, read_write> totals: array<u32>;

@compute @workgroup_size(256)
fn main(@builtin(local_invocation_index) lane: u32, @builtin(workgroup_id) bin: vec3<u32>) {
    let blocks = arrayLength(&counts) / 256u;
    let first = bin.x * blocks + lane * blocks / 256u;
    let end = bin.x * blocks + (lane + 1u) * blocks / 256u;
    var sum = 0u;
    for (var i = first; i < end; i++) { sum += counts[i]; }
    var offset = exclusive(lane, sum);
    for (var i = first; i < end; i++) {
        let n = counts[i];
        counts[i] = offset;
        offset += n;
    }
    if (lane == 255u) { totals[bin.x] = offset; }
}`
);

export const basesPass = compute(
    'Gaussian radix bucket offsets and indirect count',
    [input('totals', 0), output('bases', 1), output('args', 2)],
    `${scan}
@group(0) @binding(0) var<storage, read> totals: array<u32>;
@group(0) @binding(1) var<storage, read_write> bases: array<u32>;
@group(0) @binding(2) var<storage, read_write> args: array<u32>;

@compute @workgroup_size(256)
fn main(@builtin(local_invocation_index) lane: u32) {
    let n = totals[lane];
    let start = exclusive(lane, n);
    bases[lane] = start;
    if (lane == 255u) {
        let visible = start + n;
        bases[256u] = visible;
        args[0] = 6u;
        args[1] = visible;
        args[2] = 0u;
        args[3] = 0u;
        args[4] = 0u;
    }
}`
);

export const scatterPass = compute(
    'Gaussian radix stable scatter',
    [
        uniform('shift', 0),
        input('keys', 1),
        input('offsets', 2),
        input('bases', 3),
        output('sorted', 4)
    ],
    `${digit}
@group(0) @binding(2) var<storage, read> offsets: array<u32>;
@group(0) @binding(3) var<storage, read> bases: array<u32>;
@group(0) @binding(4) var<storage, read_write> sorted: array<vec2<u32>>;
var<workgroup> masks: array<atomic<u32>, 2048>;

@compute @workgroup_size(256)
fn main(@builtin(global_invocation_id) id: vec3<u32>, @builtin(local_invocation_index) lane: u32,
        @builtin(workgroup_id) block: vec3<u32>, @builtin(num_workgroups) groups: vec3<u32>) {
    var pair = vec2<u32>(0xffffffffu, 0u);
    if (id.x < arrayLength(&keys)) { pair = keys[id.x]; }
    let bin = bucket(pair.x);
    let word = lane >> 5u;
    let bit = 1u << (lane & 31u);
    let base = bin * 8u;
    if (pair.x != 0xffffffffu) {
        atomicOr(&masks[base + word], bit);
    }
    workgroupBarrier();
    // Explicitly initialize the compacted tail as well as all live records (write-discard).
    if (id.x >= bases[256u] && id.x < arrayLength(&keys)) {
        sorted[id.x] = vec2<u32>(0xffffffffu, 0u);
    }
    if (pair.x == 0xffffffffu) { return; }
    var rank = countOneBits(atomicLoad(&masks[base + word]) & (bit - 1u));
    for (var i = 0u; i < word; i++) {
        rank += countOneBits(atomicLoad(&masks[base + i]));
    }
    let destination = bases[bin] + offsets[bin * groups.x + block.x] + rank;
    sorted[destination] = pair;
}`
);

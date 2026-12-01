import * as H from '../src/Hilo3d';

export type PennantMode = 'vertex' | 'compute';

// Two-joint strip, one morph channel. W stores joint 1's weight. Each posed vertex
// contains current/previous positions and current normal/tangent, each a 16-byte lane.
const rest = new Float32Array([
    -0.65, -0.5, 0, 0, 0.28, -0.5, 0, 0.85, -0.65, 0.38, 0, 0, 0.28, -0.5, 0, 0.85, 0.28, 0.38, 0,
    0.85, -0.65, 0.38, 0, 0
]);
export const pennantVertexCount = rest.length / 4;
export function createPennantRest(context: H.RenderPipelineCreateContext): H.StorageBuffer {
    return context.createStorageBuffer({
        label: 'Pennant rest pose',
        byteLength: rest.byteLength,
        usage: ['storage', 'copy-destination'],
        initialData: rest
    });
}

function readBuffer(name: string, binding: number): H.ComputeShaderBinding {
    return { name, group: 0, binding, kind: 'read-only-storage-buffer' };
}

export const pennantDeformPass = new H.ComputeRenderPass(
    new H.ComputeKernel({
        shader: new H.ComputeShader({
            label: 'Two-joint skin and morph',
            workgroupSize: [32],
            source: `
@group(0) @binding(0) var<storage, read> restPose: array<vec4<f32>>;
@group(0) @binding(1) var<storage, read> palette: array<vec4<f32>>;
@group(0) @binding(2) var<storage, read_write> deformed: array<vec4<f32>>;
fn readJoint(i: u32) -> mat4x4<f32> {
    return mat4x4<f32>(palette[i], palette[i+1], palette[i+2], palette[i+3]);
}
@compute @workgroup_size(32)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
    if (id.x >= arrayLength(&restPose)) { return; }
    let vertex = restPose[id.x];
    let weight = vertex.w;
    let currentJoint = readJoint(0);
    let previousJoint = readJoint(4);
    let morphDelta = vec3<f32>(0.0, 0.14 * weight, 0.0);
    let current = vec4<f32>(vertex.xyz + palette[8].x * morphDelta, 1.0);
    let previous = vec4<f32>(vertex.xyz + palette[8].y * morphDelta, 1.0);
    let normal = vec4<f32>(0.0, 0.0, 1.0, 0.0);
    let tangent = vec4<f32>(1.0, 0.0, 0.0, 0.0);
    let base = id.x * 4;
    deformed[base] = mix(current, currentJoint * current, weight);
    deformed[base+1] = mix(previous, previousJoint * previous, weight);
    deformed[base+2] = mix(normal, currentJoint * normal, weight);
    deformed[base+3] = mix(tangent, currentJoint * tangent, weight);
}`,
            bindings: [
                readBuffer('restPose', 0),
                readBuffer('palette', 1),
                {
                    name: 'deformed',
                    group: 0,
                    binding: 2,
                    kind: 'storage-buffer',
                    access: 'write-discard'
                }
            ]
        })
    })
);

// The reference performs the same linear blend and morph in the vertex stage on each draw.
const referenceVertex = `
layout(std430) readonly buffer Rest { vec4 words[]; } restPose;
layout(std430) readonly buffer Animation { vec4 words[]; } palette;
mat4 bone(int i) {
    return mat4(palette.words[i], palette.words[i+1], palette.words[i+2], palette.words[i+3]);
}
void main() {
    vec4 rest = restPose.words[gl_VertexID];
    vec3 morphDelta = vec3(0.0, 0.14 * rest.w, 0.0);
    vec4 current = vec4(rest.xyz + palette.words[8].x * morphDelta, 1.0);
    vec4 previous = vec4(rest.xyz + palette.words[8].y * morphDelta, 1.0);
    current = mix(current, bone(0) * current, rest.w);
    previous = mix(previous, bone(4) * previous, rest.w);
    vec3 normal = mix(vec3(0,0,1), mat3(bone(0)) * vec3(0,0,1), rest.w);
    vec3 tangent = mix(vec3(1,0,0), mat3(bone(0)) * vec3(1,0,0), rest.w);`;
const cachedVertex = `
layout(std430) readonly buffer Posed { vec4 words[]; } deformed;
layout(std430) readonly buffer Animation { vec4 words[]; } palette;
void main() {
    uint i = uint(gl_VertexID) * 4u;
    vec4 current = deformed.words[i];
    vec4 previous = deformed.words[i+1u];
    vec3 normal = deformed.words[i+2u].xyz;
    vec3 tangent = deformed.words[i+3u].xyz;`;

export function pennantPass(
    compute: boolean,
    view: 'depth' | 'motion' | 'color'
): H.GPUDrivenRenderPass {
    const buffers = compute ? ['deformed', 'palette'] : ['restPose', 'palette'];
    return new H.GPUDrivenRenderPass({
        name: `Pennant ${view}`,
        pipelineState: {
            ...H.DEFAULT_MATERIAL_PIPELINE_STATE,
            cullMode: 'none',
            depthTest: true,
            depthWrite: view === 'depth',
            depthCompare: 'less-equal'
        },
        shader: new H.StorageGraphicsShader({
            vertexSource: `#version 310 es
precision highp float;
out vec3 signal;
${compute ? cachedVertex : referenceVertex}
    mat4 mvp = mat4(palette.words[9], palette.words[10], palette.words[11], palette.words[12]);
    gl_Position = mvp * current;
    ${
        view === 'motion'
            ? `mat4 oldMvp = mat4(palette.words[13], palette.words[14], palette.words[15], palette.words[16]);
    vec4 oldClip = oldMvp * previous;
    vec2 velocity = gl_Position.xy / max(gl_Position.w, 0.0001) - oldClip.xy / max(oldClip.w, 0.0001);
    signal = vec3(velocity, 0.0) * 0.4 + 0.5;`
            : 'signal = vec3(0.92, 0.33, 0.08) * (0.45 + 0.4 * normal.z + 0.15 * tangent.y);'
    }
}`,
            fragmentSource: `#version 310 es
precision highp float;
${view === 'depth' ? 'void main(){}' : 'in vec3 signal;\nlayout(location=0) out vec4 color;\nvoid main(){color=vec4(signal,1.0);}'}`,
            bindings: buffers.map((name, binding) => ({
                name,
                group: 0,
                binding,
                kind: 'read-only-storage-buffer'
            }))
        })
    });
}

class BufferParameter {
    buffer!: H.RenderGraphBufferHandle;
}
class AttachmentParameter {
    texture!: H.RenderGraphTextureHandle;
    readonly loadOp = 'load';
    readonly storeOp = 'store';
}
class DepthAttachment {
    texture!: H.RenderGraphTextureHandle;
    readonly depthLoadOp = 'load';
    readonly depthStoreOp = 'store';
}
class PennantParameters {
    readonly source = new BufferParameter();
    readonly palette = new BufferParameter();
    readonly output = new BufferParameter();
    readonly vertices = new BufferParameter();
    readonly color = new AttachmentParameter();
    readonly depth = new DepthAttachment();
    readonly dispatch = {
        buffers: [this.source, this.palette, this.output],
        textures: [],
        dispatch: { x: 1 }
    };
    readonly depthDraw = {
        buffers: [this.vertices, this.palette],
        draw: { kind: 'draw' as const, vertexCount: pennantVertexCount },
        colorAttachments: [],
        depthStencilAttachment: this.depth
    };
    readonly colorDraw = { ...this.depthDraw, colorAttachments: [this.color] };
}

function packJoint(target: Float32Array, offset: number, angle: number): void {
    const c = Math.cos(angle),
        s = Math.sin(angle);
    const flap = 0.6 * angle;
    target[offset] = c * Math.cos(flap);
    target[offset + 1] = s * Math.cos(flap);
    target[offset + 2] = -Math.sin(flap);
    target[offset + 4] = -0.75 * s;
    target[offset + 5] = 0.75 * c;
    target[offset + 8] = c * Math.sin(flap);
    target[offset + 9] = s * Math.sin(flap);
    target[offset + 10] = Math.cos(flap);
    target[offset + 12] = 0.2 * angle;
    target[offset + 15] = 1;
}

/** One posed strip on an authored attachment, shared by the depth and display pass. */
class PennantRuntime {
    readonly #source: H.StorageBuffer;
    readonly #palette: H.StorageBuffer;
    readonly #words = new Float32Array(17 * 4);
    readonly #parameters = new H.RenderPassParameterPool(() => new PennantParameters());
    readonly #depth: H.GPUDrivenRenderPass;
    readonly #color: H.GPUDrivenRenderPass;
    constructor(
        context: H.RenderPipelineCreateContext,
        private readonly compute: boolean,
        motion: boolean
    ) {
        this.#depth = pennantPass(compute, 'depth');
        this.#color = pennantPass(compute, motion ? 'motion' : 'color');
        this.#source = createPennantRest(context);
        try {
            this.#palette = context.createStorageBuffer({
                label: 'Pennant joints and projection',
                byteLength: this.#words.byteLength,
                usage: ['storage', 'copy-destination']
            });
        } catch (error) {
            this.#source.destroy();
            throw error;
        }
    }
    record(
        ctx: H.RenderPipelineContext,
        color: H.RenderGraphTextureHandle,
        depth: H.RenderGraphTextureHandle,
        angle: number,
        previous: number,
        projection: H.Matrix4,
        previousProjection: H.Matrix4
    ): void {
        packJoint(this.#words, 0, angle);
        packJoint(this.#words, 16, previous);
        this.#words[32] = angle;
        this.#words[33] = previous;
        projection.toArray(this.#words, 36);
        previousProjection.toArray(this.#words, 52);
        ctx.writeStorageBuffer(this.#palette, 0, this.#words);
        const p = ctx.acquirePassParameters(this.#parameters);
        p.source.buffer = ctx.graph.importStorageBuffer(this.#source);
        p.palette.buffer = ctx.graph.importStorageBuffer(this.#palette);
        p.vertices.buffer = p.source.buffer;
        if (this.compute) {
            p.output.buffer = ctx.graph.createBuffer('Pennant posed vertices', {
                byteLength: 64 * pennantVertexCount
            });
            ctx.graph.addPass(pennantDeformPass, p.dispatch);
            p.vertices.buffer = p.output.buffer;
        }
        p.color.texture = color;
        p.depth.texture = depth;
        ctx.graph.addPass(this.#depth, p.depthDraw);
        ctx.graph.addPass(this.#color, p.colorDraw);
    }
    destroy(): void {
        this.#source.destroy();
        this.#palette.destroy();
    }
}

/** Opt-in route experiment. The viewport supplies the attachment only after scene installation. */
export class PennantComparison implements H.ForwardRenderPipelineFeature {
    readonly name = 'Character deformation comparison';
    readonly injectionPoint = 'before-transparent';
    readonly requirements: H.ForwardRenderFeatureRequirements;
    anchor: H.Node | null = null;
    elapsed = 0;

    constructor(
        readonly mode: PennantMode,
        readonly motion: boolean
    ) {
        this.requirements = {
            sampledSceneColor: false,
            sampledDepth: false,
            requiredCapabilities:
                mode === 'compute' ? ['storage-buffer', 'compute-pass'] : ['storage-buffer']
        };
    }
    create(context: H.RenderPipelineCreateContext): H.ForwardRenderPipelineFeatureRuntime {
        const runtime = new PennantRuntime(context, this.mode === 'compute', this.motion);
        const projection = new H.Matrix4();
        const previousProjection = new H.Matrix4();
        let previous = 0;
        let pending = 0;
        let pendingFrame = -1;
        let previousAnchor: H.Node | null = null;
        let pendingAnchor: H.Node | null = null;
        let previousCamera: H.Camera | null = null;
        let pendingCamera: H.Camera | null = null;
        return {
            record: ctx => {
                const anchor = this.anchor;
                if (!anchor || !ctx.resources.color || !ctx.resources.depth) return;
                for (let n: H.Node | null = anchor; n; n = n.parent) if (!n.visible) return;
                const pipeline = ctx.pipeline;
                if (!pipeline.camera.isLayerVisible(anchor)) return;
                if (pendingFrame === pipeline.frameIndex)
                    throw new Error('The pennant comparison supports one view per frame');
                pipeline.camera.getModelProjectionMatrix(anchor, projection);
                pending = 0.75 * Math.sin(4 * this.elapsed);
                pendingAnchor = anchor;
                pendingCamera = pipeline.camera;
                const valid = previousAnchor === anchor && previousCamera === pipeline.camera;
                runtime.record(
                    pipeline,
                    ctx.resources.color,
                    ctx.resources.depth,
                    pending,
                    valid ? previous : pending,
                    projection,
                    valid ? previousProjection : projection
                );
                pendingFrame = pipeline.frameIndex;
            },
            frameSubmitted(index): void {
                if (index === pendingFrame) {
                    previous = pending;
                    previousProjection.copy(projection);
                    previousAnchor = pendingAnchor;
                    previousCamera = pendingCamera;
                } else {
                    previousAnchor = null;
                    previousCamera = null;
                }
                pendingFrame = -1;
            },
            frameDiscarded(): void {
                pendingFrame = -1;
            },
            destroy(): void {
                runtime.destroy();
            }
        };
    }
}

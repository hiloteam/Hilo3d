import { DEFAULT_MATERIAL_PIPELINE_STATE } from '../../material/MaterialDefinition';
import Shader from '../../shader/Shader';
import type UniformBuffer from '../UniformBuffer';
import { FullscreenRenderPass } from '../pipeline/passes/FullscreenRenderPass';
import type {
    RenderGraphTextureHandle,
    RenderPipelineColorAttachment,
    RenderPipelineDepthStencilAttachment
} from '../pipeline/ScriptableRenderGraph';

/** Bottom-left geometry UV. Every sampler explicitly converts at the fragment lookup. */
const vertex = `#version 300 es
out vec2 v_screen;
void main(){
    v_screen=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
    gl_Position=vec4(v_screen*2.0-1.0,0.0,1.0);
}`;

/** @internal One parameter-pool slot per invocation, including its independent uniform snapshot. */
export class OutdoorPass {
    readonly pass: FullscreenRenderPass;
    readonly inputTextures: RenderGraphTextureHandle[] = [];
    readonly colorAttachments: RenderPipelineColorAttachment[] = [];
    depthStencilAttachment?: RenderPipelineDepthStencilAttachment;

    constructor(
        name: string,
        fragment: string,
        readonly block: UniformBuffer,
        depth = false
    ) {
        this.pass = new FullscreenRenderPass({
            name,
            shader: new Shader({ vs: vertex, fs: fragment }),
            uniformBuffers: [block],
            pipelineState: {
                ...DEFAULT_MATERIAL_PIPELINE_STATE,
                depthTest: false,
                depthWrite: depth,
                cullMode: 'none'
            }
        });
    }
    output(
        color: RenderGraphTextureHandle,
        depth?: RenderGraphTextureHandle,
        stencil = false
    ): void {
        this.colorAttachments[0] = {
            texture: color,
            loadOp: 'clear',
            storeOp: 'store',
            clearValue: { r: 0, g: 0, b: 0, a: 1 }
        };
        if (depth !== undefined)
            this.depthStencilAttachment = {
                texture: depth,
                depthLoadOp: 'clear',
                depthClearValue: 1,
                depthStoreOp: 'store',
                ...(stencil
                    ? { stencilLoadOp: 'clear', stencilStoreOp: 'store', stencilClearValue: 0 }
                    : {})
            };
    }
}
export function bounded(value: number, min: number, max: number, label: string): number {
    if (!Number.isFinite(value) || value < min || value > max)
        throw new RangeError(`${label} must be in [${String(min)}, ${String(max)}]`);
    return value;
}
export const fullHDR = {
    format: 'rgba16float',
    extent: { relativeTo: 'output', scale: 1 }
} as const;
export const hdrRequirements = {
    sampledSceneColor: true,
    sampledDepth: true,
    requiredTextureFormats: [
        { format: 'rgba16float', use: 'color-attachment' },
        { format: 'rgba16float', use: 'filterable-sampled' }
    ]
} as const;

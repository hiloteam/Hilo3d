import { SRP_PROTOCOL, type SRPWorkload } from '../../../benchmarks/srp/contract';
import OrthographicCamera from '../../../src/camera/OrthographicCamera';
import Mesh from '../../../src/core/Mesh';
import Node from '../../../src/core/Node';
import BoxGeometry from '../../../src/geometry/BoxGeometry';
import BasicMaterial from '../../../src/material/BasicMaterial';
import type MaterialInstance from '../../../src/material/MaterialInstance';
import PBRMaterial from '../../../src/material/PBRMaterial';
import Color from '../../../src/math/Color';
import type { RenderGraphTimelineSnapshot } from '../../../src/render/graph/RenderGraphTimeline';
import type { RenderPipelineFactory } from '../../../src/render/pipeline/RenderPipeline';
import { SceneRenderPass } from '../../../src/render/pipeline/passes/SceneRenderPass';

type SceneWorkload = Exclude<SRPWorkload, 'default' | 'postprocess' | 'custom'>;
const gridSize = 8;
const meshCount = gridSize * gridSize;
const unusedPassCount = 8;

interface SceneFixture {
    readonly scene: Node;
    readonly camera: OrthographicCamera;
    readonly pipeline?: RenderPipelineFactory;
    advance?(): void;
    checkFrame(timeline: RenderGraphTimelineSnapshot, draws: number): void;
    checkPixels(pixels: Uint8Array): void;
}

function rendererListPipeline(unusedLists: number): RenderPipelineFactory {
    return {
        name: 'SRP renderer lists',
        create: () => {
            const visible = new SceneRenderPass('Visible grid');
            const passes = Array.from(
                { length: unusedLists },
                (_, i) => new SceneRenderPass(`Unused grid ${String(i)}`)
            );
            passes.push(visible);
            return {
                name: visible.name,
                record(context): void {
                    const list = {
                        cullingResults: context.cull(),
                        queue: 'opaque',
                        sorting: 'none'
                    } as const;
                    for (const pass of passes) {
                        const texture =
                            pass === visible
                                ? context.graph.importOutput().color(0)
                                : context.graph.createTexture(pass.name, {
                                      format: 'rgba8unorm',
                                      extent: { relativeTo: 'output', scale: 1 }
                                  });
                        context.graph.addPass(pass, {
                            rendererList: context.createRendererList(list),
                            colorAttachments: [
                                {
                                    texture,
                                    loadOp: 'clear',
                                    storeOp: 'store',
                                    clearValue: context.clearColor
                                }
                            ]
                        });
                    }
                },
                destroy(): void {
                    // SceneRenderPass owns no device resources.
                }
            };
        }
    };
}

/** Sample the grid after GPU readback, outside all timing and allocation windows. */
function checkGridPixels(workload: SceneWorkload, swapped: boolean, pixels: Uint8Array): void {
    const { width, height } = SRP_PROTOCOL;
    const cell = height / gridSize;
    for (let row = 0; row < gridSize; row++) {
        for (let col = 0; col < gridSize; col++) {
            const left = (width - height) / 2 + col * cell;
            let red = 0;
            let green = 0;
            for (let y = row * cell; y < (row + 1) * cell; y++) {
                for (let x = left; x < left + cell; x++) {
                    const offset = (y * width + x) * 4;
                    const r = pixels[offset] ?? 0;
                    const g = pixels[offset + 1] ?? 0;
                    if (r > g + 80) red++;
                    if (g > r + 80) green++;
                }
            }
            const wire = workload === 'shared-wireframe' && col % 2 === 1;
            const masked = workload === 'material-cutoffs' && col % 2 === (swapped ? 0 : 1);
            const area = cell * cell;
            if (wire && green > 0 && green < area / 6 && red === 0) continue;
            if (masked && red === 0 && green === 0) continue;
            if (!wire && !masked && red >= area / 4 && green === 0) continue;
            throw new Error(
                `${workload} has unexpected pixels in cell (${String(col)}, ${String(row)})`
            );
        }
    }
}

export function createSRPSceneWorkload(workload: SceneWorkload): SceneFixture {
    const scene = new Node();
    const halfWidth = (gridSize * SRP_PROTOCOL.width) / SRP_PROTOCOL.height / 2;
    const camera = new OrthographicCamera({
        left: -halfWidth,
        right: halfWidth,
        top: gridSize / 2,
        bottom: -gridSize / 2,
        near: 0.1,
        far: 20
    }).setPosition(0, 0, 7);
    const geometry = new BoxGeometry({ width: 0.7, height: 0.7, depth: 0.7 });
    const isList = workload === 'renderer-list' || workload === 'renderer-list-culled';
    const unusedLists = workload === 'renderer-list-culled' ? unusedPassCount : 0;
    const addBox = (i: number, material: MaterialInstance): Mesh =>
        new Mesh({ geometry, material })
            .setPosition(
                (i % gridSize) + 0.5 - gridSize / 2,
                gridSize / 2 - Math.floor(i / gridSize) - 0.5,
                0
            )
            .addTo(scene);
    let swapped = false;
    let advance: (() => void) | undefined;
    if (workload === 'material-cutoffs') {
        const pairs: [Mesh, Mesh][] = [];
        const mask = (cutoff: number): PBRMaterial =>
            new PBRMaterial({
                unlit: true,
                baseColor: new Color(1, 0, 0, 0.5),
                coverage: { mode: 'mask', cutoff }
            });
        for (let i = 0; i < meshCount; i += 2) {
            const cutoff = (i + 1) / (2 * meshCount);
            pairs.push([addBox(i, mask(cutoff)), addBox(i + 1, mask(0.5 + cutoff))]);
        }
        advance = (): void => {
            for (const [left, right] of pairs) {
                const material = left.material;
                left.material = right.material;
                right.material = material;
            }
            swapped = !swapped;
        };
    } else {
        const solid = new BasicMaterial({
            lightType: 'NONE',
            diffuse: new Color(1, 0, 0),
            ...(isList ? { state: { depthTest: false, depthWrite: false } } : {})
        });
        const wire =
            workload === 'shared-wireframe'
                ? new BasicMaterial({
                      lightType: 'NONE',
                      diffuse: new Color(0, 1, 0),
                      state: { wireframe: true }
                  })
                : solid;
        for (let i = 0; i < meshCount; i++) addBox(i, i % 2 === 0 ? solid : wire);
    }
    return {
        scene,
        camera,
        ...(isList ? { pipeline: rendererListPipeline(unusedLists) } : {}),
        ...(advance ? { advance } : {}),
        checkFrame(timeline, draws): void {
            if (draws !== meshCount)
                throw new Error(
                    `${workload} submitted ${String(draws)} draws, expected ${String(meshCount)}`
                );
            if (isList) {
                if (
                    timeline.passes.length !== 1 ||
                    timeline.passes[0]?.name !== 'Visible grid' ||
                    timeline.resources.some(resource => resource.origin === 'transient') ||
                    timeline.memory.physicalBytes !== 0
                ) {
                    throw new Error(
                        `${workload} did not compile the expected live list and unused targets`
                    );
                }
            }
        },
        checkPixels(pixels): void {
            checkGridPixels(workload, swapped, pixels);
        }
    };
}

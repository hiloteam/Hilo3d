import { MAX_SCENE_LIGHTING_CELLS } from './cell-lighting-selection';
import { isBakeSource, type SceneLightingCell } from './cell-lighting';
import type { SceneDocument } from './scene';

interface LightingActions {
    edit(update: (scene: SceneDocument) => void, message: string): void;
    bake: () => void;
    showProbes: boolean;
    setShowProbes(value: boolean): void;
}

const expanded = new Set<string>();

function requireCell(scene: SceneDocument, id: string): SceneLightingCell {
    const cell = scene.lightingCells?.[id];
    if (!cell) throw new Error('The lighting cell no longer exists.');
    return cell;
}

/** Scene settings own local boundaries, static source membership and explicit rebakes. */
export function renderCellLightingInspector(
    root: HTMLElement,
    scene: SceneDocument,
    actions: LightingActions
): void {
    const section = document.createElement('section');
    section.className = 'property-section component-panel';
    const heading = document.createElement('h3');
    heading.textContent = 'Baked cell lighting';
    section.append(heading);
    const entries = Object.entries(scene.lightingCells ?? {});
    function button(label: string, action: () => void): HTMLButtonElement {
        const el = document.createElement('button');
        el.textContent = label;
        el.type = 'button';
        el.addEventListener('click', action);
        return el;
    }
    for (const [id, cell] of entries) {
        const details = document.createElement('details');
        details.className = 'component-section';
        details.open = expanded.has(id);
        details.ontoggle = () => {
            if (!details.isConnected) return;
            if (details.open) expanded.add(id);
            else expanded.delete(id);
        };
        const summary = document.createElement('summary');
        summary.textContent = id;
        details.append(summary);
        const fields = document.createElement('div');
        fields.className = 'component-fields';
        for (const key of ['min', 'max', 'sky'] as const) {
            const label = document.createElement('label');
            label.textContent = {
                min: 'Minimum · XYZ (m)',
                max: 'Maximum · XYZ (m)',
                sky: 'Sky · linear RGB'
            }[key];
            const input = document.createElement('input');
            input.value = cell[key].join(', ');
            input.setAttribute('aria-label', `${id} ${key}`);
            input.onchange = () => {
                actions.edit(next => {
                    const value = input.value
                        .trim()
                        .split(/[\s,]+/u)
                        .map(Number);
                    const [x, y, z] = value;
                    if (
                        value.length !== 3 ||
                        x === undefined ||
                        y === undefined ||
                        z === undefined ||
                        !value.every(Number.isFinite)
                    )
                        throw new Error('Enter three finite numbers.');
                    requireCell(next, id)[key] = [x, y, z];
                }, 'Lighting cell updated');
            };
            label.append(input);
            fields.append(label);
        }
        const label = document.createElement('label');
        label.textContent = 'Static sources';
        const sources = document.createElement('select');
        sources.multiple = true;
        sources.setAttribute('aria-label', `${id} static sources`);
        const occupied = new Set(
            entries.filter(([other]) => other !== id).flatMap(([, item]) => item.nodes)
        );
        for (const [nodeId, node] of Object.entries(scene.nodes))
            if (isBakeSource(node) && !occupied.has(nodeId)) {
                sources.add(
                    new Option(
                        `${node.name} · ${nodeId}`,
                        nodeId,
                        false,
                        cell.nodes.includes(nodeId)
                    )
                );
            }
        sources.onchange = () => {
            actions.edit(next => {
                requireCell(next, id).nodes = Array.from(
                    sources.selectedOptions,
                    option => option.value
                );
            }, 'Static lighting sources updated');
        };
        label.append(sources);
        fields.append(label);
        const status = document.createElement('output');
        status.textContent = cell.baked
            ? `${cell.baked.asset.dimensions.join(' × ')} probes · ${String(
                  cell.baked.asset.lightmaps.length
              )} lightmaps`
            : 'Unbaked';
        fields.append(
            status,
            button('Remove cell', () => {
                actions.edit(next => {
                    if (!next.lightingCells) return;
                    Reflect.deleteProperty(next.lightingCells, id);
                    if (!Object.keys(next.lightingCells).length) delete next.lightingCells;
                }, 'Lighting cell removed');
            })
        );
        details.append(fields);
        section.append(details);
    }
    if (entries.length < MAX_SCENE_LIGHTING_CELLS)
        section.append(
            button('Add lighting cell', () => {
                actions.edit(next => {
                    const cells = (next.lightingCells ??= {});
                    let suffix = 1;
                    while (Object.hasOwn(cells, `cell-${String(suffix)}`)) suffix++;
                    const id = `cell-${String(suffix)}`;
                    const previous = Object.values(cells).sort((a, b) => b.max[0] - a.max[0])[0];
                    const cell: SceneLightingCell = {
                        min: [-4, 0, -4],
                        max: [4, 4, 4],
                        sky: [0.15, 0.18, 0.21],
                        nodes: []
                    };
                    if (previous) {
                        cell.min = [previous.max[0], previous.min[1], previous.min[2]];
                        cell.max = [
                            2 * previous.max[0] - previous.min[0],
                            previous.max[1],
                            previous.max[2]
                        ];
                    }
                    cells[id] = cell;
                }, 'Lighting cell added');
            })
        );
    if (entries.length) section.append(button('Rebake changed cells', actions.bake));
    if (entries.length) {
        const label = document.createElement('label');
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = actions.showProbes;
        input.onchange = () => {
            actions.setShowProbes(input.checked);
        };
        label.append(input, ' Show active probes and cell bounds');
        section.append(label);
    }
    root.append(section);
}

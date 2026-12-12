import * as H from '../../src/Hilo3d';
import { createLumenRoundedBox } from './lumenGeometry';
import { loadDefaultEnvironmentMaps } from './defaultEnvironment';
import { createPianoMagicEffects } from './pianoMagicEffects';
import { createPianoNebula } from './pianoNebula';

const WHITE_PITCHES = new Set([0, 2, 4, 5, 7, 9, 11]);
export const pianoNotes = Array.from({ length: 37 }, (_, index) => index + 48);
export function isWhiteNote(midi: number): boolean {
    return WHITE_PITCHES.has(midi % 12);
}
export function noteName(midi: number): string {
    return `${['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][midi % 12] ?? 'C'}${String(Math.floor(midi / 12) - 1)}`;
}

/** The case, open rim, lid and binding follow the same curved grand-piano outline. */
function pianoBodyGeometry(thickness: number, part: 'case' | 'rim' | 'lid' = 'case'): H.Geometry {
    const outline: [number, number][] = [
        [-2.85, 1.38],
        [2.85, 1.38],
        [2.85, 0.1]
    ];
    const curve = (
        a: readonly [number, number],
        b: readonly [number, number],
        c: readonly [number, number],
        d: readonly [number, number]
    ): void => {
        for (let step = 1; step <= 20; step++) {
            const t = step / 20,
                s = 1 - t;
            outline.push([
                s ** 3 * a[0] + 3 * s * s * t * b[0] + 3 * s * t * t * c[0] + t ** 3 * d[0],
                s ** 3 * a[1] + 3 * s * s * t * b[1] + 3 * s * t * t * c[1] + t ** 3 * d[1]
            ]);
        }
    };
    curve([2.85, 0.1], [2.9, -1.4], [0.7, -1.9], [0.4, -3.2]);
    curve([0.4, -3.2], [-0.3, -4.8], [-2.85, -4.5], [-2.85, -2.8]);
    const vertices: number[] = [],
        normals: number[] = [],
        indices: number[] = [];
    const triangle = (a: number[], b: number[], c: number[], normal: readonly number[]): void => {
        const base = vertices.length / 3;
        vertices.push(...a, ...b, ...c);
        normals.push(...normal, ...normal, ...normal);
        indices.push(base, base + 1, base + 2);
    };
    const bevel = Math.min(0.04, thickness * 0.24);
    const profiles: readonly (readonly [number, number])[] = [
        [0.992, thickness / 2],
        [1, thickness / 2 - bevel],
        [1, -thickness / 2 + bevel],
        [0.992, -thickness / 2]
    ];
    for (const [index, a] of outline.entries()) {
        const b = outline[(index + 1) % outline.length];
        if (!b) continue;
        const dx = b[0] - a[0],
            dz = b[1] - a[1],
            length = Math.hypot(dx, dz);
        if (part === 'rim') {
            const h = thickness / 2;
            const ai = [a[0] * 0.958, h, a[1] * 0.958];
            const bi = [b[0] * 0.958, h, b[1] * 0.958];
            const ao = [a[0] * 0.992, h, a[1] * 0.992];
            const bo = [b[0] * 0.992, h, b[1] * 0.992];
            const bottomA = [a[0] * 0.958, -h, a[1] * 0.958];
            const bottomB = [b[0] * 0.958, -h, b[1] * 0.958];
            const inside = [dz / length, 0, -dx / length];
            triangle(ai, ao, bo, [0, 1, 0]);
            triangle(ai, bo, bi, [0, 1, 0]);
            triangle(ai, bi, bottomA, inside);
            triangle(bi, bottomB, bottomA, inside);
        } else {
            triangle(
                [-1, thickness / 2, -1],
                [a[0] * 0.992, thickness / 2, a[1] * 0.992],
                [b[0] * 0.992, thickness / 2, b[1] * 0.992],
                [0, 1, 0]
            );
            triangle(
                [-1, -thickness / 2, -1],
                [b[0] * 0.992, -thickness / 2, b[1] * 0.992],
                [a[0] * 0.992, -thickness / 2, a[1] * 0.992],
                [0, -1, 0]
            );
        }
        for (let segment = 0; segment < profiles.length - 1; segment++) {
            const upper = profiles[segment],
                lower = profiles[segment + 1];
            if (!upper || !lower) continue;
            const yNormal = segment === 0 ? 0.707 : segment === 2 ? -0.707 : 0;
            const side = segment === 1 ? 1 : 0.707;
            const normal = [(-dz / length) * side, yNormal, (dx / length) * side];
            const au = [a[0] * upper[0], upper[1], a[1] * upper[0]];
            const al = [a[0] * lower[0], lower[1], a[1] * lower[0]];
            const bu = [b[0] * upper[0], upper[1], b[1] * upper[0]];
            const bl = [b[0] * lower[0], lower[1], b[1] * lower[0]];
            triangle(au, al, bu, normal);
            triangle(al, bl, bu, normal);
        }
    }
    const geometry = new H.Geometry({
        vertices: new H.GeometryData(new Float32Array(vertices), 3),
        normals: new H.GeometryData(new Float32Array(normals), 3),
        indices: new H.GeometryData(new Uint16Array(indices), 1)
    });
    if (part === 'lid') {
        const uvs = new Float32Array((vertices.length / 3) * 2);
        for (let i = 0; i < vertices.length; i += 3) {
            uvs[(2 * i) / 3] = ((vertices[i] ?? 0) + 2.85) / 5.7;
            uvs[(2 * i) / 3 + 1] = ((vertices[i + 2] ?? 0) + 4.5) / 5.88;
        }
        geometry.uvs = new H.GeometryData(uvs, 2);
    }
    return geometry;
}

/** A star atlas baked once on the two lacquered faces, in the lid's local XZ plane. */
function createLidInlay(): H.Texture<HTMLCanvasElement> {
    const atlas = document.createElement('canvas');
    atlas.width = atlas.height = 1024;
    const brush = atlas.getContext('2d');
    if (brush) {
        const wash = brush.createLinearGradient(0, 0, 768, 1024);
        wash.addColorStop(0, '#080d22');
        wash.addColorStop(0.6, '#1b2950');
        wash.addColorStop(1, '#0a1021');
        brush.fillStyle = wash;
        brush.fillRect(0, 0, 1024, 1024);
        brush.fillStyle = '#c3e2ff';
        for (let i = 0; i < 260; i++) {
            const radius = 0.6 + (i % 5) * 0.35;
            brush.beginPath();
            brush.arc((i * 661) % 1024, (i * i * 29 + 217 * i) % 1024, radius, 0, Math.PI * 2);
            brush.fill();
        }
        brush.strokeStyle = '#dbb378';
        brush.lineWidth = 2.4;
        for (const radius of [235, 258, 412]) {
            brush.beginPath();
            brush.ellipse(498, 581, radius * 1.56, radius, -0.35, 0, Math.PI * 2);
            brush.stroke();
        }
        brush.fillStyle = '#ffdea2';
        for (const [x, y, r] of [
            [207, 294, 21],
            [277, 704, 38],
            [514, 598, 78],
            [689, 771, 24],
            [906, 562, 40]
        ] as const) {
            brush.beginPath();
            brush.moveTo(x - r, y);
            brush.quadraticCurveTo(x, y, x, y - 1.35 * r);
            brush.quadraticCurveTo(x, y, x + r, y);
            brush.quadraticCurveTo(x, y, x, y + 1.35 * r);
            brush.quadraticCurveTo(x, y, x - r, y);
            brush.fill();
        }
    }
    return new H.Texture({ image: atlas, minFilter: H.constants.LINEAR_MIPMAP_LINEAR });
}

interface PianoKey {
    readonly mesh: H.Mesh;
    readonly light: H.Mesh;
    readonly restY: number;
    readonly material: H.PBRMaterial;
    readonly glow: H.Color;
    level: number;
    energy: number;
    held: boolean;
}
export interface PianoScene {
    press(midi: number, velocity: number): void;
    release(midi: number): void;
    update(seconds: number, dt: number): void;
    setEffects(enabled: boolean): void;
    pick(x: number, y: number): number | null;
    dispose(): void;
}

export async function createPianoScene(
    stage: H.Stage,
    camera: H.PerspectiveCamera,
    signal: AbortSignal
): Promise<PianoScene> {
    const maps = await loadDefaultEnvironmentMaps();
    const textures: H.Texture<unknown>[] = [maps.diffuseEnvMap, maps.specularEnvMap];
    let brdfLUT: H.Texture;
    try {
        signal.throwIfAborted();
        brdfLUT = await new H.TextureLoader().load({
            src: new URL('../image/brdfLUT.png', import.meta.url).href
        });
        textures.push(brdfLUT);
        signal.throwIfAborted();
    } catch (error) {
        for (const texture of textures) texture.destroy();
        throw error;
    }
    const environment = {
        brdfLUT,
        diffuseEnvMap: { texture: maps.diffuseEnvMap, encoding: 'srgb' as const },
        specularEnvMap: { texture: maps.specularEnvMap, encoding: 'srgb' as const },
        diffuseEnvIntensity: 0.17,
        specularEnvIntensity: 0.4
    };
    const rounded = createLumenRoundedBox();
    const unitBox = new H.BoxGeometry();
    const sphere = new H.SphereGeometry({ radius: 1, widthSegments: 8, heightSegments: 6 });
    const root = new H.Node({ x: 1.1, rotationY: -4 });
    root.addTo(stage);
    const material = (color: number, metallic: number, roughness: number): H.PBRMaterial =>
        new H.PBRMaterial({
            baseColor: new H.Color().fromHEX(color),
            metallic,
            roughness,
            ...environment
        });
    const lacquer = material(0x08132a, 0.54, 0.17);
    lacquer.specularEnvIntensity = 0.54;
    const nickel = material(0x5272aa, 0.72, 0.24);
    const brass = material(0xe5945a, 0.7, 0.34);
    brass.specularEnvIntensity = 0.14;
    brass.emissionFactor.set(0.066, 0.034, 0.015, 1);
    const strings = material(0xa36130, 0.71, 0.35);
    strings.specularEnvIntensity = 0.12;
    strings.emissionFactor.set(0.033, 0.014, 0.006, 1);
    const wood = material(0x100b18, 0.12, 0.73);
    wood.specularEnvIntensity = 0.06;
    function box(
        parent: H.Node,
        x: number,
        y: number,
        z: number,
        w: number,
        h: number,
        d: number,
        surface: H.MaterialInstance,
        bevel = true
    ): H.Mesh {
        return new H.Mesh({
            geometry: bevel ? rounded : unitBox,
            material: surface,
            x,
            y,
            z,
            scaleX: w,
            scaleY: h,
            scaleZ: d
        }).addTo(parent);
    }
    const nebula = createPianoNebula(stage, camera);
    const magic = createPianoMagicEffects(stage, camera);
    // The raised rim surrounds the strings instead of covering them with a solid plate.
    new H.Mesh({ geometry: pianoBodyGeometry(0.48), material: lacquer, y: 2.25 }).addTo(root);
    new H.Mesh({
        geometry: pianoBodyGeometry(0.035),
        material: brass,
        y: 2.51,
        scaleX: 1.008,
        scaleZ: 1.008
    }).addTo(root);
    new H.Mesh({
        geometry: pianoBodyGeometry(0.045),
        material: wood,
        y: 2.54,
        scaleX: 0.985,
        scaleZ: 0.985
    }).addTo(root);
    new H.Mesh({ geometry: pianoBodyGeometry(0.24, 'rim'), material: lacquer, y: 2.655 }).addTo(
        root
    );
    const binding = pianoBodyGeometry(0.026, 'rim');
    new H.Mesh({ geometry: binding, material: brass, y: 2.78 }).addTo(root);
    const lid = new H.Node({ x: -2.85, y: 2.84, rotationZ: 32 });
    lid.addTo(root);
    const atlas = createLidInlay();
    textures.push(atlas);
    const inlay = new H.PBRMaterial({
        baseColor: new H.Color(0.015, 0.028, 0.073),
        metallic: 0.58,
        roughness: 0.18,
        ...environment,
        emission: { texture: atlas, encoding: 'srgb' },
        emissionFactor: new H.Color(0.56, 0.62, 0.74)
    });
    new H.Mesh({ geometry: pianoBodyGeometry(0.13, 'lid'), material: inlay, x: 2.85 }).addTo(lid);
    new H.Mesh({
        geometry: binding,
        material: brass,
        x: 2.85,
        y: -0.081,
        scaleX: 0.995,
        scaleZ: 0.995
    }).addTo(lid);
    // Meet the underside of the raised lid at the socket, even if its angle changes.
    const angle = (lid.rotationZ * Math.PI) / 180;
    const propFoot = 2.62,
        socket = 1.55;
    const height = lid.y + (socket - lid.x) * Math.tan(angle) - 0.065 / Math.cos(angle) - 2.55;
    const prop = box(
        root,
        (propFoot + socket) / 2,
        2.55 + height / 2,
        0.27,
        0.069,
        Math.hypot(propFoot - socket, height),
        0.069,
        brass
    );
    prop.rotationZ = (Math.atan2(propFoot - socket, height) * 180) / Math.PI;
    box(root, propFoot, 2.62, 0.27, 0.19, 0.12, 0.21, brass);
    box(root, socket, 2.54 + height, 0.27, 0.18, 0.09, 0.19, brass).rotationZ = lid.rotationZ;
    for (const [x, z] of [
        [-2.45, 0.95],
        [2.45, 0.95],
        [-1.7, -3.3]
    ]) {
        if (x === undefined || z === undefined) continue;
        box(root, x, 1.11, z, 0.27, 2.1, 0.28, lacquer);
        box(root, x, 1.91, z, 0.38, 0.17, 0.4, lacquer);
        box(root, x, 1.82, z, 0.35, 0.044, 0.37, brass);
        box(root, x, 0.22, z, 0.29, 0.18, 0.31, brass);
        new H.Mesh({
            geometry: sphere,
            material: nickel,
            x,
            y: 0.1,
            z,
            scaleX: 0.16,
            scaleY: 0.12,
            scaleZ: 0.16
        }).addTo(root);
    }
    for (const x of [-0.27, 0.27]) box(root, x, 1.22, 1, 0.095, 1.48, 0.13, lacquer);
    box(root, 0, 0.48, 1.2, 0.95, 0.11, 0.45, lacquer);
    for (const x of [-0.29, 0, 0.29]) box(root, x, 0.38, 1.52, 0.18, 0.09, 0.67, brass);
    // Tension strings and soundboard braces remain visible beneath the lifted lid.
    for (let index = 0; index < 32; index++) {
        const x = -2.5 + index * 0.155;
        const length = 4.52 - index * 0.096;
        box(
            root,
            x,
            2.595,
            1.18 - length / 2,
            0.011,
            0.011,
            length,
            index % 3 === 0 ? brass : strings,
            false
        );
    }
    for (const x of [-2.0, -0.75, 0.6])
        box(root, x, 2.61, -0.52, 0.09, 0.09, 3.15, brass).rotationY = 8;
    box(root, 0, 2.14, 1.97, 5.72, 0.27, 1.35, lacquer);
    box(root, 0, 2.33, 1.42, 5.28, 0.05, 0.13, material(0x741b27, 0.05, 0.8));
    box(root, 0, 2.14, 2.63, 5.73, 0.023, 0.04, brass, false);
    box(root, 0, 2.6, 1.35, 5.37, 0.018, 0.09, brass, false);
    for (const x of [-2.78, 2.78]) {
        box(root, x, 2.36, 2, 0.23, 0.22, 1.35, lacquer);
        box(root, x, 2.48, 2, 0.022, 0.012, 1.3, brass, false);
    }
    const keys = new Map<number, PianoKey>();
    let whiteIndex = 0;
    for (const midi of pianoNotes) {
        const black = !isWhiteNote(midi);
        const x = black ? -2.52 + (whiteIndex - 0.5) * 0.24 : -2.52 + whiteIndex * 0.24;
        if (!black) whiteIndex++;
        const keyMaterial = new H.PBRMaterial({
            baseColor: new H.Color().fromHEX(black ? 0x10181c : 0xede8d5),
            metallic: 0.12,
            roughness: 0.27,
            ...environment
        });
        const y = black ? 2.48 : 2.36;
        const mesh = box(
            root,
            x,
            y,
            black ? 1.78 : 2,
            black ? 0.14 : 0.224,
            black ? 0.19 : 0.14,
            black ? 0.73 : 1.17,
            keyMaterial
        );
        const glow = new H.Color(0, 0, 0);
        const light = box(
            root,
            x,
            2.31,
            2.62,
            0.18,
            0.022,
            0.024,
            new H.BasicMaterial({ lightType: 'NONE', diffuse: glow }),
            false
        );
        light.visible = false;
        keys.set(midi, {
            mesh,
            light,
            restY: y,
            material: keyMaterial,
            glow,
            level: 0,
            energy: 0,
            held: false
        });
    }
    // Raised maker's medallion on the front rail, using the engine's managed image texture path.
    const plaque = document.createElement('canvas');
    plaque.width = 1024;
    plaque.height = 128;
    const ctx = plaque.getContext('2d');
    if (ctx) {
        ctx.fillStyle = '#091125';
        ctx.fillRect(0, 0, 1024, 128);
        ctx.fillStyle = '#ffdb99';
        ctx.textAlign = 'center';
        ctx.font = '42px Georgia';
        ctx.fillText('N O C T U R N E', 512, 61);
        ctx.font = '15px sans-serif';
        ctx.fillText('H I L O   ·   S O U N D   A T E L I E R', 512, 96);
        const plaqueTexture = new H.Texture({ image: plaque });
        textures.push(plaqueTexture);
        new H.Mesh({
            geometry: new H.PlaneGeometry({ width: 1.85, height: 0.23 }),
            material: new H.PBRMaterial({
                baseColorMap: { texture: plaqueTexture, encoding: 'srgb' },
                unlit: true
            }),
            castShadows: false,
            y: 2.675,
            z: 1.4
        }).addTo(root);
    }
    box(root, 0, 1.07, 3.86, 2.14, 0.25, 1.05, lacquer);
    box(root, 0, 1.22, 3.86, 2.03, 0.17, 0.96, material(0x101821, 0.05, 0.7));
    for (const x of [-0.83, 0.83])
        for (const z of [3.52, 4.2]) {
            box(root, x, 0.54, z, 0.12, 1.04, 0.12, lacquer);
            box(root, x, 0.12, z, 0.125, 0.15, 0.125, brass);
        }
    let enabled = true,
        energy = 0,
        illumination = 0;
    // Decorative light emitters do not cast shadows.
    stage.traverse(node => {
        if (node instanceof H.Mesh && node.material instanceof H.BasicMaterial)
            node.castShadows = false;
    });
    const ray = new H.Ray();
    const burstPosition = new H.Vector3();
    const projected = new H.Vector3();
    let focusX = 0.6;
    return {
        dispose(): void {
            magic.dispose();
            nebula.dispose();
            for (const texture of textures) texture.destroy();
            textures.length = 0;
        },
        press(midi, velocity): void {
            while (midi < 48) midi += 12;
            while (midi > 84) midi -= 12;
            const key = keys.get(midi);
            if (!key) return;
            burstPosition
                .set(key.mesh.x, key.restY + 0.2, key.mesh.z)
                .transformMat4(root.worldMatrix);
            magic.press(midi, burstPosition, velocity);
            key.held = true;
            key.energy = velocity;
            key.level = velocity;
            energy = Math.max(energy, velocity);
        },
        release(midi): void {
            while (midi < 48) midi += 12;
            while (midi > 84) midi -= 12;
            const key = keys.get(midi);
            if (key) key.held = false;
            magic.release(midi);
        },
        setEffects(value): void {
            enabled = value;
            nebula.setEnabled(value);
            magic.setEnabled(value);
        },
        update(seconds, dt): void {
            energy *= Math.exp(-dt * 2.2);
            let heldEnergy = 0,
                weightedX = 0;
            for (const key of keys.values()) {
                if (!key.held) continue;
                const weight = key.level * 0.9;
                weightedX += weight * key.mesh.x;
                heldEnergy += weight;
            }
            if (heldEnergy > 0) {
                projected
                    .set(weightedX / heldEnergy, 2.5, 2)
                    .transformMat4(root.worldMatrix)
                    .transformMat4(camera.viewProjectionMatrix);
                focusX = Math.min(1, Math.max(0, 0.5 + projected.x * 0.5));
            }
            const target = Math.min(1, Math.max(energy, heldEnergy));
            const response = target > illumination ? 12 : 1.9;
            illumination += (target - illumination) * (1 - Math.exp(-dt * response));
            const shimmer = enabled ? illumination : 0;
            inlay.emissionFactor.set(
                0.56 + shimmer * 0.45,
                0.62 + shimmer * 0.77,
                0.74 + shimmer * 1.7,
                1
            );
            magic.update(seconds, dt, illumination);
            nebula.update(seconds, illumination * 0.86, focusX);
            for (const key of keys.values()) {
                key.energy = Math.max(
                    key.held ? key.level * 0.68 : 0,
                    key.energy * Math.exp(-dt * 4)
                );
                key.mesh.y +=
                    (key.restY - (key.held ? 0.065 : 0) - key.mesh.y) * Math.min(1, dt * 22);
                key.light.visible = enabled && key.energy > 0.015;
                key.glow.set(key.energy * 0.12, key.energy * 1.4, key.energy * 3.2, 1);
                key.material.emissionFactor.set(
                    enabled ? key.energy * 0.035 : 0,
                    enabled ? key.energy * 0.28 : 0,
                    enabled ? key.energy * 0.7 : 0,
                    1
                );
            }
        },
        pick(x, y): number | null {
            ray.fromCamera(camera, x, y, stage.width, stage.height);
            let selected: number | null = null,
                distance = Infinity;
            for (const [midi, key] of keys) {
                const hit = key.mesh.raycast(ray)?.[0];
                if (hit) {
                    const next = hit.distance(camera.position);
                    if (next < distance) {
                        distance = next;
                        selected = midi;
                    }
                }
            }
            return selected;
        }
    };
}

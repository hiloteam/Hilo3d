import * as Hilo3d from '../src/Hilo3d';
import { createExampleContext } from './shared/init';

const hit = document.querySelector<HTMLElement>('#hit');
const depth = document.querySelector<HTMLOutputElement>('#depth');
if (!hit || !depth) throw new Error('Missing raycast indicators');

const { camera, stage, ambientLight, directionLight, stats, onDispose } =
    await createExampleContext({
        camera: { z: 6 },
        controls: { minDistance: 3.6, maxDistance: 9, rotateSpeed: 0.36 },
        stage: {
            clearColor: new Hilo3d.Color(0.008, 0.017, 0.054),
            antialias: true,
            renderPipeline: new Hilo3d.PostProcessRenderPipelineFactory({
                bloom: { threshold: 1.1, intensity: 0.35 },
                colorUber: { toneMapping: 'aces', vignetteIntensity: 0.43 },
                opaqueTexture: false
            })
        }
    });
stats.dispose();
function frameWings(): void {
    camera.fov = (360 / Math.PI) * Math.atan(Math.max(0.323, 0.4 / camera.aspect));
}
frameWings();
window.addEventListener('resize', frameWings);
onDispose(() => {
    window.removeEventListener('resize', frameWings);
});
ambientLight.amount = 0.43;
directionLight.amount = 3.25;
new Hilo3d.PointLight({
    x: -2,
    y: 1,
    z: 1,
    amount: 11,
    range: 7,
    color: new Hilo3d.Color(0.35, 0.69, 1)
}).addTo(stage);
new Hilo3d.PointLight({
    x: 1,
    y: -2,
    z: 1,
    amount: 6,
    range: 7,
    color: new Hilo3d.Color(1, 0.4, 0.6)
}).addTo(stage);

// Separate triangle vertices give the two crowns of the gem flat facets.
const outline = [
    [0, 0],
    [0.35, -0.35],
    [0.7, -0.5],
    [0.92, -0.34],
    [1, 0],
    [0.92, 0.34],
    [0.7, 0.5],
    [0.35, 0.35]
];
const vertices: number[] = [];
outline.forEach((a, index) => {
    const b = outline[(index + 1) % outline.length];
    if (!b) return;
    vertices.push(...a, 0, ...b, 0, 0.58, 0, 0.5, ...b, 0, ...a, 0, 0.58, 0, -0.5);
});
const jewel = new Hilo3d.Geometry({
    vertices: new Hilo3d.GeometryData(new Float32Array(vertices), 3),
    indices: new Hilo3d.GeometryData(
        Uint16Array.from({ length: vertices.length / 3 }, (_, i) => i),
        1
    )
});
// Draw the distant sparks as a single unpickable layer.
const sky = document.createElement('canvas');
sky.width = sky.height = 1024;
const pen = sky.getContext('2d');
if (!pen) throw new Error('Missing canvas context');
pen.translate(512, 512);
pen.fillStyle = '#122348';
pen.fillRect(-512, -512, 1024, 1024);
for (let i = 0; i < 560; i++) {
    const radius = Math.sqrt(i + 1) * 23 + 11 * Math.sin(i * 3.71);
    const size = i % 14 === 0 ? 2.75 : 0.35 + (i % 5) * 0.29;
    const x = radius * Math.cos(i * 2.4);
    const y = radius * Math.sin(i * 2.4);
    pen.fillStyle = i % 14 === 0 ? '#ffcf95' : '#6ba2e2';
    pen.beginPath();
    pen.moveTo(x - size, y);
    pen.lineTo(x, y + size * 1.5);
    pen.lineTo(x + size, y);
    pen.lineTo(x, y - size * 1.5);
    pen.fill();
}
const skyMap = new Hilo3d.Texture({ image: sky });
onDispose(() => skyMap.destroy());
new Hilo3d.Mesh({
    pointerEnabled: false,
    geometry: new Hilo3d.BoxGeometry().setAllRectUV([
        [0, 1],
        [1, 1],
        [1, 0],
        [0, 0]
    ]),
    material: new Hilo3d.BasicMaterial({ lightType: 'NONE', diffuse: skyMap, cullMode: 'front' })
})
    .setScale(22)
    .addTo(stage);

const butterfly = new Hilo3d.Node({ y: 0.04, rotationZ: -6 }).addTo(stage);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let elapsed = 0;
let hover: Hilo3d.Node | undefined;
const pulse = new Map<Hilo3d.Node, number>();
butterfly.onUpdate = dt => {
    elapsed += dt;
};

function facet(
    parent: Hilo3d.Node,
    rgb: number,
    angle: number,
    x: number,
    y: number,
    z: number,
    length: number,
    width: number,
    thickness: number,
    glow = 0.17
): void {
    const color = new Hilo3d.Color().fromHEX(rgb);
    color.set(color.r ** 2.2, color.g ** 2.2, color.b ** 2.2, 1);
    const light = new Hilo3d.Color();
    const mesh = new Hilo3d.Mesh({
        geometry: jewel,
        useHandCursor: true,
        material: new Hilo3d.PBRMaterial({
            baseColor: color,
            emissionFactor: light,
            metallic: 0.36,
            roughness: 0.3
        }),
        x,
        y,
        z,
        rotationZ: angle,
        scaleX: length,
        scaleY: width,
        scaleZ: thickness
    }).addTo(parent);
    mesh.onUpdate = () => {
        const t = (elapsed - (pulse.get(mesh) ?? -Infinity)) / 580;
        const flash = t > 0 && t < 1 ? Math.sin(t * Math.PI) : 0;
        const intensity = glow + flash * 4 + (mesh === hover ? 0.82 : 0);
        light.set(color.r * intensity, color.g * intensity, color.b * intensity, 1);
        mesh.z = reduced.matches ? z : z + flash * 0.35;
    };
}

const amber = 0xffb047;
for (const side of [-1, 1]) {
    const wing = new Hilo3d.Node().addTo(butterfly);
    wing.onUpdate = () => {
        wing.rotationY = side * (reduced.matches ? 10 : 13 + Math.sin(elapsed * 0.002) * 14);
    };
    const mirror = (angle: number): number => (side === 1 ? angle : 180 - angle);
    // The inset on each feather covers two deeper pieces, each independently pickable.
    for (const [angle, length, width, base, inlay] of [
        [35, 2.08, 0.91, 0x2443c8, 0x46f6ff],
        [14, 1.85, 0.69, 0x1e47bf, 0x22befa],
        [-8, 1.67, 0.66, 0x4136c7, 0x9883ff],
        [-33, 1.62, 0.82, 0x812bbf, 0xff588f],
        [-56, 1.42, 0.57, 0x6531b5, 0xff9853]
    ] as const) {
        const axis = mirror(angle);
        const radians = (axis * Math.PI) / 180;
        const offset = length * 0.855;
        facet(wing, base, axis, 0, 0, -0.06, length * 1.04, width * 1.09, 0.18, 0.07);
        facet(wing, inlay, axis, 0, 0, -0.19, length * 0.81, width * 0.7, 0.19, 0.36);
        facet(wing, base, axis, 0, 0, 0.05, length, width, 0.23);
        facet(wing, inlay, axis, 0, 0, 0.18, length * 0.78, width * 0.64, 0.21);
        facet(
            wing,
            amber,
            axis,
            offset * Math.cos(radians),
            offset * Math.sin(radians),
            0.13,
            length * 0.09,
            width * 0.14,
            0.075,
            1.1
        );
    }
    facet(butterfly, amber, mirror(62), side * 0.015, 0.36, 0.34, 0.63, 0.024, 0.03, 1.8);
    facet(butterfly, amber, 90, side * 0.304, 0.88, 0.34, 0.11, 0.073, 0.08, 2);
}
facet(butterfly, amber, 90, 0, -0.8, -0.28, 1.24, 0.19, 0.27, 1.45);
facet(butterfly, 0xff8f3c, 90, 0, -0.8, 0.32, 1.09, 0.16, 0.24, 0.87);
facet(butterfly, 0xffdb99, 90, 0, -0.29, 0.42, 0.59, 0.21, 0.17, 0.86);
facet(butterfly, amber, 90, 0, 0.24, 0.39, 0.22, 0.2, 0.23, 1.8);

// Stage events identify the frontmost mesh. Project its world-space contact for the reticle.
stage.enableDOMEvent(['pointermove', 'pointerout', 'pointerdown', 'pointerup', 'pointercancel']);
stage.on('pointermove', event => {
    const pointer = event as Hilo3d.StagePointerEvent;
    const { eventTarget, hitPoint } = pointer;
    if (!(eventTarget instanceof Hilo3d.Mesh) || !hitPoint || pointer.buttons !== 0) {
        clearHover();
        return;
    }
    hover = eventTarget;
    const position = camera.projectVector(hitPoint, stage.width, stage.height);
    hit.style.transform = `translate3d(${String(position.x)}px, ${String(position.y)}px, 0)`;
    hit.hidden = false;
});
const clearHover = (): void => {
    hover = undefined;
    hit.hidden = true;
};
stage.on('pointerout', clearHover);
stage.on('pointercancel', () => {
    start = undefined;
    clearHover();
});

// A tap sends a second ray through all layers. Filter duplicate triangle hits in depth order.
const ray = new Hilo3d.Ray();
let start: Hilo3d.StagePointerEvent | undefined;
stage.on('pointerdown', event => {
    const pointer = event as Hilo3d.StagePointerEvent;
    start = pointer.isPrimary && pointer.button === 0 ? pointer : undefined;
});
stage.on('pointerup', event => {
    const end = event as Hilo3d.StagePointerEvent;
    if (end.pointerType === 'touch') clearHover();
    if (
        !start ||
        start.pointerId !== end.pointerId ||
        Math.hypot(end.stageX - start.stageX, end.stageY - start.stageY) > 5
    )
        return;
    start = undefined;
    ray.fromCamera(camera, end.stageX, end.stageY, stage.width, stage.height);
    const layers = new Set<Hilo3d.Node>();
    for (const result of stage.raycast(ray, true) ?? []) {
        if (!(result instanceof Hilo3d.Vector3) && result.mesh.pointerEnabled)
            layers.add(result.mesh);
    }
    let delay = 0;
    for (const mesh of layers) {
        pulse.set(mesh, elapsed + delay);
        delay += 130;
    }
    depth.textContent = layers.size
        ? `${String(layers.size)} ${layers.size === 1 ? 'layer' : 'layers'} hit`
        : 'Ray missed';
});

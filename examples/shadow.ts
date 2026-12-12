import * as H from '../src/Hilo3d';
import { createExampleContext } from './shared/init';
import { createLumenRoundedBox } from './shared/lumenGeometry';

const {
    stage,
    camera,
    ambientLight,
    directionLight: sun,
    onDispose
} = await createExampleContext({
    camera: { x: 4.2, y: 4.5, z: 9.8, near: 0.1, far: 70 },
    controls: {
        target: new H.Vector3(0, 1.55, 0),
        minDistance: 4,
        maxDistance: 18,
        maxPolarAngle: 1.51
    },
    stage: { clearColor: new H.Color(0.026, 0.029, 0.071), antialias: true }
});
const fit = (): void => {
    camera.fov = (Math.atan(Math.max(0.29, 0.43 / camera.aspect)) * 360) / Math.PI;
};
fit();
window.addEventListener('resize', fit);
onDispose(() => {
    window.removeEventListener('resize', fit);
});

// A sun court with open arches. The staggered treads reveal the direction of each shadow.
const stone = (r: number, g: number, b: number): H.PBRMaterial =>
    new H.PBRMaterial({
        baseColor: new H.Color(r, g, b),
        metallic: 0.02,
        roughness: 0.73
    });
const chalk = stone(0.89, 0.7, 0.48);
const clay = stone(0.74, 0.18, 0.085);
const jade = stone(0.018, 0.28, 0.31);
const floor = stone(0.65, 0.46, 0.36);
const cube = new H.BoxGeometry();
const rounded = createLumenRoundedBox();
function block(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    material: H.PBRMaterial
): H.Mesh {
    return new H.Mesh({ geometry: cube, x, y, z, material }).setScale(w, h, d).addTo(stage);
}
block(0, -0.16, 0, 60, 0.32, 60, floor).castShadows = false;
block(0, 4, -4.2, 25, 8.4, 0.3, clay);
block(-5.5, 1.9, -0.3, 0.3, 4.2, 8, clay);

function arch(x: number, z: number, r: number, h: number, material: H.PBRMaterial): void {
    const segments = 32;
    const thickness = r * 0.37;
    for (const side of [-1, 1]) block(x + r * side, h / 2, z, thickness, h, 0.6, material);
    for (let i = 0; i < segments; i++) {
        const angle = ((i + 0.5) * Math.PI) / segments;
        block(
            x + Math.cos(angle) * r,
            h + Math.sin(angle) * r,
            z,
            thickness,
            ((r + thickness / 2) * Math.PI) / segments,
            0.6,
            material
        ).rotationZ = (angle * 180) / Math.PI;
    }
}
arch(-1.4, -1.5, 1.5, 2.1, chalk);
arch(1.74, -2.05, 0.98, 1.55, jade);
for (let i = 0; i < 6; i++) {
    const h = (i + 1) * 0.205;
    block(-1.25, h / 2, 1.44 - i * 0.47, 1.9, h, 0.47, chalk);
}
for (let i = 0; i < 10; i++) block(-4.9, 2.55, -3.62 + i * 0.74, 1.2, 0.17, 0.23, chalk);
const sphere = new H.SphereGeometry({ radius: 1, widthSegments: 48, heightSegments: 32 });
const ball = new H.Mesh({ geometry: sphere, x: -1.35, z: -0.54, y: 1.84, material: clay })
    .setScale(0.55)
    .addTo(stage);
new H.Mesh({ geometry: sphere, x: 2.18, z: 1.35, y: 0.46, material: jade })
    .setScale(0.46)
    .addTo(stage);
block(1.19, 0.52, 0.05, 1.22, 1.04, 1.22, clay);
const jewel = new H.Mesh({
    geometry: rounded,
    x: 1.19,
    y: 1.85,
    z: 0.05,
    rotationX: 35,
    rotationZ: 45,
    material: chalk
})
    .setScale(0.9)
    .addTo(stage);

ambientLight.amount = 0.26;
sun.direction.set(-0.78, -1, -0.47);
sun.color.set(1, 0.72, 0.47, 1);
sun.shadow = {
    width: 1024,
    height: 1024,
    cameraInfo: {
        left: -6,
        right: 6,
        bottom: -6,
        top: 6,
        near: 0.1,
        far: 28,
        x: 7.8,
        y: 10,
        z: 4.7
    }
};

function projector(x: number, z: number, color: H.Color, angle: number): H.SpotLight {
    return new H.SpotLight({
        x,
        y: 5,
        z,
        color,
        direction: new H.Vector3(-x * 0.72, -3.8, -z * 0.95),
        cutoff: angle,
        outerCutoff: angle + 6,
        range: 15,
        amount: 128,
        shadow: { width: 768, height: 768, minBias: 0.0003, maxBias: 0.002 }
    }).addTo(stage);
}
const sweep = projector(-3.4, 2.8, new H.Color(0.27, 0.69, 1), 18);
const fill = projector(3.6, 2.1, new H.Color(1, 0.28, 0.13), 25);
let seconds = 0;
sweep.onUpdate = dt => {
    seconds += dt / 1000;
    sweep.direction.x = 2.66 + Math.sin(seconds * 0.71) * 1.86;
    sweep.direction.z = -2.75 + Math.cos(seconds * 0.71) * 0.95;
    sweep.isDirty = true;
    jewel.rotationY = seconds * 21;
    ball.y = 2.14 + Math.sin(seconds * 1.4) * 0.29;
};

const mode = document.querySelector<HTMLSelectElement>('#lighting');
const edge = document.querySelector<HTMLInputElement>('#edge');
if (!mode || !edge) throw new Error('Missing shadow controls');
function updateLights(): void {
    if (!mode || !edge) return;
    const spots = mode.value !== 'sun';
    sun.amount = mode.value === 'spots' ? 0 : mode.value === 'sun' ? 3.2 : 1.65;
    edge.disabled = !spots;
    for (const light of [sweep, fill]) {
        light.amount = spots ? 155 : 0;
        light.outerCutoff = light.cutoff + Number(edge.value);
        light.isDirty = true;
    }
}
if (new URLSearchParams(location.search).get('lights') === 'spots') mode.value = 'spots';
mode.addEventListener('change', updateLights);
edge.addEventListener('input', updateLights);
onDispose(() => {
    mode.removeEventListener('change', updateLights);
    edge.removeEventListener('input', updateLights);
});
updateLights();

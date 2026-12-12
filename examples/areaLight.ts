import * as H from '../src/Hilo3d';
import { createExampleContext } from './shared/init';
import { createLumenRoundedBox } from './shared/lumenGeometry';

const focus = new H.Vector3(0, 2.1, 0);
const { camera, stage, directionLight, ambientLight, onDispose } = await createExampleContext({
    camera: { x: 0, y: 3.35, z: 10.4, near: 0.1, far: 55 },
    controls: { target: focus, minDistance: 5, maxDistance: 24, maxPolarAngle: 1.49 },
    stage: {
        useInstanced: true,
        clearColor: new H.Color(0.007, 0.014, 0.041),
        renderPipeline: new H.PostProcessRenderPipelineFactory({
            bloom: { threshold: 1, intensity: 0.25, scatter: 0.65 },
            colorUber: { toneMapping: 'aces', exposure: -0.46, vignetteIntensity: 0.41 }
        })
    }
});
directionLight.amount = 0;
ambientLight.amount = 0.06;

// Keep the light banks inside the horizontal field of view in portrait.
function fitStage(): void {
    camera.fov = (Math.atan(Math.max(0.306, 0.412 / camera.aspect)) * 360) / Math.PI;
}
fitStage();
window.addEventListener('resize', fitStage);
onDispose(() => {
    window.removeEventListener('resize', fitStage);
});

const navy = new H.PBRMaterial({
    baseColor: new H.Color(0.026, 0.043, 0.092),
    metallic: 0.58,
    roughness: 0.235,
    emissionFactor: new H.Color(0.006, 0.011, 0.033)
});
new H.Mesh({
    geometry: new H.PlaneGeometry({ width: 48, height: 48 }),
    material: navy,
    rotationX: -90
}).addTo(stage);

// A polished sphere resolves each emitter. Rougher vanes broaden its highlights.
const silver = new H.PBRMaterial({
    baseColor: new H.Color(0.88, 0.93, 1),
    metallic: 0.72,
    emissionFactor: new H.Color(0.004, 0.011, 0.027),
    roughness: 0.25
});
const sphere = new H.SphereGeometry({ radius: 1, widthSegments: 64, heightSegments: 40 });
new H.Mesh({ geometry: sphere, material: navy, y: 0.045 }).setScale(2.07, 0.12, 2.07).addTo(stage);
new H.Mesh({ geometry: sphere, material: silver, y: 0.12 }).setScale(1.85, 0.12, 1.85).addTo(stage);
new H.Mesh({ geometry: sphere, material: navy, y: 0.15 }).setScale(1.78, 0.16, 1.78).addTo(stage);
const chrome = new H.PBRMaterial({
    baseColor: new H.Color(0.51, 0.63, 0.89),
    metallic: 0.86,
    roughness: 0.2
});

const iris = new H.Node({ y: 2.37 }).addTo(stage);
new H.Mesh({ geometry: sphere, material: chrome, y: iris.y }).setScale(0.85).addTo(stage);

// Three cycles of twist stagger the reflection across a single instanced mesh.
const bevel = createLumenRoundedBox();
const vaneCount = 48;
for (let i = 0; i < vaneCount; i++) {
    const turn = i / vaneCount;
    const arm = new H.Node({ rotationZ: turn * 360 }).addTo(iris);
    new H.Mesh({
        x: 1.45,
        useInstanced: true,
        geometry: bevel,
        material: silver,
        rotationY: 60 * Math.sin(turn * Math.PI * 6),
        rotationX: 30,
        rotationZ: -25
    })
        .setScale(1.06, 0.065, 0.24)
        .addTo(arm);
}

// The visible planes share the physical emitters' dimensions and orientation.
const panel = new H.PlaneGeometry();
function softbox(x: number, z: number, height: number, color: H.Color): void {
    const light = new H.AreaLight({
        x,
        y: height / 2 + 0.1,
        z,
        color,
        width: 0.41,
        height,
        amount: 11
    }).addTo(stage);
    light.lookAt(new H.Vector3(0, light.y, 0));
    const material = new H.BasicMaterial({
        diffuse: new H.Color(2.45 * color.r, 2.45 * color.g, 2.45 * color.b),
        lightType: 'NONE'
    });
    new H.Mesh({ geometry: panel, material }).setScale(light.width, light.height, 1).addTo(light);
}
softbox(-3.92, -1.5, 2.6, new H.Color(0.08, 0.21, 1));
softbox(-3.42, -2.1, 3.7, new H.Color(0.03, 0.59, 1));
softbox(-2.91, -2.65, 4.7, new H.Color(0.1, 0.94, 1));
softbox(2.91, -2.65, 4.7, new H.Color(1, 0.52, 0.18));
softbox(3.42, -2.1, 3.7, new H.Color(1, 0.22, 0.02));
softbox(3.92, -1.5, 2.6, new H.Color(1, 0.05, 0.16));

// A broad, fixed key contrasts with a narrow moving fill on the front of the sphere.
const key = new H.AreaLight({
    x: -3.5,
    y: 6.5,
    z: 3.8,
    width: 4.8,
    height: 1.4,
    amount: 5.5,
    color: new H.Color(0.62, 0.8, 1)
}).addTo(stage);
key.lookAt(focus);
const fill = new H.AreaLight({
    x: 2.5,
    y: 2,
    z: 4.6,
    width: 0.7,
    height: 4.5,
    amount: 3,
    color: new H.Color(1, 0.54, 0.32)
}).addTo(stage);
fill.lookAt(focus);
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    let phase = 0;
    iris.onUpdate = dt => {
        phase += dt * 0.00052;
        iris.rotationZ += dt * 0.016;
        fill.x = 2.5 + Math.sin(phase) * 2.8;
        fill.lookAt(focus);
    };
}

import * as H from '../src/Hilo3d';
import { createExampleContext } from './shared/init';
import { createLumenRoundedBox } from './shared/lumenGeometry';

// Preserve exact ID bytes in the picking target. Tone mapping and bloom belong on screen only.
function onScreen(effect: H.Bloom | H.ColorUber): H.ForwardRenderPipelineFeature {
    return {
        name: effect.name,
        injectionPoint: effect.injectionPoint,
        requirements: effect.requirements,
        create() {
            const runtime = effect.create();
            return {
                record(context) {
                    if (context.pipeline.output.kind === 'surface') runtime.record(context);
                },
                destroy() {
                    runtime.destroy();
                }
            };
        }
    };
}

const { stage, camera, directionLight, ambientLight, lifecycle, onDispose } =
    await createExampleContext({
        camera: { y: 1.25, z: 8, far: 42 },
        controls: { minDistance: 3.6, maxDistance: 15, maxPolarAngle: 1.65 },
        stage: {
            useInstanced: false,
            clearColor: new H.Color(0.009, 0.024, 0.075),
            renderPipeline: new H.ForwardRenderPipelineFactory({
                sceneColorFormat: 'rgba16float',
                features: [
                    onScreen(new H.Bloom({ intensity: 0.22, threshold: 1 })),
                    onScreen(
                        new H.ColorUber({
                            toneMapping: 'aces',
                            exposure: -0.36,
                            vignetteIntensity: 0.48
                        })
                    )
                ]
            })
        }
    });
function fitStage(): void {
    camera.fov = (Math.atan(Math.max(0.34, 0.232 / camera.aspect)) * 360) / Math.PI;
}
fitStage();
window.addEventListener('resize', fitStage);
onDispose(() => {
    window.removeEventListener('resize', fitStage);
});

ambientLight.amount = 0.45;
directionLight.amount = 0.75;
directionLight.direction.set(0.45, -0.8, -0.75);
new H.DirectionalLight({
    color: new H.Color(0.16, 0.62, 1),
    direction: new H.Vector3(-0.9, -0.3, 0.55),
    amount: 4.7
}).addTo(stage);
new H.PointLight({
    color: new H.Color(0.19, 0.32, 1),
    x: 0,
    y: 1.25,
    z: -3,
    amount: 35,
    range: 24
}).addTo(stage);

const softbox = new H.AreaLight({
    color: new H.Color(1, 0.91, 0.82),
    x: -3,
    y: 4,
    z: 2,
    width: 3,
    height: 1.7,
    amount: 11
}).addTo(stage);
softbox.lookAt(new H.Vector3());

const sphere = new H.SphereGeometry({ widthSegments: 52, heightSegments: 38 });
const graphite = new H.PBRMaterial({
    baseColor: new H.Color(0.028, 0.045, 0.084),
    metallic: 0.52,
    roughness: 0.31
});
const cyan = new H.BasicMaterial({ lightType: 'NONE', diffuse: new H.Color(0.03, 2.7, 3.5) });
new H.Mesh({
    geometry: sphere,
    material: new H.PBRMaterial({
        baseColor: new H.Color(0.035, 0.081, 0.18),
        metallic: 0,
        roughness: 0.94,
        emissionFactor: new H.Color(0.001, 0.004, 0.018),
        state: { cullMode: 'front' }
    })
})
    .setScale(16)
    .addTo(stage);
new H.Mesh({ geometry: sphere, material: graphite, y: -1.87 })
    .setScale(1.72, 0.13, 1.72)
    .addTo(stage);
new H.Mesh({ geometry: sphere, material: cyan, y: -1.79 }).setScale(1.55, 0.032, 1.55).addTo(stage);
new H.Mesh({ geometry: sphere, material: graphite, y: -1.78 })
    .setScale(1.46, 0.09, 1.46)
    .addTo(stage);

const parts = new Set<H.Mesh>();
function createRobot(): void {
    const ceramic = new H.PBRMaterial({
        baseColor: new H.Color(0.88, 0.92, 1),
        metallic: 0.12,
        roughness: 0.27
    });
    const mandarin = new H.PBRMaterial({
        baseColor: new H.Color(1, 0.15, 0.015),
        metallic: 0.15,
        roughness: 0.25
    });
    const visor = new H.PBRMaterial({
        baseColor: new H.Color(0.004, 0.012, 0.035),
        metallic: 0.4,
        roughness: 0.22
    });
    const box = createLumenRoundedBox();
    const joint = new H.SphereGeometry({ widthSegments: 26, heightSegments: 18 });
    const robot = new H.Node({ rotationY: -15 }).addTo(stage);
    const head = new H.Node({ y: 0.69, rotationZ: -6, rotationY: 6 }).addTo(robot);

    function part(
        parent: H.Node,
        material: H.Mesh['material'],
        x: number,
        y: number,
        z: number,
        geometry: H.Geometry = joint
    ): H.Mesh {
        const mesh = new H.Mesh({ geometry, material, x, y, z }).addTo(parent);
        parts.add(mesh);
        return mesh;
    }

    part(head, ceramic, 0, 0, 0, sphere).setScale(1.05, 0.83, 0.85);
    part(head, graphite, 0, 0, 0.31, sphere).setScale(0.976, 0.706, 0.58);
    part(head, visor, 0, 0, 0.381, sphere).setScale(0.927, 0.65, 0.6);
    part(head, graphite, 0, 0.94, 0, box).setScale(0.055, 0.36, 0.055);
    part(head, mandarin, 0, 1.135, 0).setScale(0.128);
    part(robot, graphite, 0, -0.14, 0).setScale(0.43, 0.24, 0.43);
    part(robot, ceramic, 0, -0.62, 0, sphere).setScale(0.64, 0.65, 0.5);
    part(robot, mandarin, 0, -0.58, 0.47, box).setScale(0.53, 0.32, 0.166);
    part(robot, graphite, 0, -0.58, 0.56, box).setScale(0.36, 0.16, 0.035);
    for (const side of [-1, 1]) {
        part(head, graphite, side * 1.01, 0, 0).setScale(0.14, 0.413, 0.39);
        part(head, mandarin, side * 1.087, 0, 0).setScale(0.168, 0.367, 0.339);
        part(head, ceramic, side * 1.217, 0, 0).setScale(0.065, 0.22, 0.214);
        part(head, cyan, side * 0.343, 0.06, 0.954).setScale(0.079, 0.188, 0.081);
        part(robot, cyan, side * 0.078, -0.58, 0.585).setScale(0.034);
        part(robot, graphite, side * 0.612, -0.397, 0).setScale(0.178);
        const arm = new H.Node({ x: side * 0.71, y: -0.44, rotationZ: side * 28 }).addTo(robot);
        part(arm, mandarin, 0, -0.11, 0).setScale(0.224, 0.297, 0.217);
        part(arm, graphite, 0, -0.323, 0).setScale(0.199, 0.125, 0.188);
        part(arm, ceramic, 0, -0.484, 0.05).setScale(0.19, 0.219, 0.207);
        part(arm, ceramic, -side * 0.146, -0.484, 0.158).setScale(0.082, 0.121, 0.091);
        part(robot, graphite, side * 0.327, -1.204, 0).setScale(0.193, 0.237, 0.189);
        part(robot, mandarin, side * 0.353, -1.544, 0.093).setScale(0.322, 0.16, 0.416);
        part(robot, ceramic, side * 0.353, -1.425, 0.089).setScale(0.313, 0.236, 0.419);
    }
}

async function loadSkinnedModel(): Promise<void> {
    const model = await new H.GLTFLoader().load({ src: './models/Tmall/Tmall.gltf' });
    onDispose(() => {
        model.anim?.destroy();
        model.node.destroy(stage.renderer);
        for (const texture of model.textures) texture.destroy();
    });
    await model.ready;
    if (lifecycle.disposed) return;
    model.node.y = -0.1;
    model.node.setScale(0.0042).addTo(stage);
    for (const mesh of model.meshes) parts.add(mesh);
}

const selector = document.querySelector('select');
const status = document.querySelector('output');
if (!selector) throw new Error('Missing mesh picker controls');
const url = new URL(location.href);
selector.value = url.searchParams.get('model') === 'Tmall' ? 'Tmall' : 'Robot';
selector.onchange = () => {
    url.searchParams.set('model', selector.value);
    location.assign(url);
};

const picker = new H.MeshPicker({ stage });
const selection = new Map<
    H.Mesh,
    { scale: readonly [number, number, number]; material: H.Mesh['material'] }
>();
const highlight = new H.PBRMaterial({
    baseColor: new H.Color(0.325, 0.044, 1),
    emissionFactor: new H.Color(0.095, 0.011, 0.51),
    metallic: 0.16,
    roughness: 0.29
});
function restore(mesh: H.Mesh): void {
    const original = selection.get(mesh);
    if (!original) return;
    mesh.material = original.material;
    mesh.setScale(...original.scale);
    selection.delete(mesh);
}

function toggle(mesh: H.Mesh | undefined, additive: boolean): void {
    const wasSelected = mesh && selection.has(mesh);
    const remove = wasSelected && (additive || selection.size === 1);
    if (!additive) {
        for (const previous of selection.keys()) restore(previous);
    }
    if (mesh && parts.has(mesh)) {
        if (remove) restore(mesh);
        else {
            selection.set(mesh, {
                scale: [mesh.scaleX, mesh.scaleY, mesh.scaleZ],
                material: mesh.material
            });
            mesh.material = highlight;
            mesh.setScale(mesh.scaleX * 1.08, mesh.scaleY * 1.08, mesh.scaleZ * 1.08);
        }
    }
    if (status) status.value = `${String(selection.size)} selected`;
}

// Leave drags to OrbitControls. MeshPicker serializes readbacks in click order.
let startX = 0;
let startY = 0;
function begin(event: PointerEvent): void {
    startX = event.clientX;
    startY = event.clientY;
}
function pick(event: MouseEvent): void {
    if (!lifecycle.active || Math.hypot(event.clientX - startX, event.clientY - startY) > 5) return;
    void picker
        .getSelection(event.offsetX, event.offsetY)
        .then(([mesh]) => {
            if (lifecycle.active) toggle(mesh, event.shiftKey);
        })
        .catch((error: unknown) => {
            if (lifecycle.disposed) return;
            queueMicrotask(() => {
                throw error;
            });
        });
}

stage.canvas.addEventListener('pointerdown', begin);
stage.canvas.addEventListener('click', pick);
onDispose(() => {
    selector.onchange = null;
    stage.canvas.removeEventListener('pointerdown', begin);
    stage.canvas.removeEventListener('click', pick);
    picker.destroy();
});

if (selector.value === 'Tmall') {
    const hint = document.querySelector('.demoControls span');
    if (hint) hint.textContent = 'Click the skinned mesh to select';
    await loadSkinnedModel().catch((error: unknown) => {
        if (lifecycle.disposed) return;
        lifecycle.dispose();
        throw error;
    });
} else {
    createRobot();
}

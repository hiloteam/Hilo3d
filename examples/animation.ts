import * as Hilo3d from '../src/Hilo3d';
import { createExampleContext } from './shared/init';
import { createLumenRoundedBox } from './shared/lumenGeometry';

const context = await createExampleContext({
    stage: { clearColor: new Hilo3d.Color(0.43, 0.79, 0.77), antialias: true },
    camera: { x: 3.6, y: 3.2, z: 6.6 },
    controls: {
        target: new Hilo3d.Vector3(0, 0.83, 0),
        minDistance: 4,
        maxDistance: 12,
        maxPolarAngle: 1.53,
        enablePan: false
    }
});
const { stage, ticker, directionLight, ambientLight, camera } = context;
context.stats.dispose();
directionLight.amount = 2.6;
ambientLight.amount = 1.12;
directionLight.shadow = {
    width: 1024,
    height: 1024,
    cameraInfo: { x: 5, y: 7, z: 3, left: -4, right: 4, top: 4, bottom: -4, near: 0.1, far: 18 }
};

// Give the scene its own framing beside the inspector or above it on smaller screens.
const garden = new Hilo3d.Node().addTo(stage);
function frameGarden(): void {
    const portrait = innerHeight >= innerWidth;
    const scale = portrait
        ? Math.max(0.39, 2.85 / (7.8 * camera.aspect))
        : Math.max(0.278, 4.8 / (7.8 * camera.aspect));
    camera.fov = (Math.atan(scale) * 360) / Math.PI;
}
frameGarden();
window.addEventListener('resize', frameGarden);
context.onDispose(() => {
    window.removeEventListener('resize', frameGarden);
});

const cube = createLumenRoundedBox();
const sphere = new Hilo3d.SphereGeometry({ radius: 0.5, widthSegments: 14, heightSegments: 10 });
const materials = new Map<number, Hilo3d.PBRMaterial>();
function shape(
    parent: Hilo3d.Node,
    color: number,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    geometry = cube
): Hilo3d.Mesh {
    let material = materials.get(color);
    if (!material) {
        const tint = new Hilo3d.Color().fromHEX(color);
        tint.set(tint.r ** 2.2, tint.g ** 2.2, tint.b ** 2.2, 1);
        material = new Hilo3d.PBRMaterial({
            baseColor: tint,
            metallic: 0.02,
            roughness: 0.78,
            emissionFactor: new Hilo3d.Color(tint.r * 0.16, tint.g * 0.2, tint.b * 0.23)
        });
        materials.set(color, material);
    }
    return new Hilo3d.Mesh({
        geometry,
        material,
        x,
        y,
        z,
        scaleX: sx,
        scaleY: sy,
        scaleZ: sz
    }).addTo(parent);
}

const cream = 0xffefd3;
const cocoa = 0x361921;
const actor = new Hilo3d.Node({ name: 'actor', rotationY: 9, x: 0.16 }).addTo(garden);
const body = new Hilo3d.Node({ name: 'body', y: 0.65 }).addTo(actor);
const head = new Hilo3d.Node({ name: 'head', y: 0.54, z: 0.4 }).addTo(body);
shape(body, cream, 0, 0.02, -0.1, 0.83, 0.72, 1);
shape(body, 0xffffff, 0, 0.06, -0.68, 0.37, 0.37, 0.37, sphere);
shape(body, 0xf34a2e, 0, 0.083, 0.34, 0.95, 0.154, 0.62);
shape(body, 0xe83028, 0.44, 0.11, 0.1, 0.2, 0.54, 0.28).rotationX = -34;
shape(head, cream, 0, 0, 0, 1.03, 0.79, 0.85);
for (const side of [-1, 1]) {
    const ear = new Hilo3d.Node({ x: side * 0.26, y: 0.35, rotationZ: -side * 10 }).addTo(head);
    shape(ear, cream, 0, 0.34, 0, 0.253, 0.83, 0.224);
    shape(ear, 0xff8294, 0, 0.39, 0.11, 0.143, 0.57, 0.03);
    shape(head, cocoa, side * 0.246, 0.016, 0.428, 0.113, 0.155, 0.076, sphere);
    shape(head, 0xffffff, side * 0.246 + 0.013, 0.051, 0.462, 0.034, 0.036, 0.017, sphere);
    shape(head, 0xff9393, side * 0.344, -0.112, 0.427, 0.145, 0.072, 0.022, sphere);
    shape(head, 0xfffbec, side * 0.071, -0.091, 0.45, 0.17, 0.132, 0.09, sphere);
}
shape(head, 0xa04843, 0, -0.057, 0.502, 0.092, 0.068, 0.06, sphere);
const feet: Hilo3d.Node[] = [];
for (let i = 0; i < 4; i++) {
    const foot = new Hilo3d.Node({
        name: `foot${String(i)}`,
        x: i % 2 ? 0.256 : -0.256,
        y: -0.2,
        z: i < 2 ? 0.21 : -0.412
    }).addTo(body);
    shape(foot, cream, 0, -0.18, 0, 0.234, 0.38, 0.26);
    shape(foot, 0xfffcf5, 0, -0.34, 0.05, 0.29, 0.21, 0.392);
    feet.push(foot);
}

// A layered meadow, with one marker-driven bloom beside the rabbit.
shape(garden, 0x935641, 0, -0.34, 0, 3.96, 0.45, 3.12);
shape(garden, 0xc57d52, 0, -0.23, 0, 4.01, 0.24, 3.17);
shape(garden, 0x8ed653, 0, -0.086, 0, 4.08, 0.189, 3.24);
for (const side of [-1, 1]) {
    const x = side < 0 ? -1.68 : 1.37;
    const height = side < 0 ? 1.06 : 1.31;
    const depth = side < 0 ? -0.19 : -0.91;
    shape(garden, 0x95502e, x, height / 3, depth, 0.18, height * 0.66, 0.18);
    shape(
        garden,
        side < 0 ? 0x16ae87 : 0x6fb842,
        x,
        height,
        depth,
        0.98,
        height * 1.02,
        0.96,
        sphere
    );
    shape(garden, 0x39c06e, x + 0.32, height * 0.9, depth + 0.19, 0.55, 0.64, 0.61, sphere);
    shape(garden, 0x328a6b, x * 0.82, 0.15, -0.94, 1, 0.65, 0.85, sphere);
}
for (let i = 0; i < 26; i++) {
    const x = Math.sin(i * 2.39) * 1.62;
    const z = Math.cos(i * 2.39) * 1.2;
    shape(garden, i % 2 ? 0x529f42 : 0xc0e847, x, 0.068, z, 0.074, 0.182, 0.071).rotationZ =
        i % 2 ? 30 : -18;
    if (i % 3 === 1) shape(garden, 0xe8d195, x, 0.025, z, 0.33, 0.12, 0.27, sphere);
}
function daisy(x: number, z: number, scale: number, color: number): Hilo3d.Node {
    const flower = new Hilo3d.Node({ x, z }).addTo(garden);
    flower.setScale(scale);
    shape(flower, 0x338042, 0, 0.25, 0, 0.05, 0.5, 0.05);
    shape(flower, 0x539e2e, 0.085, 0.235, 0, 0.25, 0.088, 0.1, sphere).rotationZ = 35;
    for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        shape(
            flower,
            color,
            0.152 * Math.cos(a),
            0.55 + 0.152 * Math.sin(a),
            0,
            0.174,
            0.17,
            0.104,
            sphere
        );
    }
    shape(flower, 0xffab14, 0, 0.55, 0.074, 0.18, 0.18, 0.1, sphere);
    return flower;
}
daisy(-1.2, 0.64, 0.85, 0xfff9de);
daisy(-1.64, 0.33, 0.58, 0xff773f);
daisy(0.95, 1.22, 0.6, 0xfff2ce);
const flower = daisy(1.5, 0.55, 1.08, 0xff6487);
const spark = shape(flower, 0xffd125, 0, 1.03, 0, 0.19, 0.19, 0.19);
spark.visible = false;
let flash = 0;
let effectCount = 0;

function motion(
    name: string,
    duration: number,
    stride: number,
    bounce: number
): Hilo3d.AnimationClip {
    const times = Array.from({ length: 17 }, (_, i) => (i * duration) / 16);
    const tracks: Hilo3d.AnimationTrack[] = feet.map(
        (foot, index) =>
            new Hilo3d.AnimationTrack({
                target: foot.name,
                property: 'rotation',
                times,
                values: times.flatMap(time => {
                    const angle =
                        Math.sin(
                            (time / duration) * Math.PI * 2 +
                                (index === 0 || index === 3 ? 0 : Math.PI)
                        ) * stride;
                    return [Math.sin(angle / 2), 0, 0, Math.cos(angle / 2)];
                })
            })
    );
    tracks.push(
        new Hilo3d.AnimationTrack({
            target: 'body',
            property: 'translation',
            times,
            values: times.flatMap(time => [
                0,
                0.65 + (1 - Math.cos((time / duration) * Math.PI * 4)) * bounce,
                0
            ])
        })
    );
    tracks.push(
        new Hilo3d.AnimationTrack({
            target: 'body',
            property: 'scale',
            times: [0],
            values: name === 'Sleep' ? [1.05, 0.6, 1.05] : [1, 1, 1]
        })
    );
    return new Hilo3d.AnimationClip({
        name,
        tracks,
        markers: name === 'Attack' ? [{ name: 'flower-spark', time: duration * 0.45 }] : []
    });
}
const idle = motion('Idle', 2, 0, 0.012);
const walk = motion('Walk', 1.2, 0.4, 0.035);
const run = motion('Run', 0.65, 0.9, 0.08);
const happy = motion('Happy', 0.8, 0.2, 0.22);
const sleep = motion('Sleep', 3, 0, 0.012);
const attack = motion('Attack', 0.6, 1.2, 0.12);
const clips = [idle, walk, run, happy, sleep, attack];
const animation = new Hilo3d.Animation({ rootNode: actor, clips });
actor.setAnim(animation);
const locomotion = new Hilo3d.AnimationBlendTree1D('Locomotion', 'speed', [
    { threshold: 0, clip: idle },
    { threshold: 1, clip: walk },
    { threshold: 2.4, clip: run }
]);
const layer = animation.addLayer({
    name: 'body',
    motions: [locomotion, idle, walk, run, happy, sleep, attack],
    onEvent(event) {
        if (event.name === 'flower-spark') {
            flash = 0.45;
            effectCount++;
            spark.visible = true;
        }
    }
});
layer.play('Locomotion');

function input(label: string): HTMLInputElement {
    const element = document.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`);
    if (!element) throw new Error('Animation control missing');
    return element;
}
const speed = input('Speed');
const attentionSlider = input('Head attention');
const status = document.querySelector('#motion-status');
const buttons = document.querySelector('#motion-buttons');
if (!status || !buttons) throw new Error('Animation panel missing');
for (const name of ['Idle', 'Walk', 'Run', 'Happy', 'Sleep', 'Attack']) {
    const button = document.createElement('button');
    button.textContent = name;
    button.addEventListener('click', () => {
        layer.play(name, {
            fade: 0.3,
            synchronize: name === 'Walk' || name === 'Run',
            loop: name !== 'Happy' && name !== 'Attack'
        });
    });
    buttons.append(button);
}
speed.addEventListener('input', () => {
    layer.play('Locomotion', { fade: 0.3, synchronize: true });
});
input('Playback rate').addEventListener('input', () => {
    layer.playbackRate = Number(input('Playback rate').value);
});
function look(name: string, angle: number): Hilo3d.AnimationClip {
    return new Hilo3d.AnimationClip({
        name,
        tracks: [
            new Hilo3d.AnimationTrack({
                target: 'head',
                property: 'rotation',
                times: [0],
                values: [0, Math.sin(angle / 2), 0, Math.cos(angle / 2)]
            })
        ]
    });
}
const attention = new Hilo3d.AnimationBlendTree1D('Look', 'attention', [
    { threshold: -1, clip: look('left', -0.7) },
    { threshold: 1, clip: look('right', 0.7) }
]);
animation
    .addLayer({ name: 'attention', mode: 'additive', mask: { head: 1 }, motions: [attention] })
    .play('Look');
animation.setParameter('speed', 0);
ticker.addTick({
    tick(milliseconds: number): void {
        const seconds = milliseconds / 1000;
        animation.setParameter('speed', Number(speed.value), 0.12, seconds);
        animation.setParameter('attention', Number(attentionSlider.value));
        flash = Math.max(0, flash - seconds);
        animation.update(seconds);
        if (layer.finished) layer.play('Locomotion', { fade: 0.3 });
        spark.visible = flash > 0;
        spark.y = 1.4 - flash;
        const name = layer.currentMotion ?? 'Stopped';
        if (document.body.dataset['animationMotion'] !== name) {
            for (const button of buttons.querySelectorAll('button')) {
                button.setAttribute('aria-pressed', String(name === button.textContent));
            }
        }
        spark.rotationY += milliseconds * 0.2;
        const summary = `${name} · speed ${animation.getParameter('speed').toFixed(2)}`;
        if (status.textContent !== summary) status.textContent = summary;
        document.body.dataset['animationReady'] = 'true';
        document.body.dataset['animationModel'] = 'BlockCreature';
        document.body.dataset['animationClipCount'] = String(clips.length);
        document.body.dataset['animationBodyScale'] = body.scaleY.toFixed(2);
        document.body.dataset['animationMotion'] = layer.currentMotion ?? '';
        document.body.dataset['animationEffect'] = String(spark.visible);
        document.body.dataset['animationEffectCount'] = String(effectCount);
    }
});
// Evaluate behavior and pose before scene transform collection and rendering.
ticker.removeTick(stage);
ticker.addTick(stage);
context.onDispose(() => {
    animation.destroy();
});

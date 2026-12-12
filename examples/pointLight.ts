import * as H from '../src/Hilo3d';
import { createExampleContext } from './shared/init';

const { camera, stage, directionLight, ambientLight, onDispose } = await createExampleContext({
    camera: { far: 50, near: 0.1, y: 8.95, z: 7.7 },
    stage: {
        useInstanced: true,
        clearColor: new H.Color(0.005, 0.014, 0.038),
        renderPipeline: new H.PostProcessRenderPipelineFactory({
            bloom: { intensity: 0.345, threshold: 0.95, scatter: 0.72 },
            colorUber: { toneMapping: 'aces', exposure: -0.43, vignetteIntensity: 0.42 }
        })
    },
    controls: {
        target: new H.Vector3(0, 0.68, 0),
        minDistance: 4,
        maxDistance: 22,
        maxPolarAngle: 1.46
    }
});
directionLight.amount = 0.16;
ambientLight.amount = 0.36;
function fitStage(): void {
    camera.fov = (Math.atan(Math.max(0.277, 0.35 / camera.aspect)) * 360) / Math.PI;
}
fitStage();
window.addEventListener('resize', fitStage);
onDispose(() => {
    window.removeEventListener('resize', fitStage);
});

// The pool receives the shadow. Its shallow corrugations spread out each moving highlight.
const water = new H.PBRMaterial({
    baseColor: new H.Color(0.025, 0.055, 0.078),
    emissionFactor: new H.Color(0.003, 0.009, 0.032),
    metallic: 0.59,
    roughness: 0.255
});
const pool = new H.PlaneGeometry({
    width: 16,
    height: 16,
    widthSegments: 124,
    heightSegments: 124
});
const ripples = pool.vertices;
if (!ripples) throw new Error('Missing pool positions');
ripples.traverse((vertex, index) => {
    if (!(vertex instanceof H.Vector3)) throw new TypeError('Expected 3D vertex');
    const distance = Math.hypot(vertex.x, vertex.y);
    vertex.z = 0.019 * Math.sin(distance * 7.5) * Math.exp(-0.16 * distance);
    ripples.set(index, vertex);
});
pool.calculateNormals();
new H.Mesh({
    rotationX: -90,
    geometry: pool,
    material: water,
    castShadows: false
}).addTo(stage);

// Shape a unit sphere into a cupped petal. Reuse this surface in every tier.
const petal = new H.SphereGeometry({ radius: 1, widthSegments: 28, heightSegments: 22 });
const positions = petal.vertices;
if (!positions) throw new Error('Missing petal positions');
positions.traverse((vertex, index) => {
    if (!(vertex instanceof H.Vector3)) throw new TypeError('Expected 3D vertex');
    const t = (1 + vertex.y) * 0.5;
    const width = 0.29 * (1.24 - 0.52 * t);
    const x = vertex.x * width;
    const bulge = 0.29 * t * t * t + 1.16 * x * x - 0.06 * Math.sin(t * Math.PI);
    vertex.set(x, bulge - vertex.z * 0.053, t + 0.23);
    positions.set(index, vertex);
});
petal.calculateNormals();
const pearl = new H.PBRMaterial({
    baseColor: new H.Color(0.54, 0.56, 0.96),
    metallic: 0.24,
    roughness: 0.31,
    diffuseTransmissionFactor: 0.27,
    diffuseTransmissionColor: new H.Color(0.98, 0.62, 0.85)
});
function tier(count: number, length: number, lift: number, offset: number): void {
    for (let i = 0; i < count; i++) {
        const branch = new H.Node({ rotationY: offset + (360 * i) / count }).addTo(stage);
        new H.Mesh({
            y: 0.26 + lift * 0.005,
            geometry: petal,
            material: pearl,
            useInstanced: true,
            rotationX: -lift,
            rotationZ: 9
        })
            .setScale(length)
            .addTo(branch);
    }
}
tier(11, 2.16, 2, 2);
tier(9, 1.84, 16, 18);
tier(7, 1.56, 29, 40);
tier(6, 1.27, 41, 5);

const spark = new H.SphereGeometry({ radius: 1, heightSegments: 7, widthSegments: 10 });
// A golden-angle distribution keeps the floating pollen deterministic.
const pollen = new H.BasicMaterial({ lightType: 'NONE', diffuse: new H.Color(4.2, 2.65, 0.7) });
const grainCount = 95;
const goldenAngle = Math.PI * (3 - Math.sqrt(5));
for (let i = 0; i < grainCount; i++) {
    const angle = i * goldenAngle;
    const radius = 0.12 + Math.sqrt(i / grainCount) * 5.5;
    new H.Mesh({
        geometry: spark,
        material: pollen,
        useInstanced: true,
        castShadows: false,
        x: radius * Math.cos(angle),
        y: 0.22 + ((i * 37) % 83) / 32,
        z: radius * Math.sin(angle)
    })
        .setScale(0.005 + 0.011 * (Math.cos(i) * 0.5 + 0.5))
        .addTo(stage);
}
const motion = matchMedia('(prefers-reduced-motion: reduce)');
// The brightest light travels outside the petals, casting a moving six-face point shadow.
const orbits = [
    {
        color: new H.Color(0.013, 0.61, 1),
        radius: 3.06,
        lift: 1.82,
        speed: 0.54,
        phase: 2.18,
        amount: 32
    },
    {
        color: new H.Color(1, 0.015, 0.4),
        radius: 3.24,
        lift: 1.78,
        speed: -0.44,
        phase: 0.78,
        amount: 22
    },
    {
        color: new H.Color(1, 0.32, 0.07),
        radius: 0.24,
        lift: 1.45,
        speed: 0.73,
        phase: 3.8,
        amount: 3.0
    }
];
for (const [index, orbit] of orbits.entries()) {
    const { color, radius, lift, speed, phase, amount } = orbit;
    const light = new H.PointLight({
        color,
        amount,
        range: 8,
        ...(index === 0
            ? { shadow: { width: 512, height: 512, minBias: 0.001, maxBias: 0.02 } }
            : {})
    }).addTo(stage);
    const glow = new H.BasicMaterial({
        lightType: 'NONE',
        diffuse: new H.Color(color.r * 10, color.g * 10, color.b * 10)
    });
    // Samples behind the head follow its analytic path. The markers never block their own light.
    const trail = Array.from({ length: 22 }, (_, i) => {
        const mesh = new H.Mesh({
            geometry: spark,
            material: glow,
            castShadows: false,
            useInstanced: true
        })
            .setScale(i === 0 ? 0.085 : 0.026 * (1 - i / 22))
            .addTo(stage);
        const spread = i * 0.007;
        return {
            mesh,
            delay: i * 0.042,
            x: spread * Math.sin(i * 7.8),
            y: spread * Math.sin(i * 5.4),
            z: spread * Math.cos(i * 2.3)
        };
    });
    let angle = phase;
    function positionLight(): void {
        for (const bead of trail) {
            const t = angle - bead.delay * speed;
            const z = radius * Math.sin(t);
            bead.mesh.setPosition(
                radius * Math.cos(t) + bead.x,
                lift + Math.sin(t * 2 + index) * 0.4 + 0.1 * z + bead.y,
                z + bead.z
            );
        }
        const head = trail[0]?.mesh;
        if (head) light.setPosition(head.x, head.y, head.z);
    }
    positionLight();
    light.onUpdate = dt => {
        if (motion.matches) return;
        angle += dt * 0.001 * speed;
        positionLight();
    };
}

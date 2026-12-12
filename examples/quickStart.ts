import * as Hilo3d from '../src/Hilo3d';
import { environmentMaterialDefaults } from './shared/environment';
import { createExampleContext, loadEnvironmentMaps } from './shared/init';
import { createLumenRoundedBox } from './shared/lumenGeometry';

// Keep the same framing across portrait phones and wide gallery windows.
function fieldOfView(): number {
    return (360 / Math.PI) * Math.atan(0.36 * Math.max(1, innerHeight / innerWidth));
}

// A single emissive map paints the instrument markings onto the studio floor.
function createDial(): Hilo3d.Texture<HTMLCanvasElement> {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1024;
    const pen = canvas.getContext('2d');
    if (!pen) throw new Error('Cannot paint the stage');
    pen.translate(512, 512);
    pen.scale(1.5, 1.5);
    const ring = (
        radius: number,
        width: number,
        color: string | CanvasGradient,
        dash: number[]
    ): void => {
        pen.beginPath();
        pen.strokeStyle = color;
        pen.lineWidth = width;
        pen.setLineDash(dash);
        pen.arc(0, 0, radius, 0, 2 * Math.PI);
        pen.stroke();
    };
    const glow = pen.createLinearGradient(-145, 0, 145, 0);
    glow.addColorStop(0, '#55dcff');
    glow.addColorStop(0.53, '#6296ff');
    glow.addColorStop(1, '#ae85ff');
    ring(111, 1.2, '#6293d7', []);
    ring(116, 4, glow, [25, 5]);
    ring(126, 7, glow, [1, 4]);
    ring(147, 1, '#2d507a', []);
    ring(199, 1, '#1d385b', []);
    return new Hilo3d.Texture({ image: canvas, minFilter: Hilo3d.constants.LINEAR_MIPMAP_LINEAR });
}

const night = new Hilo3d.Color(0.006, 0.011, 0.032);
const { camera, stage, ticker, stats, directionLight, ambientLight, lifecycle } =
    await createExampleContext({
        camera: { fov: fieldOfView(), near: 0.1, far: 60, x: 3.4, y: 2.58, z: 4.4 },
        controls: {
            target: new Hilo3d.Vector3(),
            minDistance: 2.6,
            maxDistance: 8,
            maxPolarAngle: 1.55
        },
        stage: {
            antialias: true,
            clearColor: night,
            fog: new Hilo3d.Fog({ color: night, start: 7, end: 13 }),
            renderPipeline: new Hilo3d.PostProcessRenderPipelineFactory({
                bloom: { threshold: 1.12, intensity: 0.17 },
                colorUber: { exposure: -0.4, toneMapping: 'aces', vignetteIntensity: 0.38 },
                opaqueTexture: false
            })
        },
        autoStart: false
    });
stats.dispose();
const resize = (): void => {
    camera.fov = fieldOfView();
};
window.addEventListener('resize', resize);
lifecycle.onDispose(() => {
    window.removeEventListener('resize', resize);
});

async function start(): Promise<void> {
    const maps = await loadEnvironmentMaps();
    lifecycle.onDispose(() => {
        maps.brdfLUT.destroy();
        maps.diffuseEnvMap.destroy();
        maps.specularEnvMap.destroy();
        maps.skyboxMap.destroy();
    });
    if (lifecycle.disposed) return;

    const environment = environmentMaterialDefaults(maps);
    const enamel = (r: number, g: number, b: number): Hilo3d.PBRMaterial =>
        new Hilo3d.PBRMaterial({
            ...environment,
            baseColor: new Hilo3d.Color(r, g, b),
            metallic: 0.54,
            roughness: 0.255,
            clearcoatFactor: 0.65
        });
    // The diagonal row + z - x ranges from -3 to 3. Each band shares one finish.
    const finishes = [
        enamel(0.225, 0.048, 0.57),
        enamel(0.175, 0.048, 0.59),
        enamel(0.118, 0.065, 0.63),
        enamel(0.042, 0.135, 0.76),
        enamel(0.02, 0.31, 0.8),
        enamel(0.013, 0.61, 0.7),
        enamel(0.17, 0.81, 0.74)
    ];
    const graphite = new Hilo3d.PBRMaterial({
        ...environment,
        baseColor: new Hilo3d.Color(0.015, 0.023, 0.046),
        metallic: 0.64,
        roughness: 0.22
    });
    const core = new Hilo3d.BasicMaterial({
        lightType: 'NONE',
        diffuse: new Hilo3d.Color(0.065, 2.9, 3.5)
    });

    // 27 pieces share a single beveled shape. Parenting them by row makes
    // each layer move as one while the cube itself gently floats.
    const cube = new Hilo3d.Node({ y: 0.18, rotationX: 6, rotationZ: -12 }).addTo(stage);
    const tile = createLumenRoundedBox();
    const layers = [-1, 0, 1].map(row => {
        const layer = new Hilo3d.Node({ y: row * 0.578 }).addTo(cube);
        for (const x of [-1, 0, 1]) {
            for (const z of [-1, 0, 1]) {
                const isFaceCenter = Math.abs(row) + Math.abs(x) + Math.abs(z) === 1;
                const material = isFaceCenter ? graphite : finishes[3 + row + z - x];
                if (!material) throw new Error('Missing tile finish');
                new Hilo3d.Mesh({
                    geometry: tile,
                    material,
                    x: x * 0.55,
                    z: z * 0.55
                })
                    .setScale(0.526)
                    .addTo(layer);
            }
        }
        if (row !== 0) {
            new Hilo3d.Mesh({
                geometry: tile,
                material: core,
                y: -row * 0.29,
                scaleX: 1.48,
                scaleY: 0.035,
                scaleZ: 1.48
            }).addTo(layer);
        }
        return layer;
    });
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let seconds = 0;
    cube.onUpdate = dt => {
        if (!motion.matches) seconds += dt / 1000;
        cube.y = 0.18 + Math.sin(seconds * 1.65) * 0.075;
        cube.rotationY = Math.sin(seconds * 0.55) * 8 - 10;
        layers.forEach((layer, index) => {
            layer.rotationY = 12 * Math.sin(seconds * 0.9 + index * 1.5);
        });
    };
    // Narrow light bars run through the graphite tiles and end just above the enamel.
    const signal = new Hilo3d.BasicMaterial({
        lightType: 'NONE',
        diffuse: new Hilo3d.Color(0.32, 3.44, 4.0)
    });
    for (const [index, layer] of layers.entries()) {
        if (index === 1) {
            for (const yaw of [0, 90]) {
                new Hilo3d.Mesh({
                    geometry: tile,
                    material: signal,
                    scaleX: 1.66,
                    scaleY: 0.115,
                    scaleZ: 0.115,
                    rotationY: yaw
                }).addTo(layer);
            }
        } else {
            new Hilo3d.Mesh({
                geometry: tile,
                material: signal,
                scaleX: 0.115,
                scaleY: 0.54,
                scaleZ: 0.115
            }).addTo(layer);
        }
    }
    const dial = createDial();
    lifecycle.onDispose(() => dial.destroy());
    const floor = new Hilo3d.LazyTexture({
        src: new URL('./image/hilo-showroom-grid-v2.jpg', import.meta.url).href,
        minFilter: Hilo3d.constants.LINEAR_MIPMAP_LINEAR
    });
    lifecycle.onDispose(() => floor.destroy());
    new Hilo3d.Mesh({
        y: -1.48,
        rotationX: -90,
        geometry: new Hilo3d.PlaneGeometry({ widthSegments: 48, heightSegments: 48 }),
        castShadows: false,
        material: new Hilo3d.PBRMaterial({
            baseColorMap: floor,
            emission: { texture: dial, encoding: 'srgb' },
            emissionFactor: new Hilo3d.Color(0.48, 0.48, 0.59),
            baseColor: new Hilo3d.Color(0.095, 0.135, 0.29),
            metallic: 0.39,
            roughness: 0.52
        })
    })
        .setScale(12)
        .addTo(stage);
    ambientLight.amount = 0.15;
    directionLight.amount = 2.2;
    directionLight.color.set(0.7, 0.91, 1, 1);
    directionLight.shadow = {
        width: 1024,
        height: 1024,
        cameraInfo: {
            left: -3,
            right: 3,
            bottom: -3,
            top: 3,
            near: 0.1,
            far: 20,
            x: 4,
            y: 7,
            z: 2
        }
    };
    new Hilo3d.PointLight({
        x: -2,
        y: 2,
        z: -2,
        range: 9,
        amount: 79,
        color: new Hilo3d.Color(0.015, 0.65, 1)
    }).addTo(stage);
    new Hilo3d.PointLight({
        x: 2.5,
        y: 2,
        z: 2.5,
        range: 9,
        amount: 3.8,
        color: new Hilo3d.Color(0.47, 0.095, 1)
    }).addTo(stage);
    new Hilo3d.PointLight({
        x: 0,
        y: -0.98,
        z: 0,
        range: 3,
        amount: 5,
        color: new Hilo3d.Color(0.38, 0.095, 1)
    }).addTo(stage);
    ticker.start();
}
await start().catch((error: unknown) => {
    lifecycle.dispose();
    throw error;
});

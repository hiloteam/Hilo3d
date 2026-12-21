import { createSky } from './windmere-sky';
import { plantMeadow } from './windmere-meadow';
import { lakeLife } from './windmere-lake';
import { fir, garden, landing } from './windmere-garden';
import { windmill, cottage } from './windmere-village';
import { createFox } from './windmere-fox';
import * as H from '../../src/Hilo3d';
import { Forms, linear, terracotta as roof, wood, ink as navy } from './windmere-forms';

export interface Windmere {
    readonly terrain: H.HeightfieldTerrain;
    readonly plants: number;
    destroy(): void;
    weather(speed: number, clouds: boolean): void;
    style(toon: boolean, grass: boolean, water: boolean): void;
    tick(seconds: number, previous: number): void;
}

export function buildWindmere(stage: H.Stage, sky: H.Texture<HTMLImageElement>): Windmere {
    let seed = 481516;
    const random = (): number => {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
        return seed / 4294967296;
    };
    const clouds = createSky(stage, sky);
    const stone = new H.BasicMaterial({
        toon: { bands: 5, softness: 0.26, rim: new H.Color(0.069, 0.051, 0.022) },
        specular: new H.Color(0.042, 0.034, 0.015),
        cullMode: 'none'
    });
    const flora = new H.BasicMaterial({
        lightType: 'LAMBERT',
        toon: { bands: 5, softness: 0.28, rim: new H.Color(0.045, 0.05, 0) },
        cullMode: 'none',
        wind: { amplitude: 0.112, direction: 0.23 }
    });
    const heights = new Float32Array(193 * 193);
    const hill = (x: number, z: number, cx: number, cz: number, r: number, d: number): number =>
        Math.exp(-(((x - cx) / r) ** 2 + ((z - cz) / d) ** 2));
    for (let i = 0; i < heights.length; i++) {
        const x = ((i % 193) - 96) / 3,
            z = (Math.floor(i / 193) - 96) / 3;
        const bank = Math.min(1, Math.max(0, (Math.abs(x) + 0.63 * z - 9.5) / 3));
        const shore = Math.min(1, Math.max(0, (-z - 10) / 8));
        const rough =
            0.096 * Math.sin(x * 1.43 + z * 1.9) +
            0.067 * Math.sin(z * 3.1 - x * 0.43) +
            0.035 * random();
        heights[i] =
            -1.39 +
            3.72 * hill(x, z, 3.9, -5.4, 5.9, 5.6) +
            3.16 * hill(x, z, -10, -4.1, 5.8, 6.2) +
            3.05 * bank -
            1.365 * hill(x, z, 0, 3.3, 3.96, 2.62) +
            shore * (3.9 + 2 * Math.cos(x * 0.52) + Math.sin(x * 0.6 + z * 0.38)) +
            rough;
    }
    const terrain = new H.HeightfieldTerrain({
        heights,
        size: 64,
        tileCells: 48,
        lodDistances: [13, 31],
        layers: [
            { color: linear(0xe2bf7b), weight: (_x, _z, h) => (h < 0.36 ? 1 : 0) },
            {
                color: linear(0x74ac48),
                weight: (x, z, h) => (h < 0.31 ? 0 : 0.96 + Math.sin(x * 0.59 + z * 0.83) ** 2)
            },
            {
                color: linear(0xbdd55a),
                weight: (x, z, h) => (h < 0.3 ? 0 : Math.max(0, Math.sin(x * 0.72 - z * 0.43)) ** 3)
            },
            {
                color: linear(0x526c5d),
                weight: (_x, _z, _h, slope) => Math.max(0, slope - 0.58) * 4
            }
        ]
    });
    terrain.root.addTo(stage);
    // The low slopes face the key light. They receive the village's moving shadows
    // without redrawing the entire lake bed into both views' cascades.
    for (const tile of terrain.root.children) {
        if (tile instanceof H.Mesh) tile.castShadows = false;
    }
    const island = terrain.heightAt(3.8, -5.5);
    const wheel = windmill(stage, stone, 3.8, island, -5.5);
    const town = new Forms();
    for (const [x, z, s, color] of [
        [-0.5, -5.2, 1.15, roof],
        [1, -7, 0.88, 0x285073],
        [7.1, -4.25, 1.22, roof],
        [8.5, -6.15, 1.17, 0xd86632],
        [-6.7, -4.35, 1.26, 0xb33d2b],
        [-9.22, -5.4, 1.21, navy],
        [-10.4, -3.3, 0.96, roof]
    ] as const)
        cottage(town, x, terrain.heightAt(x, z) - 0.12, z, s, color);
    // Stone quay, timber bridge and painted rails.
    for (let i = 0; i <= 26; i++) {
        const x = -7 + i * 0.32,
            y = 0.69 + Math.sin((i * Math.PI) / 26) * 0.46,
            z = -3.7;
        town.box(x, y, z, 0.327, 0.16, 1.05, 0x955239);
        for (const side of [-1, 1]) {
            town.box(x, y + 0.47, z + side * 0.48, 0.345, 0.067, 0.07, 0xcc5133);
            if (i % 3 === 0) town.box(x, y + 0.25, z + side * 0.48, 0.065, 0.62, 0.08, wood);
            if (i % 6 === 0) town.cone(x, -1, z + side * 0.41, 0.092, 0.077, y + 1, wood, 6);
        }
    }
    for (let i = 0; i < 130; i++) {
        const x = random() * 28 - 14,
            z = random() * 12 - 10,
            y = terrain.heightAt(x, z);
        if (y < -0.65 || y > 0.61) continue;
        const r = 0.13 + random() * 0.45;
        town.oval(x, y, z, r * 1.52, r, r * 1.32, i % 2 ? 0x858171 : 0x707371, 6);
    }
    const plantsModel = new Forms();
    landing(stage, stone);
    garden(terrain, town, plantsModel, random);
    town.place(stage, stone);
    const gardenMesh = plantsModel.place(stage, stone, false);
    const meadow = plantMeadow(terrain);
    const pines = terrain.scatter({
        seed: 2003,
        count: 2650,
        geometry: fir(),
        material: flora,
        scale: [0.41, 1.19],
        thinDistance: 32,
        density: (x, z, h) => (h > 0.61 && (z < -10 || Math.abs(x) > 13) ? 0.78 : 0)
    });
    const fox = createFox(stage);
    const lake = lakeLife(stage, stone, terrain, random);
    const birds = new Forms();
    for (let i = 0; i < 12; i++) {
        const x = random() * 11 - 6,
            y = 7.4 + random() * 2.75,
            z = -6 - random() * 12;
        for (const sign of [-1, 1])
            birds.tri(
                [x, y, z],
                [x + sign * 0.29, y + 0.14, z],
                [x + sign * 0.13, y + 0.12, z - 0.08],
                navy
            );
    }
    const flock = birds.place(
        stage,
        new H.BasicMaterial({ lightType: 'NONE', cullMode: 'none' }),
        false
    );
    const plain = new H.BasicMaterial({ lightType: 'LAMBERT', cullMode: 'none' });
    const plainGrass = new H.BasicMaterial({
        lightType: 'LAMBERT',
        cullMode: 'none',
        wind: { amplitude: 0.112, direction: 0.23 }
    });
    const vegetation = new H.Node().addTo(terrain.root);
    for (const child of [...terrain.root.children])
        if (child instanceof H.Mesh && child.material === flora) child.addTo(vegetation);
    let wind = flora;
    let windTime = 0,
        windSpeed = 1,
        cloudCover = true;
    return {
        terrain,
        plants: meadow.count + pines,
        destroy() {
            clouds.destroy();
        },
        weather(speed, visible) {
            windSpeed = speed;
            cloudCover = visible;
        },
        style(toon, showGrass, water) {
            lake.water(water);
            vegetation.visible = showGrass;
            gardenMesh.visible = showGrass;
            fox.style(toon);
            meadow.style(toon, showGrass);
            wind = toon ? flora : plainGrass;
            stage.traverse(node => {
                if (node instanceof H.Mesh) {
                    if (node.material === plain || node.material === stone)
                        node.material = toon ? stone : plain;
                    if (node.material === plainGrass || node.material === flora)
                        node.material = wind;
                }
                return H.Node.TRAVERSE_STOP_NONE;
            });
        },
        tick(t, previous) {
            const priorWind = windTime;
            windTime += (t - previous) * windSpeed;
            wheel.rotationZ = 25 - windTime * 13;
            fox.tick(t);
            meadow.tick(windTime, priorWind);
            clouds.tick(windTime, cloudCover);
            lake.tick(t);
            flock.x = Math.sin(t * 0.16) * 6;
            wind.setWindTime(windTime, priorWind);
        }
    };
}

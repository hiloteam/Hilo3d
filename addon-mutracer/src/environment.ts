import { EnvironmentLight, Texture, loadRGBE } from '@meimu/mutracer';
import type { MuTracerEnvironment } from './options.js';

/** MuTracer expects equirectangular linear radiance with the zenith on row zero. */
export async function environmentLight(options: MuTracerEnvironment): Promise<EnvironmentLight> {
    const { map, intensity = 1, rotation = 0 } = options;
    const texture = typeof map === 'string' ? await loadRGBE(map) : new Texture(map);
    if (!texture) throw new Error('Could not load MuTracer RGBE environment');
    const light = new EnvironmentLight({ map: texture, intensity });
    const c = Math.cos(rotation),
        s = Math.sin(rotation);
    light.transform = new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
    return light;
}

import { rebakeSceneLighting } from './cell-lighting';
import type { SceneDocument } from './scene';

self.onmessage = (event: MessageEvent<SceneDocument>): void => {
    try {
        const scene = event.data;
        rebakeSceneLighting(scene);
        self.postMessage({ scene });
    } catch (error) {
        self.postMessage({ error: error instanceof Error ? error.message : String(error) });
    }
};

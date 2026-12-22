import {
    createMuTracerStageSystem,
    MUTRACER_STAGE_SERVICE,
    type MuTracerPreview
} from '@hilo/addon-mutracer';
import { GLTFLoader, type Stage } from 'hilo3d';

/** The application supplies a lit scene, a framed perspective camera and a separate overlay. */
export async function addTracedModel(
    stage: Stage<'webgpu'>,
    src: string,
    canvas: HTMLCanvasElement
): Promise<MuTracerPreview> {
    const model = await new GLTFLoader().load({ src });
    await model.ready;
    if (model.resourceErrors.length) throw new AggregateError(model.resourceErrors, 'glTF failed');
    stage.addChild(model.node);
    await stage.installSystem(
        createMuTracerStageSystem({
            canvas,
            idleDelayMs: 350,
            maxSamples: 64,
            bounces: 10,
            caustics: { lightTracing: true, photonMapping: true },
            aovs: ['centerDepth', 'id'],
            denoiser: 'oidn'
        })
    );
    return stage.systems.get(MUTRACER_STAGE_SERVICE);
}

import type { PlayerDeployment } from './player-content';
import type { ProjectDocument } from './project';

type LoadedScene = Awaited<ReturnType<PlayerDeployment['loadScene']>>;
interface Request {
    id: string;
    abort: AbortController;
    result: Promise<LoadedScene>;
    failed: boolean;
}

/** At most one future scene owns prefetched source data. Installation belongs to the Player. */
export class PlayerSceneStaging {
    private request: Request | null = null;
    constructor(private readonly deployment: PlayerDeployment) {}

    prefetch(id: string, active: ProjectDocument, onError: (cause: unknown) => void): void {
        if (this.request?.id === id || id === active.activeSceneId) return;
        const request = this.start(id, active);
        void request.result.catch((cause: unknown) => {
            if (this.request === request && !request.abort.signal.aborted) onError(cause);
        });
    }

    async acquire(id: string, active: ProjectDocument): Promise<LoadedScene> {
        const current = this.request;
        const request = current?.id === id && !current.failed ? current : this.start(id, active);
        try {
            const scene = await request.result;
            request.abort.signal.throwIfAborted();
            return scene;
        } finally {
            if (this.request === request) this.request = null;
        }
    }

    cancel(): void {
        this.request?.abort.abort();
        this.request = null;
    }

    private start(id: string, active: ProjectDocument): Request {
        this.cancel();
        const abort = new AbortController();
        const request: Request = {
            id,
            abort,
            failed: false,
            result: this.deployment.loadScene(id, abort.signal, active)
        };
        this.request = request;
        void request.result.catch(() => {
            request.failed = true;
        });
        return request;
    }
}

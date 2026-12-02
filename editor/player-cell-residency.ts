import type { BakedCellLighting } from '../src/render/lighting/BakedCellLighting';
import type { PlayerLightingDetail } from './player-content';

interface Slot {
    readonly detail: PlayerLightingDetail;
    job: AbortController | null;
    resident: boolean;
    error: string | null;
}

/** Keep at most two independent detail transfers live, including cancelled work awaiting settlement. */
export class PlayerCellResidency {
    private readonly slots = new Map<string, Slot>();
    private selected = new Set<string>();
    private loading = 0;
    private publish: (id: string, asset: BakedCellLighting | null) => void = () => undefined;

    constructor(
        private readonly report: (
            state: 'coarse' | 'partial' | 'detail' | null,
            failure: string | null
        ) => void
    ) {}

    reset(): void {
        this.select([]);
        this.slots.clear();
        this.publish = () => undefined;
    }

    install(
        details: readonly PlayerLightingDetail[],
        publish: (id: string, asset: BakedCellLighting | null) => void
    ): void {
        this.reset();
        this.publish = publish;
        for (const detail of details) {
            this.slots.set(detail.cellId, { detail, job: null, resident: false, error: null });
        }
    }

    select(ids: readonly string[]): void {
        const next = new Set(ids.filter(id => this.slots.has(id)));
        if (next.size > 2) throw new RangeError('Player lighting supports two active detail cells');
        const previous = this.selected;
        this.selected = next;
        for (const id of previous) {
            if (next.has(id)) continue;
            const slot = this.slots.get(id);
            if (!slot) continue;
            slot.job?.abort();
            slot.error = null;
            if (slot.resident) {
                slot.resident = false;
                this.publish(id, null);
            }
        }
        this.update();
    }

    private update(): void {
        let resident = 0;
        let failure: string | null = null;
        for (const id of this.selected) {
            const slot = this.slots.get(id);
            if (!slot) continue;
            if (slot.resident) resident++;
            else if (slot.error !== null) failure ??= slot.error;
            else if (!slot.job && this.loading < 2) void this.load(slot);
        }
        const state =
            this.selected.size === 0
                ? null
                : resident === this.selected.size
                  ? 'detail'
                  : resident
                    ? 'partial'
                    : 'coarse';
        this.report(state, failure);
    }

    private async load(slot: Slot): Promise<void> {
        const job = new AbortController();
        slot.job = job;
        this.loading++;
        try {
            const asset = await slot.detail.load(job.signal);
            job.signal.throwIfAborted();
            this.publish(slot.detail.cellId, asset);
            slot.resident = true;
        } catch (cause) {
            if (!job.signal.aborted)
                slot.error = cause instanceof Error ? cause.message : String(cause);
        } finally {
            this.loading--;
            slot.job = null;
            this.update();
        }
    }
}

import { readExactResponse } from './readExactResponse.js';

/** Authored bounds, proxy error and standalone detail payload for one placed world cell. */
export interface WorldCellSource {
    readonly id: string;
    /** Bounding sphere center in world coordinates. */
    readonly center: readonly [number, number, number];
    /** World-space radius enclosing the complete cell. */
    readonly radius: number;
    /** Maximum world-space surface deviation of the always-available coarse proxy. */
    readonly geometricError: number;
    readonly detailUrl: string;
    /** Exact GLB file size after HTTP content decoding. */
    readonly detailBytes: number;
}

/** Vertical perspective projection and camera position for the current rendering viewport. */
export interface WorldCellView {
    readonly position: { readonly x: number; readonly y: number; readonly z: number };
    readonly verticalFovRadians: number;
    readonly viewportHeight: number;
}

/** Application-owned proxy placement and device-independent detailed asset lifetime. */
export interface WorldCellStreamerOptions<T extends object> {
    /** Request detail at or above this estimated projected geometric error. */
    readonly enterPixels: number;
    /** Release detail below this smaller threshold. */
    readonly exitPixels: number;
    /** Maximum simultaneous loads, including superseded jobs still settling. */
    readonly maxConcurrentLoads: number;
    /** Maximum sum of declared detail bytes for resident, loading, and staged cells. */
    readonly maxDetailBytes: number;
    /** Return a complete, detached instance for this placement. Honor cancellation through decode. */
    load(cell: WorldCellSource, signal: AbortSignal): Promise<T>;
    /** Synchronously switch the visible representation. Null restores the preloaded proxy.
     * Throwing during promotion must leave the proxy visible. Restoring a proxy must succeed. */
    show(cell: WorldCellSource, detail: T | null): void;
    /** Release a detached or unpublished instance. Must succeed even after cancellation. */
    dispose(detail: T): void;
}

/** Counts and declared payload sizes across the most recently evaluated view. */
export interface WorldCellDiagnostics {
    readonly residentCells: number;
    readonly loadingCells: number;
    readonly failedCells: number;
    readonly budgetLimitedCells: number;
    readonly residentBytes: number;
    /** Bytes held by in-flight loads and decoded detail awaiting the next update. */
    readonly reservedBytes: number;
    readonly errors: readonly { readonly id: string; readonly message: string }[];
}

interface Cell<T> {
    readonly source: WorldCellSource;
    requested: boolean;
    admitted: boolean;
    priority: number;
    job: AbortController | null;
    staged: T | null;
    resident: T | null;
    error: Error | null;
}

function positiveInteger(value: number): boolean {
    return Number.isSafeInteger(value) && value > 0;
}

/** Fetch one self-contained detail file with an exact decoded-size bound, including gzip transport. */
export async function fetchWorldCellDetail(
    cell: WorldCellSource,
    signal: AbortSignal
): Promise<ArrayBuffer> {
    if (!positiveInteger(cell.detailBytes))
        throw new RangeError('Invalid cell detail byte length.');
    signal.throwIfAborted();
    const response = await fetch(cell.detailUrl, { signal });
    return (await readExactResponse(response, cell.detailBytes, signal, 'World cell')).buffer;
}

/**
 * Refine complete authored coarse proxies according to a perspective view. Every proxy is already
 * in the scene when the streamer is constructed. Detail appears at an application update boundary.
 * The detail budget uses declared asset bytes. GPU allocation, decode scratch and coarse assets
 * belong to the loader and renderer. Call update before rendering, then destroy before teardown.
 */
export class WorldCellStreamer<T extends object> {
    readonly #options: WorldCellStreamerOptions<T>;
    readonly #cells: Cell<T>[] = [];
    readonly #byId = new Map<string, Cell<T>>();
    #heldBytes = 0;
    #active = 0;
    #destroyed = false;
    #dirty = true;
    #lastX = NaN;
    #lastY = NaN;
    #lastZ = NaN;
    #lastFocal = NaN;

    constructor(cells: readonly WorldCellSource[], options: WorldCellStreamerOptions<T>) {
        if (
            !Number.isFinite(options.enterPixels) ||
            !Number.isFinite(options.exitPixels) ||
            options.exitPixels <= 0 ||
            options.enterPixels <= options.exitPixels ||
            !positiveInteger(options.maxDetailBytes) ||
            !positiveInteger(options.maxConcurrentLoads)
        )
            throw new RangeError('Invalid world cell thresholds or budgets.');
        this.#options = {
            enterPixels: options.enterPixels,
            exitPixels: options.exitPixels,
            maxConcurrentLoads: options.maxConcurrentLoads,
            maxDetailBytes: options.maxDetailBytes,
            load: options.load.bind(options),
            show: options.show.bind(options),
            dispose: options.dispose.bind(options)
        };
        for (const source of cells) {
            if (
                !source.id.trim() ||
                this.#byId.has(source.id) ||
                !source.detailUrl.trim() ||
                !positiveInteger(source.detailBytes) ||
                !Number.isFinite(source.center[0]) ||
                !Number.isFinite(source.center[1]) ||
                !Number.isFinite(source.center[2]) ||
                !Number.isFinite(source.geometricError) ||
                source.geometricError <= 0 ||
                !Number.isFinite(source.radius) ||
                source.radius < 0
            )
                throw new TypeError('Invalid or duplicate world cell.');
            const center: [number, number, number] = [...source.center];
            const cell: Cell<T> = {
                source: Object.freeze({ ...source, center: Object.freeze(center) }),
                requested: false,
                admitted: false,
                priority: 0,
                job: null,
                staged: null,
                resident: null,
                error: null
            };
            this.#cells.push(cell);
            this.#byId.set(source.id, cell);
        }
    }

    /** Reconcile camera demand, publish ready replacements and admit new loads within both limits. */
    update(view: WorldCellView): void {
        if (this.#destroyed) throw new Error('WorldCellStreamer is destroyed.');
        const { x, y, z } = view.position;
        if (
            !Number.isFinite(x) ||
            !Number.isFinite(y) ||
            !Number.isFinite(z) ||
            !Number.isFinite(view.verticalFovRadians) ||
            view.verticalFovRadians <= 0 ||
            view.verticalFovRadians >= Math.PI ||
            !positiveInteger(view.viewportHeight)
        )
            throw new RangeError('Invalid world cell perspective view.');
        const { enterPixels, exitPixels, maxDetailBytes, maxConcurrentLoads } = this.#options;
        const focalLength = view.viewportHeight / (2 * Math.tan(view.verticalFovRadians / 2));
        if (
            !this.#dirty &&
            x === this.#lastX &&
            y === this.#lastY &&
            z === this.#lastZ &&
            focalLength === this.#lastFocal
        )
            return;
        this.#lastX = x;
        this.#lastY = y;
        this.#lastZ = z;
        this.#lastFocal = focalLength;
        this.#dirty = false;
        for (const cell of this.#cells) {
            const { center, radius, geometricError } = cell.source;
            const distance = Math.hypot(x - center[0], y - center[1], z - center[2]) - radius;
            const error = distance > 0 ? (geometricError * focalLength) / distance : Infinity;
            cell.requested = error >= (cell.requested ? exitPixels : enterPixels);
            // Give the incumbent the same hysteresis margin when two nearby cells compete for bytes.
            cell.priority = cell.admitted ? error * (enterPixels / exitPixels) : error;
            if (!cell.requested) cell.error = null;
        }
        this.#cells.sort((a, b) => b.priority - a.priority);
        let remaining = maxDetailBytes;
        for (const cell of this.#cells) {
            cell.admitted = cell.requested && !cell.error && cell.source.detailBytes <= remaining;
            if (cell.admitted) remaining -= cell.source.detailBytes;
            else this.release(cell);
        }
        for (const cell of this.#cells) {
            if (!cell.admitted) continue;
            if (cell.staged) this.publish(cell, cell.staged);
            else if (
                !cell.resident &&
                !cell.job &&
                this.#active < maxConcurrentLoads &&
                cell.source.detailBytes <= maxDetailBytes - this.#heldBytes
            )
                void this.load(cell);
        }
    }

    /** Allow the next update to re-request a failed cell. Leaving and revisiting also retries. */
    retry(id: string): void {
        if (this.#destroyed) throw new Error('WorldCellStreamer is destroyed.');
        const cell = this.#byId.get(id);
        if (!cell) throw new RangeError('Unknown world cell.');
        this.#dirty = true;
        cell.error = null;
    }

    /** Inspect failures, pressure, residency and live reservations, including cancelled loads. */
    getDiagnostics(): WorldCellDiagnostics {
        let residentCells = 0,
            residentBytes = 0,
            budgetLimitedCells = 0;
        const errors: { id: string; message: string }[] = [];
        for (const cell of this.#cells) {
            if (cell.resident) {
                residentCells++;
                residentBytes += cell.source.detailBytes;
            }
            if (cell.error) errors.push({ id: cell.source.id, message: cell.error.message });
            else if (cell.requested && !cell.admitted) budgetLimitedCells++;
        }
        return {
            residentCells,
            loadingCells: this.#active,
            failedCells: errors.length,
            errors,
            residentBytes,
            reservedBytes: this.#heldBytes - residentBytes,
            budgetLimitedCells
        };
    }

    /** Restore all shown proxies and cancel pending loads. Late results are disposed on arrival. */
    destroy(): void {
        if (this.#destroyed) return;
        this.#destroyed = true;
        for (const cell of this.#cells) {
            cell.requested = false;
            cell.admitted = false;
            this.release(cell);
        }
    }

    private release(cell: Cell<T>): void {
        if (cell.job && !cell.job.signal.aborted) cell.job.abort();
        const detail = cell.resident ?? cell.staged;
        if (!detail) return;
        if (cell.resident) this.#options.show(cell.source, null);
        this.#options.dispose(detail);
        cell.resident = cell.staged = null;
        this.#heldBytes -= cell.source.detailBytes;
    }

    private async load(cell: Cell<T>): Promise<void> {
        const job = new AbortController();
        cell.job = job;
        this.#active++;
        this.#heldBytes += cell.source.detailBytes;
        try {
            const detail = await this.#options.load(cell.source, job.signal);
            if (job.signal.aborted) this.#options.dispose(detail);
            else cell.staged = detail;
        } catch (reason) {
            if (!job.signal.aborted)
                cell.error = reason instanceof Error ? reason : new Error(String(reason));
        } finally {
            if (!cell.staged) this.#heldBytes -= cell.source.detailBytes;
            this.#dirty = true;
            this.#active--;
            cell.job = null;
        }
    }

    private publish(cell: Cell<T>, detail: T): void {
        cell.staged = null;
        try {
            this.#options.show(cell.source, detail);
            cell.resident = detail;
        } catch (reason) {
            cell.error = reason instanceof Error ? reason : new Error(String(reason));
            this.#dirty = true;
            this.#options.dispose(detail);
            this.#heldBytes -= cell.source.detailBytes;
        }
    }
}

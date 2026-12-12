import type Camera from '../../camera/Camera';
import Vector3 from '../../math/Vector3';
import type { DynamicGlobalIlluminationSettings } from './DynamicGlobalIllumination';

interface Position {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

/** @internal World-space envelope of an edited ray-scene surface, including the prior pose. */
export interface ProbeUpdateBounds {
    readonly min: Position;
    readonly max: Position;
}

/** @internal A rolling window on a fixed probe lattice. Pending work becomes history on submit. */
export class CellProbeUpdates {
    readonly #settings: Readonly<DynamicGlobalIlluminationSettings>;
    #committedOrigin: Position;
    #pendingOrigin: Position;
    #desiredOrigin: Position;
    #dirty: Uint8Array;
    #pendingDirty: Uint8Array;
    readonly #position = new Vector3();
    #receiverPadding = 0;
    #hasDirty = false;
    #cursor = 0;
    #nextCursor = 0;
    #priorityCursor = 0;
    #nextPriorityCursor = 0;
    reused = 0;
    prioritized = 0;

    constructor(settings: Readonly<DynamicGlobalIlluminationSettings>) {
        this.#settings = settings;
        this.#committedOrigin = this.#pendingOrigin = this.#desiredOrigin = settings.origin;
        this.#dirty = new Uint8Array(settings.probeCount);
        this.#pendingDirty = new Uint8Array(settings.probeCount);
    }

    setOrigin(value: Position): void {
        const { origin, spacing } = this.#settings;
        this.#desiredOrigin = {
            x: origin.x + Math.round((value.x - origin.x) / spacing.x) * spacing.x,
            y: origin.y + Math.round((value.y - origin.y) / spacing.y) * spacing.y,
            z: origin.z + Math.round((value.z - origin.z) / spacing.z) * spacing.z
        };
    }

    get origin(): Position {
        return this.#desiredOrigin;
    }

    /** Only the low 16 bits contribute to the stable spherical quadrature phase. */
    get phaseOffset(): number {
        const {
            origin,
            spacing,
            probeCounts: [nx, ny]
        } = this.#settings;
        const dx = Math.round((this.#desiredOrigin.x - origin.x) / spacing.x);
        const dy = Math.round((this.#desiredOrigin.y - origin.y) / spacing.y);
        const dz = Math.round((this.#desiredOrigin.z - origin.z) / spacing.z);
        return (dx + nx * (dy + ny * dz)) & 0xffff;
    }

    begin(valid: boolean, parameters: Float32Array, hasView: boolean): void {
        this.#receiverPadding = hasView ? 1 : 0;
        this.#pendingOrigin = this.#desiredOrigin;
        const {
            probeCounts: [nx, ny, nz],
            spacing,
            probeCount
        } = this.#settings;
        const before = this.#committedOrigin;
        const after = this.#pendingOrigin;
        const dx = Math.round((after.x - before.x) / spacing.x);
        const dy = Math.round((after.y - before.y) / spacing.y);
        const dz = Math.round((after.z - before.z) / spacing.z);
        this.#hasDirty = false;
        this.reused = 0;
        this.prioritized = 0;
        let index = 0;
        for (let z = 0; z < nz; z++) {
            for (let y = 0; y < ny; y++) {
                for (let x = 0; x < nx; x++, index++) {
                    const px = x + dx,
                        py = y + dy,
                        pz = z + dz;
                    const overlap =
                        valid && px >= 0 && px < nx && py >= 0 && py < ny && pz >= 0 && pz < nz;
                    const previous = overlap ? px + nx * (py + ny * pz) : probeCount;
                    // Magnitude addresses the submitted history slot + 1. Positive entries get rays.
                    parameters[32 + index] = -(previous + 1);
                    this.#pendingDirty[index] = overlap
                        ? (this.#dirty[previous] ?? 0)
                        : Number(valid);
                    if (this.#pendingDirty[index]) this.#hasDirty = true;
                    if (overlap) this.reused++;
                }
            }
        }
        this.#nextCursor = valid ? this.#cursor : 0;
        this.#nextPriorityCursor = valid ? this.#priorityCursor : 0;
    }

    markBounds(
        minX: number,
        minY: number,
        minZ: number,
        maxX: number,
        maxY: number,
        maxZ: number
    ): void {
        const {
            probeCounts: [nx, ny, nz],
            spacing
        } = this.#settings;
        const origin = this.#pendingOrigin;
        // A reflected ray can hit an edited surface from a neighboring cell. Include one
        // ring of receiver probes for the frustum priority test. Background work covers farther transport.
        const pad = this.#receiverPadding;
        const firstX = Math.max(0, Math.floor((minX - origin.x) / spacing.x) - pad);
        const lastX = Math.min(nx - 1, Math.ceil((maxX - origin.x) / spacing.x) + pad);
        const firstY = Math.max(0, Math.floor((minY - origin.y) / spacing.y) - pad);
        const lastY = Math.min(ny - 1, Math.ceil((maxY - origin.y) / spacing.y) + pad);
        const firstZ = Math.max(0, Math.floor((minZ - origin.z) / spacing.z) - pad);
        const lastZ = Math.min(nz - 1, Math.ceil((maxZ - origin.z) / spacing.z) + pad);
        if (firstX > lastX || firstY > lastY || firstZ > lastZ) return;
        this.#hasDirty = true;
        for (let z = firstZ; z <= lastZ; z++) {
            for (let y = firstY; y <= lastY; y++) {
                const row = nx * (y + ny * z);
                this.#pendingDirty.fill(1, row + firstX, row + lastX + 1);
            }
        }
    }

    schedule(parameters: Float32Array, submittedFrames: number, camera?: Camera): void {
        const { probeCount, maxProbesPerFrame: budget } = this.#settings;
        // Even a one-probe budget services background lighting on alternate submissions.
        const priorityLimit = budget === 1 ? submittedFrames % 2 : budget - Math.ceil(budget / 2);
        if (camera && this.#hasDirty && priorityLimit > 0) {
            const {
                probeCounts: [nx, ny],
                spacing
            } = this.#settings;
            const origin = this.#pendingOrigin;
            for (let p = 0; p < probeCount; p++) {
                if (!this.#pendingDirty[p]) continue;
                this.#position.set(
                    origin.x + (p % nx) * spacing.x,
                    origin.y + (Math.floor(p / nx) % ny) * spacing.y,
                    origin.z + Math.floor(p / (nx * ny)) * spacing.z
                );
                this.#pendingDirty[p] = camera.isPointVisible(this.#position) ? 2 : 1;
            }
        }
        for (
            let tier = camera ? 2 : 1;
            this.#hasDirty && tier > 0 && this.prioritized < priorityLimit;
            tier--
        ) {
            for (let i = 0; i < probeCount && this.prioritized < priorityLimit; i++) {
                const p = (this.#priorityCursor + i) % probeCount;
                if (this.#pendingDirty[p] !== tier) continue;
                parameters[32 + p] = -(parameters[32 + p] ?? 0);
                this.#pendingDirty[p] = 0;
                this.#nextPriorityCursor = (p + 1) % probeCount;
                this.prioritized++;
            }
        }
        for (let selected = this.prioritized; selected < budget;) {
            const p = this.#nextCursor;
            this.#nextCursor = (p + 1) % probeCount;
            const value = parameters[32 + p] ?? 0;
            if (value > 0) continue;
            parameters[32 + p] = -value;
            this.#pendingDirty[p] = 0;
            selected++;
        }
    }

    commit(): void {
        this.#committedOrigin = this.#pendingOrigin;
        this.#cursor = this.#nextCursor;
        this.#priorityCursor = this.#nextPriorityCursor;
        const old = this.#dirty;
        this.#dirty = this.#pendingDirty;
        this.#pendingDirty = old;
    }
}

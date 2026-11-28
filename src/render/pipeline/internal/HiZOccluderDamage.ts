import { mat4 } from 'gl-matrix';
import type Vector3 from '../../../math/Vector3';
import { HIZ_DAMAGE_ROWS } from './clusteredLayout';

/** Raster tiles whose previous depth may have been written by a moved rigid occluder. */
export class HiZOccluderDamage {
    readonly #clip = mat4.create();
    #fullRows = 0;
    active = false;

    constructor(readonly rows: Uint32Array) {}

    reset(): void {
        if (this.active) this.rows.fill(0);
        this.active = false;
        this.#fullRows = 0;
    }

    /** Project the old local sphere's enclosing cube. Homogeneous bounds include shear and near-plane crossings. */
    mark(
        previousVP: Float32Array,
        model: Float32Array,
        center: Readonly<Vector3>,
        radius: number,
        near: number
    ): void {
        if (this.full) return;
        const m = mat4.multiply(this.#clip, previousVP, model);
        const { x, y, z } = center;
        const clipX = m[0] * x + m[4] * y + m[8] * z + m[12];
        const clipY = m[1] * x + m[5] * y + m[9] * z + m[13];
        const clipW = m[3] * x + m[7] * y + m[11] * z + m[15];
        const dx = radius * (Math.abs(m[0]) + Math.abs(m[4]) + Math.abs(m[8]));
        const dy = radius * (Math.abs(m[1]) + Math.abs(m[5]) + Math.abs(m[9]));
        const dw = radius * (Math.abs(m[3]) + Math.abs(m[7]) + Math.abs(m[11]));
        if (!Number.isFinite(clipX + clipY + clipW + dx + dy + dw) || !(near > 0)) {
            this.rows.fill(0xffffffff);
            this.#fullRows = HIZ_DAMAGE_ROWS;
            this.active = true;
            return;
        }
        const farW = clipW + dw;
        if (
            farW < near ||
            clipX - dx > farW ||
            clipX + dx < -farW ||
            clipY - dy > farW ||
            clipY + dy < -farW
        )
            return;
        const nearW = Math.max(near, clipW - dw);
        const minX = (clipX - dx) / (clipX - dx < 0 ? nearW : farW);
        const maxX = (clipX + dx) / (clipX + dx > 0 ? nearW : farW);
        const minY = (clipY - dy) / (clipY - dy < 0 ? nearW : farW);
        const maxY = (clipY + dy) / (clipY + dy > 0 ? nearW : farW);
        const left = tile(minX * 0.5 + 0.5 - 1e-6),
            right = tile(maxX * 0.5 + 0.5 + 1e-6);
        const top = tile(0.5 - maxY * 0.5 - 1e-6),
            bottom = tile(0.5 - minY * 0.5 + 1e-6);
        const bits = (0xffffffff << left) & (0xffffffff >>> (31 - right));
        for (let row = top; row <= bottom; row++) {
            const previous = this.rows[row] ?? 0;
            const next = (previous | bits) >>> 0;
            if (previous !== 0xffffffff && next === 0xffffffff) this.#fullRows++;
            this.rows[row] = next;
        }
        this.active = true;
    }

    get full(): boolean {
        return this.#fullRows === HIZ_DAMAGE_ROWS;
    }
}
function tile(uv: number): number {
    return Math.min(HIZ_DAMAGE_ROWS - 1, Math.max(0, Math.floor(uv * HIZ_DAMAGE_ROWS)));
}

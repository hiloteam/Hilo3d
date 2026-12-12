import { Matrix4 } from 'hilo3d';
import type { GaussianSplat } from './GaussianSplat.js';
import { sourceFor } from './data.js';

// Transform the box of centers into intervals for X, Y, Z and W. A plane can reject the
// whole cloud only when even its widest possible filtered footprint cannot cross it.
export class CloudBounds {
    readonly #clip = new Matrix4();
    readonly #low = new Float64Array(4);
    readonly #high = new Float64Array(4);
    readonly #length = new Float64Array(4);

    outside(
        node: GaussianSplat,
        modelView: Matrix4,
        projection: Matrix4,
        width: number,
        height: number
    ): boolean {
        const { min, max } = node.data;
        const matrix = this.#clip.multiply(projection, modelView).elements;
        for (let row = 0; row < 4; row++) {
            const a = matrix[row] ?? 0,
                b = matrix[row + 4] ?? 0,
                c = matrix[row + 8] ?? 0,
                d = matrix[row + 12] ?? 0;
            const lo =
                d +
                Math.min(a * min[0], a * max[0]) +
                Math.min(b * min[1], b * max[1]) +
                Math.min(c * min[2], c * max[2]);
            const hi =
                d +
                Math.max(a * min[0], a * max[0]) +
                Math.max(b * min[1], b * max[1]) +
                Math.max(c * min[2], c * max[2]);
            const epsilon = 1e-5 * (1 + Math.abs(d) + Math.abs(lo) + Math.abs(hi));
            this.#low[row] = lo - epsilon;
            this.#high[row] = hi + epsilon;
            this.#length[row] = Math.hypot(a, b, c);
        }
        const minW = this.#low[3] ?? 0;
        const maxW = this.#high[3] ?? 0;
        if (maxW <= 0 || (this.#low[2] ?? 0) > maxW || (this.#high[2] ?? 0) < -maxW) return true;
        // Do not bound the quotient across the camera plane.
        if (minW <= 0) return false;
        const extent = Math.sqrt(-2 * Math.log(node.alphaCutoff));
        const sigma = extent * node.splatScale * sourceFor(node.data).maxScale;
        for (let row = 0; row < 2; row++) {
            const lo = this.#low[row] ?? 0,
                hi = this.#high[row] ?? 0;
            const separation = Math.max(lo, -hi) - maxW;
            if (separation <= 0) continue;
            const maxNdc = Math.max(Math.abs(lo), Math.abs(hi)) / minW;
            // Bound the norm of (row - ndc * rowW) R diag(scale) by the triangle inequality.
            const radius = sigma * ((this.#length[row] ?? 0) + maxNdc * (this.#length[3] ?? 0));
            const filter = (extent * Math.sqrt(0.3) * 2 * maxW) / (row === 0 ? width : height);
            if (separation > radius + filter) return true;
        }
        return false;
    }
}

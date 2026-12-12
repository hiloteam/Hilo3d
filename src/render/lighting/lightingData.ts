import type { BakedLightingVec3 } from './BakedCellLighting';

export function object(value: unknown, label: string): Record<string, unknown> {
    if (!value || typeof value !== 'object' || Array.isArray(value))
        throw new TypeError(`${label} must be an object`);
    return value as Record<string, unknown>;
}

export function id(value: unknown): string {
    if (typeof value !== 'string' || !value.trim() || value.length > 128)
        throw new TypeError('lighting id must contain between 1 and 128 characters');
    return value;
}

export function numberIn(value: unknown, min: number, max: number, label: string): number {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max)
        throw new RangeError(`invalid ${label}`);
    return value;
}

export function integer(value: unknown, min: number, max: number, label: string): number {
    const result = numberIn(value, min, max, label);
    if (!Number.isInteger(result)) throw new RangeError(`${label} must be an integer`);
    return result;
}

export function list(value: unknown, max: number, label: string): readonly unknown[] {
    if (!Array.isArray(value) || value.length > max) throw new RangeError(`invalid ${label} array`);
    return value as unknown[];
}

export function vector(value: unknown, label: string, min = -1e6, max = 1e6): BakedLightingVec3 {
    const data = list(value, 3, label);
    if (data.length !== 3) throw new RangeError(`${label} requires three coordinates`);
    return [
        numberIn(data[0], min, max, label),
        numberIn(data[1], min, max, label),
        numberIn(data[2], min, max, label)
    ];
}

export function grid(input: Record<string, unknown>): {
    min: BakedLightingVec3;
    max: BakedLightingVec3;
    dimensions: BakedLightingVec3;
} {
    const min = vector(input['min'], 'cell minimum');
    const max = vector(input['max'], 'cell maximum');
    const dimensions = vector(input['dimensions'], 'probe dimensions', 2, 32);
    if (!dimensions.every(Number.isInteger) || dimensions[0] * dimensions[1] * dimensions[2] > 4096)
        throw new RangeError('lighting grid exceeds 4096 probes or has nonintegral dimensions');
    if (max[0] <= min[0] || max[1] <= min[1] || max[2] <= min[2])
        throw new RangeError('lighting cell bounds must enclose a nonempty volume');
    return { min, max, dimensions };
}

export const MAX_LIGHTMAP_TEXELS = 262144;

export function uniqueIds(ids: readonly string[], label: string): void {
    if (new Set(ids).size !== ids.length) throw new Error(`duplicate ${label} id`);
}

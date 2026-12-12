/** Small binary fixtures with non-native field order, padding and asymmetric colors. */
export function plyFixture(
    degree = 3,
    overrides: Record<string, number> = {}
): Uint8Array<ArrayBuffer> {
    const fields: Record<string, number> = {
        x: 0,
        y: 0,
        z: 0,
        opacity: 5,
        rot_1: 0,
        rot_3: 0,
        rot_2: 0,
        rot_0: 2,
        scale_1: Math.log(0.11),
        scale_2: Math.log(0.02),
        scale_0: Math.log(0.3),
        f_dc_1: 0,
        f_dc_2: 0,
        f_dc_0: 0
    };
    for (let i = 3 * degree * (degree + 2) - 1; i >= 0; i--) fields[`f_rest_${String(i)}`] = 0;
    Object.assign(fields, overrides);
    const header = new TextEncoder().encode(
        [
            'ply',
            'format binary_little_endian 1.0',
            'comment end_header',
            'element vertex 1',
            'property uchar quality',
            ...Object.keys(fields).map(name => `property float ${name}`),
            'end_header',
            ''
        ].join('\r\n')
    );
    const bytes = new Uint8Array(header.length + 1 + Object.keys(fields).length * 4);
    bytes.set(header);
    const view = new DataView(bytes.buffer, header.length + 1);
    Object.values(fields).forEach((value, index) => {
        view.setFloat32(index * 4, value, true);
    });
    return bytes;
}

export function splatFixture(count = 1): Uint8Array<ArrayBuffer> {
    const bytes = new Uint8Array(32 * count);
    const values = new Float32Array(bytes.buffer);
    for (let i = 0; i < count; i++) {
        values.set([0, 0, 0, 0.4, 0.08, 0.04], 8 * i);
        bytes.set([255, 0, 0, 0, 255, 128, 128, 128], 32 * i + 24);
    }
    bytes[27] = 180;
    return bytes;
}

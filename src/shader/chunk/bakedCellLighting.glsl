#if defined(HILO_BAKED_CELL_LIGHTING) && !defined(HILO_LIGHT_MAP)
layout(std140) uniform BakedCellLightingBlock {
    vec4 u_bakedCellMin[2];
    vec4 u_bakedCellMax[2];
    vec4 u_bakedCellGrid[2];
};
uniform sampler2D u_bakedCell0;
uniform sampler2D u_bakedCell1;

// Six logical top-left texels per probe: +/-X, +/-Y, +/-Z; RGB is diffuse irradiance/pi,
// alpha is first-hit distance in world units along the corresponding signed axis.
vec4 hiloBakedProbeTexel(sampler2D source, int index) {
    ivec2 size = textureSize(source, 0);
    ivec2 p = ivec2(index % size.x, index / size.x);
    return textureLod(source, hiloTextureUV((vec2(p) + 0.5) / vec2(size)), 0.0);
}

vec4 hiloBakedCell(sampler2D source, int cell, vec3 position, vec3 normal, out float influence) {
    influence = 0.0;
    vec3 dimensions = u_bakedCellGrid[cell].xyz;
    if (dimensions.x < 2.0) return vec4(0.0);
    vec3 minimum = u_bakedCellMin[cell].xyz;
    vec3 spacing = (u_bakedCellMax[cell].xyz - minimum) / (dimensions - 1.0);
    vec3 local = (position - minimum) / spacing;
    vec3 edge = min(local, dimensions - 1.0 - local);
    float nearestEdge = min(edge.x, min(edge.y, edge.z));
    float coverage = smoothstep(-0.5, 0.5, nearestEdge);
    // Cell-to-cell blend weights and influence over the environment are independent.
    // A coarse neighbor and a fine home cell can have very different spacings.
    influence = smoothstep(-0.5, 0.0, nearestEdge);
    if (coverage <= 0.0) return vec4(0.0);
    vec3 grid = clamp(local, vec3(0.0), dimensions - 1.0);
    ivec3 base = ivec3(min(floor(grid), dimensions - 2.0));
    vec3 fraction = grid - vec3(base);
    vec3 rgb = vec3(0.0);
    float total = 0.0;
    for (int i = 0; i < 8; i++) {
        ivec3 corner = ivec3(i & 1, (i >> 1) & 1, i >> 2);
        vec3 weights = mix(1.0 - fraction, fraction, vec3(corner));
        float weight = weights.x * weights.y * weights.z;
        if (weight <= 0.0) continue;
        ivec3 probe = base + corner;
        int first = 6 * (probe.x + int(dimensions.x) * (probe.y + int(dimensions.y) * probe.z));
        vec3 delta = (local - vec3(probe)) * spacing;
        vec3 irradiance = vec3(0.0);
        bool visible = true;
        for (int axis = 0; axis < 3; axis++) {
            int lobe = first + 2 * axis;
            int visibilitySign = delta[axis] < 0.0 ? 1 : 0;
            vec4 axisSample = hiloBakedProbeTexel(source, lobe + visibilitySign);
            float reach = abs(delta[axis]);
            if (reach > axisSample.a + max(0.00001, reach * 0.0005)) {
                visible = false;
                break;
            }
            int normalSign = normal[axis] < 0.0 ? 1 : 0;
            vec3 directional = axisSample.rgb;
            if (normalSign != visibilitySign && normal[axis] != 0.0)
                directional = hiloBakedProbeTexel(source, lobe + normalSign).rgb;
            irradiance += directional * (normal[axis] * normal[axis]);
        }
        if (visible) {
            rgb += irradiance * weight;
            total += weight;
        }
    }
    return vec4(rgb * (coverage / max(total, 0.000001)), coverage);
}

vec3 hiloBakedDiffuse(vec3 fallback, vec3 viewNormal, vec3 response) {
    vec3 position = (u_viewInverseMatrix * vec4(v_fragPos, 1.0)).xyz + u_renderOrigin.xyz;
    vec3 normal = normalize(u_viewInverseNormalMatrix * viewNormal);
    float influence0, influence1;
    vec4 combined = hiloBakedCell(u_bakedCell0, 0, position, normal, influence0) +
        hiloBakedCell(u_bakedCell1, 1, position, normal, influence1);
    return mix(fallback, response * combined.rgb / max(combined.a, 0.000001), max(influence0, influence1));
}
#endif

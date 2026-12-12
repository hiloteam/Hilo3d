#include "../method/textureEnvMap.glsl"
#include "../method/portableCoordinates.glsl"
#include "./fixMathCrash.glsl"

#ifdef HILO_HAS_IRIDESCENCE
#include "../method/iridescence.glsl"
#endif

#ifdef HILO_BASE_COLOR_MAP
uniform sampler2D u_baseColorMap;
#endif

#include "./pbr_surface.glsl"
#include "./decals.glsl"

#ifdef HILO_HAS_LIGHT
    #ifdef HILO_METALLIC_MAP
    uniform sampler2D u_metallicMap;
    #endif
    #ifdef HILO_ROUGHNESS_MAP
    uniform sampler2D u_roughnessMap;
    #endif
    #ifdef HILO_METALLIC_ROUGHNESS_MAP
    uniform sampler2D u_metallicRoughnessMap;
    #endif
    #ifdef HILO_OCCLUSION_MAP
    uniform sampler2D u_occlusionMap;
    #endif
    #ifdef HILO_DIFFUSE_ENV_MAP
        #ifdef HILO_DIFFUSE_ENV_MAP_CUBE
        uniform samplerCube u_diffuseEnvMap;
        #else
        uniform sampler2D u_diffuseEnvMap;
        #endif
    #endif
    #ifdef HILO_SPECULAR_ENV_MAP
    uniform sampler2D u_brdfLUT;
        #ifdef HILO_SPECULAR_ENV_MAP_CUBE
        uniform samplerCube u_specularEnvMap;
        #else
        uniform sampler2D u_specularEnvMap;
        #endif
    #endif
    #ifdef HILO_EMISSION_MAP
    uniform sampler2D u_emission;
    #endif
    #ifdef HILO_PBR_SPECULAR_GLOSSINESS
        #ifdef HILO_SPECULAR_GLOSSINESS_MAP
        uniform sampler2D u_specularGlossinessMap;
        #endif
    #endif
    #ifdef HILO_LIGHT_MAP
    uniform sampler2D u_lightMap;
    #endif
    #ifdef HILO_HAS_CLEARCOAT
        #ifdef HILO_CLEARCOAT_MAP
        uniform sampler2D u_clearcoatMap;
        #endif
        #ifdef HILO_CLEARCOAT_ROUGHNESS_MAP
        uniform sampler2D u_clearcoatRoughnessMap;
        #endif
    #endif
    #ifdef HILO_HAS_ANISOTROPY
        #ifdef HILO_ANISOTROPY_MAP
        uniform sampler2D u_anisotropyMap;
        #endif
    #endif
    #ifdef HILO_HAS_TRANSMISSION
    uniform sampler2D u_opaqueTexture;
        #ifdef HILO_TRANSMISSION_MAP
        uniform sampler2D u_transmissionMap;
        #endif
        #ifdef HILO_THICKNESS_MAP
        uniform sampler2D u_thicknessMap;
        #endif
    #endif
    #ifdef HILO_GTAO
    uniform sampler2D u_gtaoTexture;

    vec3 hiloDecodeGTAOBentNormal(vec2 encoded) {
        vec3 normal = vec3(encoded, 1.0 - abs(encoded.x) - abs(encoded.y));
        if (normal.z < 0.0) {
            vec2 original = normal.xy;
            normal.xy = (1.0 - abs(original.yx)) * vec2(
                original.x >= 0.0 ? 1.0 : -1.0,
                original.y >= 0.0 ? 1.0 : -1.0
            );
        }
        return normalize(normal);
    }

    vec3 hiloGTAOMultiBounceVisibility(float visibility, vec3 albedo, float strength) {
        vec3 a = 2.0404 * albedo - 0.3324;
        vec3 b = -4.7951 * albedo + 0.6417;
        vec3 c = 2.7552 * albedo + 0.6903;
        vec3 multiBounce = max(
            vec3(visibility),
            ((visibility * a + b) * visibility + c) * visibility
        );
        return mix(vec3(visibility), clamp(multiBounce, 0.0, 1.0), strength);
    }

    float hiloGTAOSpecularVisibility(
        float visibility,
        vec3 bentNormal,
        vec3 normal,
        vec3 viewDirection,
        float perceptualRoughness
    ) {
        vec3 reflectionDirection = -normalize(reflect(viewDirection, normal));
        float coneCosine = clamp(1.0 - visibility, 0.0, 1.0);
        float lobeWidth = max(perceptualRoughness * perceptualRoughness, 0.04);
        float directionalVisibility = smoothstep(
            coneCosine - lobeWidth,
            coneCosine + lobeWidth,
            dot(reflectionDirection, bentNormal)
        );
        return mix(
            max(visibility, directionalVisibility),
            visibility,
            perceptualRoughness
        );
    }
    #endif
    #ifdef HILO_HAS_IRIDESCENCE
        #ifdef HILO_IRIDESCENCE_MAP
        uniform sampler2D u_iridescenceMap;
        #endif
        #ifdef HILO_IRIDESCENCE_THICKNESS_MAP
        uniform sampler2D u_iridescenceThicknessMap;
        #endif
    #endif

#ifdef HILO_HAS_SHEEN
    #ifdef HILO_SHEEN_COLOR_MAP
    uniform sampler2D u_sheenColorMap;
    #endif
    #ifdef HILO_SHEEN_ROUGHNESS_MAP
    uniform sampler2D u_sheenRoughnessMap;
    #endif
#endif
#ifdef HILO_HAS_DIFFUSE_TRANSMISSION
    #ifdef HILO_DIFFUSE_TRANSMISSION_MAP
    uniform sampler2D u_diffuseTransmissionMap;
    #endif
    #ifdef HILO_DIFFUSE_TRANSMISSION_COLOR_MAP
    uniform sampler2D u_diffuseTransmissionColorMap;
    #endif
#endif

#include "./pbr_brdf.glsl"
#include "./localReflections.glsl"
#include "./bakedCellLighting.glsl"

vec3 hiloComputeDiffuseSH(vec3 normal, in vec3 sh[9]) {
    return sh[0] +
        sh[1] * normal.y +
        sh[2] * normal.z +
        sh[3] * normal.x +
        sh[4] * (normal.y * normal.x) +
        sh[5] * (normal.y * normal.z) +
        sh[6] * (3.0 * normal.z * normal.z - 1.0) +
        sh[7] * (normal.z * normal.x) +
        sh[8] * (normal.x * normal.x - normal.y * normal.y);
}

vec3 hiloDecodeRGBD(vec4 color) {
    return color.rgb / max(color.a, 1e-6);
}

vec2 hiloEnvironmentDFG(float NdotV, float roughness) {
    #ifdef HILO_SPECULAR_ENV_MAP
        return texture(u_brdfLUT, hiloTextureUV(vec2(NdotV, 1.0 - roughness))).rg;
    #else
        // Bounded analytic split-sum fit for local-only IBL; no LUT asset is required.
        vec4 r = roughness * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04);
        float a004 = min(r.x * r.x, exp2(-9.28 * NdotV)) * r.x + r.y;
        return clamp(vec2(-1.04, 1.04) * a004 + r.zw, 0.0, 1.0);
    #endif
}

vec3 hiloEnvironmentEnergyCompensation(vec3 f0, vec2 dfg) {
    #ifdef HILO_SPECULAR_ENV_MAP
        return vec3(1.0) + f0 * (1.0 / max(dfg.y, 0.04) - 1.0);
    #else
        return vec3(1.0);
    #endif
}

vec3 hiloSampleSpecularEnvironment(vec3 direction, float perceptualRoughness) {
    vec3 baseline = vec3(0.0);
    #ifdef HILO_SPECULAR_ENV_MAP
        float lod = clamp(
            perceptualRoughness * u_specularEnvMapMipCount,
            0.0,
            u_specularEnvMapMipCount
        );
        #ifdef HILO_IS_SPECULAR_ENV_MAP_INCLUDE_MIPMAPS
            vec4 encoded = textureEnvMapIncludeMipmapsLod(u_specularEnvMap, direction, lod);
        #elif defined(HILO_USE_SHADER_TEXTURE_LOD)
            vec4 encoded = textureEnvMapLod(u_specularEnvMap, direction, lod);
        #else
            vec4 encoded = textureEnvMap(u_specularEnvMap, direction);
        #endif
        vec3 radiance = hiloDecodeRGBD(encoded);
        radiance = HILO_DECODE_MATERIAL_COLOR(radiance, HILO_SPECULAR_ENV_MAP);
        baseline = radiance * u_specularEnvIntensity;
    #endif
    #ifdef HILO_LOCAL_REFLECTIONS
        return hiloLocalReflection(baseline, direction, perceptualRoughness);
    #else
        return baseline;
    #endif
}

vec3 hiloGetIBLDiffuse(vec3 N, vec3 diffuseColor, float ao) {
    #ifdef HILO_NEED_WORLD_NORMAL
        N = normalize(u_viewInverseNormalMatrix * N);
    #endif
    #ifdef HILO_DIFFUSE_ENV_MAP
        vec3 irradiance = textureEnvMap(u_diffuseEnvMap, N).rgb;
        irradiance = HILO_DECODE_MATERIAL_COLOR(irradiance, HILO_DIFFUSE_ENV_MAP);
        return irradiance * diffuseColor * ao * u_diffuseEnvIntensity;
    #elif defined(HILO_DIFFUSE_ENV_SPHERE_HARMONICS3)
        return hiloComputeDiffuseSH(N, u_diffuseEnvSphereHarmonics3) *
            diffuseColor * ao * u_diffuseEnvIntensity;
    #else
        return vec3(0.0);
    #endif
}


#ifdef HILO_HAS_SHEEN
vec3 hiloGetSheenColor() {
    vec3 value = u_sheenColor;
    #ifdef HILO_SHEEN_COLOR_MAP
        value *= HILO_TEXTURE_2D(u_sheenColorMap, HILO_SHEEN_COLOR_MAP).rgb;
    #endif
    return clamp(value, 0.0, 1.0);
}
float hiloGetSheenRoughness() {
    float value = u_sheenRoughness;
    #ifdef HILO_SHEEN_ROUGHNESS_MAP
        value *= HILO_TEXTURE_2D(u_sheenRoughnessMap, HILO_SHEEN_ROUGHNESS_MAP).a;
    #endif
    return clamp(value, 0.05, 1.0);
}

vec3 hiloSampleSheenEnvironment(vec3 direction) {
    vec3 baseline = vec3(0.0);
    #ifdef HILO_SPECULAR_ENV_MAP
        #ifdef HILO_SPECULAR_ENV_MAP_CUBE
            vec4 encoded = textureLod(u_specularEnvMap, hiloTextureCubeDirection(direction), 0.0);
        #else
            vec2 uv = vec2(atan(direction.x, direction.z) * HILO_INVERSE_PI * 0.5 + 0.5,
                acos(clamp(direction.y, -1.0, 1.0)) * HILO_INVERSE_PI);
            #ifdef HILO_IS_SPECULAR_ENV_MAP_INCLUDE_MIPMAPS
                uv.y *= 0.5;
            #endif
            vec4 encoded = textureLod(u_specularEnvMap, hiloTextureUV(uv), 0.0);
        #endif
        baseline = HILO_DECODE_MATERIAL_COLOR(hiloDecodeRGBD(encoded), HILO_SPECULAR_ENV_MAP) *
            u_specularEnvIntensity;
    #endif
    #ifdef HILO_LOCAL_REFLECTIONS
        return hiloLocalReflection(baseline, direction, 0.0);
    #else
        return baseline;
    #endif
}

vec3 hiloGetIBLSheen(vec3 N, vec3 V, vec3 sheenColor, float roughness, float ao) {
    if (max(max(sheenColor.r, sheenColor.g), sheenColor.b) <= 0.0) return vec3(0.0);
    #if defined(HILO_SPECULAR_ENV_MAP) || defined(HILO_LOCAL_REFLECTIONS)
        // Fixed 4 x 8 solid-angle quadrature. Horizon-biased rings resolve Charlie's
        // grazing lobe; normalize by its exact directional albedo for a white furnace.
        // Sample the unfiltered source: a GGX convolution is not a sheen convolution.
        vec3 T = V - N * dot(N, V);
        if (dot(T, T) < 1e-6) T = cross(N, abs(N.z) < 0.9 ? vec3(0, 0, 1) : vec3(0, 1, 0));
        T = normalize(T);
        vec3 B = cross(N, T);
        vec3 sum = vec3(0.0);
        float weightSum = 0.0;
        float NdotV = max(abs(dot(N, V)), 1e-4);
        float viewBound = hiloSheenAlbedoBound(NdotV, roughness);
        for (int ring = 0; ring < 4; ring++) {
            float lower = float(ring) * 0.25;
            float upper = float(ring + 1) * 0.25;
            float cosine = (lower * lower + upper * upper) * 0.5;
            float solidAngleWeight = upper * upper - lower * lower;
            float sine = sqrt(1.0 - cosine * cosine);
            float normalization = max(1.0, max(viewBound,
                hiloSheenAlbedoBound(cosine, roughness)));
            for (int azimuth = 0; azimuth < 8; azimuth++) {
                float phi = (float(azimuth) + 0.5) * (2.0 * HILO_PI / 8.0);
                vec3 L = N * cosine + sine * (T * cos(phi) + B * sin(phi));
                float weight = hiloSheenRawBRDF(N, V, L, roughness) * solidAngleWeight / normalization;
                vec3 worldDirection = L;
                #ifdef HILO_NEED_WORLD_NORMAL
                    worldDirection = normalize(u_viewInverseNormalMatrix * L);
                #endif
                sum += hiloSampleSheenEnvironment(worldDirection) * weight;
                weightSum += weight;
            }
        }
        float albedo = hiloSheenDirectionalAlbedo(NdotV, roughness) / max(1.0, viewBound);
        return sheenColor * (sum / max(weightSum, 1e-12)) * albedo * ao;
    #else
        // Diffuse irradiance is the available low-frequency environment estimate.
        return hiloGetIBLDiffuse(N, sheenColor, ao) *
            min(hiloSheenDirectionalAlbedo(max(abs(dot(N, V)), 1e-4), roughness), 1.0);
    #endif
}
#endif

vec3 hiloGetIBLSpecular(
    vec3 N,
    vec3 V,
    vec3 T,
    vec3 f0,
    float perceptualRoughness,
    float anisotropyStrength,
    float iridescenceFactor,
    float iridescenceIor,
    float iridescenceThickness,
    float ao
) {
    #if defined(HILO_SPECULAR_ENV_MAP) || defined(HILO_LOCAL_REFLECTIONS)
        float NdotV = max(abs(dot(N, V)), 1e-4);
        vec3 reflectionNormal = N;
        #ifdef HILO_HAS_ANISOTROPY
            vec3 anisotropicNormal = cross(T, V);
            anisotropicNormal = normalize(cross(anisotropicNormal, T));
            float bend = anisotropyStrength * (1.0 - perceptualRoughness);
            reflectionNormal = normalize(mix(N, anisotropicNormal, bend));
        #endif
        vec3 R = -normalize(reflect(V, reflectionNormal));
        vec3 horizonNormal = N;
        #ifdef HILO_NEED_WORLD_NORMAL
            R = normalize(u_viewInverseNormalMatrix * R);
            horizonNormal = normalize(u_viewInverseNormalMatrix * N);
        #endif
        vec2 dfg = hiloEnvironmentDFG(NdotV, perceptualRoughness);
        vec3 energyCompensation = hiloEnvironmentEnergyCompensation(f0, dfg);
        float specularAO = clamp(
            pow(NdotV + ao, exp2(-16.0 * perceptualRoughness - 1.0)) - 1.0 + ao,
            0.0,
            1.0
        );
        float horizon = min(1.0 + dot(R, horizonNormal), 1.0);
        horizon *= horizon;
        vec3 environmentRadiance = hiloSampleSpecularEnvironment(R, perceptualRoughness);
        vec3 baseResponse = environmentRadiance *
            (f0 * dfg.x + dfg.y) * energyCompensation * specularAO * horizon;
        #ifdef HILO_HAS_IRIDESCENCE
            vec3 iridescenceFresnel = hiloEvaluateIridescence(
                1.0,
                iridescenceIor,
                NdotV,
                iridescenceThickness,
                f0
            );
            vec3 iridescenceResponse =
                environmentRadiance * iridescenceFresnel * specularAO * horizon;
            return mix(baseResponse, iridescenceResponse, iridescenceFactor);
        #else
            return baseResponse;
        #endif
    #else
        return vec3(0.0);
    #endif
}

vec3 hiloGetIBLClearcoat(vec3 N, vec3 V, float perceptualRoughness) {
    #if defined(HILO_SPECULAR_ENV_MAP) || defined(HILO_LOCAL_REFLECTIONS)
        float NdotV = max(abs(dot(N, V)), 1e-4);
        vec3 R = -normalize(reflect(V, N));
        #ifdef HILO_NEED_WORLD_NORMAL
            R = normalize(u_viewInverseNormalMatrix * R);
        #endif
        vec2 dfg = hiloEnvironmentDFG(NdotV, perceptualRoughness);
        return hiloSampleSpecularEnvironment(R, perceptualRoughness) *
            (0.04 * dfg.x + dfg.y);
    #else
        return vec3(0.0);
    #endif
}

#ifdef HILO_HAS_TRANSMISSION
vec3 hiloSampleOpaqueScene(vec2 uv, float perceptualRoughness) {
    vec2 texel = 1.0 / max(u_viewport.zw, vec2(1.0));
    float radius = perceptualRoughness * perceptualRoughness * 6.0;
    vec2 offset = texel * radius;
    vec3 result = texture(u_opaqueTexture, uv).rgb * 0.25;
    result += texture(u_opaqueTexture, uv + vec2(offset.x, 0.0)).rgb * 0.125;
    result += texture(u_opaqueTexture, uv - vec2(offset.x, 0.0)).rgb * 0.125;
    result += texture(u_opaqueTexture, uv + vec2(0.0, offset.y)).rgb * 0.125;
    result += texture(u_opaqueTexture, uv - vec2(0.0, offset.y)).rgb * 0.125;
    result += texture(u_opaqueTexture, uv + offset).rgb * 0.0625;
    result += texture(u_opaqueTexture, uv - offset).rgb * 0.0625;
    result += texture(u_opaqueTexture, uv + vec2(offset.x, -offset.y)).rgb * 0.0625;
    result += texture(u_opaqueTexture, uv + vec2(-offset.x, offset.y)).rgb * 0.0625;
    return result;
}

vec3 hiloGetTransmission(
    vec3 viewPosition,
    vec3 N,
    vec3 V,
    vec3 baseColor,
    float perceptualRoughness,
    float thickness
) {
    vec3 refractionDirection = refract(-V, N, 1.0 / max(u_ior, 1.0));
    float pathLength = thickness /
        max(abs(dot(normalize(refractionDirection), normalize(N))), 0.05);
    vec3 exitPosition = viewPosition + refractionDirection * pathLength;
    vec4 clipPosition = u_projectionMatrix * vec4(exitPosition, 1.0);
    vec2 uv = clipPosition.xy / max(abs(clipPosition.w), 1e-5) * 0.5 + 0.5;
    uv = hiloRenderTargetUV(uv);
    uv = clamp(uv, vec2(0.001), vec2(0.999));
    vec3 transmitted = hiloSampleOpaqueScene(uv, perceptualRoughness);
    #ifdef HILO_HAS_VOLUME
        if (u_attenuationDistance > 0.0 && pathLength > 0.0) {
            vec3 attenuation = pow(
                max(u_attenuationColor.rgb, vec3(1e-5)),
                vec3(pathLength / u_attenuationDistance)
            );
            transmitted *= attenuation;
        }
    #endif
    return transmitted * baseColor;
}
#endif
#endif

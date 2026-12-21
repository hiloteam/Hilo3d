import Color from '../math/Color';
import type Matrix4 from '../math/Matrix4';
import Texture from '../texture/Texture';
import CubeTexture from '../texture/CubeTexture';
import MaterialInstance, {
    type MaterialInstanceParameters,
    type MaterialTexture,
    type MaterialTextureValue
} from './MaterialInstance';
import type {
    MaterialCullMode,
    MaterialFrontFace,
    MaterialPipelineState,
    MaterialTextureSlotInput
} from './MaterialDefinition';
import { getBuiltInMaterialDefinition } from './BuiltInMaterialDefinitions';
import { MaterialTextureSlot } from './MaterialTextureSlots';
import { MaterialTextureSemantic, MaterialUniformSemantic } from './MaterialSemantics';
import type { ShaderOptions } from '../render/types';
import UniformBuffer from '../render/UniformBuffer';
import { createStd140Layout } from '../render/ubo/Std140Layout';
import { registerUniformBlockBinding } from '../render/ubo/UniformBlockBindings';

/** Quantized direct lighting with a smooth terminator, ink shadows and view-dependent highlights. */
export interface ToonShadingOptions {
    /** Number of diffuse bands, 2–8. */
    readonly bands?: number;
    /** Half-width of a step as a fraction of one band, 0–0.5. */
    readonly softness?: number;
    /** Linear tint in shadow. */
    readonly shade?: Color;
    /** Linear rim radiance. */
    readonly rim?: Color;
    /** View-dependent power of the rim. */
    readonly rimPower?: number;
    /** Optional sRGB view-normal capture. Replaces the specular map. */
    readonly matcap?: Texture<unknown>;
}

/** World-space bend. Vertex color alpha is flexibility, from rooted zero to one at the tip. */
export interface FoliageWindOptions {
    /** Maximum horizontal displacement in scene units. */
    readonly amplitude: number;
    /** Direction in the XZ plane in radians. */
    readonly direction?: number;
    /** Spatial period of the large gusts, in scene units. */
    readonly wavelength?: number;
    /** Radians per second. */
    readonly speed?: number;
}

const toonLayout = createStd140Layout({
    u_toonShade: 'vec4',
    u_toonRim: 'vec4',
    u_toonBands: 'vec4'
});
const windLayout = createStd140Layout({ u_windWave: 'vec4', u_windTime: 'vec4' });

function range(value: number, min: number, max: number, label: string): number {
    if (!Number.isFinite(value) || value < min || value > max)
        throw new RangeError(`Invalid ${label}`);
    return value;
}

export type BasicLightType = 'NONE' | 'PHONG' | 'BLINN-PHONG' | 'LAMBERT';
export type MaterialColorOrTextureInput =
    Color | Texture<unknown> | MaterialTextureSlotInput | null;

export interface BasicMaterialParameters extends MaterialInstanceParameters {
    /** Three albedo layers blended by linear vertex RGB weights. Occupies diffuse, ambient and emission slots. */
    readonly terrainMaps?: readonly [
        MaterialTextureSlotInput,
        MaterialTextureSlotInput,
        MaterialTextureSlotInput
    ];
    /** Enable the built-in toon lighting model. */
    readonly toon?: Readonly<ToonShadingOptions>;
    /** Enable vertex wind deformation across color, motion, depth and shadow passes. */
    readonly wind?: Readonly<FoliageWindOptions>;
    readonly lightType?: BasicLightType;
    readonly diffuse?: MaterialColorOrTextureInput;
    readonly ambient?: MaterialColorOrTextureInput;
    readonly specular?: MaterialColorOrTextureInput;
    readonly emission?: MaterialColorOrTextureInput;
    readonly specularEnvMap?: MaterialTexture | MaterialTextureSlotInput | null;
    readonly specularEnvMatrix?: Matrix4 | null;
    readonly reflectivity?: number;
    readonly refractRatio?: number;
    readonly refractivity?: number;
    readonly shininess?: number;
    readonly frontFace?: MaterialFrontFace;
    readonly cullMode?: MaterialCullMode;
    readonly state?: Partial<Readonly<MaterialPipelineState>>;
}

function validLayers(layers: readonly MaterialTextureSlotInput[]): boolean {
    return (
        layers.length === 3 &&
        layers.every(
            slot => slot.texture instanceof Texture && !(slot.texture instanceof CubeTexture)
        )
    );
}

function textureInput(value: MaterialColorOrTextureInput): MaterialTextureSlotInput | null {
    if (value === null || value instanceof Color) return null;
    return value instanceof Texture ? { texture: value } : value;
}

function textureValue(value: MaterialColorOrTextureInput): Texture<unknown> | null {
    const input = textureInput(value);
    return input?.texture ?? null;
}

function colorValue(value: MaterialColorOrTextureInput, fallback: Color): Color {
    return value instanceof Color ? value : fallback;
}

function lightModel(lightType: BasicLightType): 0 | 1 | 2 | 3 {
    switch (lightType) {
        case 'LAMBERT':
            return 1;
        case 'PHONG':
            return 2;
        case 'BLINN-PHONG':
            return 3;
        default:
            return 0;
    }
}

function requireFiniteNonNegative(value: number, name: string): number {
    if (!Number.isFinite(value) || value < 0) {
        throw new RangeError(`${name} must be finite and non-negative`);
    }
    return value;
}

function createDefinition(parameters: Readonly<BasicMaterialParameters>) {
    const lightType = parameters.lightType ?? 'BLINN-PHONG';
    const diffuse = textureInput(parameters.diffuse ?? null);
    const ambient = textureInput(parameters.ambient ?? null);
    const specular = textureInput(parameters.specular ?? null);
    const emission = textureInput(parameters.emission ?? null);
    const specularEnvironment = textureInput(parameters.specularEnvMap ?? null);
    const normal = parameters.normalMap ?? null;
    const parallax = parameters.parallaxMap ?? null;
    const opacity = parameters.opacityMap ?? null;
    return getBuiltInMaterialDefinition({
        family: 'basic',
        lightModel: lightModel(lightType),
        ...(parameters.coverage === undefined ? {} : { coverage: parameters.coverage }),
        ...(parameters.compositing === undefined ? {} : { compositing: parameters.compositing }),
        ...(parameters.frontFace === undefined ? {} : { frontFace: parameters.frontFace }),
        ...(parameters.cullMode === undefined ? {} : { cullMode: parameters.cullMode }),
        ...(parameters.state === undefined ? {} : { state: parameters.state }),
        staticFeatures: {
            ...(parameters.terrainMaps ? { TERRAIN_MAPS: 1 } : {}),
            ...(parameters.toon ? { TOON: 1 } : {}),
            ...(parameters.toon?.matcap ? { TOON_MATCAP: 1 } : {}),
            ...(parameters.wind ? { FOLIAGE_WIND: 1 } : {}),
            ...(lightType === 'NONE' ? {} : { HAS_NORMAL: 1 }),
            ...(lightType === 'PHONG' || lightType === 'BLINN-PHONG' ? { HAS_SPECULAR: 1 } : {}),
            ...(diffuse !== null && !(diffuse.texture instanceof CubeTexture)
                ? { DIFFUSE_MAP: MaterialTextureSlot.DIFFUSE }
                : diffuse?.texture instanceof CubeTexture
                  ? { DIFFUSE_CUBE_MAP: MaterialTextureSlot.DIFFUSE }
                  : {}),
            ...(ambient !== null ? { AMBIENT_MAP: MaterialTextureSlot.AMBIENT } : {}),
            ...(specular !== null ? { SPECULAR_MAP: MaterialTextureSlot.SPECULAR } : {}),
            ...(emission !== null ? { EMISSION_MAP: MaterialTextureSlot.EMISSION } : {}),
            ...(normal !== null
                ? { NORMAL_MAP: MaterialTextureSlot.NORMAL, HAS_NORMAL: 1, HAS_TANGENT: 1 }
                : {}),
            ...(parallax !== null ? { PARALLAX_MAP: MaterialTextureSlot.PARALLAX } : {}),
            ...(opacity !== null ? { TRANSPARENCY_MAP: MaterialTextureSlot.OPACITY } : {}),
            ...(specularEnvironment === null
                ? {}
                : {
                      SPECULAR_ENV_MAP: MaterialTextureSlot.SPECULAR_ENVIRONMENT,
                      ...(specularEnvironment.texture instanceof CubeTexture
                          ? { SPECULAR_ENV_MAP_CUBE: 1 }
                          : {})
                  })
        },
        textureSlots: [
            { name: 'normal', index: MaterialTextureSlot.NORMAL, value: normal, encoding: 'data' },
            {
                name: 'parallax',
                index: MaterialTextureSlot.PARALLAX,
                value: parallax,
                encoding: 'data'
            },
            {
                name: 'emission',
                index: MaterialTextureSlot.EMISSION,
                value: emission,
                encoding: 'srgb'
            },
            {
                name: 'opacity',
                index: MaterialTextureSlot.OPACITY,
                value: opacity,
                encoding: 'data'
            },
            {
                name: 'diffuse',
                index: MaterialTextureSlot.DIFFUSE,
                value: diffuse,
                encoding: 'srgb'
            },
            {
                name: 'specular',
                index: MaterialTextureSlot.SPECULAR,
                value: specular,
                encoding: 'srgb'
            },
            {
                name: 'ambient',
                index: MaterialTextureSlot.AMBIENT,
                value: ambient,
                encoding: 'srgb'
            },
            {
                name: 'specularEnvironment',
                index: MaterialTextureSlot.SPECULAR_ENVIRONMENT,
                value: specularEnvironment,
                encoding: 'linear'
            }
        ]
    });
}

/** Built-in Blinn/Phong/Lambert or unlit material instance. */
class BasicMaterial extends MaterialInstance {
    readonly #windTimes: Float32Array | null;
    /** @internal Wind also lowers the tip by at most 12% of its horizontal displacement. */
    override readonly vertexDisplacement: number;
    readonly isBasicMaterial = true;
    override readonly className: string = 'BasicMaterial';
    readonly diffuse: MaterialTextureValue;
    readonly ambient: MaterialTextureValue;
    readonly specular: MaterialTextureValue;
    readonly emission: MaterialTextureValue;
    readonly specularEnvMap: MaterialTexture | null;
    readonly specularEnvMatrix: Matrix4 | null;
    #reflectivity = 0;
    #refractRatio = 0;
    #refractivity = 0;
    #shininess = 32;

    constructor(params: Readonly<BasicMaterialParameters> = {}) {
        if (params.terrainMaps) {
            if (
                params.diffuse ||
                params.ambient ||
                params.emission ||
                !validLayers(params.terrainMaps) ||
                params.lightType === 'NONE'
            )
                throw new TypeError(
                    'Terrain requires lighting and three dedicated 2D albedo slots'
                );
            const [diffuse, ambient, emission] = params.terrainMaps;
            params = { ...params, diffuse, ambient, emission };
        }
        const toon = params.toon;
        if (toon) {
            if (params.lightType === 'NONE') throw new TypeError('Toon shading requires lighting');
            if (
                toon.matcap &&
                (params.specular ||
                    toon.matcap instanceof CubeTexture ||
                    params.lightType === 'LAMBERT')
            )
                throw new TypeError('MatCap requires a 2D capture and a free Phong specular slot');
            if (toon.matcap) params = { ...params, specular: toon.matcap };
        }
        super(createDefinition(params), params, false);
        this.vertexDisplacement = (params.wind?.amplitude ?? 0) * 1.01;
        this.#windTimes = params.wind ? new Float32Array(4) : null;
        if (toon) {
            const bands = range(toon.bands ?? 3, 2, 8, 'toon bands');
            if (!Number.isInteger(bands)) throw new RangeError('Toon bands must be integral');
            const shade = toon.shade ?? new Color(0.5, 0.56, 0.76);
            const rim = toon.rim ?? new Color(0.2, 0.15, 0.085);
            registerUniformBlockBinding('ToonBlock');
            this.uniformBlocks['ToonBlock'] = UniformBuffer.fromSchema(toonLayout, {
                u_toonShade: [shade.r, shade.g, shade.b, 1],
                u_toonRim: [
                    rim.r,
                    rim.g,
                    rim.b,
                    range(toon.rimPower ?? 4, 0.1, 64, 'toon rim power')
                ],
                u_toonBands: [
                    bands - 1,
                    range(toon.softness ?? 0.08, 0, 0.5, 'toon softness'),
                    0,
                    0
                ]
            });
        }
        if (params.wind && this.#windTimes) {
            const wind = params.wind;
            const angle = range(wind.direction ?? 0, -1e6, 1e6, 'wind direction');
            this.#windTimes[2] = range(wind.speed ?? 1.8, -1000, 1000, 'wind speed');
            registerUniformBlockBinding('FoliageBlock');
            this.uniformBlocks['FoliageBlock'] = UniformBuffer.fromSchema(windLayout, {
                u_windWave: [
                    Math.cos(angle),
                    Math.sin(angle),
                    (2 * Math.PI) / range(wind.wavelength ?? 7, 0.001, 1e6, 'wind wavelength'),
                    range(wind.amplitude, 0, 1e4, 'wind amplitude')
                ],
                u_windTime: this.#windTimes
            });
        }
        this.diffuse =
            textureValue(params.diffuse ?? null) ??
            colorValue(params.diffuse ?? null, new Color(0.5, 0.5, 0.5));
        this.ambient =
            textureValue(params.ambient ?? null) ?? colorValue(params.ambient ?? null, new Color());
        this.specular =
            textureValue(params.specular ?? null) ??
            colorValue(params.specular ?? null, new Color(1, 1, 1));
        this.emission =
            textureValue(params.emission ?? null) ??
            colorValue(params.emission ?? null, new Color(0, 0, 0));
        this.specularEnvMap =
            params.specularEnvMap instanceof Texture
                ? params.specularEnvMap
                : (params.specularEnvMap?.texture ?? null);
        this.specularEnvMatrix = params.specularEnvMatrix ?? null;
        this.#reflectivity = requireFiniteNonNegative(params.reflectivity ?? 0, 'reflectivity');
        this.#refractRatio = requireFiniteNonNegative(params.refractRatio ?? 0, 'refractRatio');
        this.#refractivity = requireFiniteNonNegative(params.refractivity ?? 0, 'refractivity');
        this.#shininess = requireFiniteNonNegative(params.shininess ?? 32, 'shininess');
        for (const [name, value] of [
            ['diffuse', params.diffuse],
            ['ambient', params.ambient],
            ['specular', params.specular],
            ['emission', params.emission],
            ['specularEnvironment', params.specularEnvMap]
        ] as const) {
            if (value !== null && value !== undefined && !(value instanceof Color)) {
                this.setTextureSlot(name, value);
            }
        }
        this.initializeBasicMaterialBindings();
    }

    /** Set wind phase in seconds and the time of the last submitted pose for motion vectors. */
    setWindTime(seconds: number, previousSeconds = seconds): void {
        const block = this.uniformBlocks['FoliageBlock'];
        if (!block || !this.#windTimes) throw new Error('Wind is not enabled for this material');
        const t = Math.fround(range(seconds, -1e8, 1e8, 'wind time'));
        const p = Math.fround(range(previousSeconds, -1e8, 1e8, 'previous wind time'));
        if (t === this.#windTimes[0] && p === this.#windTimes[1]) return;
        this.#windTimes[0] = t;
        this.#windTimes[1] = p;
        block.set('u_windTime', this.#windTimes);
        this.invalidateData();
    }

    get reflectivity(): number {
        return this.#reflectivity;
    }

    set reflectivity(value: number) {
        value = requireFiniteNonNegative(value, 'reflectivity');
        if (value === this.#reflectivity) return;
        this.#reflectivity = value;
        this.markDataChanged();
    }

    get refractRatio(): number {
        return this.#refractRatio;
    }

    set refractRatio(value: number) {
        value = requireFiniteNonNegative(value, 'refractRatio');
        if (value === this.#refractRatio) return;
        this.#refractRatio = value;
        this.markDataChanged();
    }

    get refractivity(): number {
        return this.#refractivity;
    }

    set refractivity(value: number) {
        value = requireFiniteNonNegative(value, 'refractivity');
        if (value === this.#refractivity) return;
        this.#refractivity = value;
        this.markDataChanged();
    }

    get shininess(): number {
        return this.#shininess;
    }

    set shininess(value: number) {
        value = requireFiniteNonNegative(value, 'shininess');
        if (value === this.#shininess) return;
        this.#shininess = value;
        this.markDataChanged();
    }

    protected initializeBasicMaterialBindings(): void {
        this.initializeBindings();
        Object.assign(this.uniforms, {
            u_diffuseColor: MaterialUniformSemantic.DIFFUSE_COLOR,
            u_specularColor: MaterialUniformSemantic.SPECULAR_COLOR,
            u_ambientColor: MaterialUniformSemantic.AMBIENT_COLOR,
            u_shininess: MaterialUniformSemantic.SHININESS,
            u_reflectivity: MaterialUniformSemantic.REFLECTIVITY,
            u_refractRatio: MaterialUniformSemantic.REFRACT_RATIO,
            u_refractivity: MaterialUniformSemantic.REFRACTIVITY,
            u_specularEnvMap: MaterialTextureSemantic.SPECULAR_ENV_MAP,
            u_specularEnvMatrix: MaterialUniformSemantic.SPECULAR_ENV_MATRIX,
            u_emission: MaterialUniformSemantic.EMISSION_COLOR
        });
        this.addTextureUniforms({
            u_diffuse: MaterialTextureSemantic.DIFFUSE,
            u_specular: MaterialTextureSemantic.SPECULAR,
            u_ambient: MaterialTextureSemantic.AMBIENT,
            u_emission: MaterialTextureSemantic.EMISSION
        });
    }

    override getRenderOption(option: ShaderOptions = {}): ShaderOptions {
        return super.getRenderOption(option);
    }
}

export default BasicMaterial;

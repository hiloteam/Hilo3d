import {
    OpenPBRMaterial,
    Texture,
    type TextureWrapMode,
    type TextureDataSource,
    type Geometry,
    type ColorRGB
} from '@meimu/mutracer';
import {
    constants,
    type Color,
    type MaterialTextureChannel,
    type MaterialTextureSlotBinding,
    type PBRMaterial
} from 'hilo3d';

type ImageSource = HTMLImageElement | HTMLCanvasElement | ImageBitmap | OffscreenCanvas;
type Source = ImageSource | TextureDataSource;

function wrap(mode: number): TextureWrapMode {
    switch (mode) {
        case constants.REPEAT:
            return 'repeat';
        case constants.CLAMP_TO_EDGE:
            return 'clamp-to-edge';
        case constants.MIRRORED_REPEAT:
            return 'mirrored-repeat';
        default:
            throw new RangeError('Unsupported MuTracer texture wrapping');
    }
}

function sourceImage({ texture }: MaterialTextureSlotBinding): Source {
    if (texture.compressed || texture.isImageReleased) {
        throw new Error('MuTracer needs a retained, uncompressed source image');
    }
    const image = texture.image;
    if (
        image instanceof HTMLImageElement ||
        image instanceof HTMLCanvasElement ||
        (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap) ||
        (typeof OffscreenCanvas !== 'undefined' && image instanceof OffscreenCanvas)
    ) {
        if (!image.width || !image.height)
            throw new Error('Wait for the glTF model and its textures to be ready');
        return image;
    }
    if (image instanceof ImageData) return image;
    const { width, height } = texture;
    if (
        (image instanceof Uint8Array ||
            image instanceof Uint8ClampedArray ||
            image instanceof Float32Array) &&
        texture.format === constants.RGBA &&
        width > 0 &&
        height > 0 &&
        image.length === width * height * 4
    ) {
        return { data: image, width, height };
    }
    throw new TypeError('MuTracer expects a loaded image or tightly packed RGBA8/float texture');
}

function pixels(image: Source): TextureDataSource {
    if ('data' in image) return image;
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Texture channel conversion needs a 2D canvas');
    context.drawImage(image, 0, 0);
    return context.getImageData(0, 0, canvas.width, canvas.height);
}

const indices = { r: 0, g: 1, b: 2, a: 3, zero: -1, one: -2 };
function mappedImage(binding: MaterialTextureSlotBinding, scalar: boolean): Source {
    const image = sourceImage(binding);
    const [r, g, b, a] = binding.channels;
    if (!scalar && r === 'r' && g === 'g' && b === 'b' && a === 'a') return image;
    // Hilo's separate metal/rough/opacity slots read R. MuTracer reads B/G/G.
    const { data, width, height } = pixels(image);
    const output =
        data instanceof Float32Array ? new Float32Array(data.length) : new Uint8Array(data.length);
    const one = output instanceof Float32Array ? 1 : 255;
    const channels: readonly MaterialTextureChannel[] = scalar
        ? [r, r, r, 'one']
        : binding.channels;
    for (const [channel, key] of channels.entries()) {
        const source = indices[key];
        for (let i = 0; i < data.length; i += 4) {
            output[i + channel] = source === -2 ? one : source === -1 ? 0 : (data[i + source] ?? 0);
        }
    }
    return { data: output, width, height };
}

class TextureCache {
    readonly #bindings = new WeakMap<
        MaterialTextureSlotBinding,
        { target: Texture; revision: number }
    >();
    resolve(slot: MaterialTextureSlotBinding, scalar: boolean): Texture {
        const { texture, uvSet, encoding, transform } = slot;
        const m = transform?.elements;
        if (m && (m[1] !== 0 || m[3] !== 0 || m[2] !== 0 || m[5] !== 0 || m[8] !== 1)) {
            throw new Error('MuTracer texture transforms support scale and offset only');
        }
        let entry = this.#bindings.get(slot);
        if (!entry) {
            entry = {
                target: new Texture(mappedImage(slot, scalar)),
                revision: texture.updateRevision
            };
            this.#bindings.set(slot, entry);
        } else if (entry.revision !== texture.updateRevision) {
            entry.target.image = mappedImage(slot, scalar);
            entry.target.markUpdated();
            entry.revision = texture.updateRevision;
        }
        const target = entry.target;
        target.colorSpace = encoding === 'srgb' ? 'srgb' : 'linear';
        target.uvChannel = uvSet;
        target.flipY = texture.flipY;
        target.wrapS = wrap(texture.wrapS);
        target.wrapT = wrap(texture.wrapT);
        const sx = m?.[0] ?? 1,
            sy = m?.[4] ?? 1,
            dx = m?.[6] ?? 0,
            dy = m?.[7] ?? 0;
        if (target.uvScale[0] !== sx || target.uvScale[1] !== sy) target.uvScale = [sx, sy];
        if (target.uvOffset[0] !== dx || target.uvOffset[1] !== dy) target.uvOffset = [dx, dy];
        return target;
    }
}

const slots = [
    ['baseColor', 'map'],
    ['normal', 'normalMap'],
    ['emission', 'emissiveMap'],
    ['metallicRoughness', 'metallicRoughnessMap'],
    ['metallic', 'metalnessMap'],
    ['roughness', 'roughnessMap'],
    ['opacity', 'alphaMap'],
    ['clearcoat', 'coatWeightMap'],
    ['clearcoatRoughness', 'coatRoughnessMap'],
    ['clearcoatNormal', 'coatNormalMap'],
    ['transmission', 'transmissionMap'],
    ['anisotropy', 'anisotropyMap'],
    ['iridescenceThickness', 'thinFilmMap'],
    ['sheenColor', 'fuzzColorMap'],
    ['sheenRoughness', 'fuzzRoughnessMap']
] as const;

export function copyRGB(target: ColorRGB, color: Color): void {
    target[0] = color.r;
    target[1] = color.g;
    target[2] = color.b;
}

/** Convert live bindings, including runtime slot replacements after glTF loading. */
export class MaterialCache {
    readonly #textures = new TextureCache();
    readonly #materials = new WeakMap<PBRMaterial, OpenPBRMaterial>();
    get(source: PBRMaterial, geometry: Geometry): OpenPBRMaterial {
        let material = this.#materials.get(source);
        if (!material) {
            if (
                source.isSpecularGlossiness ||
                !source.definition.staticFeatures['USE_PHYSICS_LIGHT']
            ) {
                throw new Error('MuTracer requires a lit metallic-roughness PBR material');
            }
            material = new OpenPBRMaterial();
            this.#materials.set(source, material);
        }
        copyRGB(material.baseColor, source.baseColor);
        material.baseMetalness = source.metallic;
        material.specularRoughness = source.roughness;
        material.specularIor = source.ior;
        material.normalScale[0] = material.normalScale[1] = source.normalScale;
        copyRGB(material.emissionColor, source.emissionFactor);
        material.emissionLuminance =
            source.emissionFactor.r || source.emissionFactor.g || source.emissionFactor.b ? 1 : 0;
        material.coatWeight = source.clearcoatFactor;
        material.coatRoughness = source.clearcoatRoughnessFactor;
        material.coatNormalScale[0] = material.coatNormalScale[1] = source.clearcoatNormalScale;
        material.transmissionWeight = source.transmissionFactor;
        material.geometryThinWalled = source.transmissionFactor > 0 && source.thicknessFactor === 0;
        if (Number.isFinite(source.attenuationDistance)) {
            copyRGB(material.transmissionColor, source.attenuationColor);
            material.transmissionDepth = source.attenuationDistance;
        } else {
            material.transmissionColor.fill(1);
            material.transmissionDepth = 0;
        }
        // Convert Hilo's bounded world-space diffusion distances to OpenPBR channel radii.
        material.subsurfaceWeight = source.subsurfaceFactor;
        if (source.subsurfaceProfile) {
            copyRGB(material.subsurfaceColor, source.baseColor);
            const { radius } = source.subsurfaceProfile;
            const thickness = source.subsurfaceThickness;
            const scale = Math.min(thickness, Math.max(...radius));
            material.subsurfaceRadius = scale;
            for (const i of [0, 1, 2] as const)
                material.subsurfaceRadiusScale[i] = Math.min(thickness, radius[i]) / scale;
        }
        material.coatIor = 1.5;
        material.coatDarkening = 0;
        material.specularAnisotropyModel = 'gltf';
        material.specularRoughnessAnisotropy = source.anisotropyStrength;
        material.specularAnisotropyRotation = source.anisotropyRotation;
        material.thinFilmWeight = source.iridescenceFactor;
        material.thinFilmIor = source.iridescenceIor;
        material.thinFilmThickness = source.iridescenceThicknessMaximum * 0.001;
        material.thinFilmThicknessMinimum = source.iridescenceThicknessMinimum * 0.001;
        material.thinFilmMapChannel = 'g';
        copyRGB(material.fuzzColor, source.sheenColor);
        material.fuzzWeight = Math.max(...material.fuzzColor) > 0 ? 1 : 0;
        material.fuzzRoughness = source.sheenRoughness;
        material.doubleSided = source.definition.getPass('forward')?.state.cullMode === 'none';
        material.geometryOpacity = source.baseColor.a * source.opacity;
        material.alphaMode =
            source.coverage.mode !== 'opaque'
                ? 'mask'
                : source.compositing.mode === 'alpha-blend'
                  ? 'blend'
                  : 'opaque';
        material.alphaCutoff = source.coverage.mode === 'opaque' ? 0 : source.coverage.cutoff;
        for (const [name, property] of slots) {
            const slot = source.getTextureSlot(name);
            if (!slot) {
                if (material[property]) Reflect.deleteProperty(material, property);
                continue;
            }
            if (!(slot.uvSet ? geometry.uv1 : geometry.uv))
                throw new Error(`Missing UV${String(slot.uvSet)} for ${name} texture`);
            material[property] = this.#textures.resolve(
                slot,
                name === 'metallic' || name === 'roughness' || name === 'opacity'
            );
        }
        // OpenPBR evaluates indirect visibility with rays. Baking glTF occlusion into baseColor
        // would also darken direct light and double-count that visibility.
        return material;
    }
}

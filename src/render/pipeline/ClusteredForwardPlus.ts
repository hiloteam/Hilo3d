import { HiZOccluderDamage } from './internal/HiZOccluderDamage';
import {
    withShadowCasterGeometry,
    type ShadowCasterGeometryOverride
} from '../renderer/ShadowCasterGeometryScope';
import MeshletGeometry from '../../geometry/meshlet/MeshletGeometry';
import { MeshletRuntime, type MeshletGeometryDiagnostics } from './internal/MeshletRuntime';
export type { MeshletGeometryDiagnostics };
import { meshletRasterShader } from './internal/meshletRasterShader';
import { meshletVirtualShadowBufferLengths } from './internal/MeshletVirtualShadows';
import {
    SubsurfaceScatteringController,
    SUBSURFACE_SCATTERING_REQUIREMENTS,
    snapshotSubsurfaceScatteringOptions,
    type SubsurfaceScatteringOptions,
    type SubsurfaceScatteringSettings
} from '../postprocessing/SubsurfaceScattering';
import { withRasterViewport } from '../internal/RasterViewportScope';
import { withStableRasterCamera } from '../internal/StableRasterCamera';
import { STABLE_CLUSTERED_FRAME_PASS } from './internal/stableClusteredFrame';
import {
    DynamicGlobalIlluminationController,
    snapshotDynamicGlobalIlluminationOptions,
    type DynamicGlobalIlluminationOptions,
    type DynamicGlobalIlluminationSettings,
    type DynamicGlobalIlluminationDiagnostics
} from '../gi/DynamicGlobalIllumination';
import {
    RayTracingScene,
    RAY_TRIANGLE_FLOATS,
    type RayTracingGeometryResolver
} from '../gi/RayTracingScene';
import {
    MeshletRayGeometry,
    type MeshletRayGeometryDiagnostics
} from '../gi/scene/MeshletRayGeometry';
export type { MeshletRayGeometryDiagnostics };
import { RAY_MATERIAL_BYTES } from '../gi/scene/SceneMaterials';
import type Camera from '../../camera/Camera';
import {
    WeightedBlendedTransparency,
    snapshotWeightedBlendedTransparencyOptions,
    WEIGHTED_BLENDED_TRANSPARENCY_REQUIREMENTS,
    type WeightedBlendedTransparencyOptions
} from './WeightedBlendedTransparency';
import PerspectiveCamera from '../../camera/PerspectiveCamera';
import Mesh from '../../core/Mesh';
import Node from '../../core/Node';
import { getTransformHistoryRevision } from '../../core/TransformHistory';
import Geometry from '../../geometry/Geometry';
import type GeometryData from '../../geometry/GeometryData';
import AmbientLight from '../../light/AmbientLight';
import AreaLight from '../../light/AreaLight';
import DirectionalLight from '../../light/DirectionalLight';
import PointLight from '../../light/PointLight';
import SpotLight from '../../light/SpotLight';
import PBRMaterial from '../../material/PBRMaterial';
import {
    DEFAULT_MATERIAL_PIPELINE_STATE,
    type MaterialCullMode,
    type MaterialFrontFace
} from '../../material/MaterialDefinition';
import { resolveMaterialPassState } from '../../material/MaterialCompiler';
import Color from '../../math/Color';
import Matrix3 from '../../math/Matrix3';
import Matrix4 from '../../math/Matrix4';
import Quaternion from '../../math/Quaternion';
import Vector3 from '../../math/Vector3';
import type Texture from '../../texture/Texture';
import { TRIANGLES } from '../../constants/webgl';
import ComputeSampler from '../compute/ComputeSampler';
import type StorageGraphicsShader from '../compute/StorageGraphicsShader';
import { GPUDrivenRenderBatchPass } from './passes/internal/GPUDrivenRenderBatchPass';
import { depthClearValue, depthComparison } from '../renderer/DepthConvention';
import SharedMaterialRecordDatabase from '../renderer/SharedMaterialRecordDatabase';
import {
    packPBRGPUMaterialRecord,
    PBR_GPU_MATERIAL_RECORD_BYTES,
    PBR_GPU_MATERIAL_RECORD_LAYOUT
} from '../renderer/PBRGPUMaterialRecord';
import type { StorageBuffer } from '../StorageBuffer';
import type {
    RenderPipeline,
    RenderPipelineContext,
    RenderPipelineCreateContext,
    StorageGraphicsScenePipelineWarmup,
    RenderPipelineFactory,
    RenderPipelineInvocationPolicy,
    RenderPipelineRequirements,
    RenderPipelineShadowResources
} from './RenderPipeline';
import {
    MAX_DIRECTIONAL_LIGHTS,
    MAX_POINT_LIGHTS,
    MAX_SHADOW_ATLAS_SLICES,
    MAX_SPOT_LIGHTS
} from '../ubo/BuiltInUniformBlocks';
import type { CullingResultsHandle } from './RendererList';
import { RenderPassParameterPool } from './RenderPassParameterPool';
import { snapshotRenderPipelineRequirements } from './RenderPipelineFactory';
import {
    type ComputeRenderPass,
    type FullscreenRenderPass,
    GPUDrivenRenderPass,
    SceneRenderPass,
    TextureCopyPass
} from './passes';
import type {
    RenderGraphBufferHandle,
    RenderGraphTextureAccessHandle,
    RenderGraphTextureHandle,
    RenderPipelineColorAttachment,
    RenderPipelineDepthStencilAttachment,
    RenderPipelineHistoryTextureDescriptor,
    RenderPipelineTextureDescriptor
} from './ScriptableRenderGraph';
import {
    getRenderNodeExtension,
    RENDER_NODE_EXTENSION,
    type RenderNodeGPUExtension
} from './RenderNodeExtension';
import type { RenderGraphTimelineSnapshot } from '../graph/RenderGraphTimeline';
import type { RenderPipelineTextureFormat } from './RenderPipelineTexture';
import {
    TEMPORAL_AA_REQUIREMENTS,
    TEMPORAL_MOTION_CLEAR,
    TemporalResolveController,
    snapshotTemporalAAOptions,
    type TemporalAAOptions,
    type TemporalAASettings
} from '../postprocessing/TemporalAA';
import { TransparentTemporalController } from '../postprocessing/TransparentTemporal';
import {
    SCREEN_SPACE_REFLECTION_COLOR_LEVELS,
    SCREEN_SPACE_REFLECTION_TRACE_HIZ_LEVELS,
    ScreenSpaceReflectionsController,
    snapshotScreenSpaceReflectionsOptions,
    type ScreenSpaceReflectionsOptions,
    type ScreenSpaceReflectionsSettings
} from '../postprocessing/ScreenSpaceReflections';
import {
    GROUND_TRUTH_AMBIENT_OCCLUSION_REQUIREMENTS,
    GroundTruthAmbientOcclusionController,
    snapshotGroundTruthAmbientOcclusionOptions,
    type GroundTruthAmbientOcclusionOptions,
    type GroundTruthAmbientOcclusionSettings
} from '../postprocessing/GroundTruthAmbientOcclusion';
import {
    SCREEN_SPACE_GLOBAL_ILLUMINATION_REQUIREMENTS,
    ScreenSpaceGlobalIlluminationController,
    snapshotScreenSpaceGlobalIlluminationOptions,
    type ScreenSpaceGlobalIlluminationOptions,
    type ScreenSpaceGlobalIlluminationSettings
} from '../postprocessing/ScreenSpaceGlobalIllumination';
import {
    VOLUMETRIC_LIGHTING_REQUIRED_TEXTURE_FORMATS,
    VolumetricLightingController,
    snapshotVolumetricLightingOptions,
    type VolumetricLightingOptions,
    type VolumetricLightingSettings
} from '../postprocessing/VolumetricLighting';
import {
    AutoExposureController,
    snapshotAutoExposureOptions,
    type AutoExposureOptions,
    type AutoExposureSettings
} from '../postprocessing/AutoExposure';
import {
    VirtualShadowMapController,
    snapshotVirtualShadowMapOptions,
    virtualShadowBucketOffsetRange,
    virtualShadowClearIndirectOffset,
    virtualShadowIndirectOffset,
    virtualShadowPhysicalPageRange,
    type VirtualShadowCasterPreparation,
    type VirtualShadowFrameResources,
    type VirtualShadowMapDiagnostics,
    type VirtualShadowMapOptions,
    type VirtualShadowMapSettings
} from './VirtualShadowMaps';
import {
    ATMOSPHERE_WEATHER_REQUIRED_TEXTURE_FORMATS,
    AtmosphereWeatherController,
    snapshotAtmosphereWeatherOptions,
    type AtmosphereWeatherOptions,
    type AtmosphereWeatherPrerequisites,
    type AtmosphereWeatherSettings
} from '../postprocessing/AtmosphereWeather';
import {
    type PBRMaterialVariant,
    validateBucketMaterial,
    clusteredOpaqueMaterial,
    clusteredTransparentMaterial,
    pbrMaterialVariant,
    requireBucketPassState,
    bucketMaterialIssue,
    textureSamplerKey,
    textureSamplerDescriptor,
    PBR_TEXTURE_ROLES
} from './internal/clusteredMaterialVariants';
import {
    PREFIX_WORKGROUP_SIZE,
    FRAME_RECORD_BYTES,
    HIZ_DAMAGE_WORD_OFFSET,
    HIZ_DAMAGE_ROWS,
    OBJECT_RECORD_BYTES,
    BUCKET_RECORD_BYTES,
    LIGHT_RECORD_BYTES,
    BUCKET_OFFSET_STRIDE_BYTES,
    INDIRECT_ARGUMENT_BYTES,
    STATS_BYTES,
    CULL_WORKGROUP_SIZE,
    MAX_HIZ_OCCLUSION_DIAMETER,
    SHADOW_FRAME_STRIDE_BYTES,
    LIGHT_RECORD_FLOATS,
    BUCKET_OFFSET_STRIDE_WORDS,
    OBJECT_ACTIVE_FLAG,
    OBJECT_FRUSTUM_CULLING_FLAG,
    OBJECT_HIZ_STABLE_FLAG,
    OBJECT_MOTION_HISTORY_FLAG,
    OBJECT_MOTION_CHANGED_FLAG,
    OBJECT_RECEIVE_SHADOW_FLAG,
    OBJECT_CAST_SHADOW_FLAG,
    OBJECT_SHADOW_DIRTY_FLAG,
    OBJECT_MESHLET_FLAG,
    FRAME_BASE_VEC4_COUNT,
    SHADOW_ATLAS_SIZE_VEC4,
    SHADOW_METADATA_VEC4,
    SHADOW_ATLAS_RECTS_VEC4,
    SHADOW_DIRECTIONAL_BIASES_VEC4,
    SHADOW_DIRECTIONAL_SPLITS_VEC4,
    SHADOW_DIRECTIONAL_PARAMS_VEC4,
    SHADOW_DIRECTIONAL_MATRICES_VEC4,
    SHADOW_SPOT_BIASES_VEC4,
    SHADOW_SPOT_MATRICES_VEC4,
    SHADOW_POINT_BIASES_VEC4,
    SHADOW_POINT_MATRICES_VEC4,
    LIGHT_COOKIE_FLAG,
    LIGHT_IES_FLAG,
    FRAME_OUTPUT_MAPPING_VEC4,
    SHADOW_FRAME_BINDING_BYTES,
    SHADOW_FRAME_WORDS
} from './internal/clusteredLayout';
import {
    type MutableSceneStorageBufferBinding,
    INVALID_BUFFER,
    type MutableClusteredSceneShaderVariant,
    ClearBuffersPass,
    ClearBuffersParameters,
    MutableComputeParameters,
    MutableGPUDrivenParameters,
    MutableGPUDrivenBatchParameters,
    MutableVirtualShadowClearParameters,
    MutableFullscreenParameters,
    MutableFallbackSceneParameters,
    MutableFallbackDepthParameters,
    MutableFallbackTextureCopyParameters,
    type MutableFallbackRendererListDescriptor,
    INVALID_CULLING_RESULTS
} from './internal/clusteredPassParameters';
import {
    computePass,
    gpuSceneCullShader,
    GPU_SCENE_CULL_PASS,
    GPU_SCENE_BUCKET_PREFIX_PASS,
    GPU_SCENE_VISIBLE_COMPACT_PASS,
    GPU_SCENE_TEMPORAL_VISIBLE_COMPACT_PASS,
    GPU_SHADOW_CULL_PASS,
    HIZ_DEPTH_REDUCE_PASS,
    HIZ_FLOAT_REDUCE_PASS,
    CLUSTER_DEPTH_BOUNDS_PASS,
    CLUSTER_LIGHT_COUNT_PASS,
    CLUSTER_BLOCK_SCAN_PASS,
    CLUSTER_BLOCK_PREFIX_PASS,
    CLUSTER_PREFIX_FINALIZE_PASS,
    CLUSTER_EMPTY_GRID_PASS,
    CLUSTER_LIGHT_WRITE_PASS
} from './internal/clusteredComputePasses';
import {
    virtualShadowClearShader,
    gpuSceneMaskedDepthShader,
    gpuSceneDepthVertexLayouts,
    gpuSceneVirtualShadowShader,
    gpuScenePBRShader,
    gpuSceneVertexLayouts,
    gpuSceneMaterialAttributesShader,
    clusteredTransparentShader,
    coverageTextures
} from './internal/clusteredRasterShaders';
import {
    displayPass,
    BLOOM_PREFILTER_PASS,
    BLOOM_HORIZONTAL_PASS,
    BLOOM_VERTICAL_PASS
} from './internal/clusteredDisplayPasses';

const DEFAULT_MAX_OBJECTS = 16_384;

const DEFAULT_MAX_LIGHTS = 512;

const DEFAULT_MAX_LIGHT_INDICES = 1_048_576;

const DEFAULT_MAX_LIGHTS_PER_CLUSTER = 96;

const DEFAULT_TILE_SIZE = 32;

const DEFAULT_Z_SLICES = 24;

const DEFAULT_MAX_VIEWPORT_WIDTH = 2560;

const DEFAULT_MAX_VIEWPORT_HEIGHT = 1440;

/** One lower-detail geometry selected when its projected bounding radius is small enough. */
export interface GPUSceneLOD {
    /** Indexed triangle geometry with float32 position/normal and any material-required UV/tangent streams. */
    readonly geometry: Geometry;
    /** Maximum projected radius in physical pixels at which this LOD is selected. */
    readonly maximumProjectedRadius: number;
}

/** One material/geometry family consumed by the GPU Scene fixed-bucket indirect path. */
export interface GPUSceneBucket {
    /**
     * Optional streamed rigid clusters sharing this material and a complete ordinary fallback.
     * DDGI traces the finest staged resident page of every group, independently of camera LOD.
     * Directional virtual shadows select a coherent shadow-texel LOD within each clipmap and
     * reserve bounded per-page cluster outputs; incomplete or overflowing objects keep fallback.
     */
    readonly meshlets?: MeshletGeometry;
    /** Indexed scene identity and complete fallback; use a small coarse mesh when streaming meshlets. */
    readonly geometry: Geometry;
    /**
     * Opaque or alpha-masked built-in metallic/roughness PBR material evaluated by the shared
     * surface/BRDF contract. Base-color, opacity, metallic, roughness, combined
     * metallic-roughness, occlusion, emission, and normal maps support UV0/UV1 and material UV
     * matrices. Layered extensions, custom compilation, parallax/environment inputs, blending,
     * alpha-to-coverage, and non-default depth modes fail closed.
     */
    readonly material: PBRMaterial;
    /** Optional coarse levels ordered from smallest to largest projected-radius threshold. */
    readonly lods?: readonly GPUSceneLOD[];
}

/** One concrete scene shader topology requested before the first application frame. */
export interface ClusteredMaterialVariantManifestEntry {
    /** Exemplar carrying the exact geometry deformation and PBR material topology. */
    readonly mesh: Mesh;
    /** Also warm the receive-shadow variant. Defaults to the exemplar's current setting. */
    readonly shadowed?: boolean;
}

/** Bounded startup manifest for clustered scene shader translation and diagnostics. */
export interface ClusteredMaterialVariantManifest {
    /** Exact mesh/material exemplars whose native clustered variants are required at startup. */
    readonly entries: readonly Readonly<ClusteredMaterialVariantManifestEntry>[];
    /** Maximum unique native scene variants, including runtime discoveries. Defaults to 64. */
    readonly maxVariants?: number;
    /** Variants translated before yielding back to renderer initialization. Defaults to 4. */
    readonly warmupBatchSize?: number;
}

/** Construction options for the WebGPU high-end GPU Scene and Clustered Forward+ pipeline. */
export interface ClusteredForwardPlusPipelineOptions {
    /**
     * GPU Scene bucket families. Compatible opaque and alpha-masked meshes match by identity;
     * other scene meshes remain renderable through the shared Forward compatibility path.
     */
    readonly buckets: readonly GPUSceneBucket[];
    /**
     * Stable fixed-bucket GPU Scene object capacity. Compatible excess PBR uses the direct native
     * clustered lane; unsupported content uses Forward compatibility. Defaults to 16,384.
     */
    readonly maxObjects?: number;
    /** GPU light-database capacity. Extra traversal-order lights are deterministically dropped. */
    readonly maxLights?: number;
    /** Global cluster light-index budget. Defaults to 1,048,576 indices. */
    readonly maxLightIndices?: number;
    /** Per-cluster allocation ceiling. Defaults to 96. */
    readonly maxLightsPerCluster?: number;
    /** Cluster tile width and height in physical pixels. Defaults to 32. */
    readonly tileSize?: number;
    /** Logarithmic view-depth slice count. Defaults to 24. */
    readonly zSlices?: number;
    /** Largest supported physical output width. Defaults to 2560. */
    readonly maxViewportWidth?: number;
    /** Largest supported physical output height. Defaults to 1440. */
    readonly maxViewportHeight?: number;
    /** Enable previous-frame Hi-Z occlusion. Defaults to true. */
    readonly hiZ?: boolean;
    /**
     * GPU receiver-driven virtual directional shadows with arbitrary page-table remapping and
     * camera-centered clipmaps. Requires `hiZ`; disabled by default.
     */
    readonly virtualShadows?: Readonly<VirtualShadowMapOptions> | false;
    /** Bloom contribution mixed into the final display transform. Defaults to 0.7. */
    readonly bloomStrength?: number;
    /** Exposure multiplier applied before the ACES display transform. Defaults to 1. */
    readonly exposure?: number;
    /** HDR display curve. Defaults to ACES; filmic preserves a softer storm-sky shoulder. */
    readonly toneMapping?: 'aces' | 'filmic';
    /** GPU luminance histogram and temporal eye adaptation. Disabled by default. */
    readonly autoExposure?: Readonly<AutoExposureOptions> | false;
    /**
     * Physical Rayleigh/Mie/ozone atmosphere, aerial perspective, procedural volumetric clouds,
     * and cloud shadows. Disabled by default.
     */
    readonly atmosphere?: Readonly<AtmosphereWeatherOptions> | false;
    /** Integrated temporal AA/TAAU. Disabled by default; `false` explicitly disables it. */
    readonly temporalAA?: Readonly<TemporalAAOptions> | false;
    /**
     * Integrated ground-truth ambient occlusion. Disabled by default. The GPU Scene path reuses
     * temporal motion data and therefore requires `temporalAA` when enabled.
     */
    readonly groundTruthAmbientOcclusion?: Readonly<GroundTruthAmbientOcclusionOptions> | false;
    /**
     * Temporally accumulated screen-space diffuse global illumination. Disabled by default.
     * The GPU Scene path reuses motion and material attributes and therefore requires `temporalAA`.
     */
    readonly screenSpaceGlobalIllumination?: Readonly<ScreenSpaceGlobalIlluminationOptions> | false;
    /** Bounded profile diffusion for opaque/masked PBR, before SSGI and temporal resolve. */
    readonly subsurfaceScattering?: Readonly<SubsurfaceScatteringOptions> | false;
    /** World-space dynamic diffuse GI with visibility-aware probes and software BVH tracing. WebGPU only; disabled by default. */
    readonly dynamicGlobalIllumination?: Readonly<DynamicGlobalIlluminationOptions> | false;
    /**
     * Hierarchical, temporally accumulated screen-space reflections. Disabled by default.
     * Enabling this production path requires both `hiZ` and `temporalAA`.
     */
    readonly screenSpaceReflections?: Readonly<ScreenSpaceReflectionsOptions> | false;
    /**
     * Camera-aligned froxel fog and volumetric local-light scattering. Disabled by default.
     * This WebGPU path uses the complete 3D cluster light grid and submission-aware history.
     */
    readonly volumetricLighting?: Readonly<VolumetricLightingOptions> | false;
    /** Opt-in weighted-blended transparency with native clustered PBR lighting. */
    readonly weightedBlendedTransparency?: boolean | Readonly<WeightedBlendedTransparencyOptions>;
    /** Optional bounded material/deformation topology manifest translated during async creation. */
    readonly variantManifest?: Readonly<ClusteredMaterialVariantManifest>;
}

/** On-demand GPU counters plus current CPU database occupancy. */
export interface ClusteredForwardPlusDiagnostics {
    /** Submitted residency, bounded allocation and on-demand GPU cluster counters, or null. */
    readonly meshletGeometry: Readonly<MeshletGeometryDiagnostics> | null;
    /** Current CPU snapshot retention and cumulative extraction costs; includes discarded-frame CPU work. */
    readonly meshletRayGeometry: Readonly<MeshletRayGeometryDiagnostics> | null;
    /** Submitted probe work, scene coverage, and bounded resource use, or null when disabled. */
    readonly dynamicGlobalIllumination: Readonly<DynamicGlobalIlluminationDiagnostics> | null;
    /** Ordinary registered meshes currently occupying stable GPU Scene slots. */
    readonly objectCount: number;
    /** Visible-layer meshes routed through the shared Forward compatibility fallback. */
    readonly fallbackObjectCount: number;
    /** Alpha-blended PBR meshes shaded from the Clustered Forward+ light database. */
    readonly clusteredTransparentObjectCount: number;
    /** Non-bucket opaque PBR meshes using native clustered lighting with shared deformation. */
    readonly clusteredDeformedObjectCount: number;
    /** Enabled supported lights uploaded to the current GPU light database. */
    readonly lightCount: number;
    /** Enabled supported lights rejected by the configured light capacity. */
    readonly droppedLightCount: number;
    /** Objects written to a fixed visible bucket by the most recent submitted cull. */
    readonly visibleObjectCount: number;
    /** Objects rejected by conservative previous-frame Hi-Z occlusion. */
    readonly occludedObjectCount: number;
    /** Visible objects that selected a lower-detail geometry bucket. */
    readonly lodObjectCount: number;
    /** Light indices retained by the bounded cluster allocator. */
    readonly clusterLightIndexCount: number;
    /** Light-index entries truncated by per-cluster or global allocation limits. */
    readonly clusterOverflowCount: number;
    /** Whether conservative occlusion used a valid previous-frame Hi-Z pyramid. */
    readonly hiZValid: boolean;
    /** Current internal scene scale selected by fixed or dynamic temporal rendering. */
    readonly renderScale: number;
    /** Smoothed profiled Render Graph render/compute GPU time, or null before samples are ready. */
    readonly smoothedGPUFrameTimeMs: number | null;
    /** Number of camera-aligned froxels injected by the latest submitted volumetric frame. */
    readonly volumetricFroxelCount: number;
    /** Whether the latest submitted volumetric resolve consumed temporal history. */
    readonly volumetricHistoryUsed: boolean;
    /** Eight-by-eight SSR trace tiles containing at least one eligible receiver. */
    readonly screenSpaceReflectionActiveTileCount: number;
    /** Eligible SSR receiver pixels classified by the latest submitted frame. */
    readonly screenSpaceReflectionActivePixelCount: number;
    /** Eligible SSR receiver pixels that produced a valid screen-space hit. */
    readonly screenSpaceReflectionHitPixelCount: number;
    /** Eligible SSR receiver pixels that missed or left the screen. */
    readonly screenSpaceReflectionMissPixelCount: number;
    /** SSR misses whose hierarchy crossing could not be validated precisely. */
    readonly screenSpaceReflectionUncertainPixelCount: number;
    /** SSR candidates rejected because the hit surface faced away from the ray. */
    readonly screenSpaceReflectionBackfaceRejectedPixelCount: number;
    /** SSR temporal pixels that consumed valid surface- or hit-domain history. */
    readonly screenSpaceReflectionHistoryAcceptedPixelCount: number;
    /** SSR temporal pixels that rejected every available history candidate. */
    readonly screenSpaceReflectionHistoryRejectedPixelCount: number;
    /** Latest adapted exposure in EV stops, or zero when auto exposure is disabled. */
    readonly autoExposureEV: number;
    /** Latest histogram-derived target exposure in EV stops, or zero when disabled. */
    readonly autoExposureTargetEV: number;
    /** Unique manifest variants translated before renderer creation completed. */
    readonly warmedMaterialVariantCount: number;
    /** Unique native variants admitted by the configured runtime budget. */
    readonly activeMaterialVariantCount: number;
    /** Runtime candidates rejected after the unique variant budget was exhausted. */
    readonly materialVariantBudgetExceededCount: number;
    /** Configured unique clustered scene-variant ceiling. */
    readonly materialVariantBudget: number;
    /** CPU translation wall time spent in asynchronous warmup. */
    readonly materialVariantWarmupTimeMs: number;
    /** Latest on-demand virtual-shadow counters, or null when virtual shadows are disabled. */
    readonly virtualShadows: Readonly<VirtualShadowMapDiagnostics> | null;
}

interface NormalizedLOD {
    readonly geometry: Geometry;
    readonly maximumProjectedRadius: number;
}

interface NormalizedBucket {
    readonly meshlets: MeshletGeometry | null;
    readonly geometry: Geometry;
    readonly material: PBRMaterial;
    readonly lods: readonly NormalizedLOD[];
    readonly frontFace: MaterialFrontFace;
    readonly cullMode: MaterialCullMode;
}

interface NormalizedOptions {
    readonly buckets: readonly NormalizedBucket[];
    readonly maxObjects: number;
    readonly maxLights: number;
    readonly maxLightIndices: number;
    readonly maxLightsPerCluster: number;
    readonly tileSize: number;
    readonly zSlices: number;
    readonly maxViewportWidth: number;
    readonly maxViewportHeight: number;
    readonly hiZ: boolean;
    readonly hiZLevelCount: number;
    readonly virtualShadows: VirtualShadowMapSettings | null;
    readonly bloomStrength: number;
    readonly exposure: number;
    readonly toneMapping: 'aces' | 'filmic';
    readonly autoExposure: AutoExposureSettings | null;
    readonly atmosphere: AtmosphereWeatherSettings | null;
    readonly temporalAA: TemporalAASettings | null;
    readonly groundTruthAmbientOcclusion: GroundTruthAmbientOcclusionSettings | null;
    readonly screenSpaceGlobalIllumination: ScreenSpaceGlobalIlluminationSettings | null;
    readonly subsurfaceScattering: SubsurfaceScatteringSettings | null;
    readonly dynamicGlobalIllumination: DynamicGlobalIlluminationSettings | null;
    readonly screenSpaceReflections: ScreenSpaceReflectionsSettings | null;
    readonly volumetricLighting: VolumetricLightingSettings | null;
    readonly weightedBlendedTransparency: Readonly<WeightedBlendedTransparencyOptions> | null;
    readonly variantManifest: Readonly<{
        readonly entries: readonly Readonly<ClusteredMaterialVariantManifestEntry>[];
        readonly maxVariants: number;
        readonly warmupBatchSize: number;
    }>;
}

interface MaterialVariantWarmupDiagnostics {
    readonly shaders: ReadonlySet<StorageGraphicsShader>;
    readonly durationMs: number;
}

interface ClusterCapacityPlan {
    readonly maxTilesX: number;
    readonly maxTilesY: number;
    readonly maxTiles: number;
    readonly maxClusters: number;
    readonly maxClusterBlocks: number;
}

interface BufferRequirementPlan {
    readonly maxStorageBufferBindingSize: number;
    readonly maxBufferSize: number;
    readonly maxComputeWorkgroupsPerDimension: number;
}

interface PhysicalBucket {
    readonly meshlet: MeshletRuntime | null;
    readonly logicalIndex: number;
    readonly physicalIndex: number;
    readonly geometry: Geometry;
    readonly position: StorageBuffer;
    readonly normal: StorageBuffer;
    readonly uv0: StorageBuffer | null;
    readonly uv1: StorageBuffer | null;
    readonly tangent0: StorageBuffer | null;
    readonly tangent1: StorageBuffer | null;
    readonly index: StorageBuffer;
    readonly indexFormat: 'uint16' | 'uint32';
    readonly indexCount: number;
    readonly positionSource: GeometryData;
    readonly normalSource: GeometryData;
    readonly uv0Source: GeometryData | null;
    readonly uv1Source: GeometryData | null;
    readonly tangent0Source: GeometryData | null;
    readonly tangent1Source: GeometryData | null;
    readonly indexSource: GeometryData;
    depthPass: GPUDrivenRenderPass;
    shadowPass: GPUDrivenRenderPass;
    virtualShadowPass: GPUDrivenRenderPass | null;
    colorPass: GPUDrivenRenderPass;
    colorShadowed: boolean;
    colorVirtualShadowed: boolean;
    materialAttributesPass: GPUDrivenRenderPass | null;
    materialVariantKey: string;
    materialVariant: Readonly<PBRMaterialVariant>;
}

interface GPUSceneObjectRecord {
    readonly mesh: Mesh;
    readonly slot: number;
    logicalBucket: number;
    seenFrame: number;
    pendingObject: boolean;
    committedBucket: number;
    pendingLayer: number;
    committedLayer: number;
    pendingFrustumTest: boolean;
    committedFrustumTest: boolean;
    pendingReceiveShadows: boolean;
    committedReceiveShadows: boolean;
    pendingCastShadows: boolean;
    committedCastShadows: boolean;
    pendingBoundsRevision: number;
    committedBoundsRevision: number;
    pendingOcclusionStable: boolean;
    committedOcclusionStable: boolean;
    pendingMotionChanged: boolean;
    committedMotionChanged: boolean;
    pendingShadowChanged: boolean;
    committedShadowChanged: boolean;
    pendingMaterialRevision: number;
    committedMaterialRevision: number;
    pendingMotionHistoryValid: boolean;
    committedMotionHistoryValid: boolean;
    pendingHistoryRevision: number;
    committedHistoryRevision: number;
    committedSubmission: number;
    readonly committedMatrix: Float32Array;
    readonly pendingMatrix: Float32Array;
}

interface LogicalBucketBounds {
    readonly center: Vector3;
    radius: number;
    revision: number;
    readonly positionRevisions: number[];
}

function positiveInteger(value: unknown, name: string): number {
    if (!Number.isSafeInteger(value) || (value as number) < 1) {
        throw new RangeError(`${name} must be a positive safe integer`);
    }
    return value as number;
}

function finiteNonNegative(value: unknown, name: string): number {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
        throw new RangeError(`${name} must be a finite non-negative number`);
    }
    return value;
}

function finitePositive(value: unknown, name: string): number {
    const result = finiteNonNegative(value, name);
    if (result === 0) throw new RangeError(`${name} must be greater than zero`);
    return result;
}

function safeProduct(name: string, ...values: readonly number[]): number {
    let result = 1;
    for (const value of values) {
        result *= value;
        if (!Number.isSafeInteger(result)) {
            throw new RangeError(`${name} exceeds the safe integer range`);
        }
    }
    return result;
}

function clusterCapacityPlan(options: Readonly<NormalizedOptions>): Readonly<ClusterCapacityPlan> {
    const maxTilesX = Math.ceil(options.maxViewportWidth / options.tileSize);
    const maxTilesY = Math.ceil(options.maxViewportHeight / options.tileSize);
    const maxTiles = safeProduct('Clustered Forward+ maximum tile count', maxTilesX, maxTilesY);
    const maxClusters = safeProduct(
        'Clustered Forward+ maximum cluster count',
        maxTiles,
        options.zSlices
    );
    return Object.freeze({
        maxTilesX,
        maxTilesY,
        maxTiles,
        maxClusters,
        maxClusterBlocks: Math.ceil(maxClusters / PREFIX_WORKGROUP_SIZE)
    });
}

function bufferRequirementPlan(
    options: Readonly<NormalizedOptions>,
    physicalCount: number
): Readonly<BufferRequirementPlan> {
    const capacity = clusterCapacityPlan(options);
    const materialCount = new Set(options.buckets.map(bucket => bucket.material)).size;
    const virtualShadows = options.virtualShadows;
    const virtualPageBitsetBytes =
        virtualShadows === null
            ? 0
            : Math.ceil(
                  (MAX_DIRECTIONAL_LIGHTS *
                      virtualShadows.directionalClipmapLevels *
                      virtualShadows.virtualPageGridSize *
                      virtualShadows.virtualPageGridSize) /
                      32
              ) * 4;
    const storageBufferLengths = [
        FRAME_RECORD_BYTES,
        ...(options.dynamicGlobalIllumination === null
            ? []
            : [
                  options.dynamicGlobalIllumination.maxTriangles * RAY_TRIANGLE_FLOATS * 4,
                  options.dynamicGlobalIllumination.maxMeshes * RAY_MATERIAL_BYTES,
                  options.dynamicGlobalIllumination.maxTextureTexels * 16,
                  options.dynamicGlobalIllumination.maxLights * 80,
                  options.dynamicGlobalIllumination.parameterBytes,
                  options.dynamicGlobalIllumination.maxTriangles * 64,
                  64 +
                      options.dynamicGlobalIllumination.probeCounts.reduce((a, b) => a * b, 1) *
                          2080
              ]),
        ...(options.volumetricLighting === null
            ? []
            : [144, Math.max(1, options.volumetricLighting.localVolumes.length) * 48]),
        safeProduct('GPU Scene object database size', options.maxObjects, OBJECT_RECORD_BYTES),
        safeProduct('GPU Scene bucket database size', options.buckets.length, BUCKET_RECORD_BYTES),
        safeProduct(
            'GPU Scene material database size',
            materialCount,
            PBR_GPU_MATERIAL_RECORD_BYTES
        ),
        safeProduct(
            'Clustered Forward+ light database size',
            options.maxLights,
            LIGHT_RECORD_BYTES
        ),
        safeProduct(
            'GPU Scene visible database size',
            visibleBucketCapacity(options.maxObjects),
            4
        ),
        safeProduct('GPU Scene selected-bucket database size', options.maxObjects, 4),
        safeProduct('GPU Scene bucket-cursor database size', physicalCount, 4),
        safeProduct(
            'GPU Scene bucket-offset database size',
            physicalCount,
            BUCKET_OFFSET_STRIDE_BYTES
        ),
        safeProduct('GPU Scene indirect database size', physicalCount, INDIRECT_ARGUMENT_BYTES),
        safeProduct('Clustered Forward+ tile-depth database size', capacity.maxTiles, 8),
        safeProduct('Clustered Forward+ cluster-count database size', capacity.maxClusters, 4),
        safeProduct('Clustered Forward+ cluster-grid database size', capacity.maxClusters, 8),
        safeProduct('Clustered Forward+ cluster-block database size', capacity.maxClusterBlocks, 4),
        safeProduct('Clustered Forward+ light-index database size', options.maxLightIndices, 4),
        STATS_BYTES,
        ...options.buckets.flatMap(bucket =>
            bucket.meshlets === null
                ? []
                : [
                      bucket.meshlets.options.maxResidentBytes,
                      bucket.meshlets.options.maxVisibleMeshlets * 12,
                      ...(virtualShadows === null
                          ? []
                          : Object.values(
                                meshletVirtualShadowBufferLengths(
                                    bucket.meshlets.options.maxVisibleMeshlets,
                                    virtualShadows.physicalPageCount
                                )
                            )),
                      ...(options.temporalAA === null
                          ? []
                          : [options.maxObjects * bucket.meshlets.manifest.groups.length * 4])
                  ]
        ),
        ...(virtualShadows === null
            ? []
            : [
                  safeProduct(
                      'Virtual shadow clipmap database size',
                      virtualShadows.clipmapVec4Count,
                      16
                  ),
                  virtualPageBitsetBytes,
                  safeProduct(
                      'Virtual shadow physical residency size',
                      virtualShadows.physicalPageCount,
                      256
                  ),
                  safeProduct(
                      'Virtual shadow selected caster size',
                      virtualShadows.physicalPageCount,
                      options.maxObjects,
                      4
                  ),
                  safeProduct(
                      'Virtual shadow visible caster size',
                      virtualShadows.physicalPageCount,
                      visibleBucketCapacity(options.maxObjects),
                      4
                  ),
                  safeProduct(
                      'Virtual shadow bucket offset size',
                      virtualShadows.physicalPageCount,
                      physicalCount,
                      BUCKET_OFFSET_STRIDE_BYTES
                  ),
                  safeProduct(
                      'Virtual shadow indirect argument size',
                      virtualShadows.physicalPageCount,
                      physicalCount,
                      INDIRECT_ARGUMENT_BYTES
                  )
              ])
    ];
    let maxStorageBufferBindingSize = Math.max(...storageBufferLengths);
    let maxBufferSize = maxStorageBufferBindingSize;
    for (const bucket of options.buckets) {
        for (const geometry of [bucket.geometry, ...bucket.lods.map(lod => lod.geometry)]) {
            const data = validateGeometryData(geometry);
            const largestGeometryBuffer = Math.max(
                alignedByteLength(data.position.data.byteLength),
                alignedByteLength(data.normal.data.byteLength),
                ...[data.uv0, data.uv1, data.tangent0, data.tangent1]
                    .filter((value): value is GeometryData => value !== null)
                    .map(value => alignedByteLength(value.data.byteLength)),
                alignedByteLength(data.index.data.byteLength)
            );
            maxStorageBufferBindingSize = Math.max(
                maxStorageBufferBindingSize,
                largestGeometryBuffer
            );
            maxBufferSize = Math.max(maxBufferSize, largestGeometryBuffer);
        }
    }
    const maximumSSRTileCount =
        options.screenSpaceReflections === null
            ? 1
            : Math.ceil(
                  (options.maxViewportWidth * options.screenSpaceReflections.resolutionScale) / 8
              ) *
              Math.ceil(
                  (options.maxViewportHeight * options.screenSpaceReflections.resolutionScale) / 8
              );
    const maxComputeWorkgroupsPerDimension = Math.max(
        Math.ceil(options.maxObjects / CULL_WORKGROUP_SIZE),
        Math.ceil(options.maxLights / CULL_WORKGROUP_SIZE),
        capacity.maxClusterBlocks,
        capacity.maxTilesX,
        capacity.maxTilesY,
        Math.ceil(options.maxViewportWidth / 8),
        Math.ceil(options.maxViewportHeight / 8),
        Math.min(maximumSSRTileCount, 65_535),
        Math.ceil(maximumSSRTileCount / 65_535),
        virtualShadows?.physicalPageCount ?? 1,
        1
    );
    return Object.freeze({
        maxStorageBufferBindingSize,
        maxBufferSize,
        maxComputeWorkgroupsPerDimension
    });
}

function visibleBucketCapacity(maxObjects: number): number {
    return Math.ceil((maxObjects * 4) / 256) * 64;
}

function volumetricAtlasMaxDimension(options: Readonly<NormalizedOptions>): number {
    if (options.volumetricLighting === null) return 1;
    const tilesX = Math.max(
        1,
        Math.ceil(
            (options.maxViewportWidth / options.tileSize) *
                options.volumetricLighting.resolutionScale
        )
    );
    const tilesY = Math.max(
        1,
        Math.ceil(
            (options.maxViewportHeight / options.tileSize) *
                options.volumetricLighting.resolutionScale
        )
    );
    const columns = Math.max(
        1,
        Math.min(
            options.zSlices,
            Math.ceil(Math.sqrt((options.zSlices * tilesY) / Math.max(tilesX, 1)))
        )
    );
    const rows = Math.ceil(options.zSlices / columns);
    return Math.max(tilesX * columns, tilesY * rows);
}

function normalizeOptions(options: unknown): Readonly<NormalizedOptions> {
    if (typeof options !== 'object' || options === null || Array.isArray(options)) {
        throw new TypeError('Clustered Forward+ options must be an object');
    }
    const input = options as Partial<ClusteredForwardPlusPipelineOptions>;
    const rawBuckets: unknown = input.buckets;
    if (!Array.isArray(rawBuckets) || rawBuckets.length === 0) {
        throw new RangeError('Clustered Forward+ requires at least one GPU Scene bucket');
    }
    const buckets = rawBuckets.map((bucket: unknown, bucketIndex): NormalizedBucket => {
        if (typeof bucket !== 'object' || bucket === null || Array.isArray(bucket)) {
            throw new TypeError(`GPU Scene bucket ${String(bucketIndex)} must be an object`);
        }
        const bucketInput = bucket as Partial<GPUSceneBucket>;
        if (!(bucketInput.geometry instanceof Geometry)) {
            throw new TypeError(`GPU Scene bucket ${String(bucketIndex)} requires Geometry`);
        }
        if (bucketInput.geometry.isMorphGeometry) {
            throw new TypeError(
                `GPU Scene bucket ${String(bucketIndex)} must not use morph geometry`
            );
        }
        if (!(bucketInput.material instanceof PBRMaterial)) {
            throw new TypeError(`GPU Scene bucket ${String(bucketIndex)} requires PBRMaterial`);
        }
        validateBucketMaterial(bucketInput.material, bucketIndex);
        validateGeometryData(bucketInput.geometry);
        const meshlets = bucketInput.meshlets ?? null;
        if (meshlets !== null && !(meshlets instanceof MeshletGeometry))
            throw new TypeError('GPU Scene meshlets must be MeshletGeometry');
        if (meshlets !== null) {
            const variant = pbrMaterialVariant(bucketInput.material);
            if (variant.usesUV1 || variant.normalUV !== null)
                throw new TypeError(
                    'Meshlet version 1 supports position, normal and UV0; UV1 and tangent normal mapping are unsupported'
                );
            if ((bucketInput.lods?.length ?? 0) !== 0)
                throw new TypeError('Meshlet buckets cannot also define whole-object LODs');
        }
        const rawLODs: unknown = bucketInput.lods ?? [];
        if (!Array.isArray(rawLODs)) {
            throw new TypeError(`GPU Scene bucket ${String(bucketIndex)} lods must be an array`);
        }
        const lods = rawLODs
            .map((lod: unknown, lodIndex): NormalizedLOD => {
                if (typeof lod !== 'object' || lod === null || Array.isArray(lod)) {
                    throw new TypeError(
                        `GPU Scene bucket ${String(bucketIndex)} LOD ${String(lodIndex)} must be an object`
                    );
                }
                const lodInput = lod as Partial<GPUSceneLOD>;
                if (!(lodInput.geometry instanceof Geometry)) {
                    throw new TypeError(
                        `GPU Scene bucket ${String(bucketIndex)} LOD ${String(lodIndex)} requires Geometry`
                    );
                }
                if (lodInput.geometry.isMorphGeometry) {
                    throw new TypeError(
                        `GPU Scene bucket ${String(bucketIndex)} LOD ${String(lodIndex)} must not use morph geometry`
                    );
                }
                validateGeometryData(lodInput.geometry);
                return Object.freeze({
                    geometry: lodInput.geometry,
                    maximumProjectedRadius: finitePositive(
                        lodInput.maximumProjectedRadius,
                        `GPU Scene bucket ${String(bucketIndex)} LOD threshold`
                    )
                });
            })
            .sort((left, right) => left.maximumProjectedRadius - right.maximumProjectedRadius);
        if (lods.length > 3) throw new RangeError('GPU Scene buckets support at most three LODs');
        for (let index = 1; index < lods.length; index += 1) {
            if (
                (lods[index - 1]?.maximumProjectedRadius ?? 0) ===
                lods[index]?.maximumProjectedRadius
            ) {
                throw new RangeError('GPU Scene LOD thresholds must be unique');
            }
        }
        return Object.freeze({
            geometry: bucketInput.geometry,
            meshlets,
            material: bucketInput.material,
            lods: Object.freeze(lods),
            frontFace:
                resolveMaterialPassState(bucketInput.material, 'forward')?.frontFace ?? 'ccw',
            cullMode: resolveMaterialPassState(bucketInput.material, 'forward')?.cullMode ?? 'back'
        });
    });
    const materialIdentities = new Map<Geometry, Set<PBRMaterial>>();
    for (const bucket of buckets) {
        let materials = materialIdentities.get(bucket.geometry);
        if (materials === undefined) {
            materials = new Set();
            materialIdentities.set(bucket.geometry, materials);
        }
        if (materials.has(bucket.material)) {
            throw new TypeError('GPU Scene bucket geometry/material identities must be unique');
        }
        materials.add(bucket.material);
    }
    const maxViewportWidth = positiveInteger(
        input.maxViewportWidth ?? DEFAULT_MAX_VIEWPORT_WIDTH,
        'Clustered Forward+ maxViewportWidth'
    );
    const maxViewportHeight = positiveInteger(
        input.maxViewportHeight ?? DEFAULT_MAX_VIEWPORT_HEIGHT,
        'Clustered Forward+ maxViewportHeight'
    );
    if (input.hiZ !== undefined && typeof input.hiZ !== 'boolean') {
        throw new TypeError('Clustered Forward+ hiZ must be a boolean');
    }
    const hiZ = input.hiZ ?? true;
    const virtualShadows =
        input.virtualShadows === undefined || input.virtualShadows === false
            ? null
            : snapshotVirtualShadowMapOptions(input.virtualShadows);
    if (virtualShadows !== null && !hiZ) {
        throw new TypeError('Clustered Forward+ virtual shadows require hiZ');
    }
    if (
        hiZ &&
        (maxViewportWidth > MAX_HIZ_OCCLUSION_DIAMETER ||
            maxViewportHeight > MAX_HIZ_OCCLUSION_DIAMETER)
    ) {
        throw new RangeError(
            `Clustered Forward+ maximum viewport cannot exceed ${String(MAX_HIZ_OCCLUSION_DIAMETER)} pixels`
        );
    }
    const tileSize = positiveInteger(
        input.tileSize ?? DEFAULT_TILE_SIZE,
        'Clustered Forward+ tileSize'
    );
    if (tileSize < 8 || tileSize > 128) {
        throw new RangeError('Clustered Forward+ tileSize must be between 8 and 128');
    }
    const zSlices = positiveInteger(
        input.zSlices ?? DEFAULT_Z_SLICES,
        'Clustered Forward+ zSlices'
    );
    if (zSlices > 64) throw new RangeError('Clustered Forward+ zSlices cannot exceed 64');
    const temporalAA =
        input.temporalAA === undefined || input.temporalAA === false
            ? null
            : snapshotTemporalAAOptions(input.temporalAA);
    const groundTruthAmbientOcclusion =
        input.groundTruthAmbientOcclusion === undefined ||
        input.groundTruthAmbientOcclusion === false
            ? null
            : snapshotGroundTruthAmbientOcclusionOptions(input.groundTruthAmbientOcclusion);
    const screenSpaceGlobalIllumination =
        input.screenSpaceGlobalIllumination === undefined ||
        input.screenSpaceGlobalIllumination === false
            ? null
            : snapshotScreenSpaceGlobalIlluminationOptions(input.screenSpaceGlobalIllumination);
    const subsurfaceScattering =
        input.subsurfaceScattering === undefined || input.subsurfaceScattering === false
            ? null
            : snapshotSubsurfaceScatteringOptions(input.subsurfaceScattering);
    const dynamicGlobalIllumination =
        input.dynamicGlobalIllumination === undefined || input.dynamicGlobalIllumination === false
            ? null
            : snapshotDynamicGlobalIlluminationOptions(input.dynamicGlobalIllumination);
    const screenSpaceReflections =
        input.screenSpaceReflections === undefined || input.screenSpaceReflections === false
            ? null
            : snapshotScreenSpaceReflectionsOptions(input.screenSpaceReflections);
    const volumetricLighting =
        input.volumetricLighting === undefined || input.volumetricLighting === false
            ? null
            : snapshotVolumetricLightingOptions(input.volumetricLighting);
    const autoExposure =
        input.autoExposure === undefined || input.autoExposure === false
            ? null
            : snapshotAutoExposureOptions(input.autoExposure);
    const toneMapping = input.toneMapping ?? 'aces';
    if (!new Set<string>(['aces', 'filmic']).has(toneMapping)) {
        throw new TypeError('Clustered Forward+ toneMapping must be aces or filmic');
    }
    const atmosphere =
        input.atmosphere === undefined || input.atmosphere === false
            ? null
            : snapshotAtmosphereWeatherOptions(input.atmosphere);
    if (screenSpaceReflections !== null && !hiZ) {
        throw new TypeError('Clustered Forward+ screen-space reflections require hiZ');
    }
    if (screenSpaceReflections !== null && temporalAA === null) {
        throw new TypeError('Clustered Forward+ screen-space reflections require temporalAA');
    }
    if (groundTruthAmbientOcclusion !== null && temporalAA === null) {
        throw new TypeError(
            'Clustered Forward+ ground-truth ambient occlusion requires temporalAA'
        );
    }
    if (screenSpaceGlobalIllumination !== null && temporalAA === null) {
        throw new TypeError(
            'Clustered Forward+ screen-space global illumination requires temporalAA'
        );
    }
    const rawManifestInput: unknown = input.variantManifest;
    if (
        rawManifestInput !== undefined &&
        (typeof rawManifestInput !== 'object' ||
            rawManifestInput === null ||
            Array.isArray(rawManifestInput))
    ) {
        throw new TypeError('Clustered Forward+ variantManifest must be an object');
    }
    const rawManifest = rawManifestInput as Readonly<ClusteredMaterialVariantManifest> | undefined;
    const manifestEntriesInput: unknown = rawManifest?.entries ?? [];
    if (!Array.isArray(manifestEntriesInput)) {
        throw new TypeError('Clustered Forward+ variantManifest entries must be an array');
    }
    const manifestEntries = manifestEntriesInput.map(
        (entry: unknown, index): Readonly<ClusteredMaterialVariantManifestEntry> => {
            if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
                throw new TypeError(
                    `Material variant manifest entry ${String(index)} must be an object`
                );
            }
            const candidate = entry as Partial<ClusteredMaterialVariantManifestEntry>;
            if (!(candidate.mesh instanceof Mesh)) {
                throw new TypeError(
                    `Material variant manifest entry ${String(index)} requires Mesh`
                );
            }
            if (
                clusteredOpaqueMaterial(candidate.mesh) === null &&
                clusteredTransparentMaterial(candidate.mesh) === null
            ) {
                throw new TypeError(
                    `Material variant manifest entry ${String(index)} must use native clustered PBR`
                );
            }
            if (candidate.shadowed !== undefined && typeof candidate.shadowed !== 'boolean') {
                throw new TypeError(
                    `Material variant manifest entry ${String(index)} shadowed must be boolean`
                );
            }
            return Object.freeze({
                mesh: candidate.mesh,
                shadowed: candidate.shadowed ?? candidate.mesh.receiveShadows
            });
        }
    );
    const materialVariantBudget = positiveInteger(
        rawManifest?.maxVariants ?? 64,
        'Clustered Forward+ variantManifest maxVariants'
    );
    const warmupBatchSize = positiveInteger(
        rawManifest?.warmupBatchSize ?? 4,
        'Clustered Forward+ variantManifest warmupBatchSize'
    );
    return Object.freeze({
        buckets: Object.freeze(buckets),
        maxObjects: positiveInteger(
            input.maxObjects ?? DEFAULT_MAX_OBJECTS,
            'Clustered Forward+ maxObjects'
        ),
        maxLights: positiveInteger(
            input.maxLights ?? DEFAULT_MAX_LIGHTS,
            'Clustered Forward+ maxLights'
        ),
        maxLightIndices: positiveInteger(
            input.maxLightIndices ?? DEFAULT_MAX_LIGHT_INDICES,
            'Clustered Forward+ maxLightIndices'
        ),
        maxLightsPerCluster: positiveInteger(
            input.maxLightsPerCluster ?? DEFAULT_MAX_LIGHTS_PER_CLUSTER,
            'Clustered Forward+ maxLightsPerCluster'
        ),
        tileSize,
        zSlices,
        maxViewportWidth,
        maxViewportHeight,
        hiZ,
        hiZLevelCount: hiZ
            ? Math.max(1, Math.ceil(Math.log2(Math.max(maxViewportWidth, maxViewportHeight))))
            : 0,
        virtualShadows,
        bloomStrength: finiteNonNegative(
            input.bloomStrength ?? 0.7,
            'Clustered Forward+ bloomStrength'
        ),
        exposure: finitePositive(input.exposure ?? 1, 'Clustered Forward+ exposure'),
        toneMapping,
        autoExposure,
        atmosphere,
        temporalAA,
        groundTruthAmbientOcclusion,
        screenSpaceGlobalIllumination,
        subsurfaceScattering,
        dynamicGlobalIllumination,
        screenSpaceReflections,
        volumetricLighting,
        weightedBlendedTransparency: snapshotWeightedBlendedTransparencyOptions(
            input.weightedBlendedTransparency
        ),
        variantManifest: Object.freeze({
            entries: Object.freeze(manifestEntries),
            maxVariants: materialVariantBudget,
            warmupBatchSize
        })
    });
}

function alignedByteLength(value: number): number {
    return Math.ceil(value / 4) * 4;
}

function alignedGeometryBytes(source: ArrayBufferView): Uint8Array {
    const bytes = new Uint8Array(source.buffer, source.byteOffset, source.byteLength);
    if (source.byteLength % 4 === 0) return bytes;
    const result = new Uint8Array(alignedByteLength(source.byteLength));
    result.set(bytes);
    return result;
}

function validateGeometryData(geometry: Geometry): Readonly<{
    position: GeometryData;
    normal: GeometryData;
    uv0: GeometryData | null;
    uv1: GeometryData | null;
    tangent0: GeometryData | null;
    tangent1: GeometryData | null;
    index: GeometryData;
    indexFormat: 'uint16' | 'uint32';
}> {
    if (geometry.mode !== TRIANGLES) {
        throw new TypeError('GPU Scene geometries must use indexed triangle-list topology');
    }
    const position = geometry.vertices;
    const normal = geometry.normals;
    const uv0 = geometry.uvs;
    const uv1 = geometry.uvs1;
    const tangent0 = uv0 === null ? null : geometry.tangents;
    const tangent1 = uv1 === null ? null : geometry.tangents1;
    const index = geometry.indices;
    if (position === null || normal === null || index === null) {
        throw new TypeError('GPU Scene geometries require position, normal, and index data');
    }
    const validateVector = (value: GeometryData, name: string): void => {
        if (
            !(value.data instanceof Float32Array) ||
            value.size !== 3 ||
            value.stride !== 0 ||
            value.offset !== 0 ||
            value.normalized
        ) {
            throw new TypeError(
                `GPU Scene ${name} data must be contiguous, non-normalized float32x3`
            );
        }
    };
    validateVector(position, 'position');
    validateVector(normal, 'normal');
    if (position.count !== normal.count) {
        throw new RangeError('GPU Scene position and normal vertex counts must match');
    }
    const validateOptionalVector = (
        value: GeometryData | null,
        name: string,
        size: 2 | 4
    ): void => {
        if (value === null) return;
        if (
            !(value.data instanceof Float32Array) ||
            value.size !== size ||
            value.stride !== 0 ||
            value.offset !== 0 ||
            value.normalized
        ) {
            throw new TypeError(
                `GPU Scene ${name} data must be contiguous, non-normalized float32x${String(size)}`
            );
        }
        if (value.count !== position.count) {
            throw new RangeError(`GPU Scene position and ${name} vertex counts must match`);
        }
    };
    validateOptionalVector(uv0, 'UV0', 2);
    validateOptionalVector(uv1, 'UV1', 2);
    validateOptionalVector(tangent0, 'tangent0', 4);
    validateOptionalVector(tangent1, 'tangent1', 4);
    if (index.size !== 1 || index.stride !== 0 || index.offset !== 0 || index.normalized) {
        throw new TypeError('GPU Scene index data must be contiguous and non-normalized');
    }
    const indexFormat =
        index.data instanceof Uint16Array
            ? 'uint16'
            : index.data instanceof Uint32Array
              ? 'uint32'
              : null;
    if (indexFormat === null) {
        throw new TypeError('GPU Scene index data must use Uint16Array or Uint32Array');
    }
    if (index.count < 3 || index.count % 3 !== 0) {
        throw new RangeError('GPU Scene index data must contain complete triangles');
    }
    return Object.freeze({ position, normal, uv0, uv1, tangent0, tangent1, index, indexFormat });
}

function geometryVariantIssue(
    data: ReturnType<typeof validateGeometryData>,
    variant: Readonly<PBRMaterialVariant>
): string | null {
    if (variant.usesUV0 && data.uv0 === null) return 'requires UV0 data for its material maps';
    if (variant.usesUV1 && data.uv1 === null) return 'requires UV1 data for its material maps';
    if (variant.normalUV === 0 && data.tangent0 === null) {
        return 'requires tangent0 data for its normal map';
    }
    if (variant.normalUV === 1 && data.tangent1 === null) {
        return 'requires tangent1 data for its normal map';
    }
    return null;
}

function geometryStreamMatches(
    current: GeometryData | null,
    source: GeometryData | null,
    buffer: StorageBuffer | null
): boolean {
    if (current === null || source === null || buffer === null) {
        return current === null && source === null && buffer === null;
    }
    return current === source && alignedByteLength(current.data.byteLength) === buffer.byteLength;
}

function matrixElements(source: Matrix4, target: Float32Array, offset: number): void {
    const elements = source.elements;
    for (let index = 0; index < 16; index += 1) {
        target[offset + index] = elements[index] ?? 0;
    }
}

function arraysDiffer(first: ArrayLike<number>, second: ArrayLike<number>): boolean {
    for (let index = 0; index < first.length; index += 1) {
        if (first[index] !== second[index]) return true;
    }
    return false;
}

function arrayRangeDiffers(
    committed: Float32Array,
    current: Float32Array,
    currentOffset: number
): boolean {
    for (let index = 0; index < committed.length; index += 1) {
        if (committed[index] !== current[currentOffset + index]) return true;
    }
    return false;
}

/**
 * Renderer-local G0/L0 runtime. It consumes registered opaque PBR bucket identities, keeps their
 * ordinary Mesh transforms in a dirty GPU database, and emits one fixed indirect draw per LOD
 * bucket. No visible count, cluster list, or indirect argument is read during production frames.
 */
class ClusteredForwardPlusPipeline implements RenderPipeline {
    readonly name = 'GPU Scene + Clustered Forward+';
    readonly usesRenderGraphTimeline: boolean;
    readonly #options: Readonly<NormalizedOptions>;
    readonly #frameData: StorageBuffer;
    readonly #shadowFrameData: StorageBuffer;
    readonly #objects: StorageBuffer;
    readonly #bucketData: StorageBuffer;
    readonly #materialDatabase: SharedMaterialRecordDatabase<PBRMaterial>;
    readonly #lights: StorageBuffer;
    readonly #visibleIndices: StorageBuffer;
    readonly #selectedPhysicalBuckets: StorageBuffer;
    readonly #visibilityHistory: readonly [StorageBuffer, StorageBuffer] | null;
    readonly #visibleBucketCursors: StorageBuffer;
    readonly #visibleBucketOffsets: StorageBuffer;
    readonly #indirectArguments: StorageBuffer;
    readonly #cullStats: StorageBuffer;
    readonly #tileDepthBounds: StorageBuffer;
    readonly #clusterCounts: StorageBuffer;
    readonly #clusterGrid: StorageBuffer;
    readonly #clusterBlockSums: StorageBuffer;
    readonly #clusterBlockOffsets: StorageBuffer;
    readonly #clusterLightIndices: StorageBuffer;
    readonly #emptyLightIndices: StorageBuffer;
    readonly #clusterStats: StorageBuffer;
    readonly #visibleBucketCapacity: number;
    readonly #physicalBuckets: readonly PhysicalBucket[];
    readonly #meshlets: MeshletRuntime[] = [];
    readonly #meshletRayGeometry = new Map<number, MeshletRayGeometry>();
    readonly #usedMeshletRayGeometry = new Set<MeshletRayGeometry>();
    readonly #recordAdditionalVirtualCasters = (
        context: RenderPipelineContext,
        resources: Readonly<VirtualShadowCasterPreparation>
    ): void => {
        for (const meshlets of this.#meshlets) meshlets.recordVirtualShadowCull(context, resources);
    };
    readonly #resolveRayGeometry: RayTracingGeometryResolver = (mesh, remainingTriangles) => {
        const record = this.#objectByMesh.get(mesh);
        if (record?.seenFrame !== this.#frameSerial || mesh.geometry === null) return null;
        const geometry = this.#meshletRayGeometry.get(record.logicalBucket);
        if (geometry === undefined) return null;
        this.#usedMeshletRayGeometry.add(geometry);
        return geometry.resolve(mesh.geometry, remainingTriangles);
    };
    #meshletGeometryChanged = false;
    readonly #meshletShadowGeometry = new Map<Mesh, Readonly<ShadowCasterGeometryOverride>>();
    readonly #logicalBounds: readonly LogicalBucketBounds[];
    readonly #vertexStreams = new Map<GeometryData, StorageBuffer>();
    readonly #indexStreams = new Map<GeometryData, StorageBuffer>();
    readonly #streamRevisions = new Map<StorageBuffer, number>();
    readonly #logicalBucketByGeometry = new Map<Geometry, Map<PBRMaterial, number>>();
    readonly #logicalGPUCompatible: Uint8Array;
    readonly #gpuManagedMeshes: Mesh[] = [];
    readonly #gpuShadowMeshes: Mesh[] = [];
    readonly #fallbackOpaqueMeshes: Mesh[] = [];
    readonly #clusteredOpaqueMeshes: Mesh[] = [];
    readonly #fallbackOpaqueExcludedMeshes: Mesh[] = [];
    readonly #clusteredOpaqueExcludedMeshes: Mesh[] = [];
    readonly #clusteredOpaqueShaderByMesh = new Map<Mesh, StorageGraphicsShader>();
    readonly #subsurfaceShaderByMesh = new Map<Mesh, StorageGraphicsShader>();
    readonly #subsurfaceScattering: SubsurfaceScatteringController | null;
    #subsurfaceVariant: MutableClusteredSceneShaderVariant | null = null;
    readonly #fallbackTransparentMeshes: Mesh[] = [];
    readonly #clusteredTransparentMeshes: Mesh[] = [];
    readonly #fallbackTransparentExcludedMeshes: Mesh[] = [];
    readonly #clusteredTransparentExcludedMeshes: Mesh[] = [];
    readonly #clusteredTransparentShaderByMesh = new Map<Mesh, StorageGraphicsShader>();
    readonly #weightedMeshes: Mesh[] = [];
    readonly #weightedPBRMeshes: Mesh[] = [];
    readonly #weightedAccumulationShaders = new Map<Mesh, StorageGraphicsShader>();
    readonly #weightedRevealageShaders = new Map<Mesh, StorageGraphicsShader>();
    readonly #weightedTransparency: WeightedBlendedTransparency | null;
    #weightedAccumulationVariant: MutableClusteredSceneShaderVariant | null = null;
    #weightedRevealageVariant: MutableClusteredSceneShaderVariant | null = null;
    readonly #clusteredSceneStorageBuffers: MutableSceneStorageBufferBinding[] = [
        { buffer: INVALID_BUFFER },
        { buffer: INVALID_BUFFER },
        { buffer: INVALID_BUFFER },
        { buffer: INVALID_BUFFER }
    ];
    readonly #collectedLights: (PointLight | SpotLight | DirectionalLight | AreaLight)[] = [];
    readonly #fallbackWithoutMaterialAttributes: Mesh[] = [];
    readonly #materialAttributeExcludedMeshes: Mesh[] = [];
    readonly #fallbackTemporalParticipation = new WeakMap<Mesh, number>();
    readonly #pendingFallbackTemporalMeshes = new Set<Mesh>();
    readonly #recordedGPUSceneParticipants = new Set<RenderNodeGPUExtension>();
    #retryObjects = false;
    #occludersChanged = false;
    #committedVisibility = 0;
    #pendingVisibility = 0;
    readonly #dirtyObjectSlots: Uint8Array;
    #firstDirtyObject = Infinity;
    #endDirtyObject = 0;
    readonly #fallbackDepthInputs = new Map<
        Mesh,
        {
            seen: number;
            geometry: Geometry;
            material: NonNullable<Mesh['material']>;
            geometryRevision: number;
            materialRevision: number;
            positionRevision: number;
            indexRevision: number;
            matrix: Float32Array;
        }
    >();
    #coverageChanged = false;
    readonly #coverageRevisions = new WeakMap<Texture<unknown>, number>();
    readonly #objectByMesh = new Map<Mesh, GPUSceneObjectRecord>();
    readonly #freeObjectSlots: number[] = [];
    readonly #objectData: ArrayBuffer;
    readonly #objectFloats: Float32Array;
    readonly #objectUInts: Uint32Array;
    readonly #frameBytes = new ArrayBuffer(FRAME_RECORD_BYTES);
    readonly #hiZDamage = new HiZOccluderDamage(
        new Uint32Array(this.#frameBytes, HIZ_DAMAGE_WORD_OFFSET * 4, HIZ_DAMAGE_ROWS)
    );
    readonly #frameFloats = new Float32Array(this.#frameBytes);
    readonly #frameUInts = new Uint32Array(this.#frameBytes);
    readonly #shadowFrameBytes = new ArrayBuffer(
        MAX_SHADOW_ATLAS_SLICES * SHADOW_FRAME_STRIDE_BYTES
    );
    readonly #shadowFrameFloats = new Float32Array(this.#shadowFrameBytes);
    readonly #shadowFrameUInts = new Uint32Array(this.#shadowFrameBytes);
    readonly #lightFloats: Float32Array;
    readonly #lightUInts: Uint32Array;
    readonly #localLightFloats: Float32Array;
    readonly #localLightUInts: Uint32Array;
    readonly #directionalLightFloats: Float32Array;
    readonly #directionalLightUInts: Uint32Array;
    readonly #samplerByTexture = new WeakMap<
        Texture<unknown>,
        Readonly<{ key: string; sampler: ComputeSampler }>
    >();
    readonly #activeMaterialVariants = new Set<StorageGraphicsShader>();
    readonly #rejectedMaterialVariants = new WeakSet<StorageGraphicsShader>();
    readonly #pendingMaterialVariants = new Set<StorageGraphicsShader>();
    readonly #pendingRejectedMaterialVariants = new Set<StorageGraphicsShader>();
    readonly #warmedMaterialVariantCount: number;
    readonly #materialVariantWarmupTimeMs: number;
    readonly #stagedCameraMatrix = new Float32Array(16);
    readonly #committedCameraMatrix = new Float32Array(16);
    readonly #stagedRasterCameraMatrix = new Float32Array(16);
    readonly #committedRasterCameraMatrix = new Float32Array(16);
    readonly #stagedViewMatrix = new Float32Array(16);
    readonly #committedViewMatrix = new Float32Array(16);
    readonly #stagedProjectionMatrix = new Float32Array(16);
    readonly #committedProjectionMatrix = new Float32Array(16);
    readonly #stagedDepth = new Float32Array(4);
    readonly #committedDepth = new Float32Array(4);
    readonly #hizKeys: readonly object[];
    readonly #hizExtents: readonly {
        readonly relativeTo: 'output';
        scale: number;
        readonly minWidth: 1;
        readonly minHeight: 1;
    }[];
    readonly #hizDescriptors: readonly Readonly<RenderPipelineHistoryTextureDescriptor>[];
    readonly #hizCullPass: ComputeRenderPass | null;
    readonly #temporal: TemporalResolveController | null;
    readonly #transparentTemporal: TransparentTemporalController | null;
    readonly #temporalInputExtent = { relativeTo: 'output' as const, scale: 1 };
    readonly #temporalMotionDescriptor: Readonly<RenderPipelineTextureDescriptor> | null;
    readonly #temporalReactiveMaskDescriptor: Readonly<RenderPipelineTextureDescriptor> | null;
    readonly #groundTruthAmbientOcclusion: GroundTruthAmbientOcclusionController | null;
    readonly #screenSpaceGlobalIllumination: ScreenSpaceGlobalIlluminationController | null;
    readonly #dynamicGlobalIllumination: DynamicGlobalIlluminationController | null;
    readonly #rayTracingScene: RayTracingScene | null;
    readonly #giSurfacePasses = new WeakMap<GPUDrivenRenderPass, GPUDrivenRenderPass>();
    readonly #giSurfaceShaderByMesh = new Map<Mesh, StorageGraphicsShader>();
    readonly #giSurfaceBatchPass = new GPUDrivenRenderBatchPass('DDGI hybrid surface data');
    #giSurfaceVariant: MutableClusteredSceneShaderVariant | null = null;
    #ddgiProbeData: RenderGraphBufferHandle | null = null;
    readonly #screenSpaceReflections: ScreenSpaceReflectionsController | null;
    readonly #reflectionDataFormat: RenderPipelineTextureFormat;
    readonly #volumetricLighting: VolumetricLightingController | null;
    readonly #autoExposure: AutoExposureController | null;
    readonly #atmosphere: AtmosphereWeatherController | null;
    readonly #virtualShadows: VirtualShadowMapController | null;
    readonly #virtualShadowClearPass: GPUDrivenRenderPass | null;
    readonly #groundTruthAmbientOcclusionSampler = new ComputeSampler({
        label: 'Clustered GTAO linear clamp sampler',
        magFilter: 'linear',
        minFilter: 'linear',
        mipmapFilter: 'nearest'
    });
    readonly #cloudShadowSampler = new ComputeSampler({
        label: 'Clustered PBR cloud-shadow linear clamp sampler',
        magFilter: 'linear',
        minFilter: 'linear',
        mipmapFilter: 'nearest'
    });
    readonly #standardShadowSampler = new ComputeSampler({
        label: 'Clustered Forward+ standard-depth shadow sampler',
        magFilter: 'linear',
        minFilter: 'linear',
        mipmapFilter: 'nearest',
        lodMaxClamp: 0,
        compare: depthComparison('standard')
    });
    readonly #reversedShadowSampler = new ComputeSampler({
        label: 'Clustered Forward+ reversed-depth shadow sampler',
        magFilter: 'linear',
        minFilter: 'linear',
        mipmapFilter: 'nearest',
        lodMaxClamp: 0,
        compare: depthComparison('reversed')
    });
    readonly #virtualShadowPageTableSampler = new ComputeSampler({
        label: 'Clustered virtual shadow page-table nearest sampler',
        magFilter: 'nearest',
        minFilter: 'nearest',
        mipmapFilter: 'nearest',
        lodMaxClamp: 0
    });
    readonly #clearPass = new ClearBuffersPass();
    readonly #clearPool = new RenderPassParameterPool(
        () => new ClearBuffersParameters(),
        value => {
            value.reset();
        }
    );
    readonly #cullPool = new RenderPassParameterPool(() => new MutableComputeParameters(6, 0));
    readonly #hizCullPool: RenderPassParameterPool<MutableComputeParameters>;
    readonly #bucketPrefixPool = new RenderPassParameterPool(
        () => new MutableComputeParameters(4, 0)
    );
    readonly #visibleCompactPool = new RenderPassParameterPool(
        () => new MutableComputeParameters(5, 0)
    );
    readonly #temporalVisibleCompactPool = new RenderPassParameterPool(
        () => new MutableComputeParameters(6, 0)
    );
    readonly #hizPool = new RenderPassParameterPool(() => new MutableComputeParameters(1, 2));
    readonly #clusterDepthPool = new RenderPassParameterPool(
        () => new MutableComputeParameters(2, 1)
    );
    readonly #clusterCountPool = new RenderPassParameterPool(
        () => new MutableComputeParameters(4, 0)
    );
    readonly #clusterBlockScanPool = new RenderPassParameterPool(
        () => new MutableComputeParameters(4, 0)
    );
    readonly #clusterBlockPrefixPool = new RenderPassParameterPool(
        () => new MutableComputeParameters(4, 0)
    );
    readonly #clusterPrefixFinalizePool = new RenderPassParameterPool(
        () => new MutableComputeParameters(6, 0)
    );
    readonly #emptyClusterPool = new RenderPassParameterPool(
        () => new MutableComputeParameters(3, 0)
    );
    readonly #clusterWritePool = new RenderPassParameterPool(
        () => new MutableComputeParameters(5, 0)
    );
    readonly #depthDrawPool = new RenderPassParameterPool(
        () => new MutableGPUDrivenParameters(4, 1)
    );
    readonly #shadowDrawPool = new RenderPassParameterPool(
        () => new MutableGPUDrivenParameters(5, 1)
    );
    readonly #depthBatchPool = new RenderPassParameterPool(
        () => new MutableGPUDrivenBatchParameters(),
        parameters => {
            parameters.reset();
        }
    );
    readonly #shadowBatchPool = new RenderPassParameterPool(
        () => new MutableGPUDrivenBatchParameters(),
        parameters => {
            parameters.reset();
        }
    );
    readonly #virtualShadowDrawPool = new RenderPassParameterPool(
        () => new MutableGPUDrivenParameters(6, 1)
    );
    readonly #virtualShadowClearPool = new RenderPassParameterPool(
        () => new MutableVirtualShadowClearParameters()
    );
    readonly #virtualShadowBatchPool = new RenderPassParameterPool(
        () => new MutableGPUDrivenBatchParameters(),
        parameters => {
            parameters.reset();
        }
    );
    readonly #shadowPageScissors: [number, number, number, number][] = [];
    readonly #colorDrawPool = new RenderPassParameterPool(
        () => new MutableGPUDrivenParameters(8, 2)
    );
    readonly #colorBatchPool = new RenderPassParameterPool(
        () => new MutableGPUDrivenBatchParameters(),
        parameters => {
            parameters.reset();
        }
    );
    readonly #materialAttributesDrawPool = new RenderPassParameterPool(
        () => new MutableGPUDrivenParameters(5, 2)
    );
    readonly #materialAttributesBatchPool = new RenderPassParameterPool(
        () => new MutableGPUDrivenBatchParameters(),
        parameters => {
            parameters.reset();
        }
    );
    readonly #fullscreenPool = new RenderPassParameterPool(() => new MutableFullscreenParameters());
    readonly #fallbackPool = new RenderPassParameterPool(
        () => new MutableFallbackSceneParameters(),
        parameters => {
            parameters.reset();
        }
    );
    readonly #fallbackDepthPool = new RenderPassParameterPool(
        () => new MutableFallbackDepthParameters(),
        parameters => {
            parameters.reset();
        }
    );
    readonly #fallbackCopyPool = new RenderPassParameterPool(
        () => new MutableFallbackTextureCopyParameters(),
        parameters => {
            parameters.reset();
        }
    );
    readonly #displayPass: FullscreenRenderPass;
    readonly #stableDepthBatchPass = new GPUDrivenRenderBatchPass(
        'Stable transparent GPU Scene depth buckets'
    );
    readonly #stableFramePool = new RenderPassParameterPool(
        () => new MutableComputeParameters(2, 0)
    );
    readonly #depthBatchPass = new GPUDrivenRenderBatchPass('GPU Scene depth buckets');
    readonly #shadowBatchPass = new GPUDrivenRenderBatchPass('GPU Scene shadow caster buckets');
    readonly #virtualShadowBatchPass = new GPUDrivenRenderBatchPass(
        'GPU Scene virtual shadow physical page updates'
    );
    readonly #colorBatchPass = new GPUDrivenRenderBatchPass('Clustered PBR buckets');
    readonly #materialAttributesBatchPass = new GPUDrivenRenderBatchPass(
        'GPU Scene GTAO material attributes'
    );
    readonly #fallbackPass = new SceneRenderPass('Clustered Forward+ compatibility fallback');
    readonly #clusteredOpaquePass = new SceneRenderPass(
        'GPU Scene deformed and layered clustered PBR'
    );
    readonly #clusteredTransparentPass = new SceneRenderPass('Clustered Forward+ transparent PBR');
    readonly #fallbackDepthPass = new SceneRenderPass('Clustered Forward+ fallback depth prepass');
    readonly #fallbackMotionPass = new SceneRenderPass(
        'Clustered Forward+ fallback temporal motion'
    );
    readonly #fallbackMaterialAttributesPass = new SceneRenderPass(
        'Clustered Forward+ fallback material attributes'
    );
    readonly #fallbackCopyPass = new TextureCopyPass(
        'Clustered Forward+ compatibility opaque copy'
    );
    readonly #fallbackOpaqueListDescriptor: MutableFallbackRendererListDescriptor = {
        cullingResults: INVALID_CULLING_RESULTS,
        queue: 'opaque',
        sorting: 'material-front-to-back',
        excludeMeshes: this.#fallbackOpaqueExcludedMeshes
    };
    readonly #clusteredOpaqueListDescriptor: MutableFallbackRendererListDescriptor = {
        cullingResults: INVALID_CULLING_RESULTS,
        queue: 'opaque',
        sorting: 'material-front-to-back',
        excludeMeshes: this.#clusteredOpaqueExcludedMeshes
    };
    readonly #fallbackDepthListDescriptor: MutableFallbackRendererListDescriptor = {
        cullingResults: INVALID_CULLING_RESULTS,
        queue: 'opaque',
        sorting: 'material-front-to-back',
        materialPass: 'depth-only',
        excludeMeshes: this.#gpuManagedMeshes
    };
    readonly #fallbackTransparentListDescriptor: MutableFallbackRendererListDescriptor = {
        cullingResults: INVALID_CULLING_RESULTS,
        queue: 'transparent',
        transparency: 'sorted',
        sorting: 'back-to-front',
        excludeMeshes: this.#fallbackTransparentExcludedMeshes
    };
    readonly #clusteredTransparentListDescriptor: MutableFallbackRendererListDescriptor = {
        cullingResults: INVALID_CULLING_RESULTS,
        queue: 'transparent',
        transparency: 'sorted',
        sorting: 'back-to-front',
        excludeMeshes: this.#clusteredTransparentExcludedMeshes
    };
    readonly #fallbackMotionListDescriptor: MutableFallbackRendererListDescriptor = {
        cullingResults: INVALID_CULLING_RESULTS,
        queue: 'opaque',
        sorting: 'material-front-to-back',
        materialPass: 'motion-vector',
        excludeMeshes: this.#gpuManagedMeshes
    };
    readonly #fallbackMaterialAttributesListDescriptor: MutableFallbackRendererListDescriptor = {
        cullingResults: INVALID_CULLING_RESULTS,
        queue: 'opaque',
        sorting: 'material-front-to-back',
        materialPass: 'material-attributes',
        excludeMeshes: this.#materialAttributeExcludedMeshes
    };
    readonly #normalMatrix = new Matrix3();
    readonly #tempMatrix = new Matrix4();
    readonly #tempQuaternion = new Quaternion();
    readonly #tempVector = new Vector3();
    readonly #onDestroy: (runtime: ClusteredForwardPlusPipeline) => void;
    #frameSerial = 0;
    #activeObjectHighWater = 0;
    #objectCount = 0;
    #fallbackObjectCount = 0;
    #mayHaveAddonNodes = false;
    #fallbackHasOpaque = false;
    #fallbackHasTransparent = false;
    #fallbackHasCompatibilityTransparent = false;
    #clusteredDeformedObjectCount = 0;
    #clusteredTransparentObjectCount = 0;
    #materialVariantBudgetExceededCount = 0;
    #clusteredOpaqueShaderVariant: MutableClusteredSceneShaderVariant | null = null;
    #clusteredTransparentShaderVariant: MutableClusteredSceneShaderVariant | null = null;
    #lightCount = 0;
    #localLightCount = 0;
    #directionalLightCount = 0;
    #droppedLightCount = 0;
    #hasShadowLights = false;
    #hasVirtualIncompatibleShadowCaster = false;
    #lastRecordedFrame = -1;
    #pendingCamera: Camera | null = null;
    #committedCamera: Camera | null = null;
    #pendingCameraRevision = -1;
    #committedCameraRevision = -1;
    #committedCameraSubmission = -1;
    #submissionIndex = 0;
    #visibilityHistoryIndex: 0 | 1 = 0;
    #hiZValid = false;
    #destroyed = false;

    constructor(
        options: Readonly<NormalizedOptions>,
        context: RenderPipelineCreateContext,
        warmup: Readonly<MaterialVariantWarmupDiagnostics>,
        onDestroy: (runtime: ClusteredForwardPlusPipeline) => void
    ) {
        this.#options = options;
        this.#weightedTransparency =
            options.weightedBlendedTransparency === null
                ? null
                : new WeightedBlendedTransparency(options.weightedBlendedTransparency);
        this.#onDestroy = onDestroy;
        for (const shader of warmup.shaders) this.#activeMaterialVariants.add(shader);
        this.#warmedMaterialVariantCount = warmup.shaders.size;
        this.#materialVariantWarmupTimeMs = warmup.durationMs;
        this.usesRenderGraphTimeline =
            options.temporalAA !== null && options.temporalAA.dynamicResolution !== null;
        AreaLight.initializeLtcTexture();
        this.#temporal =
            options.temporalAA === null ? null : new TemporalResolveController(options.temporalAA);
        this.#transparentTemporal =
            options.temporalAA === null ? null : new TransparentTemporalController();
        this.#temporalMotionDescriptor =
            options.temporalAA === null
                ? null
                : { format: 'rgba16float', extent: this.#temporalInputExtent };
        this.#temporalReactiveMaskDescriptor =
            options.temporalAA === null
                ? null
                : { format: 'r8unorm', extent: this.#temporalInputExtent };
        this.#groundTruthAmbientOcclusion =
            options.groundTruthAmbientOcclusion === null
                ? null
                : new GroundTruthAmbientOcclusionController(options.groundTruthAmbientOcclusion);
        this.#subsurfaceScattering =
            options.subsurfaceScattering === null
                ? null
                : new SubsurfaceScatteringController(options.subsurfaceScattering);
        this.#screenSpaceGlobalIllumination =
            options.screenSpaceGlobalIllumination === null
                ? null
                : new ScreenSpaceGlobalIlluminationController(
                      options.screenSpaceGlobalIllumination,
                      options.dynamicGlobalIllumination !== null
                  );
        this.#reflectionDataFormat =
            context.capabilities.supportsTextureFormat('rg11b10ufloat', 'color-attachment') &&
            context.capabilities.supportsTextureFormat('rg11b10ufloat', 'filterable-sampled')
                ? 'rg11b10ufloat'
                : 'rgba16float';
        this.#screenSpaceReflections =
            options.screenSpaceReflections === null
                ? null
                : new ScreenSpaceReflectionsController(
                      options.screenSpaceReflections,
                      context,
                      options.temporalAA?.renderScale ?? 1,
                      options.hiZLevelCount
                  );
        this.#dynamicGlobalIllumination =
            options.dynamicGlobalIllumination === null
                ? null
                : new DynamicGlobalIlluminationController(
                      options.dynamicGlobalIllumination,
                      context
                  );
        this.#rayTracingScene =
            options.dynamicGlobalIllumination === null
                ? null
                : new RayTracingScene({
                      trackProbeRegions: options.dynamicGlobalIllumination.cellUpdates,
                      maxTriangles: options.dynamicGlobalIllumination.maxTriangles,
                      maxMeshes: options.dynamicGlobalIllumination.maxMeshes,
                      maxTextureTexels: options.dynamicGlobalIllumination.maxTextureTexels,
                      unsupported: options.dynamicGlobalIllumination.unsupported,
                      texturePolicy: options.dynamicGlobalIllumination.texturePolicy
                  });
        if (this.#dynamicGlobalIllumination !== null)
            this.#clusteredSceneStorageBuffers.push({ buffer: INVALID_BUFFER });
        this.#volumetricLighting =
            options.volumetricLighting === null
                ? null
                : new VolumetricLightingController(
                      options.volumetricLighting,
                      context,
                      options.temporalAA?.renderScale ?? 1,
                      options.atmosphere !== null && options.atmosphere.clouds !== null
                  );
        this.#autoExposure =
            options.autoExposure === null
                ? null
                : new AutoExposureController(options.autoExposure, context);
        this.#atmosphere =
            options.atmosphere === null
                ? null
                : new AtmosphereWeatherController(
                      options.atmosphere,
                      context,
                      options.temporalAA?.renderScale ?? 1
                  );
        this.#hizKeys = Object.freeze(
            Array.from({ length: options.hiZLevelCount }, () => Object.freeze({}))
        );
        this.#hizCullPass = options.hiZ
            ? computePass(gpuSceneCullShader(options.hiZLevelCount))
            : null;
        this.#hizCullPool = new RenderPassParameterPool(
            () => new MutableComputeParameters(6, options.hiZLevelCount)
        );
        const physicalCount = options.buckets.reduce(
            (count, bucket) => count + 1 + bucket.lods.length + (bucket.meshlets === null ? 0 : 1),
            0
        );
        this.#visibleBucketCapacity = visibleBucketCapacity(options.maxObjects);
        this.#logicalGPUCompatible = new Uint8Array(options.buckets.length);
        this.#logicalBounds = Object.freeze(
            options.buckets.map(() => ({
                center: new Vector3(),
                radius: 0,
                revision: 0,
                positionRevisions: []
            }))
        );
        this.refreshLogicalBounds();
        const capacity = clusterCapacityPlan(options);
        const create = (
            descriptor: Parameters<RenderPipelineCreateContext['createStorageBuffer']>[0]
        ): StorageBuffer => context.createStorageBuffer(descriptor);
        this.#frameData = create({
            label: 'Clustered Forward+ frame database',
            byteLength: FRAME_RECORD_BYTES,
            usage: ['storage', 'copy-destination'],
            recovery: 'cpu-shadow'
        });
        this.#shadowFrameData = create({
            label: 'GPU Scene shadow slice frame database',
            byteLength: this.#shadowFrameBytes.byteLength,
            usage: ['storage', 'copy-destination'],
            recovery: 'cpu-shadow'
        });
        this.#dirtyObjectSlots = new Uint8Array(options.maxObjects);
        this.#objectData = new ArrayBuffer(options.maxObjects * OBJECT_RECORD_BYTES);
        this.#objectFloats = new Float32Array(this.#objectData);
        this.#objectUInts = new Uint32Array(this.#objectData);
        this.#objects = create({
            label: 'GPU Scene object database',
            byteLength: this.#objectData.byteLength,
            usage: ['storage', 'copy-destination'],
            recovery: 'cpu-shadow'
        });
        const bucketBytes = this.createBucketData(physicalCount);
        this.#bucketData = create({
            label: 'GPU Scene LOD bucket database',
            byteLength: bucketBytes.byteLength,
            usage: ['storage'],
            initialData: bucketBytes,
            recovery: 'cpu-shadow'
        });
        this.#materialDatabase = new SharedMaterialRecordDatabase(context, {
            label: 'GPU Scene PBR material database',
            family: 'pbr',
            layout: PBR_GPU_MATERIAL_RECORD_LAYOUT,
            recordByteLength: PBR_GPU_MATERIAL_RECORD_BYTES,
            materials: options.buckets.map(bucket => bucket.material),
            packRecord: packPBRGPUMaterialRecord
        });
        this.#lightFloats = new Float32Array(options.maxLights * LIGHT_RECORD_FLOATS);
        this.#lightUInts = new Uint32Array(this.#lightFloats.buffer);
        this.#localLightFloats = new Float32Array(options.maxLights * LIGHT_RECORD_FLOATS);
        this.#localLightUInts = new Uint32Array(this.#localLightFloats.buffer);
        this.#directionalLightFloats = new Float32Array(options.maxLights * LIGHT_RECORD_FLOATS);
        this.#directionalLightUInts = new Uint32Array(this.#directionalLightFloats.buffer);
        this.#lights = create({
            label: 'Clustered Forward+ light database',
            byteLength: this.#lightFloats.byteLength,
            usage: ['storage', 'copy-destination'],
            recovery: 'cpu-shadow'
        });
        this.#visibleIndices = create({
            label: 'GPU Scene visible compact table',
            byteLength: this.#visibleBucketCapacity * 4,
            usage: ['storage'],
            recovery: 'reinitialize'
        });
        this.#selectedPhysicalBuckets = create({
            label: 'GPU Scene selected physical bucket table',
            byteLength: options.maxObjects * 4,
            usage: ['storage'],
            recovery: 'reinitialize'
        });
        if (this.#temporal === null) {
            this.#visibilityHistory = null;
        } else {
            const visibilityInitialData = new Uint32Array(options.maxObjects);
            this.#visibilityHistory = Object.freeze([
                create({
                    label: 'GPU Scene visibility history A',
                    byteLength: visibilityInitialData.byteLength,
                    usage: ['storage', 'copy-destination'],
                    initialData: visibilityInitialData,
                    recovery: 'cpu-shadow'
                }),
                create({
                    label: 'GPU Scene visibility history B',
                    byteLength: visibilityInitialData.byteLength,
                    usage: ['storage', 'copy-destination'],
                    initialData: visibilityInitialData,
                    recovery: 'cpu-shadow'
                })
            ]);
        }
        this.#visibleBucketCursors = create({
            label: 'GPU Scene visible bucket compact cursors',
            byteLength: physicalCount * 4,
            usage: ['storage'],
            recovery: 'reinitialize'
        });
        this.#visibleBucketOffsets = create({
            label: 'GPU Scene aligned visible bucket offsets',
            byteLength: physicalCount * BUCKET_OFFSET_STRIDE_BYTES,
            usage: ['storage'],
            initialData: new Uint32Array(physicalCount * BUCKET_OFFSET_STRIDE_WORDS),
            recovery: 'cpu-shadow'
        });
        const indirectData = new Uint32Array(physicalCount * 5);
        this.#physicalBuckets = Object.freeze(this.createPhysicalBuckets(context, indirectData));
        this.#virtualShadows =
            options.virtualShadows === null
                ? null
                : new VirtualShadowMapController(
                      options.virtualShadows,
                      context,
                      this.#physicalBuckets.map(bucket =>
                          Object.freeze({ indexCount: bucket.indexCount })
                      ),
                      options.maxObjects,
                      this.#visibleBucketCapacity
                  );
        this.#virtualShadowClearPass =
            options.virtualShadows === null
                ? null
                : new GPUDrivenRenderPass({
                      name: 'Virtual shadow physical page clear',
                      shader: virtualShadowClearShader(options.virtualShadows),
                      pipelineState: Object.freeze({
                          ...DEFAULT_MATERIAL_PIPELINE_STATE,
                          cullMode: 'none',
                          depthWrite: true,
                          depthCompare: 'always'
                      })
                  });
        this.#logicalGPUCompatible.fill(1);
        this.#coverageChanged = false;
        this.#indirectArguments = create({
            label: 'GPU Scene fixed bucket indirect arguments',
            byteLength: indirectData.byteLength,
            usage: ['storage', 'indirect', 'copy-destination'],
            initialData: indirectData,
            recovery: 'cpu-shadow'
        });
        this.#cullStats = create({
            label: 'GPU Scene culling counters',
            byteLength: STATS_BYTES,
            usage: ['storage', 'copy-source', 'copy-destination'],
            recovery: 'reinitialize'
        });
        this.#tileDepthBounds = create({
            label: 'Clustered Forward+ tile depth bounds',
            byteLength: capacity.maxTiles * 8,
            usage: ['storage'],
            recovery: 'reinitialize'
        });
        this.#clusterCounts = create({
            label: 'Clustered Forward+ cluster counts',
            byteLength: capacity.maxClusters * 4,
            usage: ['storage', 'copy-destination'],
            recovery: 'reinitialize'
        });
        this.#clusterGrid = create({
            label: 'Clustered Forward+ cluster offset/count grid',
            byteLength: capacity.maxClusters * 8,
            usage: ['storage'],
            recovery: 'reinitialize'
        });
        this.#clusterBlockSums = create({
            label: 'Clustered Forward+ cluster block sums',
            byteLength: capacity.maxClusterBlocks * 4,
            usage: ['storage'],
            recovery: 'reinitialize'
        });
        this.#clusterBlockOffsets = create({
            label: 'Clustered Forward+ cluster block offsets',
            byteLength: capacity.maxClusterBlocks * 4,
            usage: ['storage'],
            recovery: 'reinitialize'
        });
        this.#emptyLightIndices = create({
            label: 'Clustered empty light indices',
            byteLength: 4,
            usage: ['storage']
        });
        this.#clusterLightIndices = create({
            label: 'Clustered Forward+ light index list',
            byteLength: options.maxLightIndices * 4,
            usage: ['storage'],
            recovery: 'reinitialize'
        });
        this.#clusterStats = create({
            label: 'Clustered Forward+ allocation counters',
            byteLength: STATS_BYTES,
            usage: ['storage', 'copy-source'],
            recovery: 'reinitialize'
        });
        this.#hizExtents = Object.freeze(
            Array.from({ length: options.hiZLevelCount }, (_unused, index) => ({
                relativeTo: 'output' as const,
                scale: (options.temporalAA?.renderScale ?? 1) / 2 ** (index + 1),
                minWidth: 1 as const,
                minHeight: 1 as const
            }))
        );
        this.#hizDescriptors = Object.freeze(
            Array.from({ length: options.hiZLevelCount }, (_unused, index) => {
                const extent = this.#hizExtents[index];
                if (extent === undefined) {
                    throw new Error('GPU Scene Hi-Z extent configuration is incomplete');
                }
                return Object.freeze({
                    label: `GPU Scene Hi-Z level ${String(index)}`,
                    format: 'rg32float' as const,
                    extent,
                    usage: Object.freeze(['sampled' as const, 'storage' as const]),
                    bufferCount: 2 as const
                });
            })
        );
        this.#displayPass = displayPass(
            options.exposure,
            options.bloomStrength,
            options.autoExposure !== null,
            options.toneMapping
        );
        for (let slot = options.maxObjects - 1; slot >= 0; slot -= 1) {
            this.#freeObjectSlots.push(slot);
        }
        for (let index = 0; index < options.buckets.length; index += 1) {
            const bucket = options.buckets[index];
            if (bucket === undefined) continue;
            let materials = this.#logicalBucketByGeometry.get(bucket.geometry);
            if (materials === undefined) {
                materials = new Map();
                this.#logicalBucketByGeometry.set(bucket.geometry, materials);
            }
            if (materials.has(bucket.material)) {
                throw new TypeError('GPU Scene bucket geometry/material identities must be unique');
            }
            materials.set(bucket.material, index);
        }
    }

    record(context: RenderPipelineContext): void {
        if (this.#destroyed) throw new Error('Clustered Forward+ pipeline is destroyed');
        // A composed runtime can delegate here without forwarding the factory's host policy.
        if (!(context.camera instanceof PerspectiveCamera)) {
            throw new TypeError('Clustered Forward+ requires a PerspectiveCamera');
        }
        if (context.frameIndex === this.#lastRecordedFrame) {
            throw new Error(
                'Clustered Forward+ supports one perspective-camera invocation per frame'
            );
        }
        this.#lastRecordedFrame = context.frameIndex;
        if (
            context.output.width > this.#options.maxViewportWidth ||
            context.output.height > this.#options.maxViewportHeight
        ) {
            throw new RangeError(
                `Clustered Forward+ output ${String(context.output.width)}x${String(context.output.height)} exceeds configured maximum`
            );
        }
        if (context.output.colorAttachmentCount !== 1) {
            throw new RangeError('Clustered Forward+ requires exactly one output color attachment');
        }
        if (context.output.sampleCount !== 1) {
            throw new RangeError('Clustered Forward+ currently requires a single-sample output');
        }

        // Update canonical transforms without constructing a CPU render list. GPU Scene retains
        // visibility ownership; a CPU cull is built only when fallback meshes actually exist.
        context.prepareScene();
        const sceneScale = this.#temporal?.renderScale ?? 1;
        this.#temporalInputExtent.scale = sceneScale;
        for (let index = 0; index < this.#hizExtents.length; index += 1) {
            const extent = this.#hizExtents[index];
            if (extent !== undefined) extent.scale = sceneScale / 2 ** (index + 1);
        }
        const temporalFrame = this.#temporal?.begin(context) ?? null;
        const renderWidth = Math.max(1, Math.floor(context.output.width * sceneScale));
        const renderHeight = Math.max(1, Math.floor(context.output.height * sceneScale));
        this.#meshletGeometryChanged = false;
        for (const meshlets of this.#meshlets)
            this.#meshletGeometryChanged = meshlets.stage(context) || this.#meshletGeometryChanged;
        this.refreshGPUCompatibility();
        this.collectScene(context);
        this.#materialDatabase.stage(context);
        this.syncGeometryDatabases(context);
        let fallbackCulling: CullingResultsHandle | null = null;
        let shadowResources: Readonly<RenderPipelineShadowResources> | null = null;
        if (this.#fallbackObjectCount !== 0 || this.#hasShadowLights) {
            fallbackCulling = context.cull();
            const shadowCulling = fallbackCulling;
            shadowResources = withShadowCasterGeometry(this.#meshletShadowGeometry, () =>
                context.recordShadows(shadowCulling, {
                    excludeMeshes: this.#gpuShadowMeshes
                })
            );
            if (shadowResources !== null && this.#gpuShadowMeshes.length !== 0) {
                this.recordGPUShadows(context, shadowResources);
            }
        }
        // Renderer-list callbacks can install new addons after collection, even on ordinary nodes.
        const needsAddonTraversal = this.#mayHaveAddonNodes || fallbackCulling !== null;
        this.#ddgiProbeData = null;
        if (this.#dynamicGlobalIllumination !== null && this.#rayTracingScene !== null) {
            this.#usedMeshletRayGeometry.clear();
            const scene = this.#rayTracingScene.update(
                context.scene,
                context.camera.visibility,
                this.#resolveRayGeometry
            );
            // CPU extraction caches belong only to current GI participants. A successful scene
            // update releases retired/filtered buckets while retaining shared-instance snapshots.
            // Failed extraction keeps the previous cache set available for the existing retry path.
            for (const geometry of this.#meshletRayGeometry.values())
                if (!this.#usedMeshletRayGeometry.has(geometry)) geometry.clear();
            this.#ddgiProbeData = this.#dynamicGlobalIllumination.record(context, {
                camera: context.camera,
                scene,
                lights: this.#collectedLights
            }).probeData;
        }
        this.packLights(context, shadowResources);
        this.packShadowFrame(shadowResources);
        this.prepareClusteredOpaqueMeshes(context, shadowResources !== null);
        this.prepareClusteredTransparentMeshes(context, shadowResources !== null);
        this.prepareWeightedMeshes(context, shadowResources !== null);
        this.#fallbackObjectCount = Math.max(
            0,
            this.#fallbackObjectCount -
                this.#clusteredDeformedObjectCount -
                this.#clusteredTransparentObjectCount
        );
        const virtualShadowsActive =
            this.#virtualShadows !== null &&
            shadowResources !== null &&
            shadowResources.directionalShadowCount > 0 &&
            !this.#hasVirtualIncompatibleShadowCaster;
        this.refreshShadowCompatibility(shadowResources !== null, virtualShadowsActive);
        const frame = this.packFrame(context, renderWidth, renderHeight);
        context.writeStorageBuffer(
            this.#frameData,
            0,
            new Uint8Array(this.#frameBytes, 0, HIZ_DAMAGE_WORD_OFFSET * 4)
        );
        if (this.#hiZDamage.active)
            context.writeStorageBuffer(
                this.#frameData,
                HIZ_DAMAGE_WORD_OFFSET * 4,
                this.#hiZDamage.rows
            );

        const output = context.graph.importOutput();
        const outputColor = output.color(0);
        const sceneColor = context.graph.createTexture('Clustered Forward+ HDR scene', {
            format: 'rgba16float',
            extent: { relativeTo: 'output', scale: sceneScale },
            sampleCount: 1
        });
        const sceneDepth = context.graph.createTexture('GPU Scene depth', {
            format: 'depth32float',
            extent: { relativeTo: 'output', scale: sceneScale },
            sampleCount: 1
        });
        const motionDescriptor = this.#temporalMotionDescriptor;
        const reactiveMaskDescriptor = this.#temporalReactiveMaskDescriptor;
        if (
            temporalFrame !== null &&
            (motionDescriptor === null || reactiveMaskDescriptor === null)
        ) {
            throw new Error('Clustered Forward+ temporal descriptors are missing');
        }
        const temporalMotion =
            temporalFrame === null || motionDescriptor === null
                ? null
                : context.graph.createTexture(
                      'Clustered Forward+ temporal motion and view depth',
                      motionDescriptor
                  );
        const temporalReactiveMask =
            temporalFrame === null || reactiveMaskDescriptor === null
                ? null
                : context.graph.createTexture(
                      'Clustered Forward+ authored reactive mask',
                      reactiveMaskDescriptor
                  );
        const materialAttributes =
            this.#screenSpaceReflections === null &&
            this.#screenSpaceGlobalIllumination === null &&
            this.#groundTruthAmbientOcclusion === null
                ? null
                : context.graph.createTexture('Clustered Forward+ material attributes', {
                      format: 'rgba8unorm',
                      extent: { relativeTo: 'output', scale: sceneScale },
                      sampleCount: 1
                  });
        const reflectionResponse =
            this.#screenSpaceReflections === null
                ? null
                : context.graph.createTexture('Clustered Forward+ reflection response', {
                      format: this.#reflectionDataFormat,
                      extent: { relativeTo: 'output', scale: sceneScale },
                      sampleCount: 1
                  });
        const fallbackSpecular =
            this.#screenSpaceReflections === null
                ? null
                : context.graph.createTexture('Clustered Forward+ fallback environment specular', {
                      format: this.#reflectionDataFormat,
                      extent: { relativeTo: 'output', scale: sceneScale },
                      sampleCount: 1
                  });
        const bloomEnabled = this.#options.bloomStrength > 0;
        const createBloomTexture = (label: string): RenderGraphTextureHandle | null =>
            bloomEnabled
                ? context.graph.createTexture(label, {
                      format: 'rgba16float',
                      extent: {
                          relativeTo: 'output',
                          scale: 0.5,
                          minWidth: 1,
                          minHeight: 1
                      },
                      sampleCount: 1
                  })
                : null;
        const bloomA = createBloomTexture('Clustered Forward+ bloom half A');
        const bloomB = createBloomTexture('Clustered Forward+ bloom half B');
        const bloomC = createBloomTexture('Clustered Forward+ bloom half C');

        const frameBuffer = context.graph.importStorageBuffer(this.#frameData);
        const objects = context.graph.importStorageBuffer(this.#objects);
        const bucketData = context.graph.importStorageBuffer(this.#bucketData);
        const materials = context.graph.importStorageBuffer(this.#materialDatabase.buffer);
        const lights = context.graph.importStorageBuffer(this.#lights);
        const visible = context.graph.importStorageBuffer(this.#visibleIndices);
        const selectedPhysicalBuckets = context.graph.importStorageBuffer(
            this.#selectedPhysicalBuckets
        );
        const visibilityHistory = this.#visibilityHistory;
        const currentVisibilityBuffer = visibilityHistory?.[this.#visibilityHistoryIndex] ?? null;
        const previousVisibilityBuffer =
            visibilityHistory?.[this.#visibilityHistoryIndex === 0 ? 1 : 0] ?? null;
        const currentVisibility =
            currentVisibilityBuffer === null
                ? null
                : context.graph.importStorageBuffer(currentVisibilityBuffer);
        const previousVisibility =
            previousVisibilityBuffer === null
                ? null
                : context.graph.importStorageBuffer(previousVisibilityBuffer);
        const visibleBucketCursors = context.graph.importStorageBuffer(this.#visibleBucketCursors);
        const visibleBucketOffsets = context.graph.importStorageBuffer(this.#visibleBucketOffsets);
        const indirect = context.graph.importStorageBuffer(this.#indirectArguments);
        const cullStats = context.graph.importStorageBuffer(this.#cullStats);
        const clusterGrid = context.graph.importStorageBuffer(this.#clusterGrid);
        const clusterIndices = context.graph.importStorageBuffer(
            this.#localLightCount === 0 ? this.#emptyLightIndices : this.#clusterLightIndices
        );
        const clusterStats = context.graph.importStorageBuffer(this.#clusterStats);

        const histories = this.acquireHiZ(context);
        let virtualShadowResources: Readonly<VirtualShadowFrameResources> | null = null;
        if (virtualShadowsActive && shadowResources !== null) {
            virtualShadowResources = this.#virtualShadows.record(context, {
                frameBuffer,
                objects,
                bucketData,
                previousHiZ: histories.previous[0] ?? null,
                hiZHistoryValid: histories.valid,
                shadows: shadowResources,
                activeObjectHighWater: this.#activeObjectHighWater,
                previousViewMatrix: this.#committedViewMatrix,
                cameraHistoryValid: frame.historyValid,
                recordAdditionalCasters: this.#recordAdditionalVirtualCasters
            });
            this.recordVirtualShadowPages(context, virtualShadowResources, objects, materials);
        }
        const clear = context.acquirePassParameters(this.#clearPool);
        // Reinitialize-policy buffers have undefined contents after device recovery. Clear the
        // complete allocation so the first recovered frame is valid even when the active viewport
        // uses only a prefix of the configured maximum cluster capacity.
        if (this.#localLightCount > 0)
            clear.add(
                context.graph.importStorageBuffer(this.#clusterCounts),
                0,
                this.#clusterCounts.byteLength
            );
        clear.add(cullStats, 0, STATS_BYTES);
        if (currentVisibility !== null && currentVisibilityBuffer !== null) {
            clear.add(currentVisibility, 0, currentVisibilityBuffer.byteLength);
        }
        for (let index = 0; index < this.#physicalBuckets.length; index += 1) {
            clear.add(indirect, index * INDIRECT_ARGUMENT_BYTES + 4, 4);
        }
        context.graph.addPass(this.#clearPass, clear);

        const cull = context.acquirePassParameters(
            histories.valid ? this.#hizCullPool : this.#cullPool
        );
        cull.setBuffer(0, frameBuffer);
        cull.setBuffer(1, objects);
        cull.setBuffer(2, bucketData);
        cull.setBuffer(3, selectedPhysicalBuckets);
        cull.setBuffer(4, indirect);
        cull.setBuffer(5, cullStats);
        if (histories.valid) {
            for (let index = 0; index < this.#options.hiZLevelCount; index += 1) {
                const texture = histories.previous[index];
                if (texture === undefined) throw new Error('GPU Scene Hi-Z history is incomplete');
                cull.setTexture(index, texture);
            }
        }
        cull.setDispatch(Math.max(1, Math.ceil(this.#activeObjectHighWater / CULL_WORKGROUP_SIZE)));
        const cullPass = histories.valid ? this.#hizCullPass : GPU_SCENE_CULL_PASS;
        if (cullPass === null) throw new Error('GPU Scene Hi-Z cull pass is unavailable');
        context.graph.addPass(cullPass, cull);
        for (const meshlets of this.#meshlets)
            meshlets.recordCull(context, {
                frame: frameBuffer,
                objects,
                selected: selectedPhysicalBuckets,
                indirect,
                visibility: currentVisibility,
                previousHiZ: histories.valid ? histories.previous : [],
                objectCount: this.#activeObjectHighWater
            });

        const bucketPrefix = context.acquirePassParameters(this.#bucketPrefixPool);
        bucketPrefix.setBuffer(0, frameBuffer);
        bucketPrefix.setBuffer(1, indirect);
        bucketPrefix.setBuffer(2, visibleBucketCursors);
        bucketPrefix.setBuffer(3, visibleBucketOffsets);
        bucketPrefix.setDispatch(1);
        context.graph.addPass(GPU_SCENE_BUCKET_PREFIX_PASS, bucketPrefix);

        const compact = context.acquirePassParameters(
            currentVisibility === null ? this.#visibleCompactPool : this.#temporalVisibleCompactPool
        );
        compact.setBuffer(0, frameBuffer);
        compact.setBuffer(1, selectedPhysicalBuckets);
        compact.setBuffer(2, visibleBucketCursors);
        compact.setBuffer(3, visibleBucketOffsets);
        compact.setBuffer(4, visible);
        if (currentVisibility !== null) compact.setBuffer(5, currentVisibility);
        compact.setDispatch(
            Math.max(1, Math.ceil(this.#activeObjectHighWater / CULL_WORKGROUP_SIZE))
        );
        context.graph.addPass(
            currentVisibility === null
                ? GPU_SCENE_VISIBLE_COMPACT_PASS
                : GPU_SCENE_TEMPORAL_VISIBLE_COMPACT_PASS,
            compact
        );

        this.recordDepthPrepass(context, {
            frameBuffer,
            objects,
            visible,
            visibleBucketOffsets,
            materials,
            indirect,
            sceneDepth,
            previousVisibility,
            temporalMotion,
            temporalReactiveMask
        });
        if (fallbackCulling !== null && this.#fallbackHasOpaque) {
            this.recordFallbackDepthPrepass(context, fallbackCulling, sceneDepth);
        }
        this.recordCurrentHiZ(
            context,
            frameBuffer,
            sceneDepth,
            histories.current,
            renderWidth,
            renderHeight
        );
        this.recordClusterAllocation(context, {
            frame,
            frameBuffer,
            lights,
            sceneDepth,
            clusterGrid,
            clusterIndices,
            clusterStats
        });
        const groundTruthAmbientOcclusion = this.#groundTruthAmbientOcclusion;
        if (groundTruthAmbientOcclusion !== null) {
            if (materialAttributes === null || temporalMotion === null || temporalFrame === null) {
                throw new Error('Clustered Forward+ GTAO inputs are missing');
            }
            this.recordGPUMaterialAttributes(context, {
                frameBuffer,
                objects,
                visible,
                visibleBucketOffsets,
                materials,
                indirect,
                sceneDepth,
                materialAttributes,
                reflectionResponse: null,
                fallbackSpecular: null
            });
            if (fallbackCulling !== null && this.#fallbackHasOpaque) {
                this.recordFallbackMaterialAttributes(
                    context,
                    fallbackCulling,
                    materialAttributes,
                    null,
                    null,
                    sceneDepth,
                    null
                );
            }
        }
        if (
            temporalFrame !== null &&
            temporalMotion !== null &&
            temporalReactiveMask !== null &&
            fallbackCulling !== null
        ) {
            if (this.#fallbackHasOpaque) {
                this.recordFallbackMotion(
                    context,
                    fallbackCulling,
                    temporalMotion,
                    temporalReactiveMask,
                    sceneDepth
                );
            }
        }
        // Post-resolve transparent color must not replace opaque motion or invalidate opaque TAA.
        if (
            needsAddonTraversal &&
            temporalReactiveMask !== null &&
            this.hasVisibleGPUOpaqueParticles(context)
        ) {
            this.#transparentTemporal?.forceReactive(context, temporalReactiveMask);
        }
        const combinedTemporalReactiveMask = temporalReactiveMask;
        const ambientOcclusion =
            groundTruthAmbientOcclusion === null ||
            materialAttributes === null ||
            temporalMotion === null ||
            temporalFrame === null
                ? null
                : groundTruthAmbientOcclusion.record(context, {
                      sceneDepth,
                      materialAttributes,
                      motionDepth: temporalMotion,
                      sceneScale,
                      historyValid:
                          temporalFrame.historyValid && this.#committedCamera === context.camera
                  });
        const atmospherePrerequisites: Readonly<AtmosphereWeatherPrerequisites> | null =
            this.#atmosphere?.recordPrerequisites(
                context,
                sceneDepth,
                sceneScale,
                frame.historyValid
            ) ?? null;
        const colorResources = {
            frameBuffer,
            objects,
            visible,
            visibleBucketOffsets,
            materials,
            lights,
            clusterGrid,
            clusterIndices,
            indirect,
            sceneColor,
            sceneDepth,
            materialAttributes: groundTruthAmbientOcclusion === null ? materialAttributes : null,
            reflectionResponse,
            fallbackSpecular,
            ambientOcclusion,
            cloudShadow: atmospherePrerequisites?.cloudShadow ?? null,
            shadowResources,
            virtualShadowResources
        };
        this.recordColorPasses(context, colorResources);
        if (fallbackCulling !== null && this.#clusteredDeformedObjectCount !== 0) {
            this.recordClusteredOpaque(
                context,
                fallbackCulling,
                sceneColor,
                sceneDepth,
                frameBuffer,
                lights,
                clusterGrid,
                clusterIndices,
                null,
                ambientOcclusion,
                atmospherePrerequisites?.cloudShadow ?? null
            );
        }
        if (fallbackCulling !== null && this.#fallbackHasOpaque) {
            this.recordFallbackOpaque(
                context,
                fallbackCulling,
                sceneColor,
                sceneDepth,
                ambientOcclusion
            );
        }
        if (needsAddonTraversal)
            this.recordGPUSceneParticipants(context, sceneColor, sceneDepth, 'opaque', sceneScale);
        if (
            materialAttributes !== null &&
            fallbackCulling !== null &&
            this.#fallbackHasOpaque &&
            (groundTruthAmbientOcclusion === null || this.#screenSpaceReflections !== null)
        ) {
            this.recordFallbackMaterialAttributes(
                context,
                fallbackCulling,
                materialAttributes,
                reflectionResponse,
                fallbackSpecular,
                sceneDepth,
                ambientOcclusion
            );
        }
        let hybridBaseline: RenderGraphTextureHandle | undefined;
        let hybridAlbedo: RenderGraphTextureHandle | undefined;
        if (
            this.#dynamicGlobalIllumination !== null &&
            this.#screenSpaceGlobalIllumination !== null
        ) {
            hybridBaseline = context.graph.createTexture('DDGI outgoing diffuse baseline', {
                format: 'rgba16float',
                extent: { relativeTo: 'output', scale: sceneScale }
            });
            hybridAlbedo = context.graph.createTexture('DDGI diffuse receiver reflectance', {
                format: 'rgba8unorm',
                extent: { relativeTo: 'output', scale: sceneScale }
            });
            this.recordColorPasses(
                context,
                {
                    ...colorResources,
                    sceneColor: hybridBaseline,
                    materialAttributes: null,
                    reflectionResponse: null,
                    fallbackSpecular: null
                },
                hybridAlbedo
            );
            if (fallbackCulling !== null && this.#clusteredDeformedObjectCount !== 0) {
                this.recordClusteredOpaque(
                    context,
                    fallbackCulling,
                    hybridBaseline,
                    sceneDepth,
                    frameBuffer,
                    lights,
                    clusterGrid,
                    clusterIndices,
                    hybridAlbedo,
                    ambientOcclusion,
                    atmospherePrerequisites?.cloudShadow ?? null
                );
            }
        }
        let subsurfaceSceneColor = sceneColor;
        if (
            this.#subsurfaceScattering !== null &&
            this.#subsurfaceScattering.hasVisibleSurfaces(context)
        ) {
            if (fallbackCulling === null || this.#subsurfaceVariant === null)
                throw new Error(
                    'SubsurfaceScattering requires native clustered direct material variants'
                );
            this.bindClusteredSceneStorage(
                this.#subsurfaceVariant,
                frameBuffer,
                lights,
                clusterGrid,
                clusterIndices
            );
            this.#subsurfaceVariant.textures = this.#clusteredOpaqueShaderVariant?.textures ?? [];
            const scattered = this.#subsurfaceScattering.record(context, {
                cullingResults: fallbackCulling,
                sceneColor,
                sceneDepth,
                sceneScale,
                storageShaderVariant: this.#subsurfaceVariant,
                ...(hybridBaseline === undefined ? {} : { hybridBaseline })
            });
            subsurfaceSceneColor = scattered.sceneColor;
            hybridBaseline = scattered.hybridBaseline;
        }
        let globallyIlluminatedSceneColor = subsurfaceSceneColor;
        if (this.#screenSpaceGlobalIllumination !== null) {
            if (temporalFrame === null || temporalMotion === null || materialAttributes === null) {
                throw new Error(
                    'Clustered Forward+ screen-space global illumination inputs are missing'
                );
            }
            globallyIlluminatedSceneColor = this.#screenSpaceGlobalIllumination.record(context, {
                ...(hybridBaseline === undefined || hybridAlbedo === undefined
                    ? {}
                    : { hybridBaseline, hybridAlbedo }),
                sceneColor: subsurfaceSceneColor,
                sceneDepth,
                materialAttributes,
                motionDepth: temporalMotion,
                sceneScale,
                historyValid: temporalFrame.historyValid && this.#committedCamera === context.camera
            });
        }
        let reflectedSceneColor = globallyIlluminatedSceneColor;
        if (this.#screenSpaceReflections !== null) {
            if (
                temporalFrame === null ||
                temporalMotion === null ||
                materialAttributes === null ||
                reflectionResponse === null ||
                fallbackSpecular === null ||
                combinedTemporalReactiveMask === null
            ) {
                throw new Error('Clustered Forward+ screen-space reflection inputs are missing');
            }
            reflectedSceneColor = this.#screenSpaceReflections.record(context, {
                frameBuffer,
                sceneColor: globallyIlluminatedSceneColor,
                sceneDepth,
                materialAttributes,
                reflectionResponse,
                fallbackSpecular,
                motionDepth: temporalMotion,
                reactiveMask: combinedTemporalReactiveMask,
                sceneScale,
                hiZ: histories.current,
                historyValid: temporalFrame.historyValid && this.#committedCamera === context.camera
            });
        }
        const atmosphereSceneColor =
            this.#atmosphere === null || atmospherePrerequisites === null
                ? reflectedSceneColor
                : this.#atmosphere.recordComposite(context, {
                      sceneColor: reflectedSceneColor,
                      sceneDepth,
                      sceneScale,
                      prerequisites: atmospherePrerequisites
                  });
        let volumetricSceneColor = atmosphereSceneColor;
        if (this.#volumetricLighting !== null) {
            volumetricSceneColor = this.#volumetricLighting.record(context, {
                frameBuffer,
                lights,
                clusterGrid,
                clusterIndices,
                sceneColor: atmosphereSceneColor,
                sceneDepth,
                cloudShadow: atmospherePrerequisites?.cloudShadow ?? null,
                shadows: shadowResources,
                lightSources: this.#collectedLights,
                frameValues: this.#frameFloats,
                tilesX: frame.tilesX,
                tilesY: frame.tilesY,
                zSlices: this.#options.zSlices,
                sceneScale,
                historyValid: frame.historyValid && (temporalFrame?.historyValid ?? true)
            });
        }
        let resolvedSceneColor = volumetricSceneColor;
        let resolvedSceneDepth = sceneDepth;
        if (
            temporalFrame !== null &&
            temporalMotion !== null &&
            combinedTemporalReactiveMask !== null
        ) {
            const resolved = this.#temporal?.resolve(
                context,
                temporalFrame,
                volumetricSceneColor,
                temporalMotion,
                combinedTemporalReactiveMask,
                sceneDepth,
                'depth32float'
            );
            resolvedSceneColor = resolved?.color ?? volumetricSceneColor;
            resolvedSceneDepth = resolved?.depth ?? sceneDepth;
        }
        const hasParticipants = needsAddonTraversal && this.hasGPUSceneParticipants(context);
        const hasPostResolveDraws = this.#fallbackHasTransparent || hasParticipants;
        if (hasPostResolveDraws) {
            // Keep the existing culling/shadow identity. GPU-managed objects replay their compact
            // indirect depth list; only shared Forward objects use the CPU depth list.
            const transparentCulling = fallbackCulling;
            const stableRaster =
                temporalFrame !== null &&
                (this.#weightedMeshes.length !== 0 ||
                    this.#fallbackTransparentMeshes.some(
                        mesh => !mesh.frustumTest || context.camera.isMeshVisible(mesh)
                    ) ||
                    this.hasVisibleGPUSceneParticipants(context));
            const recordTransparent = (): void => {
                if (stableRaster) {
                    const stableFrame = context.graph.createBuffer(
                        'Stable transparent clustered frame',
                        { byteLength: FRAME_RECORD_BYTES }
                    );
                    const stable = context.acquirePassParameters(this.#stableFramePool);
                    stable.setBuffer(0, frameBuffer);
                    stable.setBuffer(1, stableFrame);
                    stable.setDispatch(Math.ceil(FRAME_RECORD_BYTES / 16 / 64));
                    context.graph.addPass(STABLE_CLUSTERED_FRAME_PASS, stable);
                    resolvedSceneDepth = context.graph.createTexture(
                        'Stable transparent opaque depth',
                        {
                            format: 'depth32float',
                            extent: { relativeTo: 'output', scale: 1 },
                            sampleCount: 1
                        }
                    );
                    this.recordDepthPrepass(context, {
                        frameBuffer: stableFrame,
                        objects,
                        visible,
                        visibleBucketOffsets,
                        materials,
                        indirect,
                        sceneDepth: resolvedSceneDepth,
                        previousVisibility: null,
                        temporalMotion: null,
                        temporalReactiveMask: null,
                        stableRaster: true
                    });
                    if (this.#fallbackHasOpaque && transparentCulling !== null)
                        this.recordFallbackDepthPrepass(
                            context,
                            transparentCulling,
                            resolvedSceneDepth
                        );
                    if (this.hasVisibleGPUOpaqueParticles(context)) {
                        const scratch = this.#transparentTemporal?.createParticleOverlay(context);
                        if (scratch === undefined)
                            throw new Error('Stable particle depth requires temporal resources');
                        this.recordGPUSceneParticipants(
                            context,
                            scratch,
                            resolvedSceneDepth,
                            'opaque'
                        );
                    }
                }
                if (this.#fallbackHasTransparent) {
                    if (transparentCulling === null)
                        throw new Error('Transparent fallback culling is unavailable');
                    this.recordFallbackTransparent(
                        context,
                        transparentCulling,
                        resolvedSceneColor,
                        resolvedSceneDepth,
                        frameBuffer,
                        lights,
                        clusterGrid,
                        clusterIndices
                    );
                }
                if (hasParticipants)
                    this.recordGPUSceneParticipants(
                        context,
                        resolvedSceneColor,
                        resolvedSceneDepth,
                        'transparent'
                    );
            };
            if (stableRaster) withStableRasterCamera(context, recordTransparent);
            else recordTransparent();
        }
        const exposureTexture =
            this.#autoExposure?.record(context, resolvedSceneColor, frame.historyValid) ?? null;
        this.recordDisplay(
            context,
            resolvedSceneColor,
            bloomA,
            bloomB,
            bloomC,
            exposureTexture,
            outputColor
        );
    }

    recordRenderGraphTimeline(snapshot: Readonly<RenderGraphTimelineSnapshot>): void {
        this.#temporal?.recordRenderGraphTimeline(snapshot);
    }

    frameSubmitted(frameIndex: number): void {
        if (frameIndex !== this.#lastRecordedFrame) return;
        this.#retryObjects = false;
        this.#committedVisibility = this.#pendingVisibility;
        const committedSubmission = this.#submissionIndex + 1;
        for (const shader of this.#pendingMaterialVariants) {
            this.#activeMaterialVariants.add(shader);
        }
        this.#pendingMaterialVariants.clear();
        for (const shader of this.#pendingRejectedMaterialVariants) {
            this.#rejectedMaterialVariants.add(shader);
            this.#materialVariantBudgetExceededCount++;
        }
        this.#pendingRejectedMaterialVariants.clear();
        this.#materialDatabase.frameSubmitted(frameIndex);
        for (const meshlets of this.#meshlets) meshlets.frameSubmitted();
        for (const participant of this.#recordedGPUSceneParticipants) {
            participant.frameSubmitted(frameIndex);
        }
        this.#recordedGPUSceneParticipants.clear();
        for (const mesh of this.#pendingFallbackTemporalMeshes) {
            this.#fallbackTemporalParticipation.set(mesh, committedSubmission);
        }
        this.#pendingFallbackTemporalMeshes.clear();
        for (const record of this.#objectByMesh.values()) {
            if (record.seenFrame !== this.#frameSerial) continue;
            if (record.pendingObject) {
                record.committedMatrix.set(record.pendingMatrix);
                record.committedBucket = record.logicalBucket;
                record.committedLayer = record.pendingLayer;
                record.committedFrustumTest = record.pendingFrustumTest;
                record.committedReceiveShadows = record.pendingReceiveShadows;
                record.committedCastShadows = record.pendingCastShadows;
                record.committedBoundsRevision = record.pendingBoundsRevision;
                record.committedOcclusionStable = record.pendingOcclusionStable;
                record.committedMotionChanged = record.pendingMotionChanged;
                record.committedMotionHistoryValid = record.pendingMotionHistoryValid;
                record.committedShadowChanged = record.pendingShadowChanged;
                record.committedMaterialRevision = record.pendingMaterialRevision;
                record.pendingObject = false;
            }
            record.committedHistoryRevision = record.pendingHistoryRevision;
            record.committedSubmission = committedSubmission;
        }
        this.#committedCameraMatrix.set(this.#stagedCameraMatrix);
        this.#committedRasterCameraMatrix.set(this.#stagedRasterCameraMatrix);
        this.#committedViewMatrix.set(this.#stagedViewMatrix);
        this.#committedProjectionMatrix.set(this.#stagedProjectionMatrix);
        this.#committedDepth.set(this.#stagedDepth);
        this.#committedCamera = this.#pendingCamera;
        this.#committedCameraRevision = this.#pendingCameraRevision;
        this.#committedCameraSubmission = committedSubmission;
        this.#pendingCamera = null;
        this.#submissionIndex = committedSubmission;
        if (this.#visibilityHistory !== null) {
            this.#visibilityHistoryIndex = this.#visibilityHistoryIndex === 0 ? 1 : 0;
        }
        this.#groundTruthAmbientOcclusion?.frameSubmitted(frameIndex);
        this.#screenSpaceGlobalIllumination?.frameSubmitted(frameIndex);
        this.#dynamicGlobalIllumination?.frameSubmitted(frameIndex);
        this.#atmosphere?.frameSubmitted(frameIndex);
        this.#volumetricLighting?.frameSubmitted(frameIndex);
        this.#autoExposure?.frameSubmitted(frameIndex);
        this.#temporal?.frameSubmitted(frameIndex);
        this.#virtualShadows?.frameSubmitted(frameIndex);
    }

    frameDiscarded(frameIndex: number): void {
        if (frameIndex !== this.#lastRecordedFrame) return;
        this.#retryObjects = true;
        this.#pendingMaterialVariants.clear();
        this.#pendingRejectedMaterialVariants.clear();
        this.#materialDatabase.frameDiscarded(frameIndex);
        for (const meshlets of this.#meshlets) meshlets.frameDiscarded();
        for (const participant of this.#recordedGPUSceneParticipants) {
            participant.frameDiscarded(frameIndex);
        }
        this.#recordedGPUSceneParticipants.clear();
        this.#pendingFallbackTemporalMeshes.clear();
        for (const record of this.#objectByMesh.values()) {
            record.pendingObject = false;
            record.pendingBoundsRevision = -1;
            record.pendingOcclusionStable = false;
            record.pendingMotionChanged = false;
            record.pendingMotionHistoryValid = false;
            record.pendingShadowChanged = false;
            record.pendingMaterialRevision = -1;
        }
        this.#pendingCamera = null;
        this.#groundTruthAmbientOcclusion?.frameDiscarded(frameIndex);
        this.#screenSpaceGlobalIllumination?.frameDiscarded(frameIndex);
        this.#dynamicGlobalIllumination?.frameDiscarded(frameIndex);
        this.#atmosphere?.frameDiscarded(frameIndex);
        this.#volumetricLighting?.frameDiscarded(frameIndex);
        this.#autoExposure?.frameDiscarded(frameIndex);
        this.#temporal?.frameDiscarded(frameIndex);
        this.#virtualShadows?.frameDiscarded(frameIndex);
    }

    resetDynamicGlobalIlluminationHistory(): void {
        if (!this.#dynamicGlobalIllumination)
            throw new Error('Dynamic global illumination is disabled');
        this.#dynamicGlobalIllumination.invalidateAll();
    }

    setDynamicGlobalIlluminationOrigin(origin: Readonly<Vector3>): void {
        if (!this.#dynamicGlobalIllumination)
            throw new Error('Dynamic global illumination is disabled');
        this.#dynamicGlobalIllumination.setOrigin(origin);
    }

    setDynamicGlobalIlluminationIntensity(intensity: number): void {
        if (this.#dynamicGlobalIllumination === null)
            throw new Error('Dynamic global illumination is disabled');
        this.#dynamicGlobalIllumination.setIntensity(intensity);
    }

    setDynamicGlobalIlluminationEnvironment(color: Readonly<Color>): void {
        if (this.#dynamicGlobalIllumination === null)
            throw new Error('Dynamic global illumination is disabled');
        this.#dynamicGlobalIllumination.setEnvironment(color);
    }

    async readDiagnostics(): Promise<Readonly<ClusteredForwardPlusDiagnostics>> {
        if (this.#destroyed) throw new Error('Clustered Forward+ pipeline is destroyed');
        const meshletDiagnostics: Readonly<MeshletGeometryDiagnostics>[] = [];
        for (const meshlets of this.#meshlets)
            meshletDiagnostics.push(await meshlets.readDiagnostics());
        const meshletGeometry =
            meshletDiagnostics.length === 0
                ? null
                : meshletDiagnostics.reduce((sum, value) => ({
                      allocatedBytes: sum.allocatedBytes + value.allocatedBytes,
                      virtualShadowVisibleBytes:
                          sum.virtualShadowVisibleBytes + value.virtualShadowVisibleBytes,
                      maxResidentBytes: sum.maxResidentBytes + value.maxResidentBytes,
                      residentBytes: sum.residentBytes + value.residentBytes,
                      residentPageCount: sum.residentPageCount + value.residentPageCount,
                      uploadedBytes: sum.uploadedBytes + value.uploadedBytes,
                      lastUploadBytes: sum.lastUploadBytes + value.lastUploadBytes,
                      deferredPageCount: sum.deferredPageCount + value.deferredPageCount,
                      visibleMeshletCount: sum.visibleMeshletCount + value.visibleMeshletCount,
                      overflowObjectCount: sum.overflowObjectCount + value.overflowObjectCount
                  }));
        const meshletRayGeometry =
            this.#meshletRayGeometry.size === 0
                ? null
                : [...this.#meshletRayGeometry.values()].reduce(
                      (sum, geometry) => {
                          const value = geometry.readDiagnostics();
                          return {
                              snapshotBytes: sum.snapshotBytes + value.snapshotBytes,
                              copiedBytes: sum.copiedBytes + value.copiedBytes,
                              rebuildCount: sum.rebuildCount + value.rebuildCount,
                              copyTimeMs: sum.copyTimeMs + value.copyTimeMs
                          };
                      },
                      { snapshotBytes: 0, copiedBytes: 0, rebuildCount: 0, copyTimeMs: 0 }
                  );
        const cull = await this.#cullStats.read();
        const cluster = await this.#clusterStats.read();
        const exposure =
            this.#autoExposure === null
                ? Object.freeze({
                      actualEV: 0,
                      targetEV: 0,
                      averageLuminance: 0,
                      sampleCount: 0
                  })
                : await this.#autoExposure.readDiagnostics();
        const reflections =
            this.#screenSpaceReflections === null
                ? Object.freeze({
                      activeTileCount: 0,
                      activePixelCount: 0,
                      hitPixelCount: 0,
                      missPixelCount: 0,
                      uncertainPixelCount: 0,
                      backfaceRejectedPixelCount: 0,
                      historyAcceptedPixelCount: 0,
                      historyRejectedPixelCount: 0
                  })
                : await this.#screenSpaceReflections.readDiagnostics();
        const virtualShadows =
            this.#virtualShadows === null ? null : await this.#virtualShadows.readDiagnostics();
        const cullValues = new Uint32Array(
            cull.data.buffer,
            cull.data.byteOffset,
            cull.data.byteLength / 4
        );
        const clusterValues = new Uint32Array(
            cluster.data.buffer,
            cluster.data.byteOffset,
            cluster.data.byteLength / 4
        );
        return Object.freeze({
            dynamicGlobalIllumination: this.#dynamicGlobalIllumination?.getDiagnostics() ?? null,
            meshletGeometry,
            meshletRayGeometry,
            objectCount: this.#objectCount,
            fallbackObjectCount: this.#fallbackObjectCount,
            clusteredTransparentObjectCount: this.#clusteredTransparentObjectCount,
            clusteredDeformedObjectCount: this.#clusteredDeformedObjectCount,
            lightCount: this.#lightCount,
            droppedLightCount: this.#droppedLightCount,
            visibleObjectCount: cullValues[0] ?? 0,
            occludedObjectCount: cullValues[1] ?? 0,
            lodObjectCount: cullValues[2] ?? 0,
            clusterLightIndexCount: clusterValues[1] ?? 0,
            clusterOverflowCount: clusterValues[2] ?? 0,
            hiZValid: this.#hiZValid,
            renderScale: this.#temporal?.renderScale ?? 1,
            smoothedGPUFrameTimeMs:
                this.#temporal?.dynamicResolutionDiagnostics?.smoothedGPUFrameTimeMs ?? null,
            volumetricFroxelCount: this.#volumetricLighting?.froxelCount ?? 0,
            volumetricHistoryUsed: this.#volumetricLighting?.historyUsed ?? false,
            screenSpaceReflectionActiveTileCount: reflections.activeTileCount,
            screenSpaceReflectionActivePixelCount: reflections.activePixelCount,
            screenSpaceReflectionHitPixelCount: reflections.hitPixelCount,
            screenSpaceReflectionMissPixelCount: reflections.missPixelCount,
            screenSpaceReflectionUncertainPixelCount: reflections.uncertainPixelCount,
            screenSpaceReflectionBackfaceRejectedPixelCount: reflections.backfaceRejectedPixelCount,
            screenSpaceReflectionHistoryAcceptedPixelCount: reflections.historyAcceptedPixelCount,
            screenSpaceReflectionHistoryRejectedPixelCount: reflections.historyRejectedPixelCount,
            autoExposureEV: exposure.actualEV,
            autoExposureTargetEV: exposure.targetEV,
            warmedMaterialVariantCount: this.#warmedMaterialVariantCount,
            activeMaterialVariantCount: this.#activeMaterialVariants.size,
            materialVariantBudgetExceededCount: this.#materialVariantBudgetExceededCount,
            materialVariantBudget: this.#options.variantManifest.maxVariants,
            materialVariantWarmupTimeMs: this.#materialVariantWarmupTimeMs,
            virtualShadows
        });
    }

    destroy(): void {
        if (this.#destroyed) return;
        this.#destroyed = true;
        this.#meshletShadowGeometry.clear();
        for (const geometry of this.#meshletRayGeometry.values()) geometry.clear();
        this.#meshletRayGeometry.clear();
        this.#usedMeshletRayGeometry.clear();
        this.#recordedGPUSceneParticipants.clear();
        this.#pendingMaterialVariants.clear();
        this.#pendingRejectedMaterialVariants.clear();
        const buffers: StorageBuffer[] = [
            this.#frameData,
            this.#shadowFrameData,
            this.#objects,
            this.#bucketData,
            this.#lights,
            this.#visibleIndices,
            this.#selectedPhysicalBuckets,
            ...(this.#visibilityHistory ?? []),
            this.#visibleBucketCursors,
            this.#visibleBucketOffsets,
            this.#indirectArguments,
            this.#cullStats,
            this.#tileDepthBounds,
            this.#clusterCounts,
            this.#clusterGrid,
            this.#clusterBlockSums,
            this.#clusterBlockOffsets,
            this.#emptyLightIndices,
            this.#clusterLightIndices,
            this.#clusterStats
        ];
        for (const buffer of this.#streamRevisions.keys()) buffers.push(buffer);
        this.#streamRevisions.clear();
        this.#vertexStreams.clear();
        this.#indexStreams.clear();
        const failures: unknown[] = [];
        for (const meshlets of this.#meshlets) {
            try {
                meshlets.destroy();
            } catch (error) {
                failures.push(error);
            }
        }
        this.#weightedTransparency?.destroy();
        try {
            this.#temporal?.destroy();
        } catch (error) {
            failures.push(error);
        }
        try {
            this.#virtualShadows?.destroy();
        } catch (error) {
            failures.push(error);
        }
        try {
            this.#transparentTemporal?.destroy();
        } catch (error) {
            failures.push(error);
        }
        try {
            this.#screenSpaceReflections?.destroy();
        } catch (error) {
            failures.push(error);
        }
        try {
            this.#groundTruthAmbientOcclusion?.destroy();
        } catch (error) {
            failures.push(error);
        }
        try {
            this.#dynamicGlobalIllumination?.destroy();
            this.#rayTracingScene?.clear();
        } catch (error) {
            failures.push(error);
        }
        try {
            this.#screenSpaceGlobalIllumination?.destroy();
            this.#subsurfaceScattering?.destroy();
        } catch (error) {
            failures.push(error);
        }
        try {
            this.#volumetricLighting?.destroy();
        } catch (error) {
            failures.push(error);
        }
        try {
            this.#atmosphere?.destroy();
        } catch (error) {
            failures.push(error);
        }
        try {
            this.#autoExposure?.destroy();
        } catch (error) {
            failures.push(error);
        }
        try {
            this.#materialDatabase.destroy();
        } catch (error) {
            failures.push(error);
        }
        for (const buffer of buffers) {
            try {
                buffer.destroy();
            } catch (error) {
                failures.push(error);
            }
        }
        this.#objectByMesh.clear();
        this.#fallbackDepthInputs.clear();
        this.#logicalBucketByGeometry.clear();
        this.#onDestroy(this);
        if (failures.length !== 0) {
            throw new AggregateError(failures, 'Clustered Forward+ resource destruction failed', {
                cause: failures[0]
            });
        }
    }

    private createBucketData(physicalCount: number): Uint8Array {
        const bytes = new ArrayBuffer(this.#options.buckets.length * BUCKET_RECORD_BYTES);
        const uints = new Uint32Array(bytes);
        const floats = new Float32Array(bytes);
        let physicalIndex = 0;
        for (let logicalIndex = 0; logicalIndex < this.#options.buckets.length; logicalIndex += 1) {
            const bucket = this.#options.buckets[logicalIndex];
            if (bucket === undefined) continue;
            const base = logicalIndex * 12;
            uints[base] = physicalIndex++;
            uints[base + 1] = bucket.lods.length;
            for (let lodIndex = 0; lodIndex < bucket.lods.length; lodIndex += 1) {
                const targetIndex = physicalIndex++;
                if (lodIndex === 0) uints[base + 2] = targetIndex;
                else if (lodIndex === 1) uints[base + 3] = targetIndex;
                else uints[base + 4] = targetIndex;
                floats[base + 8 + lodIndex] = bucket.lods[lodIndex]?.maximumProjectedRadius ?? 0;
            }
            if (bucket.meshlets !== null) physicalIndex++;
        }
        if (physicalIndex !== physicalCount) {
            throw new Error('GPU Scene physical bucket planning is inconsistent');
        }
        return new Uint8Array(bytes);
    }

    private createPhysicalBuckets(
        context: RenderPipelineCreateContext,
        indirectData: Uint32Array
    ): PhysicalBucket[] {
        const result: PhysicalBucket[] = [];
        for (let logicalIndex = 0; logicalIndex < this.#options.buckets.length; logicalIndex += 1) {
            const logical = this.#options.buckets[logicalIndex];
            if (logical === undefined) continue;
            const variant = pbrMaterialVariant(logical.material);
            const levels = [logical.geometry, ...logical.lods.map(lod => lod.geometry)];
            for (const geometry of levels) {
                const validated = validateGeometryData(geometry);
                const variantIssue = geometryVariantIssue(validated, variant);
                if (variantIssue !== null) {
                    throw new TypeError(
                        `GPU Scene bucket ${String(logicalIndex)} geometry ${variantIssue}`
                    );
                }
                const physicalIndex = result.length;
                const stream = (
                    source: GeometryData,
                    name: string,
                    index = false
                ): StorageBuffer => {
                    const cache = index ? this.#indexStreams : this.#vertexStreams;
                    const existing = cache.get(source);
                    if (existing) return existing;
                    const data = alignedGeometryBytes(source.data);
                    const buffer = context.createStorageBuffer({
                        label: `GPU Scene bucket ${String(physicalIndex)} ${name}`,
                        byteLength: data.byteLength,
                        usage: ['storage', index ? 'index' : 'vertex', 'copy-destination'],
                        initialData: data,
                        recovery: 'cpu-shadow'
                    });
                    cache.set(source, buffer);
                    this.#streamRevisions.set(buffer, source.revision);
                    return buffer;
                };
                const position = stream(validated.position, 'positions');
                const normal = stream(validated.normal, 'normals');
                const index = stream(validated.index, 'indices', true);
                const uv0 = validated.uv0 && stream(validated.uv0, 'UV0');
                const uv1 = validated.uv1 && stream(validated.uv1, 'UV1');
                const tangent0 = validated.tangent0 && stream(validated.tangent0, 'tangents0');
                const tangent1 = validated.tangent1 && stream(validated.tangent1, 'tangents1');
                indirectData[physicalIndex * 5] = validated.index.count;
                indirectData[physicalIndex * 5 + 1] = 0;
                indirectData[physicalIndex * 5 + 2] = 0;
                indirectData[physicalIndex * 5 + 3] = 0;
                indirectData[physicalIndex * 5 + 4] = 0;
                result.push({
                    meshlet: null,
                    logicalIndex,
                    physicalIndex,
                    geometry,
                    position,
                    normal,
                    uv0,
                    uv1,
                    tangent0,
                    tangent1,
                    index,
                    indexFormat: validated.indexFormat,
                    indexCount: validated.index.count,
                    positionSource: validated.position,
                    normalSource: validated.normal,
                    uv0Source: validated.uv0,
                    uv1Source: validated.uv1,
                    tangent0Source: validated.tangent0,
                    tangent1Source: validated.tangent1,
                    indexSource: validated.index,
                    depthPass: this.createDepthPass(
                        logical,
                        physicalIndex,
                        validated.indexFormat,
                        variant
                    ),
                    shadowPass: this.createShadowPass(
                        logical,
                        physicalIndex,
                        validated.indexFormat,
                        variant
                    ),
                    virtualShadowPass: this.createVirtualShadowPass(
                        logical,
                        physicalIndex,
                        validated.indexFormat,
                        variant
                    ),
                    colorPass: this.createColorPass(
                        logical,
                        physicalIndex,
                        validated.indexFormat,
                        variant,
                        false,
                        false
                    ),
                    colorShadowed: false,
                    colorVirtualShadowed: false,
                    materialAttributesPass: this.createMaterialAttributesPass(
                        logical,
                        physicalIndex,
                        validated.indexFormat,
                        variant
                    ),
                    materialVariantKey: variant.key,
                    materialVariant: variant
                });
            }
            if (logical.meshlets !== null) {
                const fallback = result.at(-1);
                if (fallback === undefined)
                    throw new Error('Meshlet fallback bucket is unavailable');
                const meshlet = new MeshletRuntime(
                    logical.meshlets,
                    context,
                    logicalIndex,
                    fallback.physicalIndex,
                    this.#options.maxObjects,
                    this.#options.hiZLevelCount,
                    this.#options.temporalAA !== null,
                    logical.cullMode === 'back' && logical.frontFace === 'ccw',
                    this.#options.virtualShadows
                );
                this.#meshlets.push(meshlet);
                if (this.#options.dynamicGlobalIllumination !== null)
                    this.#meshletRayGeometry.set(logicalIndex, new MeshletRayGeometry(meshlet));
                const physicalIndex = result.length;
                const bucket: PhysicalBucket = {
                    ...fallback,
                    meshlet,
                    physicalIndex,
                    indexCount: 192,
                    indexFormat: 'uint32'
                };
                this.configureMeshletPasses(bucket);
                result.push(bucket);
                indirectData[physicalIndex * 5] = 192;
            }
        }
        return result;
    }

    private configureMeshletPasses(bucket: PhysicalBucket): void {
        if (bucket.meshlet === null) return;
        const wrap = (pass: GPUDrivenRenderPass): GPUDrivenRenderPass =>
            pass.vertexLayouts.length === 0
                ? pass
                : new GPUDrivenRenderPass({
                      name: `${pass.name} meshlets`,
                      shader: meshletRasterShader(pass.shader),
                      pipelineState: pass.pipelineState,
                      vertexLayouts: [],
                      indexFormat: 'uint32'
                  });
        bucket.depthPass = wrap(bucket.depthPass);
        bucket.shadowPass = wrap(bucket.shadowPass);
        if (bucket.virtualShadowPass !== null)
            bucket.virtualShadowPass = wrap(bucket.virtualShadowPass);
        bucket.colorPass = wrap(bucket.colorPass);
        if (bucket.materialAttributesPass !== null)
            bucket.materialAttributesPass = wrap(bucket.materialAttributesPass);
    }

    private createDepthPass(
        logical: Readonly<NormalizedBucket>,
        physicalIndex: number,
        indexFormat: 'uint16' | 'uint32',
        variant: Readonly<PBRMaterialVariant>
    ): GPUDrivenRenderPass {
        return new GPUDrivenRenderPass({
            name: `GPU Scene depth bucket ${String(physicalIndex)}`,
            shader: gpuSceneMaskedDepthShader(variant, this.#options.temporalAA !== null),
            pipelineState: requireBucketPassState(logical.material, 'depth-only'),
            vertexLayouts: gpuSceneDepthVertexLayouts(variant),
            indexFormat
        });
    }

    private createShadowPass(
        logical: Readonly<NormalizedBucket>,
        physicalIndex: number,
        indexFormat: 'uint16' | 'uint32',
        variant: Readonly<PBRMaterialVariant>
    ): GPUDrivenRenderPass {
        return new GPUDrivenRenderPass({
            name: `GPU Scene shadow bucket ${String(physicalIndex)}`,
            shader: gpuSceneMaskedDepthShader(variant, false),
            pipelineState: requireBucketPassState(logical.material, 'depth-only'),
            vertexLayouts: gpuSceneDepthVertexLayouts(variant),
            indexFormat
        });
    }

    private createVirtualShadowPass(
        logical: Readonly<NormalizedBucket>,
        physicalIndex: number,
        indexFormat: 'uint16' | 'uint32',
        variant: Readonly<PBRMaterialVariant>
    ): GPUDrivenRenderPass | null {
        const settings = this.#options.virtualShadows;
        if (settings === null) return null;
        return new GPUDrivenRenderPass({
            name: `GPU Scene virtual shadow bucket ${String(physicalIndex)}`,
            shader: gpuSceneVirtualShadowShader(variant, settings),
            pipelineState: requireBucketPassState(logical.material, 'depth-only'),
            vertexLayouts: gpuSceneDepthVertexLayouts(variant),
            indexFormat
        });
    }

    private createColorPass(
        logical: Readonly<NormalizedBucket>,
        physicalIndex: number,
        indexFormat: 'uint16' | 'uint32',
        variant: Readonly<PBRMaterialVariant>,
        withShadows: boolean,
        withVirtualShadows: boolean
    ): GPUDrivenRenderPass {
        return new GPUDrivenRenderPass({
            name: `Clustered PBR bucket ${String(physicalIndex)}`,
            shader: gpuScenePBRShader(
                variant,
                (this.#options.screenSpaceReflections !== null ||
                    this.#options.screenSpaceGlobalIllumination !== null) &&
                    this.#options.groundTruthAmbientOcclusion === null,
                this.#options.screenSpaceReflections !== null,
                this.#options.groundTruthAmbientOcclusion !== null,
                this.#options.atmosphere !== null && this.#options.atmosphere.clouds !== null,
                withShadows,
                withVirtualShadows ? this.#options.virtualShadows : null,
                this.#options.dynamicGlobalIllumination !== null
            ),
            pipelineState: Object.freeze({
                ...requireBucketPassState(logical.material, 'forward'),
                depthWrite: false
            }),
            vertexLayouts: gpuSceneVertexLayouts(variant),
            indexFormat
        });
    }

    private createMaterialAttributesPass(
        logical: Readonly<NormalizedBucket>,
        physicalIndex: number,
        indexFormat: 'uint16' | 'uint32',
        variant: Readonly<PBRMaterialVariant>
    ): GPUDrivenRenderPass | null {
        if (this.#options.groundTruthAmbientOcclusion === null) return null;
        return new GPUDrivenRenderPass({
            name: `GPU Scene GTAO material attributes ${String(physicalIndex)}`,
            shader: gpuSceneMaterialAttributesShader(variant, false),
            pipelineState: Object.freeze({
                ...requireBucketPassState(logical.material, 'forward'),
                depthWrite: false
            }),
            vertexLayouts: gpuSceneVertexLayouts(variant),
            indexFormat
        });
    }

    private refreshGPUCompatibility(): void {
        this.#logicalGPUCompatible.fill(1);
        this.#coverageChanged = false;
        const variants: Readonly<PBRMaterialVariant>[] = [];
        for (let logicalIndex = 0; logicalIndex < this.#options.buckets.length; logicalIndex += 1) {
            const bucket = this.#options.buckets[logicalIndex];
            if (bucket === undefined) continue;
            const variant = pbrMaterialVariant(bucket.material);
            variants[logicalIndex] = variant;
            for (const { texture } of coverageTextures(variant)) {
                if (
                    texture.autoUpdate ||
                    this.#coverageRevisions.get(texture) !== texture.updateRevision
                )
                    this.#coverageChanged = true;
                this.#coverageRevisions.set(texture, texture.updateRevision);
            }
            if (
                bucketMaterialIssue(bucket.material) !== null ||
                requireBucketPassState(bucket.material, 'forward').frontFace !== bucket.frontFace ||
                requireBucketPassState(bucket.material, 'forward').cullMode !== bucket.cullMode
            ) {
                this.#logicalGPUCompatible[logicalIndex] = 0;
            }
        }
        for (const bucket of this.#physicalBuckets) {
            if (this.#logicalGPUCompatible[bucket.logicalIndex] !== 1) continue;
            let data: ReturnType<typeof validateGeometryData>;
            try {
                data = validateGeometryData(bucket.geometry);
            } catch {
                this.#logicalGPUCompatible[bucket.logicalIndex] = 0;
                continue;
            }
            const variant = variants[bucket.logicalIndex];
            if (variant === undefined) {
                this.#logicalGPUCompatible[bucket.logicalIndex] = 0;
                continue;
            }
            if (
                (bucket.meshlet !== null && (variant.usesUV1 || variant.normalUV !== null)) ||
                geometryVariantIssue(data, variant) !== null ||
                data.position !== bucket.positionSource ||
                data.normal !== bucket.normalSource ||
                data.index !== bucket.indexSource ||
                !geometryStreamMatches(data.uv0, bucket.uv0Source, bucket.uv0) ||
                !geometryStreamMatches(data.uv1, bucket.uv1Source, bucket.uv1) ||
                !geometryStreamMatches(data.tangent0, bucket.tangent0Source, bucket.tangent0) ||
                !geometryStreamMatches(data.tangent1, bucket.tangent1Source, bucket.tangent1) ||
                alignedByteLength(data.position.data.byteLength) !== bucket.position.byteLength ||
                alignedByteLength(data.normal.data.byteLength) !== bucket.normal.byteLength ||
                alignedByteLength(data.index.data.byteLength) !== bucket.index.byteLength
            ) {
                this.#logicalGPUCompatible[bucket.logicalIndex] = 0;
            }
        }
        for (const bucket of this.#physicalBuckets) {
            if (this.#logicalGPUCompatible[bucket.logicalIndex] !== 1) continue;
            const logical = this.#options.buckets[bucket.logicalIndex];
            const variant = variants[bucket.logicalIndex];
            if (logical === undefined || variant === undefined) continue;
            // Bindings can change while the shader topology and native pipelines stay identical.
            bucket.materialVariant = variant;
            if (bucket.materialVariantKey === variant.key) continue;
            bucket.depthPass = this.createDepthPass(
                logical,
                bucket.physicalIndex,
                bucket.indexFormat,
                variant
            );
            bucket.shadowPass = this.createShadowPass(
                logical,
                bucket.physicalIndex,
                bucket.indexFormat,
                variant
            );
            bucket.virtualShadowPass = this.createVirtualShadowPass(
                logical,
                bucket.physicalIndex,
                bucket.indexFormat,
                variant
            );
            bucket.colorPass = this.createColorPass(
                logical,
                bucket.physicalIndex,
                bucket.indexFormat,
                variant,
                bucket.colorShadowed,
                bucket.colorVirtualShadowed
            );
            bucket.materialAttributesPass = this.createMaterialAttributesPass(
                logical,
                bucket.physicalIndex,
                bucket.indexFormat,
                variant
            );
            bucket.materialVariantKey = variant.key;
            this.configureMeshletPasses(bucket);
        }
    }

    private refreshShadowCompatibility(withShadows: boolean, withVirtualShadows: boolean): void {
        for (const bucket of this.#physicalBuckets) {
            if (
                (bucket.colorShadowed === withShadows &&
                    bucket.colorVirtualShadowed === withVirtualShadows) ||
                this.#logicalGPUCompatible[bucket.logicalIndex] !== 1
            ) {
                continue;
            }
            const logical = this.#options.buckets[bucket.logicalIndex];
            if (logical === undefined) continue;
            bucket.colorPass = this.createColorPass(
                logical,
                bucket.physicalIndex,
                bucket.indexFormat,
                bucket.materialVariant,
                withShadows,
                withVirtualShadows
            );
            bucket.colorShadowed = withShadows;
            bucket.colorVirtualShadowed = withVirtualShadows;
            this.configureMeshletPasses(bucket);
        }
    }

    private collectScene(context: RenderPipelineContext): void {
        this.#frameSerial++;
        this.refreshLogicalBounds();
        this.#hiZDamage.reset();
        this.#pendingVisibility = context.camera.visibility >>> 0;
        this.#occludersChanged =
            this.#retryObjects ||
            this.#coverageChanged ||
            this.#pendingVisibility !== this.#committedVisibility;
        let activeCount = 0;
        let highWater = 0;
        const cameraVisibility = context.camera.visibility >>> 0;
        const ambient = this.#frameFloats;
        this.#gpuManagedMeshes.length = 0;
        this.#gpuShadowMeshes.length = 0;
        this.#fallbackOpaqueMeshes.length = 0;
        this.#clusteredOpaqueMeshes.length = 0;
        this.#fallbackOpaqueExcludedMeshes.length = 0;
        this.#clusteredOpaqueExcludedMeshes.length = 0;
        this.#clusteredOpaqueShaderByMesh.clear();
        this.#subsurfaceShaderByMesh.clear();
        this.#subsurfaceVariant = null;
        this.#giSurfaceShaderByMesh.clear();
        this.#fallbackTransparentMeshes.length = 0;
        this.#clusteredTransparentMeshes.length = 0;
        this.#fallbackTransparentExcludedMeshes.length = 0;
        this.#clusteredTransparentExcludedMeshes.length = 0;
        this.#clusteredTransparentShaderByMesh.clear();
        this.#weightedMeshes.length = 0;
        this.#weightedPBRMeshes.length = 0;
        this.#weightedAccumulationShaders.clear();
        this.#weightedRevealageShaders.clear();
        this.#weightedAccumulationVariant = null;
        this.#weightedRevealageVariant = null;
        this.#collectedLights.length = 0;
        this.#fallbackWithoutMaterialAttributes.length = 0;
        this.#materialAttributeExcludedMeshes.length = 0;
        this.#fallbackObjectCount = 0;
        this.#mayHaveAddonNodes = false;
        this.#fallbackHasOpaque = false;
        this.#fallbackHasTransparent = false;
        this.#fallbackHasCompatibilityTransparent = false;
        this.#clusteredDeformedObjectCount = 0;
        this.#clusteredTransparentObjectCount = 0;
        ambient[124] = 0;
        ambient[125] = 0;
        ambient[126] = 0;
        this.#lightCount = 0;
        this.#localLightCount = 0;
        this.#directionalLightCount = 0;
        this.#droppedLightCount = 0;
        this.#hasShadowLights = false;
        this.#hasVirtualIncompatibleShadowCaster = false;
        const temporalEnabled = this.#temporal !== null;

        context.scene.traverse(node => {
            // An addon can expose a dynamic getter, and an invisible subtree can still simulate.
            // Leave those paths live without invoking addon getters during object collection.
            this.#mayHaveAddonNodes ||=
                RENDER_NODE_EXTENSION in node || (!node.visible && node.children.length > 0);
            if (!node.visible) return Node.TRAVERSE_STOP_CHILDREN;
            if (node instanceof Mesh && !node.isDestroyed) {
                const logicalIndex = this.findLogicalBucket(node);
                const gpuManaged =
                    logicalIndex !== null &&
                    this.#logicalGPUCompatible[logicalIndex] === 1 &&
                    !node.isSkinnedMesh &&
                    node.geometry?.isMorphGeometry !== true;
                if (gpuManaged) {
                    let record = this.#objectByMesh.get(node);
                    if (record === undefined) {
                        const slot = this.#freeObjectSlots.pop();
                        if (slot !== undefined) {
                            const initial = new Float32Array(16);
                            matrixElements(node.worldMatrix, initial, 0);
                            record = {
                                mesh: node,
                                slot,
                                logicalBucket: logicalIndex,
                                seenFrame: this.#frameSerial,
                                pendingObject: false,
                                committedBucket: -1,
                                pendingLayer: 0,
                                committedLayer: 0,
                                pendingFrustumTest: node.frustumTest,
                                committedFrustumTest: node.frustumTest,
                                pendingReceiveShadows: node.receiveShadows,
                                committedReceiveShadows: node.receiveShadows,
                                pendingCastShadows: node.castShadows,
                                committedCastShadows: node.castShadows,
                                pendingBoundsRevision: -1,
                                committedBoundsRevision: -1,
                                pendingOcclusionStable: false,
                                committedOcclusionStable: false,
                                pendingMotionChanged: false,
                                committedMotionChanged: false,
                                pendingShadowChanged: false,
                                committedShadowChanged: false,
                                pendingMaterialRevision: -1,
                                committedMaterialRevision: -1,
                                pendingMotionHistoryValid: false,
                                committedMotionHistoryValid: false,
                                pendingHistoryRevision: temporalEnabled
                                    ? getTransformHistoryRevision(node)
                                    : -1,
                                committedHistoryRevision: -1,
                                committedSubmission: -1,
                                committedMatrix: initial.slice(),
                                pendingMatrix: initial
                            };
                            this.#objectByMesh.set(node, record);
                        }
                    }
                    if (record === undefined) {
                        if ((cameraVisibility & (node.layer >>> 0)) !== 0) {
                            this.trackFallbackMesh(node);
                        }
                    } else {
                        this.#gpuManagedMeshes.push(node);
                        if (node.castShadows) this.#gpuShadowMeshes.push(node);
                        record.seenFrame = this.#frameSerial;
                        const bounds = this.#logicalBounds[logicalIndex];
                        if (bounds === undefined) {
                            throw new Error('GPU Scene logical bounds are unavailable');
                        }
                        const transformStable =
                            record.committedBucket >= 0 &&
                            !arraysDiffer(record.committedMatrix, node.worldMatrix.elements);
                        const motionChanged = temporalEnabled && !transformStable;
                        const historyRevision = temporalEnabled
                            ? getTransformHistoryRevision(node)
                            : record.committedHistoryRevision;
                        const streamedGeometryChanged =
                            this.#meshletGeometryChanged &&
                            this.#options.buckets[logicalIndex]?.meshlets !== null;
                        const motionHistoryValid =
                            !streamedGeometryChanged &&
                            temporalEnabled &&
                            record.committedSubmission === this.#submissionIndex &&
                            record.committedHistoryRevision === historyRevision;
                        const boundsStable = record.committedBoundsRevision === bounds.revision;
                        if (
                            this.#options.buckets[logicalIndex]?.meshlets !== null &&
                            (streamedGeometryChanged ||
                                !boundsStable ||
                                !this.#meshletShadowGeometry.has(node))
                        ) {
                            const center = bounds.center;
                            const radius = bounds.radius;
                            this.#meshletShadowGeometry.set(
                                node,
                                Object.freeze({
                                    xMin: center.x - radius,
                                    xMax: center.x + radius,
                                    yMin: center.y - radius,
                                    yMax: center.y + radius,
                                    zMin: center.z - radius,
                                    zMax: center.z + radius
                                })
                            );
                        }
                        if (!boundsStable && record.committedBoundsRevision >= 0) {
                            this.#virtualShadows?.invalidateAll();
                        }
                        const materialRevision =
                            this.#options.buckets[logicalIndex]?.material.revision ?? -1;
                        const shadowChanged =
                            streamedGeometryChanged ||
                            record.committedBucket !== logicalIndex ||
                            !transformStable ||
                            !boundsStable ||
                            record.committedCastShadows !== node.castShadows ||
                            record.committedLayer !== node.layer >>> 0 ||
                            record.committedMaterialRevision !== materialRevision;
                        const occlusionStable =
                            !streamedGeometryChanged && transformStable && boundsStable;
                        if (
                            record.committedBucket >= 0 &&
                            this.#options.hiZ &&
                            !this.#occludersChanged
                        ) {
                            if (
                                !boundsStable ||
                                record.committedBucket !== logicalIndex ||
                                (node.material?.coverage.mode === 'mask' &&
                                    record.committedMaterialRevision !== materialRevision)
                            ) {
                                this.#occludersChanged = true;
                            } else if (
                                (!transformStable || record.committedLayer !== node.layer >>> 0) &&
                                (record.committedLayer & this.#committedVisibility) !== 0
                            ) {
                                this.#hiZDamage.mark(
                                    this.#committedRasterCameraMatrix,
                                    record.committedMatrix,
                                    bounds.center,
                                    bounds.radius,
                                    this.#committedDepth[0] ?? 0.1
                                );
                            }
                        }
                        const dirty =
                            record.committedBucket !== logicalIndex ||
                            this.#retryObjects ||
                            !transformStable ||
                            record.committedLayer !== node.layer >>> 0 ||
                            record.committedFrustumTest !== node.frustumTest ||
                            record.committedReceiveShadows !== node.receiveShadows ||
                            record.committedCastShadows !== node.castShadows ||
                            !boundsStable ||
                            record.committedOcclusionStable !== occlusionStable ||
                            record.committedMotionChanged !== motionChanged ||
                            record.committedMotionHistoryValid !== motionHistoryValid ||
                            record.committedShadowChanged !== shadowChanged ||
                            record.committedMaterialRevision !== materialRevision;
                        record.logicalBucket = logicalIndex;
                        record.pendingHistoryRevision = historyRevision;
                        if (dirty) {
                            this.packObject(
                                record,
                                node,
                                logicalIndex,
                                occlusionStable,
                                motionHistoryValid,
                                motionChanged,
                                shadowChanged,
                                materialRevision
                            );
                            this.markObjectDirty(record.slot);
                        }
                        activeCount++;
                        highWater = Math.max(highWater, record.slot + 1);
                    }
                } else if (
                    node.geometry !== null &&
                    node.material !== null &&
                    (cameraVisibility & (node.layer >>> 0)) !== 0
                ) {
                    this.trackFallbackMesh(node);
                }
            } else if ((cameraVisibility & (node.layer >>> 0)) !== 0) {
                if (node instanceof AmbientLight && node.enabled) {
                    const color = node.getRealColor();
                    ambient[124] = (ambient[124] ?? 0) + color.r;
                    ambient[125] = (ambient[125] ?? 0) + color.g;
                    ambient[126] = (ambient[126] ?? 0) + color.b;
                } else if (
                    node instanceof PointLight ||
                    node instanceof SpotLight ||
                    node instanceof DirectionalLight ||
                    node instanceof AreaLight
                ) {
                    if (node.enabled) {
                        this.#collectedLights.push(node);
                        this.#hasShadowLights ||= node.shadow !== null;
                    }
                }
            }
            return Node.TRAVERSE_STOP_NONE;
        });

        for (const [mesh, previous] of this.#fallbackDepthInputs) {
            if (previous.seen === this.#frameSerial) continue;
            this.#occludersChanged = true;
            this.#fallbackDepthInputs.delete(mesh);
        }
        for (const [mesh, record] of this.#objectByMesh) {
            if (record.seenFrame === this.#frameSerial) continue;
            if (record.committedCastShadows) this.#virtualShadows?.invalidateAll();
            const metaOffset = record.slot * (OBJECT_RECORD_BYTES / 4) + 48;
            this.#objectUInts[metaOffset + 2] = 0;
            this.#occludersChanged = true;
            this.markObjectDirty(record.slot);
            this.#objectByMesh.delete(mesh);
            this.#meshletShadowGeometry.delete(mesh);
            this.#freeObjectSlots.push(record.slot);
        }
        this.#objectCount = activeCount;
        this.#activeObjectHighWater = highWater;
        this.#materialAttributeExcludedMeshes.push(
            ...this.#gpuManagedMeshes,
            ...this.#fallbackWithoutMaterialAttributes
        );
        for (let slot = this.#firstDirtyObject; slot < this.#endDirtyObject;) {
            if (!this.#dirtyObjectSlots[slot]) {
                slot++;
                continue;
            }
            const first = slot++;
            while (slot < this.#endDirtyObject && this.#dirtyObjectSlots[slot]) slot++;
            const offset = first * OBJECT_RECORD_BYTES;
            context.writeStorageBuffer(
                this.#objects,
                offset,
                new Uint8Array(this.#objectData, offset, (slot - first) * OBJECT_RECORD_BYTES)
            );
            this.#dirtyObjectSlots.fill(0, first, slot);
        }
        this.#firstDirtyObject = Infinity;
        this.#endDirtyObject = 0;
    }

    private markObjectDirty(slot: number): void {
        this.#dirtyObjectSlots[slot] = 1;
        this.#firstDirtyObject = Math.min(this.#firstDirtyObject, slot);
        this.#endDirtyObject = Math.max(this.#endDirtyObject, slot + 1);
    }

    private trackFallbackMesh(mesh: Mesh): void {
        const material = mesh.material;
        if (material === null) return;
        if (mesh.castShadows) {
            this.#hasVirtualIncompatibleShadowCaster = true;
            this.#virtualShadows?.invalidateAll();
        }
        if (this.#temporal !== null && !this.#pendingFallbackTemporalMeshes.has(mesh)) {
            const previousSubmission = this.#fallbackTemporalParticipation.get(mesh);
            if (previousSubmission !== undefined && previousSubmission !== this.#submissionIndex) {
                mesh.invalidateTransformHistory();
            }
            this.#pendingFallbackTemporalMeshes.add(mesh);
        }
        this.#fallbackObjectCount++;
        if (material.definition.getPass('material-attributes') === null) {
            this.#fallbackWithoutMaterialAttributes.push(mesh);
        }
        if (material.forwardQueue === 'transparent') {
            this.#fallbackHasTransparent = true;
            if (material.transparencyClass === 'weighted-blended') {
                if (this.#weightedTransparency === null) {
                    throw new TypeError(
                        'Weighted-blended materials require an enabled weighted-blended transparency pipeline'
                    );
                }
                this.#weightedMeshes.push(mesh);
            } else this.#fallbackTransparentMeshes.push(mesh);
        } else {
            this.#fallbackHasOpaque = true;
            this.#fallbackOpaqueMeshes.push(mesh);
            if (this.#options.hiZ && mesh.geometry)
                this.trackFallbackDepth(mesh, mesh.geometry, material);
        }
    }

    private trackFallbackDepth(
        mesh: Mesh,
        geometry: Geometry,
        material: NonNullable<Mesh['material']>
    ): void {
        // These potential depth writers can change shape/coverage independently of rigid input revisions.
        if (
            geometry.vertices === null ||
            mesh.isSkinnedMesh ||
            geometry.isMorphGeometry ||
            material.definition.getPass('depth-only')?.shader.kind !== 'builtin'
        )
            this.#occludersChanged = true;
        const positionRevision = geometry.vertices?.revision ?? -1;
        const indexRevision = geometry.indices?.revision ?? -1;
        let state = this.#fallbackDepthInputs.get(mesh);
        if (!state) {
            state = {
                seen: this.#frameSerial,
                geometry,
                material,
                geometryRevision: geometry.revision,
                materialRevision: material.revision,
                positionRevision,
                indexRevision,
                matrix: new Float32Array(mesh.worldMatrix.elements)
            };
            this.#fallbackDepthInputs.set(mesh, state);
        } else {
            const shapeChanged =
                state.geometry !== geometry ||
                state.material !== material ||
                (material.coverage.mode !== 'opaque' &&
                    state.materialRevision !== material.revision) ||
                state.geometryRevision !== geometry.revision ||
                state.positionRevision !== positionRevision ||
                state.indexRevision !== indexRevision;
            const moved = arraysDiffer(state.matrix, mesh.worldMatrix.elements);
            if (shapeChanged || (moved && geometry.positionDecodeMat !== null)) {
                this.#occludersChanged = true;
            } else if (moved && !this.#occludersChanged) {
                const sphere = geometry.getLocalSphereBounds();
                this.#hiZDamage.mark(
                    this.#committedRasterCameraMatrix,
                    state.matrix,
                    sphere.center,
                    sphere.radius,
                    this.#committedDepth[0] ?? 0.1
                );
            }
            if (shapeChanged || moved) {
                state.geometry = geometry;
                state.material = material;
                state.materialRevision = material.revision;
                state.geometryRevision = geometry.revision;
                state.positionRevision = positionRevision;
                state.indexRevision = indexRevision;
                state.matrix.set(mesh.worldMatrix.elements);
            }
            state.seen = this.#frameSerial;
        }
        if (material.coverage.mode !== 'opaque') {
            for (const slot of material.definition.textureSlots) {
                const texture = material.getTextureSlotByIndex(slot.index)?.texture;
                if (!texture) continue;
                if (
                    texture.autoUpdate ||
                    this.#coverageRevisions.get(texture) !== texture.updateRevision
                )
                    this.#occludersChanged = true;
                this.#coverageRevisions.set(texture, texture.updateRevision);
            }
        }
    }

    private prepareClusteredOpaqueMeshes(
        context: RenderPipelineContext,
        withShadows: boolean
    ): void {
        // Storage buffers and graph-sampled GTAO/cloud visibility share a checked pass-global ABI.
        {
            const fog = context.scene.fog ?? null;
            for (const mesh of this.#fallbackOpaqueMeshes) {
                const material = clusteredOpaqueMaterial(mesh);
                if (material === null) continue;
                const shader = clusteredTransparentShader(
                    mesh,
                    material,
                    fog,
                    withShadows,
                    this.#dynamicGlobalIllumination !== null,
                    false,
                    'forward',
                    this.#groundTruthAmbientOcclusion !== null,
                    this.#options.atmosphere?.clouds !== null && this.#options.atmosphere !== null
                );
                if (!this.admitMaterialVariant(shader)) {
                    if (this.#dynamicGlobalIllumination !== null)
                        throw new Error('Dynamic GI receiver material variant budget exhausted');
                    continue;
                }
                this.#clusteredOpaqueMeshes.push(mesh);
                this.#clusteredOpaqueShaderByMesh.set(mesh, shader);
                if (material.subsurfaceProfile !== null && material.subsurfaceFactor > 0) {
                    if (this.#subsurfaceScattering === null)
                        throw new TypeError(
                            'Subsurface materials require an enabled subsurface-scattering pipeline'
                        );
                    const subsurfaceShader = clusteredTransparentShader(
                        mesh,
                        material,
                        fog,
                        withShadows,
                        this.#dynamicGlobalIllumination !== null,
                        false,
                        'subsurface',
                        this.#groundTruthAmbientOcclusion !== null,
                        this.#options.atmosphere?.clouds !== null &&
                            this.#options.atmosphere !== null
                    );
                    if (!this.admitMaterialVariant(subsurfaceShader))
                        throw new Error('Subsurface material variant budget exhausted');
                    this.#subsurfaceShaderByMesh.set(mesh, subsurfaceShader);
                }
                if (
                    this.#dynamicGlobalIllumination !== null &&
                    this.#screenSpaceGlobalIllumination !== null
                ) {
                    const surfaceShader = clusteredTransparentShader(
                        mesh,
                        material,
                        fog,
                        withShadows,
                        true,
                        true,
                        'forward',
                        this.#groundTruthAmbientOcclusion !== null,
                        this.#options.atmosphere?.clouds !== null &&
                            this.#options.atmosphere !== null
                    );
                    if (!this.admitMaterialVariant(surfaceShader))
                        throw new Error('DDGI hybrid surface variant budget exhausted');
                    this.#giSurfaceShaderByMesh.set(mesh, surfaceShader);
                }
            }
        }
        this.#clusteredDeformedObjectCount = this.#clusteredOpaqueMeshes.length;
        this.#fallbackOpaqueExcludedMeshes.push(
            ...this.#gpuManagedMeshes,
            ...this.#clusteredOpaqueMeshes
        );
        this.#clusteredOpaqueExcludedMeshes.push(...this.#gpuManagedMeshes);
        for (const mesh of this.#fallbackOpaqueMeshes) {
            if (!this.#clusteredOpaqueShaderByMesh.has(mesh)) {
                this.#clusteredOpaqueExcludedMeshes.push(mesh);
            }
        }
        const firstMesh = this.#clusteredOpaqueMeshes[0];
        const firstShader =
            firstMesh === undefined ? undefined : this.#clusteredOpaqueShaderByMesh.get(firstMesh);
        if (firstShader === undefined) return;
        const firstSubsurface = this.#subsurfaceShaderByMesh.values().next().value;
        if (firstSubsurface !== undefined)
            this.#subsurfaceVariant = {
                shader: firstSubsurface,
                shaderByMesh: this.#subsurfaceShaderByMesh,
                buffers: this.#clusteredSceneStorageBuffers
            };
        const firstSurface =
            firstMesh === undefined ? undefined : this.#giSurfaceShaderByMesh.get(firstMesh);
        if (firstSurface !== undefined) {
            this.#giSurfaceVariant = {
                shader: firstSurface,
                shaderByMesh: this.#giSurfaceShaderByMesh,
                buffers: this.#clusteredSceneStorageBuffers
            };
        }
        if (this.#clusteredOpaqueShaderVariant === null) {
            this.#clusteredOpaqueShaderVariant = {
                shader: firstShader,
                shaderByMesh: this.#clusteredOpaqueShaderByMesh,
                buffers: this.#clusteredSceneStorageBuffers
            };
        } else {
            this.#clusteredOpaqueShaderVariant.shader = firstShader;
        }
    }

    private prepareClusteredTransparentMeshes(
        context: RenderPipelineContext,
        withShadows: boolean
    ): void {
        const fog = context.scene.fog ?? null;
        for (const mesh of this.#fallbackTransparentMeshes) {
            const material = clusteredTransparentMaterial(mesh);
            if (material === null) continue;
            const shader = clusteredTransparentShader(
                mesh,
                material,
                fog,
                withShadows,
                this.#dynamicGlobalIllumination !== null
            );
            if (!this.admitMaterialVariant(shader)) continue;
            this.#clusteredTransparentMeshes.push(mesh);
            this.#clusteredTransparentShaderByMesh.set(mesh, shader);
        }
        // A renderer list owns the only globally correct back-to-front ordering. Splitting one
        // transparent queue between native clustered and compatibility passes would reorder draws
        // at the pass boundary. Until every member is storage-compatible, fail closed to the
        // ordinary renderer-list path so transmission, particles, and custom materials preserve
        // their authored ordering with PBR meshes.
        if (
            this.#clusteredTransparentMeshes.length !== 0 &&
            this.#clusteredTransparentMeshes.length !== this.#fallbackTransparentMeshes.length
        ) {
            this.#clusteredTransparentMeshes.length = 0;
            this.#clusteredTransparentShaderByMesh.clear();
        }
        this.#clusteredTransparentObjectCount = this.#clusteredTransparentMeshes.length;
        this.#fallbackHasCompatibilityTransparent =
            this.#fallbackTransparentMeshes.length !== this.#clusteredTransparentObjectCount;
        this.#fallbackTransparentExcludedMeshes.push(
            ...this.#gpuManagedMeshes,
            ...this.#clusteredTransparentMeshes
        );
        this.#clusteredTransparentExcludedMeshes.push(...this.#gpuManagedMeshes);
        for (const mesh of this.#fallbackTransparentMeshes) {
            if (!this.#clusteredTransparentShaderByMesh.has(mesh)) {
                this.#clusteredTransparentExcludedMeshes.push(mesh);
            }
        }
        const firstMesh = this.#clusteredTransparentMeshes[0];
        const firstShader =
            firstMesh === undefined
                ? undefined
                : this.#clusteredTransparentShaderByMesh.get(firstMesh);
        if (firstShader === undefined) return;
        if (this.#clusteredTransparentShaderVariant === null) {
            this.#clusteredTransparentShaderVariant = {
                shader: firstShader,
                shaderByMesh: this.#clusteredTransparentShaderByMesh,
                buffers: this.#clusteredSceneStorageBuffers
            };
        } else {
            this.#clusteredTransparentShaderVariant.shader = firstShader;
        }
    }

    private hasVisibleGPUSceneParticipants(context: RenderPipelineContext): boolean {
        let visible = false;
        context.scene.traverse(node => {
            const gpu = getRenderNodeExtension(node)?.gpu;
            if (gpu?.isVisible(context.camera) === true) visible = true;
        });
        return visible;
    }

    private hasGPUSceneParticipants(context: RenderPipelineContext): boolean {
        let result = false;
        context.scene.traverse(node => {
            const participant = getRenderNodeExtension(node)?.gpu;
            if (participant !== undefined && participant !== null) result = true;
        });
        return result;
    }

    private prepareWeightedMeshes(context: RenderPipelineContext, withShadows: boolean): void {
        let count = 0;
        for (const mesh of this.#weightedMeshes) {
            if (mesh.frustumTest && !context.camera.isMeshVisible(mesh)) continue;
            this.#weightedMeshes[count++] = mesh;
            const material = mesh.material;
            if (!(material instanceof PBRMaterial) || material.lightType !== 'PBR') continue;
            const accumulation = clusteredTransparentShader(
                mesh,
                material,
                context.scene.fog ?? null,
                withShadows,
                this.#dynamicGlobalIllumination !== null,
                false,
                'weighted-accumulation'
            );
            const revealage = clusteredTransparentShader(
                mesh,
                material,
                context.scene.fog ?? null,
                withShadows,
                this.#dynamicGlobalIllumination !== null,
                false,
                'weighted-revealage'
            );
            if (!this.admitMaterialVariant(accumulation) || !this.admitMaterialVariant(revealage)) {
                throw new Error(
                    'Weighted transparency clustered material variant budget exhausted'
                );
            }
            this.#weightedPBRMeshes.push(mesh);
            this.#weightedAccumulationShaders.set(mesh, accumulation);
            this.#weightedRevealageShaders.set(mesh, revealage);
            if (this.#weightedAccumulationVariant === null) {
                this.#weightedAccumulationVariant = {
                    shader: accumulation,
                    shaderByMesh: this.#weightedAccumulationShaders,
                    buffers: this.#clusteredSceneStorageBuffers
                };
                this.#weightedRevealageVariant = {
                    shader: revealage,
                    shaderByMesh: this.#weightedRevealageShaders,
                    buffers: this.#clusteredSceneStorageBuffers
                };
            }
        }
        this.#weightedMeshes.length = count;
    }

    private hasVisibleGPUOpaqueParticles(context: RenderPipelineContext): boolean {
        let result = false;
        context.scene.traverse(node => {
            const participant = getRenderNodeExtension(node)?.gpu;
            if (participant?.hasOpaqueRenderers === true && participant.isVisible(context.camera)) {
                result = true;
            }
        });
        return result;
    }

    private recordGPUSceneParticipants(
        context: RenderPipelineContext,
        color: RenderGraphTextureHandle,
        depth: RenderGraphTextureHandle | null,
        phase: 'opaque' | 'transparent',
        rasterScale = 1
    ): void {
        withRasterViewport(context, rasterScale, () => {
            context.scene.traverse(node => {
                const participant = getRenderNodeExtension(node)?.gpu;
                if (participant === null || participant === undefined) return;
                if (phase === 'opaque' && !participant.hasOpaqueRenderers) return;
                // Register before recording so a partial addon update is rolled back when recording
                // throws before the Render Graph can be submitted.
                this.#recordedGPUSceneParticipants.add(participant);
                participant.record(
                    context,
                    color,
                    depth,
                    participant.isVisible(context.camera),
                    phase
                );
            });
        });
    }

    private admitMaterialVariant(shader: StorageGraphicsShader): boolean {
        if (this.#activeMaterialVariants.has(shader) || this.#pendingMaterialVariants.has(shader)) {
            return true;
        }
        if (
            this.#activeMaterialVariants.size + this.#pendingMaterialVariants.size <
            this.#options.variantManifest.maxVariants
        ) {
            this.#pendingMaterialVariants.add(shader);
            return true;
        }
        if (
            !this.#rejectedMaterialVariants.has(shader) &&
            !this.#pendingRejectedMaterialVariants.has(shader)
        ) {
            this.#pendingRejectedMaterialVariants.add(shader);
        }
        return false;
    }

    private findLogicalBucket(mesh: Mesh): number | null {
        const geometry = mesh.geometry;
        const material = mesh.material;
        if (geometry === null || !(material instanceof PBRMaterial)) return null;
        return this.#logicalBucketByGeometry.get(geometry)?.get(material) ?? null;
    }

    private refreshLogicalBounds(): void {
        for (let logicalIndex = 0; logicalIndex < this.#options.buckets.length; logicalIndex += 1) {
            const bucket = this.#options.buckets[logicalIndex];
            const bounds = this.#logicalBounds[logicalIndex];
            if (bucket === undefined || bounds === undefined) {
                throw new Error('GPU Scene logical bounds configuration is incomplete');
            }
            const geometryCount = 1 + bucket.lods.length;
            let changed = bounds.positionRevisions.length !== geometryCount;
            for (let geometryIndex = 0; geometryIndex < geometryCount; geometryIndex += 1) {
                const geometry =
                    geometryIndex === 0
                        ? bucket.geometry
                        : bucket.lods[geometryIndex - 1]?.geometry;
                const revision = geometry?.vertices?.revision ?? -1;
                changed ||= bounds.positionRevisions[geometryIndex] !== revision;
            }
            if (!changed) continue;

            let centerX = 0;
            let centerY = 0;
            let centerZ = 0;
            let radius = 0;
            let initialized = false;
            bounds.positionRevisions.length = geometryCount;
            for (let geometryIndex = 0; geometryIndex < geometryCount; geometryIndex += 1) {
                const geometry =
                    geometryIndex === 0
                        ? bucket.geometry
                        : bucket.lods[geometryIndex - 1]?.geometry;
                if (geometry === undefined) {
                    throw new Error('GPU Scene LOD geometry configuration is incomplete');
                }
                const vertices = geometry.vertices;
                if (vertices === null) {
                    throw new Error('GPU Scene bounds require position data');
                }
                bounds.positionRevisions[geometryIndex] = vertices.revision;
                const sphere = geometry.getLocalSphereBounds(true);
                if (!initialized) {
                    centerX = sphere.center.x;
                    centerY = sphere.center.y;
                    centerZ = sphere.center.z;
                    radius = sphere.radius;
                    initialized = true;
                    continue;
                }
                const deltaX = sphere.center.x - centerX;
                const deltaY = sphere.center.y - centerY;
                const deltaZ = sphere.center.z - centerZ;
                const distance = Math.hypot(deltaX, deltaY, deltaZ);
                if (distance + sphere.radius <= radius) continue;
                if (distance + radius <= sphere.radius) {
                    centerX = sphere.center.x;
                    centerY = sphere.center.y;
                    centerZ = sphere.center.z;
                    radius = sphere.radius;
                    continue;
                }
                const nextRadius = (radius + distance + sphere.radius) * 0.5;
                if (distance > 0) {
                    const shift = (nextRadius - radius) / distance;
                    centerX += deltaX * shift;
                    centerY += deltaY * shift;
                    centerZ += deltaZ * shift;
                }
                radius = nextRadius;
            }
            for (const group of bucket.meshlets?.manifest.groups ?? []) {
                radius = Math.max(
                    radius,
                    Math.hypot(
                        group.bounds[0] - centerX,
                        group.bounds[1] - centerY,
                        group.bounds[2] - centerZ
                    ) + group.bounds[3]
                );
            }
            bounds.center.set(centerX, centerY, centerZ);
            bounds.radius = radius;
            bounds.revision++;
        }
    }

    private packObject(
        record: GPUSceneObjectRecord,
        mesh: Mesh,
        logicalIndex: number,
        occlusionStable: boolean,
        motionHistoryValid: boolean,
        motionChanged: boolean,
        shadowChanged: boolean,
        materialRevision: number
    ): void {
        const bucket = this.#options.buckets[logicalIndex];
        if (bucket === undefined) throw new Error('GPU Scene logical bucket is unavailable');
        const sphere = this.#logicalBounds[logicalIndex];
        if (sphere === undefined) throw new Error('GPU Scene logical bounds are unavailable');
        const floatOffset = record.slot * (OBJECT_RECORD_BYTES / 4);
        matrixElements(mesh.worldMatrix, this.#objectFloats, floatOffset);
        const previous =
            motionHistoryValid || shadowChanged
                ? record.committedMatrix
                : mesh.worldMatrix.elements;
        for (let index = 0; index < 16; index += 1) {
            this.#objectFloats[floatOffset + 16 + index] = previous[index] ?? 0;
        }
        this.#normalMatrix.fromMat4(mesh.worldMatrix);
        const normalDeterminant = this.#normalMatrix.determinant();
        if (!Number.isFinite(normalDeterminant) || normalDeterminant === 0) {
            throw new RangeError('GPU Scene mesh world matrix must have an invertible 3x3 basis');
        }
        this.#normalMatrix.normalFromMat4(mesh.worldMatrix);
        const normal = this.#normalMatrix.elements;
        for (let index = 0; index < 9; index += 1) {
            if (!Number.isFinite(normal[index])) {
                throw new RangeError('GPU Scene mesh normal matrix must contain finite values');
            }
        }
        for (let column = 0; column < 3; column += 1) {
            const target = floatOffset + 32 + column * 4;
            const source = column * 3;
            this.#objectFloats[target] = normal[source] ?? 0;
            this.#objectFloats[target + 1] = normal[source + 1] ?? 0;
            this.#objectFloats[target + 2] = normal[source + 2] ?? 0;
            this.#objectFloats[target + 3] = 0;
        }
        this.#objectFloats[floatOffset + 44] = sphere.center.x;
        this.#objectFloats[floatOffset + 45] = sphere.center.y;
        this.#objectFloats[floatOffset + 46] = sphere.center.z;
        this.#objectFloats[floatOffset + 47] =
            bucket.meshlets === null ? sphere.radius : sphere.radius * 1.000001 + 0.000001;
        this.#objectUInts[floatOffset + 48] = logicalIndex;
        this.#objectUInts[floatOffset + 49] = mesh.layer >>> 0;
        this.#objectUInts[floatOffset + 50] =
            OBJECT_ACTIVE_FLAG |
            (bucket.meshlets === null ? 0 : OBJECT_MESHLET_FLAG) |
            (mesh.frustumTest ? OBJECT_FRUSTUM_CULLING_FLAG : 0) |
            (occlusionStable ? OBJECT_HIZ_STABLE_FLAG : 0) |
            (motionHistoryValid ? OBJECT_MOTION_HISTORY_FLAG : 0) |
            (motionChanged ? OBJECT_MOTION_CHANGED_FLAG : 0) |
            (mesh.receiveShadows ? OBJECT_RECEIVE_SHADOW_FLAG : 0) |
            (mesh.castShadows ? OBJECT_CAST_SHADOW_FLAG : 0) |
            (shadowChanged ? OBJECT_SHADOW_DIRTY_FLAG : 0);
        this.#objectUInts[floatOffset + 51] = this.#materialDatabase.getHandle(
            bucket.material
        ).recordIndex;
        matrixElements(mesh.worldMatrix, record.pendingMatrix, 0);
        record.pendingObject = true;
        record.pendingLayer = mesh.layer >>> 0;
        record.pendingFrustumTest = mesh.frustumTest;
        record.pendingReceiveShadows = mesh.receiveShadows;
        record.pendingCastShadows = mesh.castShadows;
        record.pendingBoundsRevision = sphere.revision;
        record.pendingOcclusionStable = occlusionStable;
        record.pendingMotionHistoryValid = motionHistoryValid;
        record.pendingMotionChanged = motionChanged;
        record.pendingShadowChanged = shadowChanged;
        record.pendingMaterialRevision = materialRevision;
    }

    private packLights(
        context: RenderPipelineContext,
        shadowResources: Readonly<RenderPipelineShadowResources> | null
    ): void {
        this.#lightCount = 0;
        this.#localLightCount = 0;
        this.#directionalLightCount = 0;
        this.#droppedLightCount = 0;
        for (const light of this.#collectedLights) {
            this.packLight(light, context.camera, shadowResources);
        }
        const directionalFloatCount = this.#directionalLightCount * LIGHT_RECORD_FLOATS;
        const localFloatCount = this.#localLightCount * LIGHT_RECORD_FLOATS;
        this.#lightUInts.set(this.#directionalLightUInts.subarray(0, directionalFloatCount), 0);
        this.#lightUInts.set(
            this.#localLightUInts.subarray(0, localFloatCount),
            directionalFloatCount
        );
        const lightBytes = Math.max(1, this.#lightCount) * LIGHT_RECORD_BYTES;
        context.writeStorageBuffer(
            this.#lights,
            0,
            new Uint8Array(this.#lightFloats.buffer, 0, lightBytes)
        );
    }

    private packShadowFrame(shadowResources: Readonly<RenderPipelineShadowResources> | null): void {
        this.#frameFloats.fill(0, FRAME_BASE_VEC4_COUNT * 4, HIZ_DAMAGE_WORD_OFFSET);
        if (shadowResources === null) return;
        this.#frameFloats.set(shadowResources.atlasSize, SHADOW_ATLAS_SIZE_VEC4 * 4);
        const metadata = SHADOW_METADATA_VEC4 * 4;
        this.#frameFloats[metadata] = shadowResources.directionalShadowCount;
        this.#frameFloats[metadata + 1] = shadowResources.spotShadowCount;
        this.#frameFloats[metadata + 2] = shadowResources.pointShadowCount;
        this.#frameFloats[metadata + 3] = shadowResources.depthMode === 'reversed' ? 1 : 0;
        this.#frameFloats.set(shadowResources.atlasRects, SHADOW_ATLAS_RECTS_VEC4 * 4);
        this.packShadowBiases(
            shadowResources.directionalBiases,
            MAX_DIRECTIONAL_LIGHTS,
            SHADOW_DIRECTIONAL_BIASES_VEC4
        );
        this.#frameFloats.set(
            shadowResources.directionalCascadeSplits,
            SHADOW_DIRECTIONAL_SPLITS_VEC4 * 4
        );
        this.#frameFloats.set(
            shadowResources.directionalCascadeParams,
            SHADOW_DIRECTIONAL_PARAMS_VEC4 * 4
        );
        this.#frameFloats.set(
            shadowResources.directionalCascadeMatrices,
            SHADOW_DIRECTIONAL_MATRICES_VEC4 * 4
        );
        this.packShadowBiases(shadowResources.spotBiases, MAX_SPOT_LIGHTS, SHADOW_SPOT_BIASES_VEC4);
        this.#frameFloats.set(shadowResources.spotMatrices, SHADOW_SPOT_MATRICES_VEC4 * 4);
        this.packShadowBiases(
            shadowResources.pointBiases,
            MAX_POINT_LIGHTS,
            SHADOW_POINT_BIASES_VEC4
        );
        this.#frameFloats.set(shadowResources.pointMatrices, SHADOW_POINT_MATRICES_VEC4 * 4);
    }

    private packShadowBiases(source: Float32Array, count: number, targetVec4: number): void {
        for (let index = 0; index < count; index += 1) {
            const sourceOffset = index * 2;
            const targetOffset = (targetVec4 + index) * 4;
            this.#frameFloats[targetOffset] = source[sourceOffset] ?? 0;
            this.#frameFloats[targetOffset + 1] = source[sourceOffset + 1] ?? 0;
        }
    }

    private packLight(
        light: PointLight | SpotLight | DirectionalLight | AreaLight,
        camera: Camera,
        shadowResources: Readonly<RenderPipelineShadowResources> | null
    ): void {
        if (this.#lightCount >= this.#options.maxLights) {
            this.#droppedLightCount++;
            return;
        }
        const global = light instanceof DirectionalLight || light instanceof AreaLight;
        const target = global ? this.#directionalLightFloats : this.#localLightFloats;
        const targetUInts = global ? this.#directionalLightUInts : this.#localLightUInts;
        const lightIndex = global ? this.#directionalLightCount : this.#localLightCount;
        const base = lightIndex * LIGHT_RECORD_FLOATS;
        let type = 0;
        let range = light.range;
        let inner = 1;
        let outer = -1;
        camera.getModelViewMatrix(light, this.#tempMatrix).getTranslation(this.#tempVector);
        const positionX = this.#tempVector.x;
        const positionY = this.#tempVector.y;
        const positionZ = this.#tempVector.z;
        if (light instanceof DirectionalLight) {
            type = 2;
            range = this.cameraFar(camera);
            this.#tempVector.copy(light.getViewDirection(camera));
        } else if (light instanceof AreaLight) {
            type = 3;
            range = this.cameraFar(camera);
            this.#tempVector.set(0, 0, 0);
        } else if (light instanceof SpotLight) {
            type = 1;
            inner = light.cutoffCos;
            outer = light.outerCutoffCos;
            this.#tempVector.copy(light.getViewDirection(camera));
        } else {
            this.#tempVector.set(0, 0, 0);
        }
        range ||= this.cameraFar(camera);
        target[base] = positionX;
        target[base + 1] = positionY;
        target[base + 2] = positionZ;
        target[base + 3] = range;
        const color = light.getRealColor();
        target[base + 4] = color.r;
        target[base + 5] = color.g;
        target[base + 6] = color.b;
        target[base + 7] = type;
        target[base + 8] = this.#tempVector.x;
        target[base + 9] = this.#tempVector.y;
        target[base + 10] = this.#tempVector.z;
        target[base + 11] = outer;
        target[base + 12] = light.constantAttenuation;
        target[base + 13] = light.linearAttenuation;
        target[base + 14] = light.quadraticAttenuation;
        target[base + 15] = inner;
        let shadowKind = 0;
        let shadowIndex = 0;
        if (shadowResources !== null && !(light instanceof AreaLight) && light.shadow !== null) {
            if (light instanceof DirectionalLight) {
                shadowIndex = shadowResources.directionalLights.indexOf(light);
                if (shadowIndex >= 0 && shadowIndex < shadowResources.directionalShadowCount) {
                    shadowKind = 1;
                }
            } else if (light instanceof SpotLight) {
                shadowIndex = shadowResources.spotLights.indexOf(light);
                if (shadowIndex >= 0 && shadowIndex < shadowResources.spotShadowCount) {
                    shadowKind = 2;
                }
            } else {
                shadowIndex = shadowResources.pointLights.indexOf(light);
                if (shadowIndex >= 0 && shadowIndex < shadowResources.pointShadowCount) {
                    shadowKind = 3;
                }
            }
        }
        target[base + 16] = shadowKind;
        target[base + 17] = shadowKind === 0 ? 0 : shadowIndex;
        targetUInts[base + 18] = light.lightLayerMask;
        const cookie = light instanceof SpotLight ? light.cookie : null;
        const iesProfile = light instanceof SpotLight ? light.iesProfile : null;
        targetUInts[base + 19] =
            (cookie === null ? 0 : LIGHT_COOKIE_FLAG) | (iesProfile === null ? 0 : LIGHT_IES_FLAG);
        if (light instanceof AreaLight) {
            this.#tempMatrix.getRotation(this.#tempQuaternion);
            this.#tempMatrix.fromQuat(this.#tempQuaternion);
            this.#tempVector.set(light.width * 0.5, 0, 0).transformMat4(this.#tempMatrix);
            target[base + 20] = this.#tempVector.x;
            target[base + 21] = this.#tempVector.y;
            target[base + 22] = this.#tempVector.z;
            target[base + 23] = 0;
            this.#tempVector.set(0, light.height * 0.5, 0).transformMat4(this.#tempMatrix);
            target[base + 24] = this.#tempVector.x;
            target[base + 25] = this.#tempVector.y;
            target[base + 26] = this.#tempVector.z;
            target[base + 27] = 0;
        } else if (light instanceof SpotLight) {
            target[base + 20] = cookie?.scale[0] ?? 1;
            target[base + 21] = cookie?.scale[1] ?? 1;
            target[base + 22] = cookie?.offset[0] ?? 0;
            target[base + 23] = cookie?.offset[1] ?? 0;
            target[base + 24] = cookie?.intensity ?? 1;
            target[base + 25] = cookie?.softness ?? 0.1;
            target[base + 26] = iesProfile?.intensity ?? 1;
            target[base + 27] = iesProfile?.exponent ?? 1;
        } else {
            target.fill(0, base + 20, base + LIGHT_RECORD_FLOATS);
        }
        if (global) this.#directionalLightCount++;
        else this.#localLightCount++;
        this.#lightCount++;
    }

    private syncGeometryDatabases(context: RenderPipelineContext): void {
        for (const bucket of this.#physicalBuckets) {
            if (this.#logicalGPUCompatible[bucket.logicalIndex] !== 1) continue;
            this.syncGeometryStream(context, bucket.positionSource, bucket.position);
            this.syncGeometryStream(context, bucket.normalSource, bucket.normal);
            this.syncGeometryStream(context, bucket.indexSource, bucket.index);
            this.syncGeometryStream(context, bucket.uv0Source, bucket.uv0);
            this.syncGeometryStream(context, bucket.uv1Source, bucket.uv1);
            this.syncGeometryStream(context, bucket.tangent0Source, bucket.tangent0);
            this.syncGeometryStream(context, bucket.tangent1Source, bucket.tangent1);
        }
    }

    private syncGeometryStream(
        context: RenderPipelineContext,
        source: GeometryData | null,
        buffer: StorageBuffer | null
    ): void {
        if (!source || !buffer || this.#streamRevisions.get(buffer) === source.revision) return;
        this.#occludersChanged = true;
        const data = alignedGeometryBytes(source.data);
        if (data.byteLength !== buffer.byteLength)
            throw new RangeError(
                'GPU Scene geometry stream size changes require pipeline recreation'
            );
        context.writeStorageBuffer(buffer, 0, data);
        // StorageBuffer retains the new CPU bytes and outstanding upload through a discarded frame.
        this.#streamRevisions.set(buffer, source.revision);
    }

    private packFrame(
        context: RenderPipelineContext,
        renderWidth: number,
        renderHeight: number
    ): Readonly<{
        tilesX: number;
        tilesY: number;
        clusterCount: number;
        historyValid: boolean;
    }> {
        const camera = context.camera;
        const near = camera instanceof PerspectiveCamera ? camera.near : 0.1;
        const far = this.cameraFar(camera);
        const tilesX = Math.ceil(renderWidth / this.#options.tileSize);
        const tilesY = Math.ceil(renderHeight / this.#options.tileSize);
        const clusterCount = tilesX * tilesY * this.#options.zSlices;
        matrixElements(camera.jitteredViewProjectionMatrix, this.#frameFloats, 0);
        const cameraRevision = getTransformHistoryRevision(camera);
        const cameraHistoryValid =
            this.#committedCamera === camera &&
            this.#committedCameraRevision === cameraRevision &&
            this.#committedCameraSubmission === this.#submissionIndex;
        const previousViewProjection = cameraHistoryValid
            ? this.#committedRasterCameraMatrix
            : camera.jitteredViewProjectionMatrix.elements;
        const previousView = cameraHistoryValid
            ? this.#committedViewMatrix
            : camera.viewMatrix.elements;
        const previousProjection = cameraHistoryValid
            ? this.#committedProjectionMatrix
            : camera.projectionMatrix.elements;
        for (let index = 0; index < 16; index += 1) {
            this.#frameFloats[16 + index] = previousViewProjection[index] ?? 0;
            this.#frameFloats[64 + index] = previousView[index] ?? 0;
            this.#frameFloats[80 + index] = previousProjection[index] ?? 0;
        }
        matrixElements(camera.viewMatrix, this.#frameFloats, 32);
        matrixElements(camera.projectionMatrix, this.#frameFloats, 48);
        this.#frameFloats[96] = context.viewport[0];
        this.#frameFloats[97] = context.viewport[1];
        this.#frameFloats[98] = renderWidth;
        this.#frameFloats[99] = renderHeight;
        this.#frameFloats[100] = near;
        this.#frameFloats[101] = far;
        this.#frameFloats[102] = Math.log(far / near);
        this.#frameFloats[103] = camera.depthMode === 'reversed' ? 1 : 0;
        const cameraOcclusionStable =
            !this.#occludersChanged &&
            cameraHistoryValid &&
            !arraysDiffer(this.#committedViewMatrix, camera.viewMatrix.elements) &&
            !arraysDiffer(this.#committedProjectionMatrix, camera.projectionMatrix.elements) &&
            !arrayRangeDiffers(this.#committedDepth, this.#frameFloats, 100);
        const previousDepth = cameraHistoryValid ? this.#committedDepth : this.#frameFloats;
        const previousDepthOffset = cameraHistoryValid ? 0 : 100;
        for (let index = 0; index < 4; index += 1) {
            this.#frameFloats[104 + index] = previousDepth[previousDepthOffset + index] ?? 0;
            this.#stagedDepth[index] = this.#frameFloats[100 + index] ?? 0;
        }
        this.#frameUInts[108] = tilesX;
        this.#frameUInts[109] = tilesY;
        this.#frameUInts[110] = this.#options.zSlices;
        this.#frameUInts[111] = this.#options.tileSize;
        this.#frameUInts[112] = this.#activeObjectHighWater;
        this.#frameUInts[113] = this.#physicalBuckets.length;
        this.#frameUInts[114] = this.#options.maxLightIndices;
        this.#frameUInts[115] = this.#lightCount;
        this.#frameUInts[116] = this.#visibleBucketCapacity;
        this.#frameUInts[117] = this.#options.maxLightsPerCluster;
        this.#frameUInts[118] =
            cameraOcclusionStable && this.#options.hiZ && !this.#hiZDamage.full
                ? this.#hiZDamage.active
                    ? 2
                    : 1
                : 0;
        this.#frameUInts[119] = camera.visibility >>> 0;
        this.#frameUInts[120] = this.#directionalLightCount;
        this.#frameUInts[121] = this.#localLightCount;
        this.#frameUInts[122] = cameraHistoryValid ? 1 : 0;
        // Opaque tile bounds cannot reject light clusters occupied only by transparent surfaces.
        this.#frameUInts[123] =
            this.#volumetricLighting !== null ||
            this.#clusteredTransparentObjectCount !== 0 ||
            this.#weightedPBRMeshes.length !== 0
                ? 1
                : 0;
        this.#frameFloats[124] = Math.min(this.#frameFloats[124] ?? 0, 4);
        this.#frameFloats[125] = Math.min(this.#frameFloats[125] ?? 0, 4);
        this.#frameFloats[126] = Math.min(this.#frameFloats[126] ?? 0, 4);
        this.#frameFloats[127] = this.#frameSerial % 32;
        const outputMapping = FRAME_OUTPUT_MAPPING_VEC4 * 4;
        this.#frameFloats[outputMapping] = context.output.width;
        this.#frameFloats[outputMapping + 1] = context.output.height;
        this.#frameFloats[outputMapping + 2] = renderWidth / context.output.width;
        this.#frameFloats[outputMapping + 3] = renderHeight / context.output.height;
        matrixElements(camera.viewProjectionMatrix, this.#stagedCameraMatrix, 0);
        matrixElements(camera.jitteredViewProjectionMatrix, this.#stagedRasterCameraMatrix, 0);
        matrixElements(camera.viewMatrix, this.#stagedViewMatrix, 0);
        matrixElements(camera.projectionMatrix, this.#stagedProjectionMatrix, 0);
        this.#pendingCamera = camera;
        this.#pendingCameraRevision = cameraRevision;
        if (!cameraHistoryValid) {
            for (const key of this.#hizKeys) context.graph.invalidateHistoryTexture(key);
        }
        return Object.freeze({ tilesX, tilesY, clusterCount, historyValid: cameraHistoryValid });
    }

    private cameraFar(camera: Camera): number {
        const far = camera instanceof PerspectiveCamera ? camera.far : 1000;
        return (
            far ?? Math.max(camera instanceof PerspectiveCamera ? camera.near : 0.1, 0.1) * 100_000
        );
    }

    private acquireHiZ(context: RenderPipelineContext): Readonly<{
        valid: boolean;
        readonly previous: readonly RenderGraphTextureHandle[];
        readonly current: readonly RenderGraphTextureHandle[];
    }> {
        if (!this.#options.hiZ) {
            this.#hiZValid = false;
            return Object.freeze({
                valid: false,
                previous: Object.freeze([]),
                current: Object.freeze([])
            });
        }
        const previous: RenderGraphTextureHandle[] = [];
        const current: RenderGraphTextureHandle[] = [];
        let valid = true;
        for (let index = 0; index < this.#options.hiZLevelCount; index += 1) {
            const key = this.#hizKeys[index];
            const descriptor = this.#hizDescriptors[index];
            if (key === undefined || descriptor === undefined) {
                throw new Error('GPU Scene Hi-Z history configuration is incomplete');
            }
            const history = context.graph.acquireHistoryTexture(key, descriptor);
            current.push(history.current);
            valid &&= history.valid;
            if (history.valid) previous.push(history.history());
        }
        const cameraValid = this.#frameUInts[118] !== 0;
        this.#hiZValid = valid && cameraValid && !this.#meshletGeometryChanged;
        return Object.freeze({
            valid: this.#hiZValid,
            previous: Object.freeze(previous),
            current: Object.freeze(current)
        });
    }

    private recordVirtualShadowPages(
        context: RenderPipelineContext,
        resources: Readonly<VirtualShadowFrameResources>,
        objects: RenderGraphBufferHandle,
        materials: RenderGraphBufferHandle
    ): void {
        const settings = this.#options.virtualShadows;
        const clearPass = this.#virtualShadowClearPass;
        if (settings === null || clearPass === null) return;
        const batch = context.acquirePassParameters(this.#virtualShadowBatchPool);
        const depthAttachment: RenderPipelineDepthStencilAttachment = {
            texture: resources.atlas,
            depthLoadOp: resources.clearAtlas ? 'clear' : 'load',
            depthStoreOp: 'store',
            depthClearValue: depthClearValue(context.camera.depthMode)
        };
        batch.depthStencilAttachment = depthAttachment;
        for (let page = 0; page < settings.physicalPageCount; page += 1) {
            const physicalRange = virtualShadowPhysicalPageRange(page);
            const clear = context.acquirePassParameters(this.#virtualShadowClearPool);
            clear.setBuffer(0, resources.clipmapData);
            clear.setBufferRange(
                1,
                resources.physicalPages,
                physicalRange.byteOffset,
                physicalRange.byteLength
            );
            clear.draw.buffer = resources.clearIndirectArguments;
            clear.draw.byteOffset = virtualShadowClearIndirectOffset(page);
            clear.depthStencilAttachment = depthAttachment;
            batch.add(clearPass, clear);
            for (
                let bucketIndex = 0;
                bucketIndex < this.#physicalBuckets.length;
                bucketIndex += 1
            ) {
                const bucket = this.#physicalBuckets[bucketIndex];
                const virtualShadowPass = bucket?.virtualShadowPass ?? null;
                if (bucket === undefined || virtualShadowPass === null) continue;
                const variant = bucket.materialVariant;
                const coverage = coverageTextures(variant);
                const parameters = context.acquirePassParameters(this.#virtualShadowDrawPool);
                parameters.configure(virtualShadowPass.vertexLayouts.length, coverage.length);
                parameters.configureStorageBufferCount(
                    (variant.coverageMode === 'mask' ? 6 : 5) + (bucket.meshlet === null ? 0 : 1)
                );
                parameters.setBuffer(0, resources.clipmapData);
                parameters.setBufferRange(
                    1,
                    resources.physicalPages,
                    physicalRange.byteOffset,
                    physicalRange.byteLength
                );
                parameters.setBuffer(2, objects);
                parameters.setBuffer(3, resources.visibleIndices);
                const offsetRange = virtualShadowBucketOffsetRange(
                    page,
                    bucketIndex,
                    this.#physicalBuckets.length
                );
                parameters.setBufferRange(
                    4,
                    resources.visibleBucketOffsets,
                    offsetRange.byteOffset,
                    offsetRange.byteLength
                );
                if (variant.coverageMode === 'mask') parameters.setBuffer(5, materials);
                if (bucket.meshlet === null)
                    parameters.setVertexBuffer(
                        0,
                        context.graph.importStorageBuffer(bucket.position)
                    );
                let vertexSlot = 1;
                if (coverage.some(binding => binding.uv === 0)) {
                    if (bucket.uv0 === null) {
                        throw new Error('Virtual shadow UV0 buffer is unavailable');
                    }
                    if (bucket.meshlet === null)
                        parameters.setVertexBuffer(
                            vertexSlot++,
                            context.graph.importStorageBuffer(bucket.uv0)
                        );
                }
                if (coverage.some(binding => binding.uv === 1)) {
                    if (bucket.uv1 === null) {
                        throw new Error('Virtual shadow UV1 buffer is unavailable');
                    }
                    if (bucket.meshlet === null)
                        parameters.setVertexBuffer(
                            vertexSlot,
                            context.graph.importStorageBuffer(bucket.uv1)
                        );
                }
                for (let textureIndex = 0; textureIndex < coverage.length; textureIndex += 1) {
                    const texture = coverage[textureIndex]?.texture;
                    if (texture === undefined) continue;
                    parameters.setTexture(textureIndex, context.graph.importTexture(texture));
                    parameters.samplers[textureIndex] = this.samplerFor(texture);
                }
                parameters.indexBuffer.buffer = context.graph.importStorageBuffer(bucket.index);
                parameters.draw.buffer = resources.shadowIndirectArguments;
                parameters.draw.byteOffset = virtualShadowIndirectOffset(
                    page,
                    bucketIndex,
                    this.#physicalBuckets.length
                );
                parameters.depthStencilAttachment = depthAttachment;
                bucket.meshlet?.configureVirtualShadowDraw(context, parameters, page);
                batch.add(virtualShadowPass, parameters);
            }
        }
        context.graph.addPass(this.#virtualShadowBatchPass, batch);
    }

    /**
     * Cull registered rigid shadow casters per dirty atlas slice and append fixed-bucket indirect
     * draws after the shared fallback/clear pass. The visible count remains GPU-only.
     */
    private recordGPUShadows(
        context: RenderPipelineContext,
        shadows: Readonly<RenderPipelineShadowResources>
    ): void {
        let highestSlice = 0;
        let pageWorkIndex = 0;
        for (const region of shadows.pageRegions) {
            const slice = shadows.slices[region.slicePhysicalIndex];
            if (slice === undefined) throw new Error('GPU shadow page references a missing slice');
            highestSlice = Math.max(highestSlice, slice.physicalIndex + 1);
            this.packShadowSliceFrame(slice, context.camera.visibility >>> 0);
        }
        if (highestSlice === 0) return;
        context.writeStorageBuffer(
            this.#shadowFrameData,
            0,
            new Uint8Array(this.#shadowFrameBytes, 0, highestSlice * SHADOW_FRAME_STRIDE_BYTES)
        );

        const shadowFrames = context.graph.importStorageBuffer(this.#shadowFrameData);
        const objects = context.graph.importStorageBuffer(this.#objects);
        const bucketData = context.graph.importStorageBuffer(this.#bucketData);
        const materials = context.graph.importStorageBuffer(this.#materialDatabase.buffer);
        const visible = context.graph.importStorageBuffer(this.#visibleIndices);
        const selected = context.graph.importStorageBuffer(this.#selectedPhysicalBuckets);
        const cursors = context.graph.importStorageBuffer(this.#visibleBucketCursors);
        const offsets = context.graph.importStorageBuffer(this.#visibleBucketOffsets);
        const indirect = context.graph.importStorageBuffer(this.#indirectArguments);
        const stats = context.graph.importStorageBuffer(this.#cullStats);

        for (const region of shadows.pageRegions) {
            const slice = shadows.slices[region.slicePhysicalIndex];
            if (slice === undefined) throw new Error('GPU shadow page references a missing slice');
            const frameOffset = slice.physicalIndex * SHADOW_FRAME_STRIDE_BYTES;
            const clear = context.acquirePassParameters(this.#clearPool);
            clear.add(stats, 0, STATS_BYTES);
            for (let index = 0; index < this.#physicalBuckets.length; index += 1) {
                clear.add(indirect, index * INDIRECT_ARGUMENT_BYTES + 4, 4);
            }
            context.graph.addPass(this.#clearPass, clear);

            const cull = context.acquirePassParameters(this.#cullPool);
            cull.setBufferRange(0, shadowFrames, frameOffset, SHADOW_FRAME_BINDING_BYTES);
            cull.setBuffer(1, objects);
            cull.setBuffer(2, bucketData);
            cull.setBuffer(3, selected);
            cull.setBuffer(4, indirect);
            cull.setBuffer(5, stats);
            cull.setDispatch(
                Math.max(1, Math.ceil(this.#activeObjectHighWater / CULL_WORKGROUP_SIZE))
            );
            context.graph.addPass(GPU_SHADOW_CULL_PASS, cull);
            for (const meshlets of this.#meshlets)
                meshlets.recordCull(context, {
                    frame: shadowFrames,
                    frameOffset,
                    frameLength: SHADOW_FRAME_BINDING_BYTES,
                    objects,
                    selected,
                    indirect,
                    visibility: null,
                    previousHiZ: [],
                    objectCount: this.#activeObjectHighWater,
                    shadow: true
                });

            const prefix = context.acquirePassParameters(this.#bucketPrefixPool);
            prefix.setBufferRange(0, shadowFrames, frameOffset, SHADOW_FRAME_BINDING_BYTES);
            prefix.setBuffer(1, indirect);
            prefix.setBuffer(2, cursors);
            prefix.setBuffer(3, offsets);
            prefix.setDispatch(1);
            context.graph.addPass(GPU_SCENE_BUCKET_PREFIX_PASS, prefix);

            const compact = context.acquirePassParameters(this.#visibleCompactPool);
            compact.setBufferRange(0, shadowFrames, frameOffset, SHADOW_FRAME_BINDING_BYTES);
            compact.setBuffer(1, selected);
            compact.setBuffer(2, cursors);
            compact.setBuffer(3, offsets);
            compact.setBuffer(4, visible);
            compact.setDispatch(
                Math.max(1, Math.ceil(this.#activeObjectHighWater / CULL_WORKGROUP_SIZE))
            );
            context.graph.addPass(GPU_SCENE_VISIBLE_COMPACT_PASS, compact);

            const depthAttachment: RenderPipelineDepthStencilAttachment = {
                texture: shadows.atlas,
                depthLoadOp: 'load',
                depthStoreOp: 'store',
                depthClearValue: depthClearValue(shadows.depthMode)
            };
            const batch = context.acquirePassParameters(this.#shadowBatchPool);
            batch.depthStencilAttachment = depthAttachment;
            batch.viewport = slice.viewport;
            let scissor = this.#shadowPageScissors[pageWorkIndex];
            if (scissor === undefined) {
                scissor = [0, 0, 0, 0];
                this.#shadowPageScissors[pageWorkIndex] = scissor;
            }
            scissor[0] = region.x;
            scissor[1] = region.y;
            scissor[2] = region.width;
            scissor[3] = region.height;
            batch.scissor = scissor;
            pageWorkIndex++;
            for (let index = 0; index < this.#physicalBuckets.length; index += 1) {
                const bucket = this.#physicalBuckets[index];
                if (bucket === undefined) continue;
                const variant = bucket.materialVariant;
                const coverage = coverageTextures(variant);
                const parameters = context.acquirePassParameters(this.#shadowDrawPool);
                parameters.configure(
                    bucket.meshlet === null ? gpuSceneDepthVertexLayouts(variant).length : 0,
                    coverage.length
                );
                parameters.configureStorageBufferCount(
                    (variant.coverageMode === 'mask' ? 5 : 4) + (bucket.meshlet === null ? 0 : 1)
                );
                parameters.setBufferRange(0, shadowFrames, frameOffset, SHADOW_FRAME_BINDING_BYTES);
                parameters.setBuffer(1, objects);
                parameters.setBuffer(2, visible);
                parameters.setBufferRange(3, offsets, index * BUCKET_OFFSET_STRIDE_BYTES, 4);
                if (variant.coverageMode === 'mask') parameters.setBuffer(4, materials);
                if (bucket.meshlet === null)
                    parameters.setVertexBuffer(
                        0,
                        context.graph.importStorageBuffer(bucket.position)
                    );
                let vertexSlot = 1;
                if (coverage.some(binding => binding.uv === 0)) {
                    if (bucket.uv0 === null) throw new Error('GPU shadow UV0 is unavailable');
                    if (bucket.meshlet === null)
                        parameters.setVertexBuffer(
                            vertexSlot++,
                            context.graph.importStorageBuffer(bucket.uv0)
                        );
                }
                if (coverage.some(binding => binding.uv === 1)) {
                    if (bucket.uv1 === null) throw new Error('GPU shadow UV1 is unavailable');
                    if (bucket.meshlet === null)
                        parameters.setVertexBuffer(
                            vertexSlot,
                            context.graph.importStorageBuffer(bucket.uv1)
                        );
                }
                for (let textureIndex = 0; textureIndex < coverage.length; textureIndex += 1) {
                    const texture = coverage[textureIndex]?.texture;
                    if (texture === undefined) continue;
                    parameters.setTexture(textureIndex, context.graph.importTexture(texture));
                    parameters.samplers[textureIndex] = this.samplerFor(texture);
                }
                parameters.indexBuffer.buffer = context.graph.importStorageBuffer(bucket.index);
                parameters.draw.buffer = indirect;
                parameters.draw.byteOffset = index * INDIRECT_ARGUMENT_BYTES;
                parameters.colorAttachments.length = 0;
                parameters.depthStencilAttachment = depthAttachment;
                bucket.meshlet?.configureDraw(context, parameters, 3);
                batch.add(bucket.shadowPass, parameters);
            }
            context.graph.addPass(this.#shadowBatchPass, batch);
        }
    }

    private packShadowSliceFrame(
        slice: RenderPipelineShadowResources['slices'][number],
        visibilityMask: number
    ): void {
        const wordOffset = slice.physicalIndex * SHADOW_FRAME_WORDS;
        this.#shadowFrameFloats.set(slice.viewProjectionMatrix, wordOffset);
        this.#shadowFrameFloats.set(slice.viewProjectionMatrix, wordOffset + 16);
        this.#shadowFrameFloats[wordOffset + 96] = slice.viewport[0];
        this.#shadowFrameFloats[wordOffset + 97] = slice.viewport[1];
        this.#shadowFrameFloats[wordOffset + 98] = slice.viewport[2];
        this.#shadowFrameFloats[wordOffset + 99] = slice.viewport[3];
        this.#shadowFrameFloats[wordOffset + 100] = slice.near;
        this.#shadowFrameFloats[wordOffset + 101] = slice.far;
        this.#shadowFrameUInts[wordOffset + 112] = this.#activeObjectHighWater;
        this.#shadowFrameUInts[wordOffset + 113] = this.#physicalBuckets.length;
        this.#shadowFrameUInts[wordOffset + 116] = this.#visibleBucketCapacity;
        this.#shadowFrameUInts[wordOffset + 119] = visibilityMask;
    }

    private recordDepthPrepass(
        context: RenderPipelineContext,
        resources: Readonly<{
            stableRaster?: boolean;
            frameBuffer: RenderGraphBufferHandle;
            objects: RenderGraphBufferHandle;
            visible: RenderGraphBufferHandle;
            visibleBucketOffsets: RenderGraphBufferHandle;
            materials: RenderGraphBufferHandle;
            indirect: RenderGraphBufferHandle;
            sceneDepth: RenderGraphTextureHandle;
            previousVisibility: RenderGraphBufferHandle | null;
            temporalMotion: RenderGraphTextureHandle | null;
            temporalReactiveMask: RenderGraphTextureHandle | null;
        }>
    ): void {
        const batch = context.acquirePassParameters(this.#depthBatchPool);
        const depthAttachment: RenderPipelineDepthStencilAttachment = {
            texture: resources.sceneDepth,
            depthLoadOp: 'clear',
            depthStoreOp: 'store',
            depthClearValue: depthClearValue(context.camera.depthMode)
        };
        batch.depthStencilAttachment = depthAttachment;
        const motionAttachment: RenderPipelineColorAttachment | null =
            resources.temporalMotion === null
                ? null
                : {
                      texture: resources.temporalMotion,
                      loadOp: 'clear',
                      storeOp: 'store',
                      clearValue: TEMPORAL_MOTION_CLEAR
                  };
        const reactiveMaskAttachment: RenderPipelineColorAttachment | null =
            resources.temporalReactiveMask === null
                ? null
                : {
                      texture: resources.temporalReactiveMask,
                      loadOp: 'clear',
                      storeOp: 'store',
                      clearValue: { r: 0, g: 0, b: 0, a: 0 }
                  };
        if (motionAttachment !== null) batch.colorAttachments[0] = motionAttachment;
        if (reactiveMaskAttachment !== null) {
            batch.colorAttachments[1] = reactiveMaskAttachment;
        }
        for (let index = 0; index < this.#physicalBuckets.length; index += 1) {
            const bucket = this.#physicalBuckets[index];
            if (bucket === undefined) continue;
            const depthPass =
                resources.stableRaster === true ? bucket.shadowPass : bucket.depthPass;
            const variant = bucket.materialVariant;
            const masked = variant.coverageMode === 'mask';
            const maskedTextures = masked ? coverageTextures(variant) : [];
            const parameters = context.acquirePassParameters(this.#depthDrawPool);
            parameters.configure(
                bucket.meshlet === null ? gpuSceneDepthVertexLayouts(variant).length : 0,
                maskedTextures.length
            );
            parameters.configureStorageBufferCount(
                (resources.temporalMotion !== null ? 6 : masked ? 5 : 4) +
                    (bucket.meshlet === null ? 0 : 1)
            );
            parameters.setBuffer(0, resources.frameBuffer);
            parameters.setBuffer(1, resources.objects);
            parameters.setBuffer(2, resources.visible);
            parameters.setBufferRange(
                3,
                resources.visibleBucketOffsets,
                index * BUCKET_OFFSET_STRIDE_BYTES,
                4
            );
            if (resources.temporalMotion !== null) {
                if (resources.previousVisibility === null) {
                    throw new Error('GPU Scene temporal visibility history is unavailable');
                }
                parameters.setBuffer(4, resources.materials);
                parameters.setBuffer(5, resources.previousVisibility);
            } else if (masked) {
                parameters.setBuffer(4, resources.materials);
            }
            if (bucket.meshlet === null)
                parameters.setVertexBuffer(0, context.graph.importStorageBuffer(bucket.position));
            if (masked) {
                let vertexSlot = 1;
                if (maskedTextures.some(binding => binding.uv === 0)) {
                    if (bucket.uv0 === null) throw new Error('GPU Scene mask UV0 is unavailable');
                    if (bucket.meshlet === null)
                        parameters.setVertexBuffer(
                            vertexSlot++,
                            context.graph.importStorageBuffer(bucket.uv0)
                        );
                }
                if (maskedTextures.some(binding => binding.uv === 1)) {
                    if (bucket.uv1 === null) throw new Error('GPU Scene mask UV1 is unavailable');
                    if (bucket.meshlet === null)
                        parameters.setVertexBuffer(
                            vertexSlot,
                            context.graph.importStorageBuffer(bucket.uv1)
                        );
                }
                for (
                    let textureIndex = 0;
                    textureIndex < maskedTextures.length;
                    textureIndex += 1
                ) {
                    const texture = maskedTextures[textureIndex]?.texture;
                    if (texture === undefined) continue;
                    parameters.setTexture(textureIndex, context.graph.importTexture(texture));
                    parameters.samplers[textureIndex] = this.samplerFor(texture);
                }
            }
            parameters.indexBuffer.buffer = context.graph.importStorageBuffer(bucket.index);
            parameters.draw.buffer = resources.indirect;
            parameters.draw.byteOffset = index * INDIRECT_ARGUMENT_BYTES;
            parameters.colorAttachments.length = motionAttachment === null ? 0 : 2;
            if (motionAttachment !== null) parameters.colorAttachments[0] = motionAttachment;
            if (reactiveMaskAttachment !== null) {
                parameters.colorAttachments[1] = reactiveMaskAttachment;
            }
            parameters.depthStencilAttachment = depthAttachment;
            bucket.meshlet?.configureDraw(context, parameters, 3);
            batch.add(depthPass, parameters);
        }
        context.graph.addPass(
            resources.stableRaster === true ? this.#stableDepthBatchPass : this.#depthBatchPass,
            batch
        );
    }

    private recordCurrentHiZ(
        context: RenderPipelineContext,
        frameBuffer: RenderGraphBufferHandle,
        sceneDepth: RenderGraphTextureHandle,
        current: readonly RenderGraphTextureHandle[],
        renderWidth: number,
        renderHeight: number
    ): void {
        if (!this.#options.hiZ) return;
        let source: RenderGraphTextureAccessHandle = sceneDepth;
        for (let index = 0; index < this.#options.hiZLevelCount; index += 1) {
            const destination = current[index];
            if (destination === undefined)
                throw new Error('GPU Scene Hi-Z current slot is missing');
            const parameters = context.acquirePassParameters(this.#hizPool);
            parameters.setBuffer(0, frameBuffer);
            parameters.setTexture(0, source);
            parameters.setTexture(1, destination);
            parameters.setDispatch(
                Math.max(1, Math.ceil(renderWidth / 2 ** (index + 1) / 8)),
                Math.max(1, Math.ceil(renderHeight / 2 ** (index + 1) / 8))
            );
            context.graph.addPass(
                index === 0 ? HIZ_DEPTH_REDUCE_PASS : HIZ_FLOAT_REDUCE_PASS,
                parameters
            );
            source = destination;
        }
    }

    private recordClusterAllocation(
        context: RenderPipelineContext,
        resources: Readonly<{
            frame: Readonly<{ tilesX: number; tilesY: number; clusterCount: number }>;
            frameBuffer: RenderGraphBufferHandle;
            lights: RenderGraphBufferHandle;
            sceneDepth: RenderGraphTextureHandle;
            clusterGrid: RenderGraphBufferHandle;
            clusterIndices: RenderGraphBufferHandle;
            clusterStats: RenderGraphBufferHandle;
        }>
    ): void {
        const blockCount = Math.ceil(resources.frame.clusterCount / PREFIX_WORKGROUP_SIZE);
        if (this.#localLightCount === 0) {
            const empty = context.acquirePassParameters(this.#emptyClusterPool);
            empty.setBuffer(0, resources.frameBuffer);
            empty.setBuffer(1, resources.clusterGrid);
            empty.setBuffer(2, resources.clusterStats);
            empty.setDispatch(blockCount);
            context.graph.addPass(CLUSTER_EMPTY_GRID_PASS, empty);
            return;
        }
        const tileDepthBounds = context.graph.importStorageBuffer(this.#tileDepthBounds);
        const clusterCounts = context.graph.importStorageBuffer(this.#clusterCounts);
        const clusterBlockSums = context.graph.importStorageBuffer(this.#clusterBlockSums);
        const clusterBlockOffsets = context.graph.importStorageBuffer(this.#clusterBlockOffsets);
        const depth = context.acquirePassParameters(this.#clusterDepthPool);
        depth.setBuffer(0, resources.frameBuffer);
        depth.setBuffer(1, tileDepthBounds);
        depth.setTexture(0, resources.sceneDepth);
        depth.setDispatch(resources.frame.tilesX, resources.frame.tilesY);
        context.graph.addPass(CLUSTER_DEPTH_BOUNDS_PASS, depth);

        const count = context.acquirePassParameters(this.#clusterCountPool);
        count.setBuffer(0, resources.frameBuffer);
        count.setBuffer(1, resources.lights);
        count.setBuffer(2, tileDepthBounds);
        count.setBuffer(3, clusterCounts);
        count.setDispatch(Math.max(1, Math.ceil(this.#localLightCount / CULL_WORKGROUP_SIZE)));
        context.graph.addPass(CLUSTER_LIGHT_COUNT_PASS, count);

        const blockScan = context.acquirePassParameters(this.#clusterBlockScanPool);
        blockScan.setBuffer(0, resources.frameBuffer);
        blockScan.setBuffer(1, clusterCounts);
        blockScan.setBuffer(2, resources.clusterGrid);
        blockScan.setBuffer(3, clusterBlockSums);
        blockScan.setDispatch(blockCount);
        context.graph.addPass(CLUSTER_BLOCK_SCAN_PASS, blockScan);

        const blockPrefix = context.acquirePassParameters(this.#clusterBlockPrefixPool);
        blockPrefix.setBuffer(0, resources.frameBuffer);
        blockPrefix.setBuffer(1, clusterBlockSums);
        blockPrefix.setBuffer(2, clusterBlockOffsets);
        blockPrefix.setBuffer(3, resources.clusterStats);
        blockPrefix.setDispatch(1);
        context.graph.addPass(CLUSTER_BLOCK_PREFIX_PASS, blockPrefix);

        const finalize = context.acquirePassParameters(this.#clusterPrefixFinalizePool);
        finalize.setBuffer(0, resources.frameBuffer);
        finalize.setBuffer(1, clusterCounts);
        finalize.setBuffer(2, resources.clusterGrid);
        finalize.setBuffer(3, clusterBlockOffsets);
        finalize.setBuffer(4, resources.clusterStats);
        finalize.setBuffer(5, resources.clusterIndices);
        finalize.setDispatch(blockCount);
        context.graph.addPass(CLUSTER_PREFIX_FINALIZE_PASS, finalize);

        const write = context.acquirePassParameters(this.#clusterWritePool);
        write.setBuffer(0, resources.frameBuffer);
        write.setBuffer(1, resources.lights);
        write.setBuffer(2, tileDepthBounds);
        write.setBuffer(3, resources.clusterGrid);
        write.setBuffer(4, resources.clusterIndices);
        write.setDispatch(Math.max(1, Math.ceil(this.#localLightCount / CULL_WORKGROUP_SIZE)));
        context.graph.addPass(CLUSTER_LIGHT_WRITE_PASS, write);
    }

    private recordGPUMaterialAttributes(
        context: RenderPipelineContext,
        resources: Readonly<{
            frameBuffer: RenderGraphBufferHandle;
            objects: RenderGraphBufferHandle;
            visible: RenderGraphBufferHandle;
            visibleBucketOffsets: RenderGraphBufferHandle;
            materials: RenderGraphBufferHandle;
            indirect: RenderGraphBufferHandle;
            sceneDepth: RenderGraphTextureHandle;
            materialAttributes: RenderGraphTextureHandle;
            reflectionResponse: RenderGraphTextureHandle | null;
            fallbackSpecular: RenderGraphTextureHandle | null;
        }>
    ): void {
        const batch = context.acquirePassParameters(this.#materialAttributesBatchPool);
        const colorAttachment: RenderPipelineColorAttachment = {
            texture: resources.materialAttributes,
            loadOp: 'clear',
            storeOp: 'store',
            clearValue: { r: 0.5, g: 0.5, b: 1, a: 0 }
        };
        if ((resources.reflectionResponse === null) !== (resources.fallbackSpecular === null)) {
            throw new Error('GPU Scene reflection material targets are incomplete');
        }
        const reflectionResponseAttachment: RenderPipelineColorAttachment | null =
            resources.reflectionResponse === null
                ? null
                : {
                      texture: resources.reflectionResponse,
                      loadOp: 'clear',
                      storeOp: 'store',
                      clearValue: { r: 0, g: 0, b: 0, a: 0 }
                  };
        const fallbackSpecularAttachment: RenderPipelineColorAttachment | null =
            resources.fallbackSpecular === null
                ? null
                : {
                      texture: resources.fallbackSpecular,
                      loadOp: 'clear',
                      storeOp: 'store',
                      clearValue: { r: 0, g: 0, b: 0, a: 0 }
                  };
        const depthAttachment: RenderPipelineDepthStencilAttachment = {
            texture: resources.sceneDepth,
            depthReadOnly: true
        };
        batch.colorAttachments[0] = colorAttachment;
        if (reflectionResponseAttachment !== null && fallbackSpecularAttachment !== null) {
            batch.colorAttachments[1] = reflectionResponseAttachment;
            batch.colorAttachments[2] = fallbackSpecularAttachment;
        }
        batch.depthStencilAttachment = depthAttachment;
        for (let index = 0; index < this.#physicalBuckets.length; index += 1) {
            const bucket = this.#physicalBuckets[index];
            if (bucket === undefined) continue;
            const attributesPass = bucket.materialAttributesPass;
            if (attributesPass === null) continue;
            const variant = bucket.materialVariant;
            const parameters = context.acquirePassParameters(this.#materialAttributesDrawPool);
            parameters.configure(
                bucket.meshlet === null ? gpuSceneVertexLayouts(variant).length : 0,
                variant.textures.length
            );
            parameters.configureStorageBufferCount(5 + (bucket.meshlet === null ? 0 : 1));
            parameters.setBuffer(0, resources.frameBuffer);
            parameters.setBuffer(1, resources.objects);
            parameters.setBuffer(2, resources.visible);
            parameters.setBuffer(3, resources.materials);
            parameters.setBufferRange(
                4,
                resources.visibleBucketOffsets,
                index * BUCKET_OFFSET_STRIDE_BYTES,
                4
            );
            if (bucket.meshlet === null)
                parameters.setVertexBuffer(0, context.graph.importStorageBuffer(bucket.position));
            if (bucket.meshlet === null)
                parameters.setVertexBuffer(1, context.graph.importStorageBuffer(bucket.normal));
            let vertexSlot = 2;
            if (variant.usesUV0) {
                if (bucket.uv0 === null) throw new Error('GPU Scene UV0 buffer is unavailable');
                if (bucket.meshlet === null)
                    parameters.setVertexBuffer(
                        vertexSlot++,
                        context.graph.importStorageBuffer(bucket.uv0)
                    );
            }
            if (variant.usesUV1) {
                if (bucket.uv1 === null) throw new Error('GPU Scene UV1 buffer is unavailable');
                if (bucket.meshlet === null)
                    parameters.setVertexBuffer(
                        vertexSlot++,
                        context.graph.importStorageBuffer(bucket.uv1)
                    );
            }
            if (variant.normalUV !== null) {
                const tangent = variant.normalUV === 0 ? bucket.tangent0 : bucket.tangent1;
                if (tangent === null) throw new Error('GPU Scene tangent buffer is unavailable');
                if (bucket.meshlet === null)
                    parameters.setVertexBuffer(
                        vertexSlot,
                        context.graph.importStorageBuffer(tangent)
                    );
            }
            for (let textureIndex = 0; textureIndex < variant.textures.length; textureIndex += 1) {
                const texture = variant.textures[textureIndex]?.texture;
                if (texture === undefined) continue;
                parameters.setTexture(textureIndex, context.graph.importTexture(texture));
                parameters.samplers[textureIndex] = this.samplerFor(texture);
            }
            parameters.indexBuffer.buffer = context.graph.importStorageBuffer(bucket.index);
            parameters.draw.buffer = resources.indirect;
            parameters.draw.byteOffset = index * INDIRECT_ARGUMENT_BYTES;
            parameters.colorAttachments.length = reflectionResponseAttachment === null ? 1 : 3;
            parameters.colorAttachments[0] = colorAttachment;
            if (reflectionResponseAttachment !== null && fallbackSpecularAttachment !== null) {
                parameters.colorAttachments[1] = reflectionResponseAttachment;
                parameters.colorAttachments[2] = fallbackSpecularAttachment;
            }
            parameters.depthStencilAttachment = depthAttachment;
            bucket.meshlet?.configureDraw(context, parameters, 4);
            batch.add(attributesPass, parameters);
        }
        context.graph.addPass(this.#materialAttributesBatchPass, batch);
    }

    private recordColorPasses(
        context: RenderPipelineContext,
        resources: Readonly<{
            frameBuffer: RenderGraphBufferHandle;
            objects: RenderGraphBufferHandle;
            visible: RenderGraphBufferHandle;
            visibleBucketOffsets: RenderGraphBufferHandle;
            materials: RenderGraphBufferHandle;
            lights: RenderGraphBufferHandle;
            clusterGrid: RenderGraphBufferHandle;
            clusterIndices: RenderGraphBufferHandle;
            indirect: RenderGraphBufferHandle;
            sceneColor: RenderGraphTextureHandle;
            sceneDepth: RenderGraphTextureHandle;
            materialAttributes: RenderGraphTextureHandle | null;
            reflectionResponse: RenderGraphTextureHandle | null;
            fallbackSpecular: RenderGraphTextureHandle | null;
            ambientOcclusion: RenderGraphTextureHandle | null;
            cloudShadow: RenderGraphTextureHandle | null;
            shadowResources: Readonly<RenderPipelineShadowResources> | null;
            virtualShadowResources: Readonly<VirtualShadowFrameResources> | null;
        }>,
        giSurfaceAlbedo: RenderGraphTextureHandle | null = null
    ): void {
        const batch = context.acquirePassParameters(this.#colorBatchPool);
        const albedoAttachment: RenderPipelineColorAttachment | null =
            giSurfaceAlbedo === null
                ? null
                : {
                      texture: giSurfaceAlbedo,
                      loadOp: 'clear',
                      storeOp: 'store',
                      clearValue: { r: 0, g: 0, b: 0, a: 0 }
                  };
        const colorAttachment: RenderPipelineColorAttachment = {
            texture: resources.sceneColor,
            loadOp: 'clear',
            storeOp: 'store',
            clearValue: albedoAttachment === null ? context.clearColor : { r: 0, g: 0, b: 0, a: 0 }
        };
        const materialAttributesAttachment: RenderPipelineColorAttachment | null =
            resources.materialAttributes === null
                ? null
                : {
                      texture: resources.materialAttributes,
                      loadOp: 'clear',
                      storeOp: 'store',
                      clearValue: { r: 0.5, g: 0.5, b: 1, a: 0 }
                  };
        if ((resources.reflectionResponse === null) !== (resources.fallbackSpecular === null)) {
            throw new Error('Clustered PBR reflection material targets are incomplete');
        }
        const reflectionResponseAttachment: RenderPipelineColorAttachment | null =
            resources.reflectionResponse === null
                ? null
                : {
                      texture: resources.reflectionResponse,
                      loadOp: 'clear',
                      storeOp: 'store',
                      clearValue: { r: 0, g: 0, b: 0, a: 0 }
                  };
        const fallbackSpecularAttachment: RenderPipelineColorAttachment | null =
            resources.fallbackSpecular === null
                ? null
                : {
                      texture: resources.fallbackSpecular,
                      loadOp: 'clear',
                      storeOp: 'store',
                      clearValue: { r: 0, g: 0, b: 0, a: 0 }
                  };
        const depthAttachment: RenderPipelineDepthStencilAttachment = {
            texture: resources.sceneDepth,
            depthLoadOp: 'load',
            depthStoreOp: 'store',
            depthClearValue: depthClearValue(context.camera.depthMode)
        };
        batch.colorAttachments[0] = colorAttachment;
        if (materialAttributesAttachment !== null) {
            batch.colorAttachments[1] = materialAttributesAttachment;
        }
        if (reflectionResponseAttachment !== null && fallbackSpecularAttachment !== null) {
            const reflectionAttachmentIndex = materialAttributesAttachment === null ? 1 : 2;
            batch.colorAttachments[reflectionAttachmentIndex] = reflectionResponseAttachment;
            batch.colorAttachments[reflectionAttachmentIndex + 1] = fallbackSpecularAttachment;
        }
        if (albedoAttachment !== null) {
            batch.colorAttachments.length = 2;
            batch.colorAttachments[1] = albedoAttachment;
        }
        batch.depthStencilAttachment = depthAttachment;
        for (let index = 0; index < this.#physicalBuckets.length; index += 1) {
            const bucket = this.#physicalBuckets[index];
            if (bucket === undefined) continue;
            const logical = this.#options.buckets[bucket.logicalIndex];
            if (logical === undefined) continue;
            const variant = bucket.materialVariant;
            const parameters = context.acquirePassParameters(this.#colorDrawPool);
            parameters.configureStorageBufferCount(
                (this.#ddgiProbeData === null ? 8 : 9) + (bucket.meshlet === null ? 0 : 1)
            );
            if (this.#ddgiProbeData !== null) parameters.setBuffer(8, this.#ddgiProbeData);
            const gtaoTextureCount = resources.ambientOcclusion === null ? 0 : 1;
            const cloudShadowTextureCount = resources.cloudShadow === null ? 0 : 1;
            const shadowTextureCount = resources.shadowResources === null ? 0 : 1;
            const virtualShadowTextureCount = resources.virtualShadowResources === null ? 0 : 2;
            parameters.configure(
                bucket.meshlet === null ? gpuSceneVertexLayouts(variant).length : 0,
                variant.textures.length +
                    gtaoTextureCount +
                    2 +
                    shadowTextureCount +
                    virtualShadowTextureCount +
                    cloudShadowTextureCount
            );
            parameters.setBuffer(0, resources.frameBuffer);
            parameters.setBuffer(1, resources.objects);
            parameters.setBuffer(2, resources.visible);
            parameters.setBuffer(3, resources.materials);
            parameters.setBuffer(4, resources.lights);
            parameters.setBuffer(5, resources.clusterGrid);
            parameters.setBuffer(6, resources.clusterIndices);
            parameters.setBufferRange(
                7,
                resources.visibleBucketOffsets,
                index * BUCKET_OFFSET_STRIDE_BYTES,
                4
            );
            if (bucket.meshlet === null)
                parameters.setVertexBuffer(0, context.graph.importStorageBuffer(bucket.position));
            if (bucket.meshlet === null)
                parameters.setVertexBuffer(1, context.graph.importStorageBuffer(bucket.normal));
            let vertexSlot = 2;
            if (variant.usesUV0) {
                if (bucket.uv0 === null) throw new Error('GPU Scene UV0 buffer is unavailable');
                if (bucket.meshlet === null)
                    parameters.setVertexBuffer(
                        vertexSlot++,
                        context.graph.importStorageBuffer(bucket.uv0)
                    );
            }
            if (variant.usesUV1) {
                if (bucket.uv1 === null) throw new Error('GPU Scene UV1 buffer is unavailable');
                if (bucket.meshlet === null)
                    parameters.setVertexBuffer(
                        vertexSlot++,
                        context.graph.importStorageBuffer(bucket.uv1)
                    );
            }
            if (variant.normalUV !== null) {
                const tangent = variant.normalUV === 0 ? bucket.tangent0 : bucket.tangent1;
                if (tangent === null) throw new Error('GPU Scene tangent buffer is unavailable');
                if (bucket.meshlet === null)
                    parameters.setVertexBuffer(
                        vertexSlot,
                        context.graph.importStorageBuffer(tangent)
                    );
            }
            for (let textureIndex = 0; textureIndex < variant.textures.length; textureIndex += 1) {
                const texture = variant.textures[textureIndex]?.texture;
                if (texture === undefined) continue;
                parameters.setTexture(textureIndex, context.graph.importTexture(texture));
                parameters.samplers[textureIndex] = this.samplerFor(texture);
            }
            if (resources.ambientOcclusion !== null) {
                parameters.setTexture(variant.textures.length, resources.ambientOcclusion);
                parameters.samplers[variant.textures.length] =
                    this.#groundTruthAmbientOcclusionSampler;
            }
            const areaTextureIndex = variant.textures.length + gtaoTextureCount;
            const areaTexture1 = AreaLight.ltcTexture1;
            const areaTexture2 = AreaLight.ltcTexture2;
            if (areaTexture1 === null || areaTexture2 === null) {
                throw new Error('Clustered Forward+ LTC textures are unavailable');
            }
            parameters.setTexture(areaTextureIndex, context.graph.importTexture(areaTexture1));
            parameters.samplers[areaTextureIndex] = this.samplerFor(areaTexture1);
            parameters.setTexture(areaTextureIndex + 1, context.graph.importTexture(areaTexture2));
            parameters.samplers[areaTextureIndex + 1] = this.samplerFor(areaTexture2);
            if (resources.shadowResources !== null) {
                const textureIndex = areaTextureIndex + 2;
                parameters.setTexture(textureIndex, resources.shadowResources.atlas);
                parameters.samplers[textureIndex] =
                    resources.shadowResources.depthMode === 'reversed'
                        ? this.#reversedShadowSampler
                        : this.#standardShadowSampler;
            }
            if (resources.virtualShadowResources !== null) {
                const pageTableIndex = areaTextureIndex + 2 + shadowTextureCount;
                parameters.setTexture(pageTableIndex, resources.virtualShadowResources.pageTable);
                parameters.samplers[pageTableIndex] = this.#virtualShadowPageTableSampler;
                parameters.setTexture(pageTableIndex + 1, resources.virtualShadowResources.atlas);
                parameters.samplers[pageTableIndex + 1] =
                    resources.shadowResources?.depthMode === 'reversed'
                        ? this.#reversedShadowSampler
                        : this.#standardShadowSampler;
            }
            if (resources.cloudShadow !== null) {
                const cloudShadowIndex =
                    areaTextureIndex + 2 + shadowTextureCount + virtualShadowTextureCount;
                parameters.setTexture(cloudShadowIndex, resources.cloudShadow);
                parameters.samplers[cloudShadowIndex] = this.#cloudShadowSampler;
            }
            parameters.indexBuffer.buffer = context.graph.importStorageBuffer(bucket.index);
            parameters.draw.buffer = resources.indirect;
            parameters.draw.byteOffset = index * INDIRECT_ARGUMENT_BYTES;
            parameters.colorAttachments.length =
                reflectionResponseAttachment !== null
                    ? materialAttributesAttachment === null
                        ? 3
                        : 4
                    : materialAttributesAttachment === null
                      ? 1
                      : 2;
            parameters.colorAttachments[0] = colorAttachment;
            if (materialAttributesAttachment !== null) {
                parameters.colorAttachments[1] = materialAttributesAttachment;
            }
            if (reflectionResponseAttachment !== null && fallbackSpecularAttachment !== null) {
                const reflectionAttachmentIndex = materialAttributesAttachment === null ? 1 : 2;
                parameters.colorAttachments[reflectionAttachmentIndex] =
                    reflectionResponseAttachment;
                parameters.colorAttachments[reflectionAttachmentIndex + 1] =
                    fallbackSpecularAttachment;
            }
            parameters.depthStencilAttachment = depthAttachment;
            let pass = bucket.colorPass;
            if (albedoAttachment !== null) {
                parameters.colorAttachments.length = 2;
                parameters.colorAttachments[1] = albedoAttachment;
                let surfacePass = this.#giSurfacePasses.get(bucket.colorPass);
                if (surfacePass === undefined) {
                    const surfaceShader = gpuScenePBRShader(
                        variant,
                        false,
                        false,
                        this.#groundTruthAmbientOcclusion !== null,
                        resources.cloudShadow !== null,
                        bucket.colorShadowed,
                        bucket.colorVirtualShadowed ? this.#options.virtualShadows : null,
                        true,
                        true
                    );
                    surfacePass = new GPUDrivenRenderPass({
                        name: `DDGI diffuse surface bucket ${String(index)}`,
                        shader:
                            bucket.meshlet === null
                                ? surfaceShader
                                : meshletRasterShader(surfaceShader),
                        pipelineState: {
                            ...requireBucketPassState(logical.material, 'forward'),
                            depthWrite: false
                        },
                        vertexLayouts:
                            bucket.meshlet === null ? gpuSceneVertexLayouts(variant) : [],
                        indexFormat: bucket.indexFormat
                    });
                    this.#giSurfacePasses.set(bucket.colorPass, surfacePass);
                }
                pass = surfacePass;
            }
            bucket.meshlet?.configureDraw(context, parameters, 7);
            batch.add(pass, parameters);
        }
        context.graph.addPass(
            albedoAttachment === null ? this.#colorBatchPass : this.#giSurfaceBatchPass,
            batch
        );
    }

    private samplerFor(texture: Texture<unknown>): ComputeSampler {
        const key = textureSamplerKey(texture);
        const cached = this.#samplerByTexture.get(texture);
        if (cached?.key === key) return cached.sampler;
        const sampler = new ComputeSampler(textureSamplerDescriptor(texture));
        this.#samplerByTexture.set(texture, Object.freeze({ key, sampler }));
        return sampler;
    }

    private recordDisplay(
        context: RenderPipelineContext,
        sceneColor: RenderGraphTextureHandle,
        bloomA: RenderGraphTextureHandle | null,
        bloomB: RenderGraphTextureHandle | null,
        bloomC: RenderGraphTextureHandle | null,
        exposureTexture: RenderGraphTextureHandle | null,
        outputColor: RenderGraphTextureHandle
    ): void {
        if (this.#options.bloomStrength > 0) {
            if (bloomA === null || bloomB === null || bloomC === null) {
                throw new Error('Clustered Forward+ Bloom textures are unavailable');
            }
            const prefilter = context.acquirePassParameters(this.#fullscreenPool);
            prefilter.inputTextures.length = 1;
            prefilter.inputTextures[0] = sceneColor;
            prefilter.colorAttachments[0] = {
                texture: bloomA,
                loadOp: 'clear',
                storeOp: 'store',
                clearValue: { r: 0, g: 0, b: 0, a: 1 }
            };
            context.graph.addPass(BLOOM_PREFILTER_PASS, prefilter);

            const horizontal = context.acquirePassParameters(this.#fullscreenPool);
            horizontal.inputTextures.length = 1;
            horizontal.inputTextures[0] = bloomA;
            horizontal.colorAttachments[0] = {
                texture: bloomB,
                loadOp: 'clear',
                storeOp: 'store',
                clearValue: { r: 0, g: 0, b: 0, a: 1 }
            };
            context.graph.addPass(BLOOM_HORIZONTAL_PASS, horizontal);

            const vertical = context.acquirePassParameters(this.#fullscreenPool);
            vertical.inputTextures.length = 1;
            vertical.inputTextures[0] = bloomB;
            vertical.colorAttachments[0] = {
                texture: bloomC,
                loadOp: 'clear',
                storeOp: 'store',
                clearValue: { r: 0, g: 0, b: 0, a: 1 }
            };
            context.graph.addPass(BLOOM_VERTICAL_PASS, vertical);
        }

        const display = context.acquirePassParameters(this.#fullscreenPool);
        display.inputTextures.length =
            1 + (this.#options.bloomStrength > 0 ? 1 : 0) + (exposureTexture === null ? 0 : 1);
        display.inputTextures[0] = sceneColor;
        let textureIndex = 1;
        if (this.#options.bloomStrength > 0) {
            if (bloomC === null) throw new Error('Clustered Forward+ Bloom output is unavailable');
            display.inputTextures[textureIndex++] = bloomC;
        }
        if (exposureTexture !== null) display.inputTextures[textureIndex] = exposureTexture;
        const outputPolicy = context.output.colorAttachment(0);
        display.colorAttachments[0] = {
            texture: outputColor,
            loadOp: outputPolicy.loadOp,
            storeOp: outputPolicy.storeOp,
            ...(outputPolicy.loadOp === 'clear' ? { clearValue: outputPolicy.clearValue } : {})
        };
        context.graph.addPass(this.#displayPass, display);
    }

    private recordFallbackOpaque(
        context: RenderPipelineContext,
        cullingResults: CullingResultsHandle,
        outputColor: RenderGraphTextureHandle,
        sceneDepth: RenderGraphTextureHandle,
        ambientOcclusion: RenderGraphTextureHandle | null
    ): void {
        this.recordFallbackList(
            context,
            cullingResults,
            this.#fallbackOpaqueListDescriptor,
            outputColor,
            sceneDepth,
            null,
            ambientOcclusion
        );
    }

    private recordClusteredOpaque(
        context: RenderPipelineContext,
        cullingResults: CullingResultsHandle,
        outputColor: RenderGraphTextureHandle,
        sceneDepth: RenderGraphTextureHandle,
        frameBuffer: RenderGraphBufferHandle,
        lights: RenderGraphBufferHandle,
        clusterGrid: RenderGraphBufferHandle,
        clusterIndices: RenderGraphBufferHandle,
        giSurfaceAlbedo: RenderGraphTextureHandle | null = null,
        ambientOcclusion: RenderGraphTextureHandle | null = null,
        cloudShadow: RenderGraphTextureHandle | null = null
    ): void {
        const variant =
            giSurfaceAlbedo === null ? this.#clusteredOpaqueShaderVariant : this.#giSurfaceVariant;
        if (variant === null) throw new Error('Clustered opaque shader variant is unavailable');
        this.bindClusteredSceneStorage(variant, frameBuffer, lights, clusterGrid, clusterIndices);
        variant.textures = [
            ...(ambientOcclusion === null
                ? []
                : [
                      {
                          name: 'u_gtaoTexture',
                          texture: ambientOcclusion,
                          sampler: this.#groundTruthAmbientOcclusionSampler
                      }
                  ]),
            ...(cloudShadow === null
                ? []
                : [
                      {
                          name: 'u_cloudShadowTexture',
                          texture: cloudShadow,
                          sampler: this.#cloudShadowSampler
                      }
                  ])
        ];
        this.#clusteredOpaqueListDescriptor.cullingResults = cullingResults;
        const rendererList = context.createRendererList(this.#clusteredOpaqueListDescriptor);
        const parameters = context.acquirePassParameters(this.#fallbackPool);
        parameters.rendererList = rendererList;
        const color = parameters.colorAttachments[0];
        if (color === undefined)
            throw new Error('Clustered opaque color attachment is unavailable');
        color.texture = outputColor;
        if (giSurfaceAlbedo !== null)
            parameters.colorAttachments[1] = {
                texture: giSurfaceAlbedo,
                loadOp: 'load',
                storeOp: 'store'
            };
        parameters.depthStencilAttachment = {
            texture: sceneDepth,
            depthLoadOp: 'load',
            depthStoreOp: 'store',
            depthClearValue: depthClearValue(context.camera.depthMode)
        };
        parameters.storageShaderVariant = variant;
        parameters.subsurfaceScattering = this.#subsurfaceScattering !== null;
        context.graph.addPass(this.#clusteredOpaquePass, parameters);
    }

    private recordFallbackDepthPrepass(
        context: RenderPipelineContext,
        cullingResults: CullingResultsHandle,
        sceneDepth: RenderGraphTextureHandle
    ): void {
        this.#fallbackDepthListDescriptor.cullingResults = cullingResults;
        const rendererList = context.createRendererList(this.#fallbackDepthListDescriptor);
        const parameters = context.acquirePassParameters(this.#fallbackDepthPool);
        parameters.rendererList = rendererList;
        parameters.depthStencilAttachment = {
            texture: sceneDepth,
            depthLoadOp: 'load',
            depthStoreOp: 'store',
            depthClearValue: depthClearValue(context.camera.depthMode)
        };
        context.graph.addPass(this.#fallbackDepthPass, parameters);
    }

    private recordFallbackTransparent(
        context: RenderPipelineContext,
        cullingResults: CullingResultsHandle,
        outputColor: RenderGraphTextureHandle,
        sceneDepth: RenderGraphTextureHandle,
        frameBuffer: RenderGraphBufferHandle,
        lights: RenderGraphBufferHandle,
        clusterGrid: RenderGraphBufferHandle,
        clusterIndices: RenderGraphBufferHandle
    ): void {
        let opaqueTexture: RenderGraphTextureHandle | null = null;
        if (this.#fallbackHasCompatibilityTransparent) {
            opaqueTexture = context.graph.createTexture('Forward fallback opaque scene color', {
                format: 'rgba16float',
                extent: { relativeTo: 'output', scale: 1 },
                sampleCount: 1
            });
            const copy = context.acquirePassParameters(this.#fallbackCopyPool);
            copy.source = outputColor;
            copy.destination = opaqueTexture;
            context.graph.addPass(this.#fallbackCopyPass, copy);
        }
        if (this.#weightedMeshes.length !== 0) {
            if (this.#weightedTransparency === null)
                throw new Error('Weighted transparency is disabled');
            const accumulation = this.#weightedAccumulationVariant;
            const revealage = this.#weightedRevealageVariant;
            if (accumulation !== null && revealage !== null) {
                this.bindClusteredSceneStorage(
                    accumulation,
                    frameBuffer,
                    lights,
                    clusterGrid,
                    clusterIndices
                );
                this.bindClusteredSceneStorage(
                    revealage,
                    frameBuffer,
                    lights,
                    clusterGrid,
                    clusterIndices
                );
            }
            this.#weightedTransparency.record(context, {
                cullingResults,
                color: outputColor,
                depth: sceneDepth,
                ...(accumulation === null || revealage === null
                    ? {}
                    : {
                          clustered: { meshes: this.#weightedPBRMeshes, accumulation, revealage }
                      })
            });
        }
        if (this.#clusteredTransparentObjectCount !== 0) {
            this.recordClusteredTransparent(
                context,
                cullingResults,
                outputColor,
                sceneDepth,
                frameBuffer,
                lights,
                clusterGrid,
                clusterIndices
            );
        }
        if (this.#fallbackHasCompatibilityTransparent) {
            if (opaqueTexture === null) {
                throw new Error('Forward fallback transparent opaque copy is unavailable');
            }
            this.recordFallbackList(
                context,
                cullingResults,
                this.#fallbackTransparentListDescriptor,
                outputColor,
                sceneDepth,
                opaqueTexture,
                null
            );
        }
    }

    private recordClusteredTransparent(
        context: RenderPipelineContext,
        cullingResults: CullingResultsHandle,
        outputColor: RenderGraphTextureHandle,
        sceneDepth: RenderGraphTextureHandle,
        frameBuffer: RenderGraphBufferHandle,
        lights: RenderGraphBufferHandle,
        clusterGrid: RenderGraphBufferHandle,
        clusterIndices: RenderGraphBufferHandle
    ): void {
        const variant = this.#clusteredTransparentShaderVariant;
        if (variant === null) {
            throw new Error('Clustered transparent shader variant is unavailable');
        }
        this.bindClusteredSceneStorage(variant, frameBuffer, lights, clusterGrid, clusterIndices);
        this.#clusteredTransparentListDescriptor.cullingResults = cullingResults;
        const rendererList = context.createRendererList(this.#clusteredTransparentListDescriptor);
        const parameters = context.acquirePassParameters(this.#fallbackPool);
        parameters.rendererList = rendererList;
        const color = parameters.colorAttachments[0];
        if (color === undefined) {
            throw new Error('Clustered transparent color attachment is unavailable');
        }
        color.texture = outputColor;
        parameters.depthStencilAttachment = {
            texture: sceneDepth,
            depthLoadOp: 'load',
            depthStoreOp: 'store',
            depthClearValue: depthClearValue(context.camera.depthMode)
        };
        parameters.storageShaderVariant = variant;
        context.graph.addPass(this.#clusteredTransparentPass, parameters);
    }

    private bindClusteredSceneStorage(
        variant: MutableClusteredSceneShaderVariant,
        frameBuffer: RenderGraphBufferHandle,
        lights: RenderGraphBufferHandle,
        clusterGrid: RenderGraphBufferHandle,
        clusterIndices: RenderGraphBufferHandle
    ): void {
        const handles =
            this.#ddgiProbeData === null
                ? [frameBuffer, lights, clusterGrid, clusterIndices]
                : [frameBuffer, lights, clusterGrid, clusterIndices, this.#ddgiProbeData];
        for (let index = 0; index < handles.length; index += 1) {
            const binding = variant.buffers[index];
            const handle = handles[index];
            if (binding === undefined || handle === undefined) {
                throw new Error('Clustered scene storage ABI is incomplete');
            }
            binding.buffer = handle;
        }
    }

    private recordFallbackMotion(
        context: RenderPipelineContext,
        cullingResults: CullingResultsHandle,
        temporalMotion: RenderGraphTextureHandle,
        temporalReactiveMask: RenderGraphTextureHandle,
        sceneDepth: RenderGraphTextureHandle
    ): void {
        this.#fallbackMotionListDescriptor.cullingResults = cullingResults;
        const rendererList = context.createRendererList(this.#fallbackMotionListDescriptor);
        const parameters = context.acquirePassParameters(this.#fallbackPool);
        parameters.rendererList = rendererList;
        const color = parameters.colorAttachments[0];
        if (color === undefined) {
            throw new Error('Forward fallback motion attachment is unavailable');
        }
        color.texture = temporalMotion;
        parameters.colorAttachments[1] = {
            texture: temporalReactiveMask,
            loadOp: 'load',
            storeOp: 'store'
        };
        parameters.depthStencilAttachment = {
            texture: sceneDepth,
            depthReadOnly: true
        };
        context.graph.addPass(this.#fallbackMotionPass, parameters);
    }

    private recordFallbackMaterialAttributes(
        context: RenderPipelineContext,
        cullingResults: CullingResultsHandle,
        materialAttributes: RenderGraphTextureHandle,
        reflectionResponse: RenderGraphTextureHandle | null,
        fallbackSpecular: RenderGraphTextureHandle | null,
        sceneDepth: RenderGraphTextureHandle,
        ambientOcclusion: RenderGraphTextureHandle | null
    ): void {
        this.#fallbackMaterialAttributesListDescriptor.cullingResults = cullingResults;
        const rendererList = context.createRendererList(
            this.#fallbackMaterialAttributesListDescriptor
        );
        const parameters = context.acquirePassParameters(this.#fallbackPool);
        parameters.rendererList = rendererList;
        const color = parameters.colorAttachments[0];
        if (color === undefined) {
            throw new Error('Forward fallback material attributes attachment is unavailable');
        }
        color.texture = materialAttributes;
        if ((reflectionResponse === null) !== (fallbackSpecular === null)) {
            throw new Error('Forward fallback reflection material targets are incomplete');
        }
        if (reflectionResponse !== null && fallbackSpecular !== null) {
            parameters.colorAttachments[1] = {
                texture: reflectionResponse,
                loadOp: 'load',
                storeOp: 'store'
            };
            parameters.colorAttachments[2] = {
                texture: fallbackSpecular,
                loadOp: 'load',
                storeOp: 'store'
            };
        }
        parameters.depthStencilAttachment = {
            texture: sceneDepth,
            depthReadOnly: true
        };
        if (ambientOcclusion !== null) {
            parameters.ambientOcclusionTexture = ambientOcclusion;
        }
        context.graph.addPass(this.#fallbackMaterialAttributesPass, parameters);
    }

    private recordFallbackList(
        context: RenderPipelineContext,
        cullingResults: CullingResultsHandle,
        descriptor: MutableFallbackRendererListDescriptor,
        outputColor: RenderGraphTextureHandle,
        sceneDepth: RenderGraphTextureHandle,
        opaqueTexture: RenderGraphTextureHandle | null,
        ambientOcclusion: RenderGraphTextureHandle | null
    ): void {
        descriptor.cullingResults = cullingResults;
        const rendererList = context.createRendererList(descriptor);
        const parameters = context.acquirePassParameters(this.#fallbackPool);
        parameters.rendererList = rendererList;
        const color = parameters.colorAttachments[0];
        if (color === undefined)
            throw new Error('Forward fallback color attachment is unavailable');
        color.texture = outputColor;
        parameters.depthStencilAttachment = {
            texture: sceneDepth,
            depthLoadOp: 'load',
            depthStoreOp: 'store',
            depthClearValue: depthClearValue(context.camera.depthMode)
        };
        if (opaqueTexture !== null) parameters.opaqueTexture = opaqueTexture;
        if (ambientOcclusion !== null) {
            parameters.ambientOcclusionTexture = ambientOcclusion;
        }
        parameters.subsurfaceScattering = this.#subsurfaceScattering !== null;
        context.graph.addPass(this.#fallbackPass, parameters);
    }
}

/**
 * WebGPU-only high-end factory combining G0 GPU Scene/Hi-Z and L0 Clustered Forward+.
 *
 * Compatible registered bucket meshes bypass CPU frustum sorting and ordinary PreparedDraw
 * creation. Fixed indirect buckets accept opaque, unskinned, indexed triangle PBR geometry;
 * eligible deformed, layered, and globally sorted transparent PBR meshes use the native direct
 * storage-lighting lane. Material surface evaluation and the BRDF are shared with ordinary Forward
 * PBR; clustered variants replace only light-list selection and iteration. Unregistered meshes,
 * runtime-incompatible state, mixed compatibility-transparent queues, and object-capacity overflow
 * use the shared Forward path in the same frame.
 * Invalid initial bucket declarations and unsupported devices still fail closed.
 */
export class ClusteredForwardPlusPipelineFactory implements RenderPipelineFactory {
    /** Stable diagnostic label for renderer initialization and graph tooling. */
    readonly name = 'GPU Scene + Clustered Forward+';
    /** Shared temporal and GPU Scene state permits one perspective-camera call per frame. */
    readonly invocationPolicy: Readonly<RenderPipelineInvocationPolicy> = Object.freeze({
        cameraType: 'perspective',
        maxInvocationsPerFrame: 1
    });
    /** Fail-closed WebGPU capabilities, limits, and texture formats required by this profile. */
    readonly requirements: Readonly<RenderPipelineRequirements>;
    readonly #options: Readonly<NormalizedOptions>;
    readonly #runtimes = new Set<ClusteredForwardPlusPipeline>();
    #dynamicGIIntensity: number | null = null;
    #dynamicGIEnvironment: Color | null = null;
    #dynamicGIOrigin: Vector3 | null = null;

    constructor(options: Readonly<ClusteredForwardPlusPipelineOptions>) {
        this.#options = normalizeOptions(options);
        this.#dynamicGIIntensity = this.#options.dynamicGlobalIllumination?.intensity ?? null;
        const physicalCount = this.#options.buckets.reduce(
            (count, bucket) => count + 1 + bucket.lods.length + (bucket.meshlets === null ? 0 : 1),
            0
        );
        const requirements = bufferRequirementPlan(this.#options, physicalCount);
        const hiZ = this.#options.hiZ;
        const virtualShadows = this.#options.virtualShadows !== null;
        const dynamicGlobalIllumination = this.#options.dynamicGlobalIllumination !== null;
        const screenSpaceReflections = this.#options.screenSpaceReflections !== null;
        const screenSpaceGlobalIllumination = this.#options.screenSpaceGlobalIllumination !== null;
        const groundTruthAmbientOcclusion = this.#options.groundTruthAmbientOcclusion !== null;
        const volumetricLighting = this.#options.volumetricLighting !== null;
        const autoExposure = this.#options.autoExposure !== null;
        const atmosphere = this.#options.atmosphere !== null;
        const cloudShadows = this.#options.atmosphere?.clouds !== null && atmosphere;
        const reflectionHiZLevels = Math.min(
            this.#options.hiZLevelCount,
            SCREEN_SPACE_REFLECTION_TRACE_HIZ_LEVELS
        );
        this.requirements = snapshotRenderPipelineRequirements({
            requiredCapabilities: Object.freeze([
                'storage-buffer' as const,
                ...(hiZ ||
                volumetricLighting ||
                autoExposure ||
                atmosphere ||
                virtualShadows ||
                dynamicGlobalIllumination
                    ? (['storage-texture' as const] as const)
                    : []),
                'compute-pass' as const,
                'indirect-draw' as const
            ]),
            ...(this.#options.temporalAA === null ||
            this.#options.temporalAA.dynamicResolution === null
                ? {}
                : { requiredFeatures: Object.freeze(['timestamp-query' as const]) }),
            requiredTextureFormats: Object.freeze([
                Object.freeze({
                    format: 'depth32float' as const,
                    use: 'depth-stencil-attachment' as const
                }),
                Object.freeze({ format: 'depth32float' as const, use: 'sampled' as const }),
                ...(hiZ
                    ? [
                          Object.freeze({
                              format: 'rg32float' as const,
                              use: 'sampled' as const
                          }),
                          Object.freeze({
                              format: 'rg32float' as const,
                              use: 'storage' as const
                          })
                      ]
                    : []),
                ...(dynamicGlobalIllumination
                    ? [
                          Object.freeze({ format: 'r32float' as const, use: 'storage' as const }),
                          Object.freeze({ format: 'r32float' as const, use: 'sampled' as const })
                      ]
                    : []),
                ...(virtualShadows
                    ? [
                          Object.freeze({
                              format: 'rgba32float' as const,
                              use: 'sampled' as const
                          }),
                          Object.freeze({
                              format: 'rgba32float' as const,
                              use: 'storage' as const
                          })
                      ]
                    : []),
                Object.freeze({ format: 'rgba16float' as const, use: 'color-attachment' as const }),
                ...(this.#options.weightedBlendedTransparency === null
                    ? []
                    : (WEIGHTED_BLENDED_TRANSPARENCY_REQUIREMENTS.requiredTextureFormats ?? [])),
                Object.freeze({
                    format: 'rgba16float' as const,
                    use: 'filterable-sampled' as const
                }),
                ...(groundTruthAmbientOcclusion ||
                screenSpaceGlobalIllumination ||
                screenSpaceReflections
                    ? [
                          Object.freeze({
                              format: 'rgba8unorm' as const,
                              use: 'color-attachment' as const
                          }),
                          Object.freeze({
                              format: 'rgba8unorm' as const,
                              use: 'filterable-sampled' as const
                          })
                      ]
                    : []),
                ...(this.#options.subsurfaceScattering === null
                    ? []
                    : (SUBSURFACE_SCATTERING_REQUIREMENTS.requiredTextureFormats ?? [])),
                ...(this.#options.temporalAA === null
                    ? []
                    : TEMPORAL_AA_REQUIREMENTS.requiredTextureFormats),
                ...(groundTruthAmbientOcclusion
                    ? GROUND_TRUTH_AMBIENT_OCCLUSION_REQUIREMENTS.requiredTextureFormats
                    : []),
                ...(screenSpaceGlobalIllumination
                    ? SCREEN_SPACE_GLOBAL_ILLUMINATION_REQUIREMENTS.requiredTextureFormats
                    : []),
                ...(screenSpaceReflections
                    ? [
                          Object.freeze({
                              format: 'rgba16float' as const,
                              use: 'storage' as const
                          }),
                          Object.freeze({
                              format: 'r32float' as const,
                              use: 'storage' as const
                          })
                      ]
                    : []),
                ...(volumetricLighting ? VOLUMETRIC_LIGHTING_REQUIRED_TEXTURE_FORMATS : []),
                ...(atmosphere ? ATMOSPHERE_WEATHER_REQUIRED_TEXTURE_FORMATS : []),
                ...(autoExposure
                    ? [
                          Object.freeze({
                              format: 'rgba16float' as const,
                              use: 'storage' as const
                          })
                      ]
                    : [])
            ]),
            requiredLimits: Object.freeze({
                maxBindingsPerBindGroup: Math.max(
                    hiZ ? 6 + this.#options.hiZLevelCount : 6,
                    this.#options.buckets.some(bucket => bucket.meshlets !== null)
                        ? (this.#options.temporalAA === null ? 7 : 10) + this.#options.hiZLevelCount
                        : 0,
                    PBR_TEXTURE_ROLES.length * 2 +
                        (groundTruthAmbientOcclusion ? 2 : 0) +
                        6 +
                        (virtualShadows ? 4 : 0) +
                        (cloudShadows ? 2 : 0),
                    virtualShadows ? 9 : 0,
                    screenSpaceReflections
                        ? 3 + SCREEN_SPACE_REFLECTION_COLOR_LEVELS + 4 + reflectionHiZLevels + 1 + 2
                        : 0,
                    volumetricLighting ? 9 : 0,
                    autoExposure ? 5 : 0,
                    atmosphere ? 8 : 0
                ),
                maxStorageBuffersPerShaderStage: this.#options.buckets.some(
                    bucket => bucket.meshlets !== null
                )
                    ? this.#options.temporalAA !== null || dynamicGlobalIllumination
                        ? 10
                        : 9
                    : dynamicGlobalIllumination
                      ? 9
                      : 8,
                maxSampledTexturesPerShaderStage: Math.max(
                    hiZ ? this.#options.hiZLevelCount : 0,
                    PBR_TEXTURE_ROLES.length +
                        (groundTruthAmbientOcclusion ? 1 : 0) +
                        3 +
                        (virtualShadows ? 2 : 0) +
                        (cloudShadows ? 1 : 0),
                    screenSpaceReflections
                        ? SCREEN_SPACE_REFLECTION_COLOR_LEVELS + 4 + reflectionHiZLevels
                        : 0,
                    volumetricLighting ? 4 : 0,
                    autoExposure ? 3 : 0,
                    atmosphere ? 5 : 0
                ),
                maxSamplersPerShaderStage:
                    PBR_TEXTURE_ROLES.length +
                    (groundTruthAmbientOcclusion ? 1 : 0) +
                    3 +
                    (virtualShadows ? 2 : 0) +
                    (cloudShadows ? 1 : 0),
                ...(hiZ ||
                volumetricLighting ||
                autoExposure ||
                atmosphere ||
                virtualShadows ||
                dynamicGlobalIllumination
                    ? {
                          maxStorageTexturesPerShaderStage: screenSpaceReflections
                              ? 4
                              : volumetricLighting || atmosphere
                                ? 2
                                : 1
                      }
                    : {}),
                maxStorageBufferBindingSize: requirements.maxStorageBufferBindingSize,
                maxBufferSize: requirements.maxBufferSize,
                ...(volumetricLighting || virtualShadows
                    ? {
                          maxTextureDimension2D: Math.max(
                              volumetricAtlasMaxDimension(this.#options),
                              this.#options.virtualShadows?.physicalAtlasWidth ?? 1,
                              this.#options.virtualShadows?.physicalAtlasHeight ?? 1,
                              this.#options.virtualShadows?.pageTableWidth ?? 1,
                              this.#options.virtualShadows?.pageTableHeight ?? 1
                          )
                      }
                    : {}),
                maxComputeInvocationsPerWorkgroup: PREFIX_WORKGROUP_SIZE,
                maxComputeWorkgroupsPerDimension: Math.max(
                    requirements.maxComputeWorkgroupsPerDimension,
                    this.#options.dynamicGlobalIllumination?.probeCount ?? 1
                ),
                ...(this.#options.weightedBlendedTransparency === null &&
                this.#options.subsurfaceScattering === null
                    ? {}
                    : { maxColorAttachments: 3, maxColorAttachmentBytesPerSample: 24 }),
                ...(this.#options.temporalAA === null ? {} : { maxColorAttachments: 4 })
            })
        });
    }

    /** Create one independent renderer-local GPU Scene and clustered-lighting runtime. */
    async create(context: RenderPipelineCreateContext): Promise<RenderPipeline> {
        const start = globalThis.performance.now();
        const requests: StorageGraphicsScenePipelineWarmup[] = [];
        const shaders = new Set<StorageGraphicsShader>();
        for (const entry of this.#options.variantManifest.entries) {
            const material = entry.mesh.material;
            if (!(material instanceof PBRMaterial)) {
                throw new TypeError('Material variant manifest PBR material became unavailable');
            }
            const weighted = material.transparencyClass === 'weighted-blended';
            if (weighted && this.#options.weightedBlendedTransparency === null) {
                throw new TypeError(
                    'Weighted material manifests require weighted-blended transparency'
                );
            }
            const opaque = material.forwardQueue === 'opaque';
            const roles: readonly ('forward' | 'weighted-accumulation' | 'weighted-revealage')[] =
                weighted ? ['weighted-accumulation', 'weighted-revealage'] : ['forward'];
            const shadowModes = entry.shadowed === true ? [false, true] : [false];
            const surfaces =
                opaque &&
                this.#options.dynamicGlobalIllumination !== null &&
                this.#options.screenSpaceGlobalIllumination !== null
                    ? [false, true]
                    : [false];
            for (const role of roles)
                for (const shadowed of shadowModes)
                    for (const surface of surfaces) {
                        const shader = clusteredTransparentShader(
                            entry.mesh,
                            material,
                            null,
                            shadowed,
                            this.#options.dynamicGlobalIllumination !== null,
                            surface,
                            role,
                            opaque && this.#options.groundTruthAmbientOcclusion !== null,
                            opaque &&
                                this.#options.atmosphere !== null &&
                                this.#options.atmosphere.clouds !== null
                        );
                        shaders.add(shader);
                        const colorFormats: RenderPipelineTextureFormat[] =
                            role === 'weighted-revealage'
                                ? ['r16float']
                                : role === 'weighted-accumulation'
                                  ? ['rgba16float', 'rgba16float', 'rgba16float']
                                  : surface
                                    ? ['rgba16float', 'rgba8unorm']
                                    : ['rgba16float'];
                        requests.push({
                            mesh: entry.mesh,
                            role,
                            shader,
                            colorFormats,
                            depthStencilFormat: 'depth32float'
                        });
                    }
        }
        if (shaders.size > this.#options.variantManifest.maxVariants) {
            throw new RangeError('Material variant manifest unique shaders exceed maxVariants');
        }
        await context.warmupStorageGraphicsShaders(
            [...shaders],
            this.#options.variantManifest.warmupBatchSize,
            requests
        );
        const durationMs = Math.max(0, globalThis.performance.now() - start);
        const runtime = new ClusteredForwardPlusPipeline(
            this.#options,
            context,
            Object.freeze({ shaders, durationMs }),
            destroyed => {
                this.#runtimes.delete(destroyed);
            }
        );
        if (this.#dynamicGIIntensity !== null)
            runtime.setDynamicGlobalIlluminationIntensity(this.#dynamicGIIntensity);
        if (this.#dynamicGIEnvironment !== null)
            runtime.setDynamicGlobalIlluminationEnvironment(this.#dynamicGIEnvironment);
        if (this.#dynamicGIOrigin)
            runtime.setDynamicGlobalIlluminationOrigin(this.#dynamicGIOrigin);
        this.#runtimes.add(runtime);
        return runtime;
    }

    /** Drop all probe histories when changing worlds at the same coordinates. The next submission starts fresh. */
    resetDynamicGlobalIlluminationHistory(): void {
        if (!this.#options.dynamicGlobalIllumination)
            throw new Error('Dynamic global illumination is disabled');
        for (const runtime of this.#runtimes) runtime.resetDynamicGlobalIlluminationHistory();
    }

    /**
     * Place the first probe of an opt-in cellUpdates window. Coordinates snap to the original
     * probe lattice. The next successful submission retains overlapping world-space histories.
     */
    setDynamicGlobalIlluminationOrigin(origin: Readonly<Vector3>): void {
        if (!this.#options.dynamicGlobalIllumination?.cellUpdates)
            throw new Error('DDGI cell updates are disabled');
        if (
            !(origin instanceof Vector3) ||
            [origin.x, origin.y, origin.z].some(v => !Number.isFinite(v) || Math.abs(v) > 1_000_000)
        )
            throw new RangeError('DDGI window origin must be a finite Vector3 in world bounds');
        this.#dynamicGIOrigin = new Vector3(origin.x, origin.y, origin.z);
        for (const runtime of this.#runtimes)
            runtime.setDynamicGlobalIlluminationOrigin(this.#dynamicGIOrigin);
    }

    /** Set the diffuse GI contribution for all live runtimes without resetting probe convergence. */
    setDynamicGlobalIlluminationIntensity(intensity: number): void {
        if (!Number.isFinite(intensity) || intensity < 0 || intensity > 8) {
            throw new RangeError('Dynamic global illumination intensity must be finite in [0, 8]');
        }
        if (this.#options.dynamicGlobalIllumination === null)
            throw new Error('Dynamic global illumination is disabled');
        this.#dynamicGIIntensity = intensity;
        for (const runtime of this.#runtimes)
            runtime.setDynamicGlobalIlluminationIntensity(intensity);
    }

    /** Set linear sky radiance for probe misses and restart bounded convergence after a lighting change. */
    setDynamicGlobalIlluminationEnvironment(color: Readonly<Color>): void {
        if (
            !(color instanceof Color) ||
            [color.r, color.g, color.b].some(
                value => !Number.isFinite(value) || value < 0 || value > 10_000
            )
        ) {
            throw new RangeError(
                'Dynamic global illumination environment must be a finite nonnegative Color in [0, 10000]'
            );
        }
        if (this.#options.dynamicGlobalIllumination === null)
            throw new Error('Dynamic global illumination is disabled');
        this.#dynamicGIEnvironment = new Color(color.r, color.g, color.b);
        for (const runtime of this.#runtimes)
            runtime.setDynamicGlobalIlluminationEnvironment(this.#dynamicGIEnvironment);
    }

    /** Read on-demand GPU counters when this factory is attached to exactly one live Renderer. */
    async readDiagnostics(): Promise<Readonly<ClusteredForwardPlusDiagnostics>> {
        if (this.#runtimes.size !== 1) {
            throw new Error(
                'ClusteredForwardPlusPipelineFactory.readDiagnostics() requires exactly one live runtime'
            );
        }
        const runtime = this.#runtimes.values().next().value;
        if (!(runtime instanceof ClusteredForwardPlusPipeline)) {
            throw new Error('Clustered Forward+ runtime is unavailable');
        }
        return runtime.readDiagnostics();
    }
}

export default ClusteredForwardPlusPipelineFactory;

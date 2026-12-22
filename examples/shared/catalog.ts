type CatalogBackend = 'webgl2' | 'webgpu';

export const EXAMPLE_CATEGORIES = [
    {
        id: 'getting-started',
        label: 'Getting started',
        description: 'Small examples for learning the basic Hilo3D workflow.'
    },
    {
        id: '2d',
        label: '2D games',
        description: 'Sprites, atlas animation, Canvas text, batching, layers, and camera stacks.'
    },
    {
        id: 'geometry',
        label: 'Geometry',
        description: 'Mesh construction, attributes, helpers, and instancing.'
    },
    {
        id: 'materials',
        label: 'Materials & shaders',
        description: 'Material models, custom shaders, transparency, and environments.'
    },
    {
        id: 'lighting',
        label: 'Lighting & shadows',
        description: 'Lights, shadows, and image-based lighting.'
    },
    {
        id: 'textures',
        label: 'Textures & media',
        description: 'Texture formats, image data, video, HDR, and color spaces.'
    },
    {
        id: 'animation',
        label: 'Animation',
        description: 'Animation clips, tweening, morphing, and dynamic scenes.'
    },
    {
        id: 'audio',
        label: 'Audio',
        description: 'Spatial sound, interactive instruments, voice mixing, and convolution reverb.'
    },
    {
        id: 'particles',
        label: 'Particles',
        description: 'Emitters, noise, topology, interaction, and GPU-resident simulation.'
    },
    {
        id: 'rendering',
        label: 'Render targets & passes',
        description: 'Render targets, post-processing, buffers, and render pipelines.'
    },
    {
        id: 'post-processing',
        label: 'Post-processing',
        description:
            'Bloom, temporal antialiasing, ambient occlusion, reflections, and indirect light.'
    },
    {
        id: 'compute',
        label: 'Compute & GPU rendering',
        description: 'WebGPU compute, indirect rendering, and path tracing.'
    },
    {
        id: 'interaction',
        label: 'Interaction',
        description: 'Picking, ray casting, camera helpers, pointer input, and XR.'
    },
    {
        id: 'loaders',
        label: 'Loaders & tools',
        description: 'Asset loaders, progress reporting, and the glTF viewer.'
    },
    {
        id: 'physics',
        label: 'Physics',
        description: 'Physics integration and simulation examples.'
    },
    {
        id: 'advanced',
        label: 'Diagnostics & internals',
        description: 'Diagnostics, resource management, math, and lower-level APIs.'
    }
] as const;

export type ExampleCategoryId = (typeof EXAMPLE_CATEGORIES)[number]['id'];

export interface ExampleCatalogEntry {
    readonly id: string;
    readonly path: string;
    readonly title: string;
    readonly description: string;
    readonly category: ExampleCategoryId;
    readonly sourcePath: string;
    readonly supportedBackends: readonly CatalogBackend[];
    readonly defaultQuery: Readonly<Record<string, string>>;
    readonly featured: boolean;
    readonly searchText: string;
}

// The sidebar groups these by topic. Quick Start shows the same selection
// in this order, beginning with the three scenes linked from the homepage.
export const HIGHLIGHT_IDS: readonly string[] = [
    'quickStart',
    'gaussian_splatting',
    'particle_gpu_nebula',
    'pointLight',
    'audio_piano',
    'windmere',
    'raycast',
    'rain_tea_garden',
    'physics/rapier_character',
    'screen_space_reflections_palace',
    'custom_anim_state',
    'snow',
    'geometry_custom',
    'areaLight',
    '2d_sorting_town',
    'mesh_picker',
    'stencilTest',
    'mat1_soft_matter',
    'canvas_texture',
    'meshlet_strata',
    '2d_sprite_animation',
    'normal_map',
    'geometry_instanced',
    'dynamic_global_illumination_atelier',
    'tidepost_harbor'
];

const CATEGORY_ORDER = new Map(
    EXAMPLE_CATEGORIES.map((category, index) => [category.id, index] as const)
);
const BOTH_BACKENDS = ['webgl2', 'webgpu'] as const;

interface ExampleDefinition {
    readonly title: string;
    readonly description: string;
    readonly category: ExampleCategoryId;
    readonly keywords?: string;
    readonly backend?: CatalogBackend;
}

/** Reviewed metadata for every example; HTML discovery remains the page source of truth. */
const EXAMPLE_DEFINITIONS: Readonly<Record<string, ExampleDefinition>> = {
    'windmere.html': {
        title: 'Windmere / 风栖湖',
        description:
            'Watch gusts sweep the meadow beneath drifting volumetric clouds, focus on the fox or dive below the lake to explore planar reflections, toon lighting and cinematic lenses.',
        category: 'post-processing',
        keywords:
            'water terrain foliage toon wind grass clouds depth of field LUT motion blur 湖水 地形 草坡 体积云 植被 景深'
    },
    'tidepost_harbor.html': {
        title: 'Tidepost Harbor / 潮汐邮港',
        description:
            'Orbit a Blender-built harbor and watch complete HLOD proxies give way to detailed waterfront cells as the camera approaches.',
        category: 'rendering'
    },
    'meshlet_strata.html': {
        title: 'STRATA / 风蚀石庭',
        description:
            'Explore a Blender-authored sandstone ring garden with layered relief, adaptive meshlet LOD and bounded geometry streaming from distant silhouettes to close surface detail.',
        category: 'rendering',
        backend: 'webgpu'
    },
    'asset_streaming.html': {
        title: 'Texture Residency Lab',
        description:
            'Stream KTX2/Basis textures with coarse-first detail, worker decoding, bounded residency and hidden-set eviction.',
        category: 'loaders'
    },
    '2d_sorting_town.html': {
        title: 'Maple Afternoon — Y Sorting',
        description:
            'Guide an A* courier through an ImageGen-authored pixel town while foot-Y ordering keeps buildings, trees, and the walker correctly layered.',
        category: '2d'
    },
    '2d_sprite_animation.html': {
        title: 'Luminous Garden — Sprite Animation',
        description:
            'Explore a painted celestial garden with an eight-frame moth, frame scrubbing, tint, scale, reflections, and three-camera 2D/3D composition.',
        category: '2d'
    },
    '2d_sprite_batch.html': {
        title: 'Stardust Atelier — Sprite Batching',
        description:
            'Shape 512–8,192 atlas sprites into a spiral galaxy, flowing ribbon, or orbital rings, with live population, speed, and spread controls.',
        category: '2d'
    },
    '2d_text.html': {
        title: 'Letters to the Moon — Dynamic Text',
        description:
            'Rasterize styled multiline Canvas text only when content changes, then render and click it as Sprite UI.',
        category: '2d'
    },
    '2d_text_layout.html': {
        title: 'The Field Journal — Text Layout',
        description:
            'Wrap measured Chinese and Latin text responsively with max lines, ellipsis, letter spacing, and paragraph spacing.',
        category: '2d'
    },
    '2d_ui_button.html': {
        title: 'The Travel Bureau — Nine-Slice UI',
        description:
            'Resize atlas-backed nine-slice panels and four-state buttons, inspect the source grid and cut lines, and unlock new destinations.',
        category: '2d'
    },
    'animation.html': {
        title: 'Animation Blending',
        description:
            'Blend a meadow rabbit’s walk, run and idle poses. Try Attack to light up the flower.',
        category: 'animation'
    },
    'areaLight.html': {
        title: 'Silver Iris — Area Lights',
        keywords: '金属光圈 面光源 矩形光',
        description:
            'Explore how six rectangular lights reflect across the moving blades of a polished metal iris.',
        category: 'lighting'
    },
    'audio_piano.html': {
        title: 'NOCTURNE — 魔法钢琴',
        description:
            'Play the supplied Call of Silence piano score with blue bioluminescent plumes, procedural shaders, spatial voices and convolution reverb, or import a local MIDI arrangement.',
        category: 'audio'
    },
    'bloom.html': {
        title: 'Bloom',
        description:
            'Compare engine HDR Bloom against the same raw scene in a WebGPU nocturne driven by 32,768 compute-simulated fireflies around an eclipse shrine.',
        category: 'post-processing',
        backend: 'webgpu'
    },
    'cameraHelper.html': {
        title: 'Camera Frustum Helper',
        description:
            'Look through a second camera as its frustum sweeps across a ring of markers. Compare the inset with the orbit view.',
        category: 'interaction'
    },
    'canvas_texture.html': {
        title: 'Ringed Planet — Dynamic Textures',
        keywords: '行星 纹理更新',
        description:
            'Paint a ringed planet with Canvas and a DataTexture. Compare full uploads with updating only the water.',
        category: 'textures'
    },
    'cascaded_shadows.html': {
        title: 'Little Sunshine — Toy Shadow Garden',
        description:
            'Explore a rounded plastic toy town with a windmill, lighthouse and miniature train. Compare single-map and four-cascade shadows at the same shadow-texel budget.',
        category: 'lighting'
    },
    'clustered_forward_plus_lumen.html': {
        title: 'Lumen — A Clustered Forward+ Light Sculpture',
        description:
            'Illuminate rounded resin sculptures and sixteen gallery fins with up to 192 lights, four sweeping moving heads, three palettes, and GPU clustered shading.',
        category: 'lighting',
        backend: 'webgpu'
    },
    'clustered_forward_plus_sponza.html': {
        title: 'Sponza Clustered Forward+ Lighting Lab',
        description:
            'Explore Khronos Sponza under 192 animated local lights, GPU Scene culling, clustered shading, HDR bloom, and a cinematic camera tour.',
        category: 'lighting',
        backend: 'webgpu'
    },
    'compressed_texture.html': {
        title: 'Compressed Textures',
        description:
            'Display local KTX textures supported by the active device and report unsupported formats.',
        category: 'textures'
    },
    'compute_eclipse_shrine.html': {
        title: 'Eclipse Shrine — WebGPU Compute Installation',
        description:
            'Orbit a cinematic eclipse built from 65,536 compute-simulated bodies, three indirect spectral layers, PBR relics, HDR bloom, and interactive gravity.',
        category: 'compute',
        backend: 'webgpu'
    },
    'mutracer.html': {
        title: 'MuTracer — Interactive Path Tracing',
        description:
            'Orbit textured glTF models in real time, then pause to accumulate path-traced samples and save a PNG.',
        keywords: '光线追踪 路径追踪 glTF PBR MuTracer OIDN',
        category: 'rendering',
        backend: 'webgpu'
    },
    'gaussian_splatting.html': {
        title: 'Pelagia / 浮光水母 — 3D Gaussian Splatting',
        description:
            'Explore a luminous jellyfish in motion, reveal its Gaussian splats, switch to a scanned seashell or open local PLY, SPLAT and SPZ files.',
        category: 'compute',
        backend: 'webgpu'
    },
    'compute_gpu_driven.html': {
        title: 'WebGPU Compute & GPU-Driven Rendering',
        description:
            'See Forward+, Gaussian splats, and a curl-noise Hilo3D GPU particle wordmark stay on the public Render Graph.',
        category: 'compute',
        backend: 'webgpu'
    },
    'compute_particles.html': {
        title: 'Luminous Tides — Interactive Particle Landscape',
        description:
            'Drive 65,536 GPU bodies through aurora, stars, cyber dunes, meteor-wake force fields, boundary collisions, and indirect glow rendering.',
        category: 'compute',
        backend: 'webgpu'
    },
    'compute_raytracing.html': {
        title: 'Hilo3D Crystal Compute Path Tracer',
        description:
            'Progressively path trace a refractive Hilo3D crystal wordmark, glass sphere, champagne-metal cube, soft shadows, and cinematic HDR bloom.',
        category: 'compute',
        backend: 'webgpu'
    },
    'custom_anim_state.html': {
        title: 'Koi Pond — Custom Animation Tracks',
        keywords: '锦鲤 荷塘',
        description:
            'Animate a pair of koi with typed animation tracks that step through a procedural texture atlas.',
        category: 'animation'
    },
    'depthTexture.html': {
        title: 'Depth Texture',
        description:
            'Read a spiral staircase from its depth texture. Color bands reveal the distance from the camera.',
        category: 'rendering'
    },
    'drawBuffers.html': {
        title: 'Multiple Render Targets',
        description:
            'Compare color, normals, position and facing direction written in one pass to four render targets.',
        category: 'rendering'
    },
    'dynamic_global_illumination_atelier.html': {
        title: 'Atelier — Dynamic Global Illumination, Day & Night',
        description:
            'Explore a warm original room by day and lamplight, with DDGI color bounce, an opening door, wall-color changes, and a movable reading lamp.',
        category: 'lighting',
        backend: 'webgpu'
    },
    'rain_tea_garden.html': {
        title: '雨后茶寮 / After the rain',
        description:
            'Visit a Blender-authored anime garden after the rain: warm tea-house light, DDGI color bounce, shadowed mist, fallen-petal decals and layered transparent glass under morning or evening light.',
        category: 'lighting',
        backend: 'webgpu'
    },
    'geometry_color.html': {
        title: 'Vertex Colors',
        description:
            'Interpolate vertex colors across a plane folded into a spectral Möbius ribbon.',
        category: 'geometry'
    },
    'geometry_custom.html': {
        title: 'Twin Foxes — Interleaved Geometry',
        keywords: '双色狐狸 狐狸 交错缓冲',
        description:
            'Compare the same faceted fox built with separate or interleaved position and UV buffers. Switch to wireframe to inspect the topology.',
        category: 'geometry'
    },
    'geometry_dynamic.html': {
        title: 'Dynamic Vertex Deformation',
        description:
            'Animate the center vertex of a pleated star and update its normals and vertex buffer in place.',
        category: 'geometry'
    },
    'geometry_dynamic2.html': {
        title: 'Dynamic Buffer Replacement',
        description:
            'Switch a faceted gem between four shapes by replacing vertex, index and normal buffers on one mesh.',
        category: 'geometry'
    },
    'geometry_instanced.html': {
        title: 'Wave Field — Instanced Geometry',
        keywords: '粒子波浪 实例化',
        description:
            'Animate a wave of colored spheres with shared geometry and portable instanced batches.',
        category: 'geometry'
    },
    'geometry_merge.html': {
        title: 'Geometry Merging',
        description:
            'Build a clockwork flower by merging transformed petals and beads into a single geometry.',
        category: 'geometry'
    },
    'geometry_primitives.html': {
        title: 'Geometry Primitives',
        description:
            'Build a miniature orrery with a jade cube, orbiting spheres, line rings and distance fog.',
        category: 'geometry'
    },
    'glTFViewer/index.html': {
        title: 'glTF Viewer',
        description: 'Load glTF 2.0 models from a URL, files, or a dropped folder.',
        category: 'loaders'
    },
    'gltf_material_extensions.html': {
        title: 'Khronos Layered Material Gallery',
        description:
            'Inspect four curated Khronos glTF assets with anisotropy, clearcoat, iridescence, transmission and thickness-aware volume.',
        category: 'materials'
    },
    'ground_truth_ambient_occlusion.html': {
        title: 'The Silent Dragon — Ground-truth Ambient Occlusion',
        description:
            'Read scales, claws, coils, layered stone contacts, and a deep architectural niche through portable temporal GTAO.',
        category: 'post-processing'
    },
    'gtao_acceptance_lab.html': {
        title: 'GTAO — Contact & Edge Lab',
        description:
            'Validate contact scale, thin geometry, depth edges, normal detail, material response, and temporal rejection in a deterministic dual-backend GTAO fixture.',
        category: 'advanced'
    },
    'lifegame.html': {
        title: 'Game of Life — Ping-pong Targets',
        description: 'Paint live cells and evolve them with two alternating render targets.',
        category: 'rendering'
    },
    'live2d.html': {
        title: 'Miku — Live2D Character',
        description:
            'Animate the official Miku sample with eight motions, pointer follow, physics, and close-up views through the shared WebGL 2 and WebGPU renderer.',
        category: 'animation'
    },
    'loader/glTF_loader.html': {
        title: 'glTF Loading',
        description:
            'Track loading progress and compare embedded cameras, transparency and punctual lights across glTF models.',
        category: 'loaders'
    },
    'loader/shader/shader_loader.html': {
        title: 'Shader File Loading',
        description:
            'Load an external vertex and fragment shader to animate a rippling ribbon of light.',
        category: 'loaders'
    },
    'mat1_soft_matter.html': {
        title: 'Soft Matter — 光的触感',
        description:
            'Explore velvet sheen, backlit amber petals and ivory subsurface wax in a sculptural gallery, with live material comparisons and close-up views.',
        category: 'materials'
    },
    'mesh_picker.html': {
        title: 'Porcelain Robot — GPU Mesh Picking',
        keywords: '陶瓷机器人 拾取',
        description:
            'Click a robot part to select it with MeshPicker. Shift-click to add or remove parts.',
        category: 'interaction'
    },
    'normal_map.html': {
        title: 'Brass Compass — Normal Mapping',
        keywords: '黄铜罗盘 法线贴图',
        description:
            'Adjust a procedural normal map to see a fine engraving come into relief under moving light.',
        category: 'materials'
    },
    'particle_collision_theatre.html': {
        title: 'Collision Theatre — Falling Light',
        description:
            'Release a shower of light onto four polished surfaces. Real particle collisions scatter sparks within a quiet architectural frame.',
        category: 'particles'
    },
    'particle_elemental_forge.html': {
        title: 'Elemental Forge — Molten Light',
        description:
            'Molten light rises through a brass instrument: eight emission shapes, fine embers, cold mineral dust, and a calibrated circular plinth.',
        category: 'particles'
    },
    'particle_gpu_nebula.html': {
        title: 'Event Horizon — WebGPU Particle Nebula',
        keywords: '事件视界 黑洞 星云',
        description:
            'A copper accretion disk surrounds a dark core, with glacial dust, WebGPU simulation and resident event routing, plus portable stateless stars.',
        category: 'particles',
        backend: 'webgpu'
    },
    'particle_noise_fields.html': {
        title: 'Turbulence Atlas — Mineral Currents',
        description:
            'Fine grains and soft mist flow through four mineral currents, with coherent particle velocities, vector and curl noise, and gradual dissolution.',
        category: 'particles'
    },
    'particle_orbital_weave.html': {
        title: 'Orbital Weave — A Choreography of Light',
        description:
            'Two comets shed granular wakes while three luminous ribbon and trail systems follow independent inclinations, directions, and periods.',
        category: 'particles'
    },
    'pbr2.html': {
        title: 'PBR Material Lab',
        description:
            'Read metallic and roughness response across a controlled 30-sample HDR material studio.',
        category: 'materials'
    },
    'pbr_layered_materials.html': {
        title: 'Layered PBR Studio',
        description:
            'Toggle anisotropy, clearcoat, transmission and volume across a cinematic engine-owned HDR material studio.',
        category: 'materials'
    },
    'physics/rapier2d_marble.html': {
        title: 'Marble works — 2D Physics Machine',
        description:
            'Guide 30 marbles through motorized splitters, collision pins and five sensor scoring lanes in a layered mechanical cabinet with automatic recirculation.',
        category: 'physics'
    },
    'physics/rapier3d.html': {
        title: 'Impulse garden — Rigid Body Studies',
        description:
            'Start a 29-domino chain reaction, launch a CCD projectile into a stacked tower, and apply impulses to compound bodies in a porcelain-and-brass physics garden.',
        category: 'physics'
    },
    'physics/rapier_bridge.html': {
        title: 'Suspension atelier — Loads & Constraints',
        description:
            'Load a miniature suspension bridge and watch segmented decking, dynamic cable links and spring hangers distribute weight through real constraints.',
        category: 'physics'
    },
    'physics/rapier_character.html': {
        title: 'Clockwork courier — Character Controller',
        description:
            'Guide a porcelain courier through a miniature obstacle course using collision-constrained character motion, stair assistance, jumping and visible scene queries.',
        category: 'physics'
    },
    'physics/rapier_joints.html': {
        title: 'Kinetic engine — Coupled Mechanisms',
        description:
            'Drive a machined flywheel, connecting rod and prismatic slider, then disturb a spring-coupled double pendulum to trace motion through a complete mechanism.',
        category: 'physics'
    },
    'physics/rapier_materials.html': {
        title: 'Material atelier — Restitution & Friction',
        description:
            'Release four matched samples in calibrated bounce instruments and compare four independent friction ramps with live rebound and travel measurements.',
        category: 'physics'
    },
    'pointLight.html': {
        title: 'Firefly Pond — Point Lights',
        keywords: '萤火莲池 萤火虫 莲花 点光源',
        description:
            'Follow three fireflies around a pearl lotus as their light plays across the rippled pool.',
        category: 'lighting'
    },
    'post_process.html': {
        title: 'Post-process Kernels',
        description:
            'Switch convolution kernels over the same rendered scene and compare their output.',
        category: 'post-processing'
    },
    'quickStart.html': {
        title: 'Quick Start',
        description:
            'Build a floating puzzle cube with a perspective camera, glossy PBR tiles and a glowing core.',
        category: 'getting-started'
    },
    'raycast.html': {
        title: 'Crystal Wings — Raycasting & Pointer Events',
        keywords: '水晶蝴蝶 射线',
        description:
            'Hover over a crystal butterfly to trace the hit point. Tap a wing to reveal the depth order of its facets.',
        category: 'interaction'
    },
    'renderTarget.html': {
        title: 'Render Targets & MSAA',
        description:
            'Compare the same offscreen scene rendered with one sample and four samples per pixel. Zoom in to see the edges.',
        category: 'rendering'
    },
    'screen_space_global_illumination_chapel.html': {
        title: 'Prismatic Vespers — Screen-space Global Illumination',
        description:
            'Enter a procedural brutalist chapel where portable stochastic SSGI transports cyan, vermilion, violet, and warm emissive radiance across pale stone.',
        category: 'post-processing'
    },
    'screen_space_reflections_palace.html': {
        title: 'Afterimage — Screen-space Reflections',
        description:
            'Stage the Khronos Car Concept in a seamless smoked-lacquer studio with hierarchical ray tracing, confidence filtering, and temporal reflection resolve.',
        category: 'post-processing',
        backend: 'webgpu'
    },
    'local_reflections_gallery.html': {
        title: 'Adjacent — Local Reflections',
        description:
            'Explore two connected rooms with a cloned glTF model, budgeted HDR reflection captures, parallax correction, probe blending and roughness filtering.',
        category: 'post-processing'
    },
    'scriptable_pipeline.html': {
        title: 'Scriptable Pipeline',
        description:
            'Shape a sculptural gallery with portable highlight extraction, separable bloom, and depth-aware spectral finishing. Compare the result and inspect color, bloom, depth, and contours.',
        category: 'post-processing'
    },
    'shaderToy.html': {
        title: 'ShaderToy',
        description: 'Run an interactive fragment shader with pointer and time inputs.',
        category: 'materials'
    },
    'shader_material.html': {
        title: 'Custom Shader Material',
        description:
            'Bind portable GLSL to registered std140 uniform blocks and texture samplers, and update reusable buffers each frame.',
        category: 'materials'
    },
    'shadow.html': {
        title: 'Directional & Spot Shadows',
        description:
            'Compare sunlight and twin spotlights in a terracotta courtyard. Adjust the cone edge and watch the shadows move.',
        category: 'lighting'
    },
    'shadow_residency_sanctum.html': {
        title: 'Umbra Sanctum — Shadow Page Residency',
        description:
            'Enter a procedural moonlit nave where moving GPU Scene casters, fair page circulation, camera-layer isolation, CSM cadence, volumetric shafts, SSR, GTAO, and bloom exercise submission-aware shadow residency.',
        category: 'lighting',
        backend: 'webgpu'
    },
    'snow.html': {
        title: 'Winter Lights — Instanced Snow',
        keywords: '极光雪夜 雪景 飘雪',
        description:
            'Watch snow drift over a lantern-lit forest. One instanced billboard geometry carries 10,000 flakes.',
        category: 'particles'
    },
    'sphericalHarmonics.html': {
        title: 'Spherical Harmonics',
        description: 'Use nine environment irradiance coefficients to light a grid of PBR spheres.',
        category: 'lighting'
    },
    'stencilTest.html': {
        title: 'Sunset Portal — Stencil Masking',
        keywords: '日落 星夜 模板遮罩',
        description:
            'Slide between night and sunset inside a portal cut out by the stencil buffer.',
        category: 'rendering'
    },
    'stormfront_observatory.html': {
        title: 'Tempest Reliquary — Physical Atmosphere',
        description:
            'Unseal a gilded Khronos dragon beneath a Rayleigh–Mie–ozone storm sky with GPU histogram exposure, temporal half-resolution clouds, cloud shadows, aerial perspective, and froxel light shafts.',
        category: 'lighting',
        backend: 'webgpu'
    },
    'temporal_aa_observatory.html': {
        title: 'Temporal Observatory — Signals in Deep Time',
        description:
            'Stress fused motion vectors, visibility-aware history, logarithmic depth rejection, and fixed-scale TAAU in a kinetic WebGPU constellation.',
        category: 'post-processing',
        backend: 'webgpu'
    },
    'textureLod.html': {
        title: 'Explicit Texture LOD',
        description:
            'Set the mip level of a detailed moonlit illustration and inspect the loss of fine detail.',
        category: 'textures'
    },
    'uv_map.html': {
        title: 'UV Mapping',
        description:
            'Trace UV edges from a moving model onto its texture atlas and compare sRGB with linear color.',
        category: 'materials'
    },
    'video.html': {
        title: 'Video Texture',
        description: 'Play a local video on a PBR surface using the shared texture upload path.',
        category: 'textures'
    },
    'volumetric_neon_reliquary.html': {
        title: 'Neon Reliquary — Froxel Volumetric Lighting',
        description:
            'Enter Khronos Sponza as a neon reliquary where temporal froxels, local fog volumes, clustered spotlights, and depth-aware visibility turn light into architecture.',
        category: 'lighting',
        backend: 'webgpu'
    },
    'webxr.html': {
        title: 'WebXR Session',
        description: 'Enter an immersive WebXR session on a supported device using WebGL 2.',
        category: 'interaction',
        backend: 'webgl2'
    },
    'wireframe.html': {
        title: 'Wireframe Rendering',
        description: 'Trace the topology of a skinned glTF model in luminous cyan as it moves.',
        category: 'geometry'
    }
};

const CATEGORY_SEARCH_TERMS: Readonly<Record<ExampleCategoryId, string>> = {
    'getting-started': '入门 开始 基础',
    '2d': '二维 精灵 文本 排序 图集 动画 按钮',
    geometry: '几何 顶点 网格 实例化',
    materials: '材质 着色器 法线 透明',
    lighting: '灯光 光照 阴影 环境 天空 大气',
    textures: '纹理 贴图 视频 图像',
    animation: '动画 混合 状态',
    audio: '音频 音乐 钢琴 声音 空间 混响 琴键 曲谱 midi',
    particles: '粒子 发射 噪声 轨迹 碰撞',
    rendering: '渲染 缓冲 深度 离屏',
    'post-processing': '后处理 泛光 反射 遮蔽 抗锯齿 全局光照',
    compute: '计算 GPU 粒子 光线追踪 路径追踪',
    interaction: '交互 拾取 射线 相机 输入',
    loaders: '加载 模型 工具 查看器',
    physics: '物理 刚体 关节 碰撞 角色 桥梁',
    advanced: '诊断 资源 生命周期 底层 测试'
};

function createEntry(path: string): ExampleCatalogEntry {
    const definition = EXAMPLE_DEFINITIONS[path];
    if (!definition) throw new Error(`Missing example catalog metadata: ${path}`);
    const { title, description, category } = definition;
    const id = path.slice(0, -'.html'.length);
    const supportedBackends = definition.backend ? [definition.backend] : BOTH_BACKENDS;
    const sourcePath = path === 'glTFViewer/index.html' ? 'glTFViewer/app/index.ts' : `${id}.ts`;
    const defaultQuery =
        path === 'glTFViewer/index.html'
            ? Object.freeze({ url: './models/Tmall/Tmall.gltf' })
            : Object.freeze({});
    const categoryLabel = EXAMPLE_CATEGORIES.find(item => item.id === category)?.label ?? category;
    return Object.freeze({
        id,
        path,
        title,
        description,
        category,
        sourcePath,
        supportedBackends: Object.freeze(supportedBackends),
        defaultQuery,
        featured: HIGHLIGHT_IDS.includes(id),
        searchText:
            `${title} ${description} ${path} ${category} ${categoryLabel} ${CATEGORY_SEARCH_TERMS[category]} ${definition.keywords ?? ''}`.toLowerCase()
    });
}

export function createExampleCatalog(paths: readonly string[]): readonly ExampleCatalogEntry[] {
    const pages = paths.filter(path => path !== 'index.html' && path !== 'list.html');
    const discovered = new Set(pages);
    if (discovered.size !== pages.length) throw new Error('Duplicate example paths');
    for (const path of Object.keys(EXAMPLE_DEFINITIONS)) {
        if (!discovered.has(path)) throw new Error(`Catalog references missing example: ${path}`);
    }
    return Object.freeze(
        pages.map(createEntry).sort((left, right) => {
            const categoryDifference =
                (CATEGORY_ORDER.get(left.category) ?? 0) -
                (CATEGORY_ORDER.get(right.category) ?? 0);
            return (
                categoryDifference ||
                left.title.localeCompare(right.title, 'en', { sensitivity: 'base' })
            );
        })
    );
}

export function examplesForBackend(
    catalog: readonly ExampleCatalogEntry[],
    backend: CatalogBackend
): readonly ExampleCatalogEntry[] {
    return catalog.filter(entry => entry.supportedBackends.includes(backend));
}

/** Search words may appear in any order, across title, purpose, path, and category. */
export function matchesExampleSearch(entry: ExampleCatalogEntry, query: string): boolean {
    return query
        .trim()
        .toLowerCase()
        .split(/\s+/u)
        .every(word => entry.searchText.includes(word));
}

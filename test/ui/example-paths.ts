import { readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export type ExampleBackend = 'webgl2' | 'webgpu';

export interface ExampleCase {
    readonly path: string;
    readonly backend: ExampleBackend;
}

export type ExampleCompletionContract =
    'compressed-textures' | 'gltf-viewer' | 'resource-diagnostics';

export const EXAMPLE_BACKENDS = ['webgl2', 'webgpu'] as const;
export const PHYSICS_RELEASE_TEST_EXAMPLES = [
    { name: 'impulse', path: 'physics/rapier3d.html', chapter: '01' },
    { name: 'materials', path: 'physics/rapier_materials.html', chapter: '02' },
    { name: 'joints', path: 'physics/rapier_joints.html', chapter: '03' },
    { name: 'marble', path: 'physics/rapier2d_marble.html', chapter: '04' },
    { name: 'character', path: 'physics/rapier_character.html', chapter: '05' },
    { name: 'bridge', path: 'physics/rapier_bridge.html', chapter: '06' }
] as const;
export const PHYSICS_RELEASE_TEST_CASES = PHYSICS_RELEASE_TEST_EXAMPLES.flatMap(scene =>
    EXAMPLE_BACKENDS.map(backend => ({ ...scene, backend }))
);
export const WEBGL2_ONLY_EXAMPLE_PATHS = ['webxr.html'] as const;
export const WEBGPU_ONLY_EXAMPLE_PATHS = [
    'meshlet_strata.html',
    'bloom.html',
    'clustered_forward_plus_sponza.html',
    'clustered_forward_plus_lumen.html',
    'dynamic_global_illumination_atelier.html',
    'rain_tea_garden.html',
    'volumetric_neon_reliquary.html',
    'stormfront_observatory.html',
    'shadow_residency_sanctum.html',
    'screen_space_reflections_palace.html',
    'temporal_aa_observatory.html',
    'gaussian_splatting.html',
    'mutracer.html',
    'compute_gpu_driven.html',
    'compute_eclipse_shrine.html',
    'compute_particles.html',
    'particle_gpu_nebula.html',
    'compute_raytracing.html'
] as const;
export const NON_RENDERING_EXAMPLE_PATHS = [] as const;
export const DEDICATED_RELEASE_TEST_EXAMPLE_PATHS = [
    'windmere.html',
    'meshlet_strata.html',
    'tidepost_harbor.html',
    'mat1_soft_matter.html',
    'live2d.html',
    'scriptable_pipeline.html',
    'screen_space_global_illumination_chapel.html',
    'cascaded_shadows.html',
    'clustered_forward_plus_sponza.html',
    'clustered_forward_plus_lumen.html',
    'dynamic_global_illumination_atelier.html',
    'rain_tea_garden.html',
    'volumetric_neon_reliquary.html',
    'stormfront_observatory.html',
    'shadow_residency_sanctum.html',
    'shaderToy.html',
    ...PHYSICS_RELEASE_TEST_EXAMPLES.map(scene => scene.path)
] as const;
// The generic gate must opt into frame pacing for the same scenes that it pauses
// for compositor capture. Other test=1 pages can have their own capture protocol.
const stableCaptureParameters = {
    'animation.html': { test: '1' },
    'areaLight.html': { test: '1' },
    'audio_piano.html': { test: '1', quality: 'production' },
    'mutracer.html': { test: '1' },
    'geometry_primitives.html': { test: '1' },
    'particle_collision_theatre.html': { test: '1' },
    'quickStart.html': { test: '1' },
    'pointLight.html': { test: '1' },
    'shadow.html': { test: '1' }
} as const;
export const EXAMPLE_QUERY_PARAMETERS: Readonly<
    Partial<Record<string, Readonly<Record<string, string>>>>
> = {
    ...stableCaptureParameters,
    'meshlet_strata.html': { test: '1' },
    'loader/glTF_loader.html': { model: 'BoomBox' },
    'gaussian_splatting.html': { test: '1' },
    'live2d.html': { test: '1' },
    'tidepost_harbor.html': { test: '1' },
    'windmere.html': { test: '1' },
    'mat1_soft_matter.html': { test: '1' },
    'cascaded_shadows.html': { test: '1' },
    'clustered_forward_plus_lumen.html': { test: '1' },
    'dynamic_global_illumination_atelier.html': { test: '1' },
    'rain_tea_garden.html': { test: '1' },
    'compute_eclipse_shrine.html': { test: '1' },
    'particle_gpu_nebula.html': { test: '1' },
    'ground_truth_ambient_occlusion.html': { test: '1' },
    'gtao_acceptance_lab.html': { test: '1' },
    'screen_space_global_illumination_chapel.html': { test: '1' },
    'screen_space_reflections_palace.html': { test: '1' },
    'local_reflections_gallery.html': { test: '1' },
    'stormfront_observatory.html': { test: '1' },
    'shadow_residency_sanctum.html': { test: '1' },
    'temporal_aa_observatory.html': { test: '1' },
    'glTFViewer/index.html': { url: '/examples/models/Tmall/Tmall.gltf' }
};
export const EXAMPLE_COMPLETION_CONTRACTS: Readonly<
    Partial<Record<string, ExampleCompletionContract>>
> = {
    'compressed_texture.html': 'compressed-textures',
    'glTFViewer/index.html': 'gltf-viewer'
};

const webgl2OnlyExamples = new Set<string>(WEBGL2_ONLY_EXAMPLE_PATHS);
const webgpuOnlyExamples = new Set<string>(WEBGPU_ONLY_EXAMPLE_PATHS);
const nonRenderingExamples = new Set<string>(NON_RENDERING_EXAMPLE_PATHS);
const dedicatedReleaseTestExamples = new Set<string>(DEDICATED_RELEASE_TEST_EXAMPLE_PATHS);
const examplesDirectory = fileURLToPath(new URL('../../examples/', import.meta.url));

function collectHtmlFiles(directory: string): string[] {
    return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
        const path = join(directory, entry.name);
        if (entry.isDirectory()) return collectHtmlFiles(path);
        return entry.isFile() && entry.name.endsWith('.html') ? [path] : [];
    });
}

export const examplePaths = Object.freeze(
    collectHtmlFiles(examplesDirectory)
        .map(path => relative(examplesDirectory, path).split(sep).join('/'))
        .sort()
);

export function backendsForExample(examplePath: string): readonly ExampleBackend[] {
    if (webgl2OnlyExamples.has(examplePath)) return ['webgl2'];
    if (webgpuOnlyExamples.has(examplePath)) return ['webgpu'];
    return EXAMPLE_BACKENDS;
}

export function exampleRequiresRendering(examplePath: string): boolean {
    return !nonRenderingExamples.has(examplePath);
}

export function exampleUsesDedicatedReleaseTest(examplePath: string): boolean {
    return dedicatedReleaseTestExamples.has(examplePath);
}

export function exampleUsesStableCapture(examplePath: string): boolean {
    return Object.hasOwn(stableCaptureParameters, examplePath);
}

export function exampleRequestUrl(examplePath: string, backend: ExampleBackend): string {
    const parameters = new URLSearchParams({
        backend,
        ...(EXAMPLE_QUERY_PARAMETERS[examplePath] ?? {})
    });
    return `/examples/${examplePath}?${parameters.toString()}`;
}

export function completionContractForExample(
    examplePath: string
): ExampleCompletionContract | null {
    return EXAMPLE_COMPLETION_CONTRACTS[examplePath] ?? null;
}

export const exampleCases: readonly ExampleCase[] = Object.freeze(
    examplePaths.flatMap(path => backendsForExample(path).map(backend => ({ path, backend })))
);

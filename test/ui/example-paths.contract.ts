import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { hostedUIArguments, hostedUISpecFiles } from '../../scripts/playwright-ci';
import {
    createExampleCatalog,
    EXAMPLE_CATEGORIES,
    HIGHLIGHT_IDS,
    examplesForBackend,
    matchesExampleSearch
} from '../../examples/shared/catalog';
import {
    DEDICATED_RELEASE_TEST_EXAMPLE_PATHS,
    EXAMPLE_COMPLETION_CONTRACTS,
    EXAMPLE_QUERY_PARAMETERS,
    NON_RENDERING_EXAMPLE_PATHS,
    PHYSICS_RELEASE_TEST_CASES,
    PHYSICS_RELEASE_TEST_EXAMPLES,
    WEBGL2_ONLY_EXAMPLE_PATHS,
    WEBGPU_ONLY_EXAMPLE_PATHS,
    backendsForExample,
    exampleCases,
    examplePaths,
    exampleRequestUrl,
    exampleUsesDedicatedReleaseTest,
    exampleUsesStableCapture
} from './example-paths';
import {
    assertStableInstrumentationHealth,
    completedRenderCommands,
    instrumentationErrorMessage,
    nativeRenderProgress,
    nativeRenderProgressAdvanced,
    unexpectedBackendUsage,
    type FrameRenderHealth
} from './render-health';

const examplesDirectory = fileURLToPath(new URL('../../examples/', import.meta.url));
const repositoryRoot = fileURLToPath(new URL('../../', import.meta.url));
// Reviewed totals live in this contract. Browser tests derive their expectations from the catalog.
const REVIEWED_CATALOG = {
    scenes: 86,
    galleries: 2,
    featured: 25,
    webgl2Only: 1,
    webgpuOnly: 18
} as const;
const genericReleaseTestSource = readFileSync(
    fileURLToPath(new URL('./examples.spec.ts', import.meta.url)),
    'utf8'
);
const dedicatedReleaseTestSource = readFileSync(
    fileURLToPath(new URL('./runtime-parity.spec.ts', import.meta.url)),
    'utf8'
);
const nativeReleaseTestSource = readFileSync(
    fileURLToPath(new URL('./native-webgpu.spec.ts', import.meta.url)),
    'utf8'
);
const volumetricReleaseTestSource = readFileSync(
    fileURLToPath(new URL('./volumetric-lighting.spec.ts', import.meta.url)),
    'utf8'
);
const lumenReleaseTestSource = readFileSync(
    fileURLToPath(new URL('./clustered-forward-plus-lumen.spec.ts', import.meta.url)),
    'utf8'
);
const teaGardenReleaseTestSource = readFileSync(
    fileURLToPath(new URL('./rain-tea-garden.spec.ts', import.meta.url)),
    'utf8'
);
const strataReleaseTestSource = readFileSync(
    fileURLToPath(new URL('./meshlet-strata.spec.ts', import.meta.url)),
    'utf8'
);
const physicsReleaseTestSource = readFileSync(
    fileURLToPath(new URL('./physics.spec.ts', import.meta.url)),
    'utf8'
);
const live2dReleaseTestSource = readFileSync(
    fileURLToPath(new URL('./live2d.spec.ts', import.meta.url)),
    'utf8'
);

function collectHtmlFiles(directory: string): string[] {
    return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
        const path = join(directory, entry.name);
        if (entry.isDirectory()) return collectHtmlFiles(path);
        return entry.isFile() && entry.name.endsWith('.html') ? [path] : [];
    });
}

function independentlyDiscoverHtml(): string[] {
    return collectHtmlFiles(examplesDirectory)
        .map(path => relative(examplesDirectory, path).split(sep).join('/'))
        .sort();
}

describe('example release matrix contract', () => {
    it('discovers every HTML entry recursively with no hand-maintained gallery omissions', () => {
        expect(examplePaths).toEqual(independentlyDiscoverHtml());
        expect(new Set(examplePaths).size).toBe(examplePaths.length);
        expect(examplePaths).toHaveLength(REVIEWED_CATALOG.scenes + REVIEWED_CATALOG.galleries);
    });

    it('ships a WebP preview for each scene without stale gallery assets', () => {
        const directory = join(examplesDirectory, 'previews');
        const names = createExampleCatalog(examplePaths)
            .map(entry => `${entry.id.replaceAll('/', '-')}.webp`)
            .sort();
        expect(readdirSync(directory).sort()).toEqual(names);
        for (const name of names) {
            const file = readFileSync(join(directory, name));
            expect(file.toString('ascii', 0, 4), name).toBe('RIFF');
            expect(file.toString('ascii', 8, 12), name).toBe('WEBP');
            expect(file.readUInt32LE(4) + 8, name).toBe(file.length);
        }
    });

    it('expands every page into its complete reviewed backend matrix', () => {
        const pages = REVIEWED_CATALOG.scenes + REVIEWED_CATALOG.galleries;
        expect(exampleCases).toHaveLength(
            pages * 2 - REVIEWED_CATALOG.webgl2Only - REVIEWED_CATALOG.webgpuOnly
        );
        expect(new Set(exampleCases.map(item => `${item.path}:${item.backend}`)).size).toBe(
            exampleCases.length
        );
        for (const path of examplePaths) {
            const expectedBackends =
                path === 'webxr.html'
                    ? ['webgl2']
                    : path === 'meshlet_strata.html' ||
                        path === 'bloom.html' ||
                        path === 'clustered_forward_plus_sponza.html' ||
                        path === 'clustered_forward_plus_lumen.html' ||
                        path === 'dynamic_global_illumination_atelier.html' ||
                        path === 'rain_tea_garden.html' ||
                        path === 'volumetric_neon_reliquary.html' ||
                        path === 'stormfront_observatory.html' ||
                        path === 'shadow_residency_sanctum.html' ||
                        path === 'screen_space_reflections_palace.html' ||
                        path === 'temporal_aa_observatory.html' ||
                        path === 'gaussian_splatting.html' ||
                        path === 'mutracer.html' ||
                        path === 'compute_gpu_driven.html' ||
                        path === 'compute_eclipse_shrine.html' ||
                        path === 'compute_particles.html' ||
                        path === 'particle_gpu_nebula.html' ||
                        path === 'compute_raytracing.html'
                      ? ['webgpu']
                      : ['webgl2', 'webgpu'];
            expect(backendsForExample(path), path).toEqual(expectedBackends);
            expect(
                exampleCases.filter(item => item.path === path).map(item => item.backend),
                path
            ).toEqual(expectedBackends);
        }
    });

    it('builds complete, categorized gallery metadata with valid source links', () => {
        const catalog = createExampleCatalog(examplePaths);
        expect(catalog).toHaveLength(REVIEWED_CATALOG.scenes);
        expect(new Set(catalog.map(entry => entry.id)).size).toBe(catalog.length);
        expect(new Set(catalog.map(entry => entry.path))).toEqual(
            new Set(examplePaths.filter(path => path !== 'index.html' && path !== 'list.html'))
        );
        expect(new Set(catalog.map(entry => entry.category))).toEqual(
            new Set(EXAMPLE_CATEGORIES.map(category => category.id))
        );
        expect(catalog[0]?.id).toBe('quickStart');
        expect(examplesForBackend(catalog, 'webgl2')).toHaveLength(
            REVIEWED_CATALOG.scenes - REVIEWED_CATALOG.webgpuOnly
        );
        expect(examplesForBackend(catalog, 'webgpu')).toHaveLength(
            REVIEWED_CATALOG.scenes - REVIEWED_CATALOG.webgl2Only
        );
        expect(
            catalog
                .filter(entry => entry.category === 'physics')
                .map(entry => entry.path)
                .sort()
        ).toEqual(PHYSICS_RELEASE_TEST_EXAMPLES.map(scene => scene.path).sort());
        expect(catalog.filter(entry => entry.featured).length).toBeGreaterThan(12);
        expect(catalog.filter(entry => entry.featured).length).toBeLessThan(catalog.length);
        expect(
            examplesForBackend(catalog, 'webgpu').some(entry => entry.path === 'webxr.html')
        ).toBe(false);
        expect(
            examplesForBackend(catalog, 'webgl2').some(
                entry => entry.path === 'clustered_forward_plus_sponza.html'
            )
        ).toBe(false);
        expect(
            examplesForBackend(catalog, 'webgl2').some(
                entry => entry.path === 'clustered_forward_plus_lumen.html'
            )
        ).toBe(false);
        expect(
            examplesForBackend(catalog, 'webgl2').some(
                entry => entry.path === 'compute_gpu_driven.html'
            )
        ).toBe(false);
        expect(
            examplesForBackend(catalog, 'webgl2').some(
                entry => entry.path === 'compute_eclipse_shrine.html'
            )
        ).toBe(false);
        expect(
            examplesForBackend(catalog, 'webgl2').some(
                entry => entry.path === 'compute_particles.html'
            )
        ).toBe(false);
        expect(
            examplesForBackend(catalog, 'webgl2').some(
                entry => entry.path === 'compute_raytracing.html'
            )
        ).toBe(false);
        expect(
            examplesForBackend(catalog, 'webgl2').some(
                entry => entry.path === 'volumetric_neon_reliquary.html'
            )
        ).toBe(false);

        for (const entry of catalog) {
            expect(entry.title.length, `${entry.path} title`).toBeGreaterThan(0);
            expect(entry.description.length, `${entry.path} description`).toBeGreaterThan(0);
            expect(
                existsSync(join(examplesDirectory, entry.sourcePath)),
                `${entry.path} source ${entry.sourcePath}`
            ).toBe(true);
        }
    });

    it('requires reviewed metadata and preserves distinct teaching examples', () => {
        expect(() => createExampleCatalog([...examplePaths, 'unreviewed.html'])).toThrow(
            'Missing example catalog metadata'
        );
        expect(() =>
            createExampleCatalog(examplePaths.filter(path => path !== 'quickStart.html'))
        ).toThrow('Catalog references missing example');
        expect(() => createExampleCatalog([...examplePaths, 'quickStart.html'])).toThrow(
            'Duplicate example paths'
        );
        const catalog = createExampleCatalog(examplePaths);
        const highlights = catalog.filter(entry => entry.featured);
        expect(highlights).toHaveLength(REVIEWED_CATALOG.featured);
        expect(highlights.map(entry => entry.id).sort()).toEqual([...HIGHLIGHT_IDS].sort());
        for (const [name, id] of [
            ['事件视界', 'particle_gpu_nebula'],
            ['萤火莲池', 'pointLight'],
            ['水晶蝴蝶', 'raycast']
        ] as const) {
            expect(
                highlights.filter(entry => matchesExampleSearch(entry, name)).map(entry => entry.id)
            ).toEqual([id]);
        }
        expect(new Set(catalog.map(entry => entry.title)).size).toBe(catalog.length);
        expect(catalog.find(entry => entry.path === 'tidepost_harbor.html')).toMatchObject({
            title: 'Tidepost Harbor / 潮汐邮港',
            category: 'rendering',
            featured: true,
            supportedBackends: ['webgl2', 'webgpu']
        });
        expect(catalog.find(entry => entry.path === 'gaussian_splatting.html')).toMatchObject({
            title: 'Pelagia / 浮光水母 — 3D Gaussian Splatting',
            category: 'compute',
            featured: true,
            supportedBackends: ['webgpu']
        });
        const strata = catalog.find(entry => entry.path === 'meshlet_strata.html');
        expect(strata).toMatchObject({
            title: 'STRATA / 风蚀石庭',
            category: 'rendering',
            featured: true,
            supportedBackends: ['webgpu']
        });
        if (!strata) throw new Error('Missing STRATA example');
        expect(matchesExampleSearch(strata, 'meshlet streaming')).toBe(true);
        expect(matchesExampleSearch(strata, '风蚀 Blender')).toBe(true);
        expect(
            catalog.find(entry => entry.path === 'dynamic_global_illumination_atelier.html')
        ).toMatchObject({
            title: 'Atelier — Dynamic Global Illumination, Day & Night',
            category: 'lighting',
            featured: true,
            supportedBackends: ['webgpu']
        });
        const teaGarden = catalog.find(entry => entry.path === 'rain_tea_garden.html');
        expect(teaGarden).toMatchObject({
            title: '雨后茶寮 / After the rain',
            category: 'lighting',
            featured: true,
            supportedBackends: ['webgpu']
        });
        if (!teaGarden) throw new Error('Missing tea garden example');
        expect(matchesExampleSearch(teaGarden, '雨后 Blender')).toBe(true);
        expect(matchesExampleSearch(teaGarden, 'DDGI decals')).toBe(true);
        const softMatter = catalog.find(entry => entry.path === 'mat1_soft_matter.html');
        expect(softMatter).toMatchObject({
            title: 'Soft Matter — 光的触感',
            category: 'materials',
            featured: true,
            supportedBackends: ['webgl2', 'webgpu']
        });
        if (!softMatter) throw new Error('Missing soft matter example');
        expect(matchesExampleSearch(softMatter, 'sheen subsurface')).toBe(true);
        const piano = catalog.find(entry => entry.path === 'audio_piano.html');
        expect(piano).toMatchObject({
            title: 'NOCTURNE — 魔法钢琴',
            category: 'audio',
            featured: true,
            supportedBackends: ['webgl2', 'webgpu']
        });
        if (!piano) throw new Error('Missing piano example');
        expect(matchesExampleSearch(piano, '钢琴 混响')).toBe(true);
        expect(matchesExampleSearch(piano, '魔法 plumes')).toBe(true);
        expect(matchesExampleSearch(piano, 'spatial piano')).toBe(true);
        expect(matchesExampleSearch(piano, 'midi 曲谱')).toBe(true);
        const categories: Readonly<Record<string, string>> = {
            'depthTexture.html': 'rendering',
            'normal_map.html': 'materials',
            'cameraHelper.html': 'interaction',
            'compute_raytracing.html': 'compute',
            'stormfront_observatory.html': 'lighting',
            'dynamic_global_illumination_atelier.html': 'lighting',
            'rain_tea_garden.html': 'lighting',
            'gtao_acceptance_lab.html': 'advanced'
        };
        for (const [path, category] of Object.entries(categories)) {
            expect(catalog.find(entry => entry.path === path)?.category, path).toBe(category);
        }
        const dynamic = catalog.find(entry => entry.path === 'geometry_dynamic2.html');
        if (!dynamic) throw new Error('Missing dynamic buffer example');
        expect(matchesExampleSearch(dynamic, '  BUFFER   dynamic ')).toBe(true);
        expect(matchesExampleSearch(dynamic, '几何')).toBe(true);
        expect(matchesExampleSearch(dynamic, 'buffer video')).toBe(false);
        for (const entry of catalog) {
            expect(entry.supportedBackends, entry.path).toEqual(backendsForExample(entry.path));
            const html = readFileSync(join(examplesDirectory, entry.path), 'utf8');
            expect(html, entry.path).not.toMatch(/user-scalable=no|maximum-scale=1(?:\.0)?[,"]/u);
        }
    });

    it('uses the curated CC0 HDR environment instead of legacy LDR cube assets', () => {
        const legacyEnvironmentAssets = [
            'bakedDiffuse_01.jpg',
            'bakedDiffuse_02.jpg',
            'bakedDiffuse_03.jpg',
            'bakedDiffuse_04.jpg',
            'bakedDiffuse_05.jpg',
            'bakedDiffuse_06.jpg',
            'px.jpg',
            'nx.jpg',
            'py.jpg',
            'ny.jpg',
            'pz.jpg',
            'nz.jpg'
        ];
        for (const asset of legacyEnvironmentAssets) {
            expect(existsSync(join(examplesDirectory, 'image', asset)), asset).toBe(false);
        }

        const initializationSource = readFileSync(
            join(examplesDirectory, 'shared', 'init.ts'),
            'utf8'
        );
        const environmentSource = readFileSync(
            join(examplesDirectory, 'shared', 'defaultEnvironment.ts'),
            'utf8'
        );
        const environmentDirectory = join(
            examplesDirectory,
            'image',
            'environment',
            'photo-studio-loft-hall'
        );
        const normalizedEnvironmentSource = environmentSource.replaceAll(/\s+/gu, '');
        expect(initializationSource).toContain('loadDefaultEnvironmentMaps()');
        expect(initializationSource).toContain('loadDefaultSkyboxMap()');
        expect(environmentSource).toContain("const RGBD_MAGIC = 'H3DRGBD1'");
        const runtimeEnvironmentAssets = [
            'diffuse.rgbd',
            'specular.rgbd',
            'right.png',
            'left.png',
            'top.png',
            'bottom.png',
            'front.png',
            'back.png'
        ];
        let skyboxFaceSize: number | undefined;
        for (const asset of runtimeEnvironmentAssets) {
            const assetPath = join(environmentDirectory, asset);
            expect(existsSync(assetPath), asset).toBe(true);
            expect(normalizedEnvironmentSource, asset).toContain(
                `newURL('../image/environment/photo-studio-loft-hall/${asset}',import.meta.url)`
            );

            const bytes = readFileSync(assetPath);
            if (asset.endsWith('.png')) {
                const image = PNG.sync.read(bytes);
                expect(image.width, asset).toBeGreaterThan(0);
                expect(image.height, asset).toBe(image.width);
                skyboxFaceSize ??= image.width;
                expect(image.width, asset).toBe(skyboxFaceSize);
                continue;
            }

            expect(bytes.length, asset).toBeGreaterThanOrEqual(16);
            expect(bytes.subarray(0, 8).toString('ascii'), asset).toBe('H3DRGBD1');
            const faceSize = bytes.readUInt32LE(8);
            const levelCount = bytes.readUInt32LE(12);
            expect(faceSize, asset).toBeGreaterThan(0);
            expect(faceSize & (faceSize - 1), asset).toBe(0);
            expect(levelCount, asset).toBe(asset === 'diffuse.rgbd' ? 1 : Math.log2(faceSize) + 1);

            let payloadBytes = 0;
            for (let level = 0; level < levelCount; level += 1) {
                const size = Math.max(1, faceSize >> level);
                payloadBytes += size * size * 4 * 6;
            }
            expect(bytes.length, asset).toBe(16 + payloadBytes);
            const alphaBytes = bytes.subarray(16).filter((_value, index) => index % 4 === 3);
            expect(
                alphaBytes.every(value => value > 0),
                asset
            ).toBe(true);
            if (asset === 'diffuse.rgbd') {
                // Diffuse IBL samples RGB directly; only specular IBL divides by RGBD alpha.
                expect(
                    alphaBytes.every(value => value === 255),
                    asset
                ).toBe(true);
            }
        }
        const harmonics: unknown = JSON.parse(
            readFileSync(join(environmentDirectory, 'spherical-harmonics.json'), 'utf8')
        );
        expect(
            Array.isArray(harmonics) &&
                harmonics.length === 9 &&
                harmonics.every(
                    (coefficient: unknown) =>
                        Array.isArray(coefficient) &&
                        coefficient.length === 3 &&
                        coefficient.every(
                            (value: unknown) => typeof value === 'number' && Number.isFinite(value)
                        )
                ),
            'environment irradiance must contain nine finite RGB spherical-harmonic coefficients'
        ).toBe(true);
        expect(existsSync(join(environmentDirectory, 'README.md'))).toBe(true);
        expect(environmentSource).not.toContain('ASSET_DIRECTORY');
        expect(`${initializationSource}\n${environmentSource}`).not.toMatch(
            /bakedDiffuse_|(?:^|[/_"'])p[xyz]\.jpg|(?:^|[/_"'])n[xyz]\.jpg/u
        );
    });

    it('keeps renderer and completion exceptions explicit and minimal', () => {
        expect(WEBGL2_ONLY_EXAMPLE_PATHS).toEqual(['webxr.html']);
        expect(WEBGPU_ONLY_EXAMPLE_PATHS).toEqual([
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
        ]);
        expect(NON_RENDERING_EXAMPLE_PATHS).toEqual([]);
        expect(DEDICATED_RELEASE_TEST_EXAMPLE_PATHS).toEqual([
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
            'physics/rapier3d.html',
            'physics/rapier_materials.html',
            'physics/rapier_joints.html',
            'physics/rapier2d_marble.html',
            'physics/rapier_character.html',
            'physics/rapier_bridge.html'
        ]);
        expect(exampleUsesDedicatedReleaseTest('cascaded_shadows.html')).toBe(true);
        expect(exampleUsesDedicatedReleaseTest('meshlet_strata.html')).toBe(true);
        expect(exampleUsesDedicatedReleaseTest('clustered_forward_plus_sponza.html')).toBe(true);
        expect(exampleUsesDedicatedReleaseTest('clustered_forward_plus_lumen.html')).toBe(true);
        expect(exampleUsesDedicatedReleaseTest('volumetric_neon_reliquary.html')).toBe(true);
        expect(exampleUsesDedicatedReleaseTest('rain_tea_garden.html')).toBe(true);
        expect(exampleUsesDedicatedReleaseTest('mat1_soft_matter.html')).toBe(true);
        expect(exampleUsesDedicatedReleaseTest('stormfront_observatory.html')).toBe(true);
        expect(exampleUsesDedicatedReleaseTest('shadow_residency_sanctum.html')).toBe(true);
        expect(exampleUsesDedicatedReleaseTest('shaderToy.html')).toBe(true);
        expect(exampleUsesDedicatedReleaseTest('quickStart.html')).toBe(false);
        const genericCases = exampleCases.filter(
            item => !exampleUsesDedicatedReleaseTest(item.path)
        );
        const dedicatedCases = DEDICATED_RELEASE_TEST_EXAMPLE_PATHS.flatMap(path =>
            backendsForExample(path).map(backend => ({ path, backend }))
        );
        expect(genericCases).toHaveLength(exampleCases.length - dedicatedCases.length);
        expect(
            [...genericCases, ...dedicatedCases].map(item => `${item.path}:${item.backend}`).sort()
        ).toEqual(exampleCases.map(item => `${item.path}:${item.backend}`).sort());
        expect(genericReleaseTestSource).toContain(
            'if (exampleUsesDedicatedReleaseTest(examplePath)) continue;'
        );
        expect(genericReleaseTestSource).toContain(
            'cascaded shadow toy diorama demonstrates detail and live controls through ${backend}'
        );
        expect(nativeReleaseTestSource).toContain(
            'Sponza Forward+ exposes stable camera and lighting controls @webgpu'
        );
        expect(volumetricReleaseTestSource).toContain(
            'renders stable, visually material froxel lighting in Neon Reliquary'
        );
        expect(teaGardenReleaseTestSource).toContain(
            'rain tea garden compares GI and volumetric lighting @webgpu'
        );
        expect(teaGardenReleaseTestSource).toContain(
            'rain tea garden compares decals and weighted transparency @webgpu'
        );
        expect(teaGardenReleaseTestSource).toContain(
            'rain tea garden stays still across consecutive TAA phases @webgpu'
        );
        expect(teaGardenReleaseTestSource).toContain(
            'rain tea garden stays interactive across camera views and page lifecycle @webgpu'
        );
        expect(lumenReleaseTestSource).toContain(
            'Lumen renders material multi-light changes through Clustered Forward+ @webgpu'
        );
        expect(dedicatedReleaseTestSource).toContain(
            "for (const backend of ['webgl2', 'webgpu'] as const)"
        );
        expect(dedicatedReleaseTestSource).toContain(
            'ShaderToy pointer input stays screen-space on ${backend}'
        );
        expect(EXAMPLE_COMPLETION_CONTRACTS).toEqual({
            'compressed_texture.html': 'compressed-textures',
            'glTFViewer/index.html': 'gltf-viewer'
        });
        expect(EXAMPLE_QUERY_PARAMETERS).toEqual({
            'meshlet_strata.html': { test: '1' },
            'loader/glTF_loader.html': { model: 'BoomBox' },
            'animation.html': { test: '1' },
            'areaLight.html': { test: '1' },
            'audio_piano.html': { test: '1', quality: 'production' },
            'mutracer.html': { test: '1' },
            'geometry_primitives.html': { test: '1' },
            'particle_collision_theatre.html': { test: '1' },
            'quickStart.html': { test: '1' },
            'pointLight.html': { test: '1' },
            'shadow.html': { test: '1' },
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
            'glTFViewer/index.html': { url: '/examples/models/Tmall/Tmall.gltf' },
            'ground_truth_ambient_occlusion.html': { test: '1' },
            'gtao_acceptance_lab.html': { test: '1' },
            'particle_gpu_nebula.html': { test: '1' },
            'screen_space_global_illumination_chapel.html': { test: '1' },
            'screen_space_reflections_palace.html': { test: '1' },
            'local_reflections_gallery.html': { test: '1' },
            'shadow_residency_sanctum.html': { test: '1' },
            'stormfront_observatory.html': { test: '1' },
            'temporal_aa_observatory.html': { test: '1' }
        });
        for (const path of [
            'animation.html',
            'areaLight.html',
            'audio_piano.html',
            'mutracer.html',
            'geometry_primitives.html',
            'particle_collision_theatre.html',
            'pointLight.html',
            'quickStart.html',
            'shadow.html'
        ]) {
            expect(exampleUsesStableCapture(path), path).toBe(true);
            expect(exampleUsesDedicatedReleaseTest(path), path).toBe(false);
            expect(EXAMPLE_QUERY_PARAMETERS[path]?.['test'], path).toBe('1');
        }
        expect(exampleUsesStableCapture('windmere.html')).toBe(false);
        expect(exampleRequestUrl('glTFViewer/index.html', 'webgpu')).toBe(
            '/examples/glTFViewer/index.html?backend=webgpu&url=%2Fexamples%2Fmodels%2FTmall%2FTmall.gltf'
        );
        expect(exampleRequestUrl('loader/glTF_loader.html', 'webgpu')).toBe(
            '/examples/loader/glTF_loader.html?backend=webgpu&model=BoomBox'
        );
        expect(
            Object.keys(EXAMPLE_COMPLETION_CONTRACTS).every(path => examplePaths.includes(path))
        ).toBe(true);
    });

    it('keeps STRATA in both dedicated WebGPU lanes with real streaming and lifecycle evidence', () => {
        expect(backendsForExample('meshlet_strata.html')).toEqual(['webgpu']);
        expect(exampleRequestUrl('meshlet_strata.html', 'webgpu')).toBe(
            '/examples/meshlet_strata.html?backend=webgpu&test=1'
        );
        expect(strataReleaseTestSource).toContain(
            'STRATA streams finer geometry after a close camera view @webgpu'
        );
        expect(strataReleaseTestSource).toContain(
            'STRATA remains interactive across stable captures and page lifecycle @webgpu'
        );
        expect(strataReleaseTestSource).toContain('captureStableFrame(');
        expect(strataReleaseTestSource).toContain("page.on('requestfinished'");
        expect(strataReleaseTestSource).not.toMatch(/\btest\.(?:skip|fixme)\s*\(/u);
        const packageJson = JSON.parse(
            readFileSync(join(repositoryRoot, 'package.json'), 'utf8')
        ) as { readonly scripts?: Readonly<Record<string, string>> };
        for (const script of ['test:webgpu', 'test:webgpu:native']) {
            expect(packageJson.scripts?.[script], script).toContain(
                'test/ui/meshlet-strata.spec.ts'
            );
        }
    });

    it('schedules the official Live2D example through both dedicated rendering gates', () => {
        expect(backendsForExample('live2d.html')).toEqual(['webgl2', 'webgpu']);
        expect(exampleUsesDedicatedReleaseTest('live2d.html')).toBe(true);
        expect(
            createExampleCatalog(examplePaths).find(entry => entry.path === 'live2d.html')
        ).toMatchObject({ category: 'animation', featured: false });
        expect(exampleRequestUrl('live2d.html', 'webgpu')).toBe(
            '/examples/live2d.html?backend=webgpu&test=1'
        );
        expect(live2dReleaseTestSource).toContain(
            "for (const backend of ['webgl2', 'webgpu'] as const)"
        );
        expect(live2dReleaseTestSource).not.toMatch(/\btest\.(?:skip|fixme)\s*\(/u);
        const packageJson = JSON.parse(
            readFileSync(join(repositoryRoot, 'package.json'), 'utf8')
        ) as { readonly scripts?: Readonly<Record<string, unknown>> };
        for (const [scriptName, expectedBackends] of [
            ['test:ui', ['webgl2', 'webgpu']],
            ['test:ui:webgl2', ['webgl2']],
            ['test:ui:webgl2:ci', ['webgl2']],
            ['test:ui:webgpu', ['webgpu']]
        ] as const) {
            const script =
                scriptName === 'test:ui:webgl2:ci'
                    ? hostedUIArguments().join(' ')
                    : packageJson.scripts?.[scriptName];
            if (typeof script !== 'string') throw new TypeError(`${scriptName} must be a string`);
            expect(script, scriptName).toContain('test/ui/live2d.spec.ts');
            expect(script, scriptName).toContain('--project=chromium');
            expect(script, scriptName).not.toContain('--grep-invert');
            const grep = /--grep (?:"([^"]+)"|(\S+))/u.exec(script);
            const pattern = grep?.[1] ?? grep?.[2];
            const filter = pattern === undefined ? null : new RegExp(pattern, 'u');
            expect(
                ['webgl2', 'webgpu'].filter(backend => filter?.test(`Haru @${backend}`) ?? true),
                scriptName
            ).toEqual(expectedBackends);
        }
    });

    it('assigns every physics backend case to the dedicated interaction and pixel gate', () => {
        const physicsPaths = [
            'physics/rapier3d.html',
            'physics/rapier_materials.html',
            'physics/rapier_joints.html',
            'physics/rapier2d_marble.html',
            'physics/rapier_character.html',
            'physics/rapier_bridge.html'
        ];
        const expectedCases = physicsPaths.flatMap(path =>
            ['webgl2', 'webgpu'].map(backend => `${path}:${backend}`)
        );
        expect(PHYSICS_RELEASE_TEST_EXAMPLES.map(scene => scene.path)).toEqual(physicsPaths);
        expect(PHYSICS_RELEASE_TEST_CASES.map(scene => `${scene.path}:${scene.backend}`)).toEqual(
            expectedCases
        );
        expect(new Set(expectedCases).size).toBe(12);
        expect(
            exampleCases
                .filter(scene => physicsPaths.includes(scene.path))
                .map(scene => `${scene.path}:${scene.backend}`)
                .sort()
        ).toEqual([...expectedCases].sort());
        for (const path of physicsPaths) {
            expect(exampleUsesDedicatedReleaseTest(path), path).toBe(true);
            expect(backendsForExample(path), path).toEqual(['webgl2', 'webgpu']);
        }
        expect(physicsReleaseTestSource).toContain(
            'for (const scene of PHYSICS_RELEASE_TEST_CASES)'
        );
        expect(physicsReleaseTestSource).not.toMatch(/\btest\.(?:skip|fixme)\s*\(/u);
        expect(physicsReleaseTestSource).toContain(
            'assertExhibitPixels(page, backend, testInfo, scene.name)'
        );
        expect(physicsReleaseTestSource).toContain('PNG.sync.read(capture)');
        expect(physicsReleaseTestSource).toContain('testInfo.attach(');
        expect(physicsReleaseTestSource).toContain('installRenderHealthProbe(page)');
        expect(physicsReleaseTestSource).toContain('awaitTrackedGPUQueues(page)');
        expect(physicsReleaseTestSource).toContain('assertStableInstrumentationHealth(');
        const packageJson = JSON.parse(
            readFileSync(join(repositoryRoot, 'package.json'), 'utf8')
        ) as { readonly scripts?: Readonly<Record<string, unknown>> };
        for (const [scriptName, backends] of [
            ['test:ui', ['webgl2', 'webgpu']],
            ['test:ui:webgl2', ['webgl2']],
            ['test:ui:webgl2:ci', ['webgl2']],
            ['test:ui:webgpu', ['webgpu']]
        ] as const) {
            const script =
                scriptName === 'test:ui:webgl2:ci'
                    ? hostedUIArguments().join(' ')
                    : packageJson.scripts?.[scriptName];
            if (typeof script !== 'string') throw new TypeError(`${scriptName} must be a string`);
            expect(script, scriptName).toContain('test/ui/physics.spec.ts');
            expect(script, scriptName).toContain('--project=chromium');
            expect(script, scriptName).not.toContain('--grep-invert');
            const grep = /--grep (?:"([^"]+)"|(\S+))/u.exec(script);
            const pattern = grep?.[1] ?? grep?.[2];
            const filter = pattern === undefined ? null : new RegExp(pattern, 'u');
            const scheduled = PHYSICS_RELEASE_TEST_CASES.filter(
                scene => filter?.test(`physics ${scene.name} @${scene.backend}`) ?? true
            ).map(scene => `${scene.path}:${scene.backend}`);
            expect(scheduled, scriptName).toEqual(
                physicsPaths.flatMap(path => backends.map(backend => `${path}:${backend}`))
            );
        }
    });

    it('separates the full local browser matrix from hosted CI presentation coverage', () => {
        const packageJson = JSON.parse(
            readFileSync(join(repositoryRoot, 'package.json'), 'utf8')
        ) as {
            readonly scripts?: Readonly<Record<string, unknown>>;
        };
        expect(packageJson.scripts?.['test:browser']).toBe(
            'npm run test:webgpu && npm run test:ui && npm run test:visual'
        );
        expect(packageJson.scripts?.['test:browser:ci']).toBe('npm run test:ui:webgl2:ci');
        expect(packageJson.scripts?.['test:webgpu:native']).toContain(
            'test/ui/clustered-forward-plus-lumen.spec.ts'
        );
        expect(packageJson.scripts?.['test:webgpu']).not.toContain(
            'test/ui/clustered-forward-plus-lumen.spec.ts'
        );
        expect(packageJson.scripts?.['test:ui:webgl2:ci']).toBe('jiti scripts/run-ui-ci.ts');
        for (const script of [
            'test:ui',
            'test:ui:webgl2',
            'test:ui:webgl2:ci',
            'test:ui:webgpu',
            'test:webgpu:native'
        ]) {
            const command =
                script === 'test:ui:webgl2:ci'
                    ? hostedUISpecFiles.join(' ')
                    : packageJson.scripts?.[script];
            expect(command, script).toContain('test/ui/mat1-materials.spec.ts');
            expect(command, script).toContain('test/ui/mat1-soft-matter.spec.ts');
        }
        expect(packageJson.scripts?.['test:visual:webgl2']).toBe(
            'playwright test test/ui/visual.spec.ts --project=chromium --grep "through webgl2"'
        );
        expect(packageJson.scripts?.['test:visual']).toBe(
            'playwright test test/ui/visual.spec.ts --project=chromium --grep @visual'
        );
        const validateCI = packageJson.scripts?.['validate:ci'];
        expect(validateCI).toBeTypeOf('string');
        if (typeof validateCI !== 'string') throw new TypeError('validate:ci must be a string');
        expect(validateCI).toContain('npm run test:rhi');
        expect(validateCI).toContain('npm run test:browser:ci');
        expect(validateCI).not.toMatch(/npm run test:browser(?:\s|&&|$)/u);
    });

    it('keeps WebXR native access controlled and recovers failed or lost sessions', () => {
        const source = readFileSync(join(examplesDirectory, 'webxr.ts'), 'utf8');

        expect(source).not.toMatch(/native\s*\.\s*gl/u);
        expect(source).toMatch(/native\.makeXRCompatible\(\)/u);
        expect(source).toMatch(/native\.createXRWebGLLayer\(/u);
        expect(source).toMatch(/renderer\.on\('webglContextLost'/u);
        expect(source).toMatch(/renderer\.on\('webglContextRestored'/u);
        expect(source).toMatch(/function handleWebGLContextLost[\s\S]*?session\.end\(\)\.catch/u);
        expect(source).toMatch(/ignoredSessionEnds\.add\(session\)/u);
        expect(source).toMatch(/await session\.end\(\)/u);
        expect(source).toMatch(/if \(!webGLContextLost\) restoreWindowPresentation\(\)/u);
    });

    it('requires native draw calls instead of accepting clears or queue submissions', () => {
        const frame = {
            url: 'https://example.test/example.html',
            snapshot: {
                webgl2Contexts: 1,
                webgl2ClearCalls: 4,
                webgl2DrawCalls: 0,
                webgpuCanvasAcquisitions: 3,
                webgpuRenderPasses: 3,
                webgpuDrawCalls: 0,
                webgpuQueueSubmissions: 5,
                instrumentationErrors: []
            }
        } satisfies FrameRenderHealth;
        const health: readonly FrameRenderHealth[] = [frame];

        expect(completedRenderCommands(health, 'webgl2')).toBe(0);
        expect(completedRenderCommands(health, 'webgpu')).toBe(0);

        const withDraws: readonly FrameRenderHealth[] = [
            {
                ...frame,
                snapshot: {
                    ...frame.snapshot,
                    webgl2DrawCalls: 2,
                    webgpuDrawCalls: 7
                }
            }
        ];
        expect(completedRenderCommands(withDraws, 'webgl2')).toBe(2);
        expect(completedRenderCommands(withDraws, 'webgpu')).toBe(7);
        const webglBefore = nativeRenderProgress(health, 'webgl2');
        const webglAfter = nativeRenderProgress(withDraws, 'webgl2');
        expect(nativeRenderProgressAdvanced(webglBefore, webglAfter, 'webgl2')).toBe(true);
        const webgpuBefore = nativeRenderProgress(health, 'webgpu');
        const webgpuDrawWithoutSubmit = nativeRenderProgress(withDraws, 'webgpu');
        expect(nativeRenderProgressAdvanced(webgpuBefore, webgpuDrawWithoutSubmit, 'webgpu')).toBe(
            false
        );
        const drawnFrame = withDraws[0];
        if (!drawnFrame) throw new Error('The native draw contract requires one frame.');
        const withDrawAndSubmit: readonly FrameRenderHealth[] = [
            {
                ...drawnFrame,
                snapshot: {
                    ...drawnFrame.snapshot,
                    webgpuQueueSubmissions: 6
                }
            }
        ];
        expect(
            nativeRenderProgressAdvanced(
                webgpuBefore,
                nativeRenderProgress(withDrawAndSubmit, 'webgpu'),
                'webgpu'
            )
        ).toBe(true);
        expect(
            completedRenderCommands(
                [
                    {
                        ...frame,
                        snapshot: {
                            ...frame.snapshot,
                            webgpuCanvasAcquisitions: 0,
                            webgpuDrawCalls: 7
                        }
                    }
                ],
                'webgpu'
            )
        ).toBe(0);
    });

    it('preserves GPU validation messages from browser-native non-Error objects', () => {
        expect(
            instrumentationErrorMessage({ message: "'fwidth' requires uniform control flow" })
        ).toBe("'fwidth' requires uniform control flow");
        expect(instrumentationErrorMessage(new Error('device lost'))).toBe('device lost');
        expect(instrumentationErrorMessage({ code: 7 })).toBe('[object Object]');
    });

    it('rejects hidden work from the backend that was not selected', () => {
        const health: readonly FrameRenderHealth[] = [
            {
                url: 'https://example.test/mixed-backends.html',
                snapshot: {
                    webgl2Contexts: 1,
                    webgl2ClearCalls: 0,
                    webgl2DrawCalls: 1,
                    webgpuCanvasAcquisitions: 1,
                    webgpuRenderPasses: 1,
                    webgpuDrawCalls: 1,
                    webgpuQueueSubmissions: 1,
                    instrumentationErrors: []
                }
            }
        ];

        expect(unexpectedBackendUsage(health, 'webgpu')).toEqual([
            'https://example.test/mixed-backends.html: selected WebGPU but created 1 WebGL2 context(s)'
        ]);
        expect(unexpectedBackendUsage(health, 'webgl2')).toEqual([
            'https://example.test/mixed-backends.html: selected WebGL2 but issued 4 WebGPU operation(s)'
        ]);
    });

    it('fences GPU queues before sampling delayed uncaptured validation errors', async () => {
        const observations: string[] = [];
        const initialFrame = {
            url: 'https://example.test/delayed-validation.html',
            snapshot: {
                webgl2Contexts: 0,
                webgl2ClearCalls: 0,
                webgl2DrawCalls: 0,
                webgpuCanvasAcquisitions: 1,
                webgpuRenderPasses: 1,
                webgpuDrawCalls: 1,
                webgpuQueueSubmissions: 1,
                instrumentationErrors: []
            }
        } satisfies FrameRenderHealth;
        let health: readonly FrameRenderHealth[] = [initialFrame];

        const finalGate = assertStableInstrumentationHealth(
            'webgpu',
            'delayed WebGPU validation contract',
            {
                waitForStableAnimationFrames: () => {
                    observations.push('stable-frames');
                    return Promise.resolve();
                },
                awaitTrackedGPUQueues: () => {
                    observations.push('gpu-queues');
                    health = [
                        {
                            ...initialFrame,
                            snapshot: {
                                ...initialFrame.snapshot,
                                instrumentationErrors: [
                                    'webgpu.device.uncapturederror: delayed validation failure'
                                ]
                            }
                        }
                    ];
                    return Promise.resolve();
                },
                readRenderHealth: () => {
                    observations.push('final-health');
                    return Promise.resolve(health);
                }
            }
        );

        await expect(finalGate).rejects.toThrow('delayed validation failure');
        expect(observations).toEqual(['stable-frames', 'gpu-queues', 'final-health']);
    });

    it('treats queue fence rejection and device loss as hard final-gate failures', async () => {
        const observations: string[] = [];
        const queueFailure = assertStableInstrumentationHealth('webgpu', 'queue failure', {
            waitForStableAnimationFrames: () => {
                observations.push('stable-frames');
                return Promise.resolve();
            },
            awaitTrackedGPUQueues: () => {
                observations.push('gpu-queues');
                return Promise.reject(new Error('native queue fence rejected'));
            },
            readRenderHealth: () => {
                observations.push('final-health');
                return Promise.resolve([]);
            }
        });
        await expect(queueFailure).rejects.toThrow('native queue fence rejected');
        expect(observations).toEqual(['stable-frames', 'gpu-queues']);

        const lostDeviceFrame: FrameRenderHealth = {
            url: 'https://example.test/device-lost.html',
            snapshot: {
                webgl2Contexts: 0,
                webgl2ClearCalls: 0,
                webgl2DrawCalls: 0,
                webgpuCanvasAcquisitions: 1,
                webgpuRenderPasses: 1,
                webgpuDrawCalls: 1,
                webgpuQueueSubmissions: 1,
                instrumentationErrors: ['webgpu.device.lost: reason=unknown']
            }
        };
        await expect(
            assertStableInstrumentationHealth('webgpu', 'device loss', {
                waitForStableAnimationFrames: () => Promise.resolve(),
                awaitTrackedGPUQueues: () => Promise.resolve(),
                readRenderHealth: () => Promise.resolve([lostDeviceFrame])
            })
        ).rejects.toThrow('webgpu.device.lost: reason=unknown');
    });
});

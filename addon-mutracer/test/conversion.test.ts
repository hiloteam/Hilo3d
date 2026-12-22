import { describe, expect, it } from 'vitest';
import * as H from 'hilo3d';
import { Engine } from '@meimu/mutracer';
import { environmentLight } from '../src/environment.js';
import { MuTracer, createMuTracerSession, loadMaterialX, loadOIDN } from '../src/advanced.js';
import { GeometryCache } from '../src/geometry.js';
import { MaterialCache } from '../src/material.js';
import { HiloSync } from '../src/HiloSync.js';
import { createMuTracerStageSystem, MUTRACER_STAGE_SERVICE } from '../src/index.js';

function triangle(): H.Geometry {
    return new H.Geometry({
        vertices: new H.GeometryData(new Float32Array([8, 0, 0, 0, 8, 1, 0, 0, 8, 0, 1, 0]), 3, {
            offset: 4,
            stride: 16
        }),
        normals: new H.GeometryData(new Int8Array([0, 0, 127, 0, 0, 127, 0, 0, 127]), 3, {
            normalized: true
        }),
        uvs: new H.GeometryData(new Uint16Array([0, 0, 65535, 0, 0, 65535]), 2, {
            normalized: true
        }),
        uvs1: new H.GeometryData(new Float32Array([0, 1, 1, 1, 0, 0]), 2),
        indices: new H.GeometryData(new Uint8Array([0, 1, 2]), 1)
    });
}

function texture(): H.Texture<Uint8Array> {
    return new H.Texture({
        width: 1,
        height: 2,
        image: new Uint8Array([17, 22, 39, 255, 168, 215, 3, 255]),
        wrapS: H.constants.CLAMP_TO_EDGE,
        wrapT: H.constants.MIRRORED_REPEAT
    });
}

describe('MuTracer scene conversion', () => {
    it('handles interleaved attributes, normalization, local sharing and source revisions', () => {
        const source = triangle();
        const cache = new GeometryCache();
        const result = cache.get(source);
        expect(cache.get(source)).toBe(result);
        expect([...result.position.array]).toEqual([0, 0, 0, 1, 0, 0, 0, 1, 0]);
        expect([...result.normal.array]).toEqual([0, 0, 1, 0, 0, 1, 0, 0, 1]);
        expect(result.uv?.array).toEqual(new Float32Array([0, 0, 1, 0, 0, 1]));
        expect(result.uv1?.array).toEqual(new Float32Array([0, 1, 1, 1, 0, 0]));
        expect([...result.indices.array]).toEqual([0, 1, 2]);
        source.vertices?.setSubData(1, new Float32Array([0.5]));
        expect(cache.get(source).position.array[0]).toBe(0.5);
        expect(result.position.array[0]).toBe(0);
        source.indices = null;
        expect([...cache.get(source).indices.array]).toEqual([0, 1, 2]);
        source.indices = new H.GeometryData(new Uint16Array([0, 1, 3]), 1);
        expect(() => cache.get(source)).toThrow(/outside vertex/);
    });
    it('maps the metallic-roughness workflow and keeps material edits independent of geometry', () => {
        const geometry = new GeometryCache().get(triangle());
        const cache = new MaterialCache();
        const color = texture();
        const matrix = new H.Matrix3().fromRotationTranslationScale(0, 0.5, 0.25, 2, 3);
        const source = new H.PBRMaterial({
            baseColor: new H.Color(0.25, 0.5, 1, 0.75),
            metallic: 0.4,
            roughness: 0.7,
            baseColorMap: { texture: color, uvSet: 1, transform: matrix },
            normalMap: texture(),
            normalScale: 0.6,
            metallicRoughnessMap: texture(),
            emission: texture(),
            emissionFactor: new H.Color(0.25, 0.5, 0.125),
            coverage: { mode: 'mask', cutoff: 0.4 },
            cullMode: 'none'
        });
        const material = cache.get(source, geometry);
        expect(material.baseColor).toEqual([0.25, 0.5, 1]);
        expect(material.baseMetalness).toBe(0.4);
        expect(material.specularRoughness).toBe(0.7);
        expect(material.map).toMatchObject({
            colorSpace: 'srgb',
            uvChannel: 1,
            uvScale: [2, 3],
            uvOffset: [0.5, 0.25],
            wrapS: 'clamp-to-edge',
            wrapT: 'mirrored-repeat',
            flipY: false
        });
        expect(material.normalScale).toEqual([0.6, 0.6]);
        expect(material.normalMap?.colorSpace).toBe('linear');
        expect(material.metallicRoughnessMap?.image).toMatchObject({
            data: new Uint8Array([17, 22, 39, 255, 168, 215, 3, 255])
        });
        expect(material.metallicRoughnessMap?.colorSpace).toBe('linear');
        expect(material.emissiveMap?.colorSpace).toBe('srgb');
        expect(material.emissionColor).toEqual([0.25, 0.5, 0.125]);
        expect(material.emissionLuminance).toBe(1);
        expect(material.geometryOpacity).toBe(0.75);
        expect(material.alphaMode).toBe('mask');
        expect(material.alphaCutoff).toBe(0.4);
        expect(material.doubleSided).toBe(true);
        const first = material.map;
        source.roughness = 0.1;
        color.needUpdate = true;
        expect(cache.get(source, geometry)).toBe(material);
        expect(material.specularRoughness).toBe(0.1);
        expect(material.map).toBe(first);
        expect(first?.version).toBeGreaterThan(0);
        source.setTextureSlot('baseColor', { texture: texture(), uvSet: 1, encoding: 'linear' });
        expect(cache.get(source, geometry).map).not.toBe(first);
        expect(material.map?.colorSpace).toBe('linear');
    });
    it('converts separate scalar maps from Hilo red to MuTracer green and blue without flipping rows', () => {
        const geometry = new GeometryCache().get(triangle());
        const material = new MaterialCache().get(
            new H.PBRMaterial({ metallicMap: texture(), roughnessMap: texture() }),
            geometry
        );
        for (const slot of [material.roughnessMap, material.metalnessMap]) {
            expect(slot?.image).toMatchObject({
                data: new Uint8Array([17, 17, 17, 255, 168, 168, 168, 255])
            });
        }
    });
    it('maps volume, film thickness, sheen, clearcoat and anisotropic texture bindings', () => {
        const base = new GeometryCache().get(triangle());
        const cache = new MaterialCache();
        const pbr = new H.PBRMaterial({
            transmissionFactor: 1,
            thicknessFactor: 0.02,
            attenuationColor: new H.Color(0.8, 0.3, 0.02),
            attenuationDistance: 0.21,
            transmissionMap: texture(),
            sheenColor: new H.Color(0.3, 0.6, 0.9),
            sheenRoughness: 0.35,
            sheenColorMap: texture(),
            sheenRoughnessMap: texture(),
            anisotropyStrength: 0.71,
            anisotropyRotation: 1.2,
            anisotropyMap: texture(),
            clearcoatFactor: 0.23,
            clearcoatNormalMap: texture(),
            iridescenceFactor: 0.5,
            iridescenceThicknessMaximum: 460,
            iridescenceThicknessMinimum: 110,
            iridescenceThicknessMap: texture()
        });
        const native = cache.get(pbr, base);
        expect(native).toMatchObject({
            transmissionWeight: 1,
            transmissionColor: [0.8, 0.3, 0.02].map(Math.fround),
            transmissionDepth: 0.21,
            geometryThinWalled: false,
            coatWeight: 0.23,
            fuzzColor: [0.3, 0.6, 0.9].map(Math.fround),
            fuzzWeight: 1,
            fuzzRoughness: 0.35,
            specularRoughnessAnisotropy: 0.71,
            specularAnisotropyRotation: 1.2,
            thinFilmWeight: 0.5,
            thinFilmMapChannel: 'g'
        });
        expect(native.thinFilmThickness).toBeCloseTo(0.46);
        expect(native.thinFilmThicknessMinimum).toBeCloseTo(0.11);
        expect(native.fuzzColorMap?.colorSpace).toBe('srgb');
        for (const map of [
            native.thinFilmMap,
            native.transmissionMap,
            native.fuzzRoughnessMap,
            native.anisotropyMap,
            native.coatNormalMap
        ])
            expect(map?.colorSpace).toBe('linear');
        pbr.attenuationDistance = Infinity;
        pbr.thicknessFactor = 0;
        expect(cache.get(pbr, base)).toMatchObject({
            geometryThinWalled: true,
            transmissionDepth: 0,
            transmissionColor: [1, 1, 1]
        });
    });
    it('preserves the selected tangent basis and refreshes replaced streams', () => {
        const geom = triangle();
        const cache = new GeometryCache();
        geom.tangents = new H.GeometryData(
            new Float32Array([1, 0, 0, -1, 1, 0, 0, -1, 1, 0, 0, -1]),
            4
        );
        const first = cache.get(geom, 0);
        expect(first.tangent?.array[3]).toBe(-1);
        expect(cache.get(geom).tangent).toBeUndefined();
        expect(cache.get(geom, 0)).toBe(first);
        geom.tangents.setSubData(3, new Float32Array([1]));
        expect(cache.get(geom, 0).tangent?.array[3]).toBe(1);
    });
    it('adapts an orthographic camera and native instances, lights and material overrides', () => {
        const root = new H.Node();
        const camera = new H.OrthographicCamera({
            left: -3,
            right: 1,
            top: 2,
            bottom: -4,
            near: 0.3,
            far: 50
        });
        const engine = new Engine({ canvas: document.createElement('canvas'), backend: 'webgpu' });
        const source = triangle(),
            material = new H.BasicMaterial();
        const a = new H.Mesh({ geometry: source, material, x: 2 }).addTo(root);
        const b = new H.Mesh({ geometry: source, material, instanceCount: 2 }).addTo(root);
        new H.Mesh({ geometry: source, material }).addTo(root);
        new H.PointLight().addTo(root);
        const glass = new MuTracer.OpenPBRMaterial({ transmissionWeight: 1 });
        const light = new MuTracer.DiskLight();
        const sky = new MuTracer.AmbientLight();
        const instances = new MuTracer.InstancedMesh(new GeometryCache().get(source), glass, {
            count: 2
        });
        const sync = new HiloSync(engine, root, undefined, camera, {
            material: mesh => (mesh === a ? glass : null),
            mesh: mesh => (mesh === b ? instances : undefined),
            light: () => light,
            afterSync(scene, view) {
                scene.lights.push(sky);
                view.focusDistance = 2.25;
            }
        });
        try {
            root.updateMatrixWorld();
            sync.update();
            sync.update();
            expect(engine.camera).toMatchObject({
                projection: 'orthographic',
                left: -3,
                right: 1,
                top: 2,
                bottom: -4,
                focusDistance: 2.25
            });
            expect(engine.scene?.lights).toEqual([light, sky]);
            expect(sync.meshCount).toBe(2);
            expect(engine.scene?.meshes[1]).toBe(instances);
            expect(engine.scene?.meshes[0]?.transform[12]).toBe(2);
            expect(engine.scene?.meshes[0]?.materials[0]).toBe(glass);
        } finally {
            sync.dispose();
            engine.dispose();
        }
    });
    it('updates active morph slots before skinning without replacing the BVH topology', () => {
        const root = new H.Node(),
            joint = new H.Node({ x: 2 }).addTo(root);
        const skeleton = new H.Skeleton({
            jointNodeList: [joint],
            inverseBindMatrices: [new H.Matrix4()]
        });
        const delta = new H.GeometryData(new Float32Array([2, 0, 0, 0, 0, 0, 0, 0, 0]), 3);
        const other = new H.GeometryData(new Float32Array([0, 2, 0, 0, 0, 0, 0, 0, 0]), 3);
        const source = triangle();
        const geometry = new H.MorphGeometry({
            vertices: source.vertices,
            normals: source.normals,
            indices: source.indices,
            targets: { vertices: [delta, other] },
            weights: [0.25, 0],
            skinIndices: new H.GeometryData(new Uint8Array(12), 4),
            skinWeights: new H.GeometryData(
                new Uint8Array([253, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0]),
                4,
                { normalized: true }
            )
        });
        const material = new H.PBRMaterial();
        new H.SkinnedMesh({ geometry, skeleton, material }).addTo(root);
        new H.Mesh({ geometry, material }).addTo(root);
        const engine = new Engine({ canvas: document.createElement('canvas'), backend: 'webgpu' });
        const sync = new HiloSync(engine, root, undefined, new H.PerspectiveCamera());
        const update = (): void => {
            root.updateMatrixWorld();
            sync.update();
        };
        try {
            update();
            const current = engine.scene?.meshes[0]?.geometry;
            if (!current) throw new Error('Missing posed mesh');
            expect(current.position.array[0]).toBeCloseTo(2.5);
            expect(engine.scene?.meshes[1]?.geometry.position.array[0]).toBe(0.5);
            const version = current.version;
            update();
            expect(current.version).toBe(version);
            geometry.update([0.75, 0], [1, 0]);
            joint.x = 3;
            update();
            expect(current).toBe(engine.scene?.meshes[0]?.geometry);
            expect(current.version).toBeGreaterThan(version);
            expect(current.topologyVersion).toBe(0);
            expect(current.position.array[0]).toBeCloseTo(3);
            expect(current.position.array[1]).toBeCloseTo(1.5);
            other.setSubData(1, new Float32Array([4]));
            update();
            expect(current.position.array[1]).toBeCloseTo(3);
            geometry.weights[0] = NaN;
            expect(update).toThrow(/morph weight/);
        } finally {
            sync.dispose();
            engine.dispose();
        }
    });
    it('loads the optional MaterialX and OIDN entry points on demand', async () => {
        expect(typeof (await loadMaterialX()).parseMaterialX).toBe('function');
        expect((await loadOIDN()).OIDN_MODEL_FILENAMES.standard).toMatch(/tza$/);
    });
    it('orients HDR lighting, preserves unbounded radiance and maps subsurface distances', async () => {
        const data = new Float32Array([0.33, 0.78, 6, 1, 0, 0, 0, 1]);
        const light = await environmentLight({
            map: { width: 2, height: 1, data },
            rotation: Math.PI / 2,
            intensity: 2
        });
        expect(light.map.image).toMatchObject({ data });
        expect(light.transform[2]).toBeCloseTo(-1);
        expect(light.intensity).toBe(2);
        const pbr = new H.PBRMaterial({
            metallic: 0,
            subsurfaceProfile: new H.SubsurfaceScatteringProfile({ radius: [0.04, 0.01, 0.005] }),
            subsurfaceThickness: 0.02,
            subsurfaceFactor: 0.6
        });
        const material = new MaterialCache().get(pbr, new GeometryCache().get(triangle()));
        expect(material).toMatchObject({
            subsurfaceWeight: 0.6,
            subsurfaceRadius: 0.02,
            subsurfaceRadiusScale: [1, 0.5, 0.25]
        });
    });
    it('rejects absent UV channels and released images', () => {
        const g = triangle();
        g.uvs1 = null;
        const geometry = new GeometryCache().get(g);
        const cache = new MaterialCache();
        const map = texture();
        expect(() =>
            cache.get(new H.PBRMaterial({ baseColorMap: { texture: map, uvSet: 1 } }), geometry)
        ).toThrow(/Missing UV1/);
        map.isImageCanRelease = true;
        map.releaseImageIfAllowed();
        expect(() => cache.get(new H.PBRMaterial({ baseColorMap: map }), geometry)).toThrow(
            /retained/
        );
    });
    it('tracks camera, transform, material, visibility and membership without culling offscreen geometry', () => {
        const camera = new H.PerspectiveCamera({ z: 4 });
        const root = Object.assign(new H.Node(), { camera, cameras: [camera] });
        const engine = new Engine({ canvas: document.createElement('canvas'), backend: 'webgpu' });
        const sync = new HiloSync(engine, root);
        try {
            const material = new H.PBRMaterial();
            const geometry = new H.BoxGeometry();
            const parent = new H.Node({ x: 50 }).addTo(root);
            const mesh = new H.Mesh({ geometry, material }).addTo(parent);
            new H.Mesh({ geometry, material }).addTo(root);
            new H.DirectionalLight().addTo(root);
            const update = (): boolean => {
                root.updateMatrixWorld();
                camera.updateViewMatrix();
                sync.update();
                return engine.update();
            };
            expect(update()).toBe(true);
            expect(update()).toBe(false);
            expect(sync.meshCount).toBe(2);
            expect(engine.scene?.meshes[0]?.geometry).toBe(engine.scene?.meshes[1]?.geometry);
            parent.x = 60;
            expect(update()).toBe(true);
            expect(engine.scene?.meshes[0]?.transform[12]).toBe(60);
            camera.z = 3;
            expect(update()).toBe(true);
            material.baseColor.r = 0.25;
            expect(update()).toBe(true);
            parent.visible = false;
            expect(update()).toBe(true);
            expect(sync.meshCount).toBe(1);
            parent.visible = true;
            mesh.layer = 2;
            camera.visibility = 1;
            update();
            expect(sync.meshCount).toBe(1);
            camera.visibility = 2;
            update();
            expect(engine.scene?.meshes[0]?.transform[12]).toBe(60);
            parent.removeChild(mesh);
            expect(update()).toBe(true);
            expect(sync.meshCount).toBe(0);
        } finally {
            sync.dispose();
            engine.dispose();
        }
    });
});

describe('MuTracer Stage System', () => {
    it('requires valid budgets, a separate canvas and WebGPU', async () => {
        const stage = await H.Stage.create({
            backend: 'webgl2',
            camera: new H.PerspectiveCamera(),
            width: 32,
            height: 32
        });
        const canvas = document.createElement('canvas');
        try {
            for (const options of [
                { maxSamples: 0 },
                { resolutionScale: 0 },
                { bounces: 51 },
                { idleDelayMs: -1 },
                { caustics: { photonMapping: { initialRadius: 0 } } },
                { caustics: { lightTracing: { photonsPerSample: -1 } } },
                { lens: { fStop: NaN } },
                { display: { vignette: 2 } },
                { adaptiveResolution: { minScale: 1.1, targetFrameMs: 16 } },
                { aovSamples: 0 },
                { environment: { map: { width: 2, height: 1, data: new Float32Array(3) } } },
                { engine: { bvhWorkerCount: 0 } }
            ]) {
                expect(() => createMuTracerStageSystem({ canvas, ...options })).toThrow(RangeError);
            }
            await expect(
                stage.installSystem(createMuTracerStageSystem({ canvas: stage.canvas }))
            ).rejects.toThrow(/separate/);
            await expect(
                stage.installSystem(createMuTracerStageSystem({ canvas }))
            ).rejects.toThrow(/WebGPU/);
            await expect(
                createMuTracerSession({ root: stage, camera: new H.PerspectiveCamera() })
            ).rejects.toThrow(/WebGPU/);
            expect(stage.systems.getOptional(MUTRACER_STAGE_SERVICE)).toBeUndefined();
        } finally {
            stage.destroy();
        }
    });
});

import { GeometryPageManager, type GeometryPageLease } from '@hilo/addon-assets';
import * as H from '../../src/Hilo3d';

const roofNode = 'Post office | pantile roof';
const enterError = 4.8;
const exitError = 4.45;

export interface TidepostRoofDiagnostics {
    readonly coarsePages: number;
    readonly requestedFinePages: number;
    readonly residentFinePages: number;
    readonly failedPages: number;
    readonly gpu: Readonly<H.MeshletGeometryDiagnostics> | null;
}

export interface TidepostRoof {
    readonly pipeline: H.ClusteredForwardPlusPipelineFactory;
    readonly mesh: H.Mesh;
    prepareModel(id: string, model: H.GLTFModel): void;
    update(camera: H.PerspectiveCamera, physicalHeight: number): void;
    readDiagnostics(): Promise<TidepostRoofDiagnostics>;
    destroy(): void;
}

/** One rigid post-office roof uses group page leases and the production clustered indirect path. */
export async function createTidepostRoof(root: URL, signal: AbortSignal): Promise<TidepostRoof> {
    const url = new URL('roof/manifest.json', root);
    const manifestResponse = await fetch(url, { signal });
    if (!manifestResponse.ok)
        throw new Error(`Roof manifest HTTP ${String(manifestResponse.status)}`);
    const source = await manifestResponse.text();
    const manifest = H.snapshotMeshletAssetManifest(JSON.parse(source) as unknown);
    const meshlets = new H.MeshletGeometry(manifest, {
        maxResidentBytes: 3 * 1024 * 1024,
        maxUploadBytesPerFrame: 64 * 1024,
        maxVisibleMeshlets: 1024,
        maximumProjectedError: exitError
    });
    const manager = new GeometryPageManager(
        meshlets,
        {
            id: 'tidepost-post-office-roof',
            version: H.meshletPageChecksum(new TextEncoder().encode(source)).toString(16),
            pages: manifest.pages.map(page => ({
                pageId: page.id,
                url: new URL(`page-${String(page.id)}.bin`, url).href
            }))
        },
        {
            budgets: {
                concurrentRequests: 4,
                queuedPages: manifest.pages.length,
                sourceBytes: 64 * 1024,
                cpuBytes: 4 * 1024 * 1024,
                inFlightBytes: 512 * 1024,
                decodesPerUpdate: 4,
                decodeBytesPerUpdate: 128 * 1024
            }
        }
    );
    let palette: ImageBitmap | undefined;
    let destroyed = false;
    function destroy(): void {
        if (destroyed) return;
        destroyed = true;
        manager.destroy();
        palette?.close();
        signal.removeEventListener('abort', destroy);
    }
    signal.addEventListener('abort', destroy, { once: true });
    try {
        signal.throwIfAborted();
        const coarse = manifest.groups.map(group => {
            const level = group.lods.at(-1);
            if (!level) throw new Error('Harbor roof group lacks a coarse surface.');
            return manager.acquirePage(level.pageId, { priority: 10 });
        });
        await Promise.all(coarse.map(lease => lease.ready));
        const response = await fetch(new URL('roof-palette.png', root), { signal });
        if (!response.ok) throw new Error(`Roof palette HTTP ${String(response.status)}`);
        const bitmap = await createImageBitmap(await response.blob());
        if (signal.aborted) {
            bitmap.close();
            signal.throwIfAborted();
        }
        palette = bitmap;
        const texture = new H.Texture({
            name: 'Tidepost clay glaze palette',
            image: palette,
            width: palette.width,
            height: palette.height,
            flipY: false,
            wrapS: H.constants.webgl.CLAMP_TO_EDGE,
            wrapT: H.constants.webgl.CLAMP_TO_EDGE,
            minFilter: H.constants.webgl.NEAREST,
            magFilter: H.constants.webgl.NEAREST
        });
        const material = new H.PBRMaterial({
            name: 'Post office terracotta',
            cullMode: 'none',
            baseColorMap: { texture, encoding: 'srgb' },
            metallic: 0,
            roughness: 0.74
        });
        const geometry = H.createMeshletFallbackGeometry(meshlets);
        const mesh = new H.Mesh({
            name: 'Streamed post office pantiles',
            geometry,
            material,
            castShadows: true,
            receiveShadows: true
        });
        const pipeline = new H.ClusteredForwardPlusPipelineFactory({
            buckets: [{ geometry, material, meshlets }],
            maxObjects: 4,
            maxLights: 8,
            maxLightsPerCluster: 8,
            maxLightIndices: 131072,
            maxViewportWidth: 1920,
            maxViewportHeight: 1080,
            bloomStrength: 0
        });
        // Bounds and vertices are cooked in world coordinates; this roof has identity placement.
        const fine = new Map<number, GeometryPageLease>();
        let lastX = NaN,
            lastY = NaN,
            lastZ = NaN,
            lastFocal = NaN;
        return {
            pipeline,
            mesh,
            prepareModel(id, model): void {
                if (id !== 'west') return;
                model.node.traverse(node => {
                    if (node.name.startsWith(roofNode)) node.visible = false;
                });
            },
            update(camera, physicalHeight): void {
                const focal = physicalHeight / (2 * Math.tan((camera.fov * Math.PI) / 360));
                if (
                    destroyed ||
                    (camera.x === lastX &&
                        camera.y === lastY &&
                        camera.z === lastZ &&
                        focal === lastFocal)
                )
                    return;
                lastX = camera.x;
                lastY = camera.y;
                lastZ = camera.z;
                lastFocal = focal;
                for (const group of manifest.groups) {
                    const [x, y, z, radius] = group.bounds;
                    const distance = Math.max(
                        camera.near,
                        Math.hypot(x - camera.x, y - camera.y, z - camera.z) - radius
                    );
                    const previous = fine.get(group.id);
                    const threshold = previous ? exitError : enterError;
                    let target = group.lods[0];
                    for (const lod of group.lods)
                        if (lod.error * focal <= threshold * distance) target = lod;
                    const page = target?.pageId;
                    if (page === undefined) continue;
                    const shouldLoad = page !== group.lods.at(-1)?.pageId;
                    if (previous?.pageId === page || (!previous && !shouldLoad)) continue;
                    previous?.release();
                    fine.delete(group.id);
                    if (shouldLoad) fine.set(group.id, manager.acquirePage(page, { priority: 1 }));
                }
            },
            async readDiagnostics(): Promise<TidepostRoofDiagnostics> {
                const cpu = manager.getDiagnostics();
                const gpu = (await pipeline.readDiagnostics()).meshletGeometry;
                return {
                    coarsePages: coarse.length,
                    requestedFinePages: fine.size,
                    residentFinePages: [...fine.values()].filter(lease =>
                        meshlets.hasPage(lease.pageId)
                    ).length,
                    failedPages: cpu.pages.filter(page => page.state === 'failed').length,
                    gpu
                };
            },
            destroy
        };
    } catch (error) {
        destroy();
        throw error;
    }
}

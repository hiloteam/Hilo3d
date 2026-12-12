import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
    bakeCellLightingWorld,
    parseCellLightingBakeInput,
    type CellLightingBakeRecord
} from '../../src/render/lighting/BakeCellLighting';
import { parseBakedCellLighting } from '../../src/render/lighting/BakedCellLighting';

interface ManifestEntry {
    readonly id: string;
    readonly key: string;
    readonly file: string;
    readonly bytes: number;
    readonly sha256: string;
}

function digest(bytes: Uint8Array | string): string {
    return createHash('sha256').update(bytes).digest('hex');
}

async function readCache(directory: string): Promise<Map<string, CellLightingBakeRecord>> {
    const records = new Map<string, CellLightingBakeRecord>();
    let manifest: unknown;
    try {
        manifest = JSON.parse(await readFile(join(directory, 'manifest.json'), 'utf8'));
    } catch (error) {
        if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return records;
        throw error;
    }
    if (
        !manifest ||
        typeof manifest !== 'object' ||
        !('version' in manifest) ||
        manifest.version !== 1 ||
        !('cells' in manifest) ||
        !Array.isArray(manifest.cells) ||
        manifest.cells.length > 4096
    )
        throw new Error('Invalid previous lighting manifest');
    for (const entry of manifest.cells as unknown[]) {
        if (
            !entry ||
            typeof entry !== 'object' ||
            !('id' in entry) ||
            typeof entry.id !== 'string' ||
            !('key' in entry) ||
            typeof entry.key !== 'string' ||
            !('file' in entry) ||
            typeof entry.file !== 'string' ||
            !('sha256' in entry) ||
            typeof entry.sha256 !== 'string' ||
            !('bytes' in entry) ||
            typeof entry.bytes !== 'number' ||
            !/^[0-9a-f]{64}$/u.test(entry.sha256) ||
            entry.file !== `${entry.sha256}.json`
        )
            continue;
        try {
            const payload = await readFile(join(directory, entry.file));
            if (payload.length !== entry.bytes || digest(payload) !== entry.sha256) continue;
            const json = payload.toString('utf8');
            const asset = parseBakedCellLighting(JSON.parse(json) as unknown);
            // Reused assets must serialize to their existing content-addressed file. Rebuild an
            // otherwise valid external cache that used a different ordering or JSON whitespace.
            if (asset.id === entry.id && JSON.stringify(asset) === json)
                records.set(entry.id, { key: entry.key, asset });
        } catch (error) {
            if (error instanceof Error && 'code' in error && error.code === 'ENOENT') continue;
            throw error;
        }
    }
    return records;
}

async function publish(path: string, data: string): Promise<void> {
    const temporary = `${path}.${randomUUID()}.tmp`;
    try {
        await writeFile(temporary, data, { flag: 'wx' });
        await rename(temporary, path);
    } finally {
        await rm(temporary, { force: true });
    }
}

async function main(): Promise<void> {
    const [source, directory, ...extra] = process.argv.slice(2);
    if (!source || !directory || extra.length)
        throw new Error('Usage: npm run lighting:bake -- <cells.json> <output-directory>');
    const input: unknown = JSON.parse(await readFile(source, 'utf8'));
    if (!Array.isArray(input) || input.length > 4096)
        throw new Error('Expected an array of up to 4096 authored lighting cells');
    const cells = Array.from(input as unknown[], parseCellLightingBakeInput);
    await mkdir(directory, { recursive: true });
    const previous = await readCache(directory);
    const records = bakeCellLightingWorld(cells, previous);
    const manifest: ManifestEntry[] = [];
    let changed = 0;
    for (const [id, record] of records) {
        const payload = JSON.stringify(record.asset);
        const sha256 = digest(payload);
        const file = `${sha256}.json`;
        // Immutable payloads are published before their manifest; concurrent cooks cannot mix generations.
        if (record !== previous.get(id)) {
            await publish(join(directory, file), payload);
            changed++;
        }
        manifest.push({ id, key: record.key, file, bytes: Buffer.byteLength(payload), sha256 });
    }
    await publish(
        join(directory, 'manifest.json'),
        `${JSON.stringify({ version: 1, cells: manifest }, null, 2)}\n`
    );
    console.log(
        `Baked ${String(changed)} of ${String(records.size)} cells; reused ${String(records.size - changed)}.`
    );
}
await main();

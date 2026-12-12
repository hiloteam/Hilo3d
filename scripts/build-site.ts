import { access, cp } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'vite';
import packageJson from '../package.json' with { type: 'json' };
import { shaderIncludePlugin } from '../vite.config';
import { publishDocumentation } from './publish-documentation';

const projectRoot = resolve(import.meta.dirname, '..');
const siteDirectory = resolve(projectRoot, 'site');

const homepage = resolve(projectRoot, 'website');
await build({
    configFile: false,
    root: homepage,
    base: './',
    plugins: [shaderIncludePlugin()],
    define: { HILO3D_VERSION: JSON.stringify(packageJson.version) },
    build: {
        target: 'es2022',
        outDir: siteDirectory,
        emptyOutDir: true,
        assetsDir: 'home',
        assetsInlineLimit: 0
    }
});

// README images, social previews and video links have stable public URLs outside Vite's graph.
for (const file of ['assets', 'og.png', 'fonts/Sora-OFL.txt']) {
    await cp(resolve(homepage, file), resolve(siteDirectory, file), { recursive: true });
}
await cp(resolve(projectRoot, 'docs'), resolve(siteDirectory, 'docs'), { recursive: true });
await cp(resolve(projectRoot, 'dist-examples/examples'), resolve(siteDirectory, 'examples'), {
    recursive: true
});
await cp(resolve(projectRoot, 'dist-examples/assets'), resolve(siteDirectory, 'assets'), {
    recursive: true
});
await cp(resolve(projectRoot, 'dist-editor/editor'), resolve(siteDirectory, 'editor'), {
    recursive: true
});
await cp(resolve(projectRoot, 'CNAME'), resolve(siteDirectory, 'CNAME'));

await publishDocumentation(projectRoot, siteDirectory);

await Promise.all([
    access(resolve(siteDirectory, 'llms.txt')),
    access(resolve(siteDirectory, 'documentation/build.json')),
    access(resolve(siteDirectory, 'docs/index.html')),
    access(resolve(siteDirectory, 'examples/list.html')),
    access(resolve(siteDirectory, 'editor/index.html')),
    access(resolve(siteDirectory, 'editor/assets')),
    access(resolve(siteDirectory, 'assets')),
    access(resolve(siteDirectory, 'CNAME')),
    access(resolve(siteDirectory, 'index.html')),
    access(resolve(siteDirectory, 'home')),
    access(resolve(siteDirectory, 'og.png')),
    access(resolve(siteDirectory, 'assets/hero-renderer.png')),
    access(resolve(siteDirectory, 'assets/hilo3d-logo.png')),
    access(resolve(siteDirectory, 'assets/showcase-taobao-life.mp4')),
    access(resolve(siteDirectory, 'assets/showcase-duidui.mp4')),
    access(resolve(siteDirectory, 'assets/showcase-tiantian-planet.mp4'))
]);

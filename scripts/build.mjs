import { build } from 'esbuild';
import { mkdir, readFile, writeFile, cp, rm } from 'node:fs/promises';
import { zipSync } from 'fflate';

const project = JSON.parse(await readFile('package.json', 'utf8'));

await rm('dist', { recursive: true, force: true });
await mkdir('dist/chrome', { recursive: true });
await build({
  entryPoints: { background: 'src/browser/background.ts', offscreen: 'src/browser/offscreen.ts', popup: 'src/ui/popup.ts' },
  outdir: 'dist/chrome', bundle: true, format: 'esm', target: 'chrome116', sourcemap: false, minify: false,
});
const manifest = {
  manifest_version: 3, name: 'Medium Downloader', version: project.version, minimum_chrome_version: '116',
  description: 'Save a Medium article as a Markdown ZIP with images and displayed files. Keep ordinary links intact.',
  permissions: ['activeTab', 'scripting', 'downloads', 'storage', 'offscreen'],
  host_permissions: ['https://miro.medium.com/*'],
  optional_host_permissions: ['https://*/*'],
  background: { service_worker: 'background.js', type: 'module' },
  action: { default_popup: 'popup.html', default_title: 'Download this Medium article', default_icon: { 16: 'icons/16.png', 32: 'icons/32.png' } },
  icons: { 16: 'icons/16.png', 32: 'icons/32.png', 48: 'icons/48.png', 128: 'icons/128.png' },
  content_security_policy: { extension_pages: "script-src 'self'; object-src 'none'" },
};
await writeFile('dist/chrome/manifest.json', JSON.stringify(manifest, null, 2) + '\n');
await writeFile('dist/chrome/popup.html', (await readFile('src/ui/popup.html', 'utf8')).replaceAll('__VERSION__', project.version));
await cp('src/ui/popup.css', 'dist/chrome/popup.css');
for (const name of ['privacy.html', 'site.css']) await cp(`docs/${name}`, `dist/chrome/${name}`);
await writeFile('dist/chrome/offscreen.html', '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Medium export worker</title></head><body><script src="offscreen.js" type="module"></script></body></html>');
await cp('public/icons', 'dist/chrome/icons', { recursive: true });
await cp('LICENSE', 'dist/chrome/LICENSE');
const dependency = JSON.parse(await readFile('node_modules/fflate/package.json', 'utf8'));
await writeFile('dist/chrome/THIRD_PARTY_NOTICES.txt', `fflate ${dependency.version}\n\n` + await readFile('node_modules/fflate/LICENSE', 'utf8'));
const { readdir } = await import('node:fs/promises');
const files = {};
async function collect(directory, prefix = '') {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const relative = prefix + entry.name;
    if (entry.isDirectory()) await collect(`${directory}/${entry.name}`, relative + '/');
    else files[relative] = new Uint8Array(await readFile(`${directory}/${entry.name}`));
  }
}
await collect('dist/chrome');
await writeFile('dist/medium-downloader-chrome.zip', zipSync(files, { level: 6 }));
console.log('Built dist/chrome/ and dist/medium-downloader-chrome.zip');

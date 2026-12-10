import { readFile, readdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { zipSync, unzipSync, strFromU8 } from 'fflate';

const project = JSON.parse(await readFile('package.json', 'utf8'));
const archive = new Uint8Array(await readFile('dist/medium-downloader-chrome.zip'));
const extension = unzipSync(archive);
const manifest = JSON.parse(strFromU8(extension['manifest.json']));
if (manifest.version !== project.version) throw new Error('Build version differs from package version.');
if (manifest.optional_host_permissions.join() !== 'https://*/*') throw new Error('Unexpected optional hosts.');
for (const name of ['privacy.html', 'site.css', 'LICENSE', 'THIRD_PARTY_NOTICES.txt']) {
  if (!extension[name]) throw new Error(`Missing packaged file: ${name}`);
}
if (!strFromU8(extension['popup.html']).includes(`v${project.version}`)) throw new Error('Popup version is missing.');
const source = {}, kit = {};
async function collect(directory, target) {
  for (const entry of (await readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    const path = `${directory}/${entry.name}`;
    if (entry.isDirectory()) await collect(path, target);
    else if (entry.isFile()) target[path] = new Uint8Array(await readFile(path));
  }
}
// Deliberate allowlist: never sweep the workspace, downloads, dotfiles or dependencies.
for (const path of ['AGENTS.md', 'LICENSE', 'README.md', '.gitignore', 'package.json', 'package-lock.json', 'tsconfig.json']) {
  source[path] = new Uint8Array(await readFile(path));
}
for (const directory of ['src', 'scripts', 'public', 'tests', 'docs', 'store']) await collect(directory, source);
// GitHub-specific configuration is optional in a source checkout.
try { await collect('.github', source); } catch (error) { if (error.code !== 'ENOENT') throw error; }
for (const directory of ['docs', 'store']) await collect(directory, kit);
kit['LICENSE'] = new Uint8Array(await readFile('LICENSE'));
await writeFile('dist/medium-downloader-source.zip', zipSync(source, { level: 6 }));
await writeFile('dist/medium-downloader-publication-kit.zip', zipSync(kit, { level: 6 }));
const names = ['medium-downloader-chrome.zip', 'medium-downloader-source.zip', 'medium-downloader-publication-kit.zip'];
const sums = [];
for (const name of names) sums.push(`${createHash('sha256').update(await readFile(`dist/${name}`)).digest('hex')}  ${name}`);
await writeFile('dist/SHA256SUMS.txt', sums.join('\n') + '\n');
console.log(`Validated extension ${project.version}; prepared source ZIP, publication kit and SHA256SUMS.txt.`);

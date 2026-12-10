/** Local-only screenshots: launches disposable headless profiles, never the owner's browser. */
import { mkdtemp, mkdir, cp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { makePackage } from '../src/core/package';
import { toMarkdown } from '../src/core/markdown';
import type { Article } from '../src/core/model';

const output = resolve('store/assets');
await mkdir(output, { recursive: true });
const temporary = await mkdtemp(join(tmpdir(), 'medium-store-demo-'));
const chrome = process.env.STORE_SCREENSHOT_BROWSER || 'google-chrome';
const escape = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
async function screenshot(page: string, filename: string, width: number, height: number) {
  const profile = await mkdtemp(join(temporary, 'profile-'));
  const result = spawnSync(chrome, [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-extensions',
    '--host-resolver-rules=MAP * ~NOTFOUND', '--allow-file-access-from-files', '--hide-scrollbars',
    '--force-device-scale-factor=1', '--font-render-hinting=none', '--virtual-time-budget=1500',
    `--user-data-dir=${profile}`, `--window-size=${width},${height}`, `--screenshot=${join(output, filename)}`,
    pathToFileURL(join(temporary, page)).href,
  ], { encoding: 'utf8', timeout: 30_000 });
  if (result.status !== 0 || result.error) throw new Error(`Local screenshot failed: ${result.error?.message || result.stderr.slice(-1200)}`);
  const png = await readFile(join(output, filename));
  if (png.readUInt32BE(16) !== width || png.readUInt32BE(20) !== height) throw new Error('Screenshot dimensions do not match store requirements.');
}
const sample: Article = {
  title: 'A small guide to keeping useful notes', author: 'Example author',
  source: 'https://medium.com/@example/offline-notes-demo-123456abcdef', published: '2026-12-10', warnings: [],
  blocks: [
    { type: 'paragraph', children: [{ type: 'text', text: 'Keep an idea, its context and the source that helped you understand it.' }] },
    { type: 'heading', level: 2, children: [{ type: 'text', text: '1. Keep the structure' }] },
    { type: 'paragraph', children: [{ type: 'text', text: 'Headings, images and code make a useful reference easier to revisit.' }] },
    { type: 'image', url: 'https://miro.medium.com/example-demo-chart.png', alt: 'Example chart: ideas, context and sources', caption: [] },
    { type: 'code', language: 'python', text: 'note = {"idea": "Keep learning", "source": "original link"}\nprint(note["idea"])' },
    { type: 'paragraph', children: [{ type: 'link', url: 'https://example.com/reference.json', children: [{ type: 'text', text: 'Example reference' }] }] },
  ],
};
try {
  await cp('dist/chrome', join(temporary, 'panel'), { recursive: true });
  const mock = `const article = ${JSON.stringify(sample)};
const completed = location.search.includes('complete');
const exportStatus = completed ? {jobId:'demo', title:article.title, phase:'complete', done:1,total:1,warnings:[],updatedAt:Date.now()} : undefined;
window.chrome = {
 tabs:{query: async()=>[{id:1,url:article.source}]},
 scripting:{executeScript:async()=>[{result:article}]},
 storage:{session:{get:async()=>({exportStatus})},onChanged:{addListener:()=>{}}},
 runtime:{sendMessage:async()=>({ok:true})}
};`;
  await writeFile(join(temporary, 'panel/mock.js'), mock);
  const popup = await readFile(join(temporary, 'panel/popup.html'), 'utf8');
  await writeFile(join(temporary, 'panel/popup.html'), popup.replace('<script src="popup.js"', '<script src="mock.js"></script><script src="popup.js"'));
  await writeFile(join(temporary, 'chart.html'), `<!doctype html><style>body{margin:0;background:#edf3ee;font:22px system-ui;color:#234332}.chart{padding:26px 36px}h3{margin:0 0 25px;font-size:23px}.row{display:flex;align-items:center;gap:18px;margin:17px 0}.label{width:90px}.bar{height:30px;background:#216b46;border-radius:4px}</style><div class="chart"><h3>What makes a useful note?</h3><div class="row"><span class="label">Ideas</span><div class="bar" style="width:220px"></div></div><div class="row"><span class="label">Context</span><div class="bar" style="width:360px;background:#6c9878"></div></div><div class="row"><span class="label">Sources</span><div class="bar" style="width:290px;background:#a0b59a"></div></div></div>`);
  await screenshot('chart.html', 'demo-chart.png', 720, 320);
  const chart = new Uint8Array(await readFile(join(output, 'demo-chart.png')));
  const paths = new Map([[sample.blocks[3].type === 'image' ? sample.blocks[3].url : '', 'assets/image-001.png']]);
  await writeFile(join(output, 'example-export.zip'), makePackage(sample, { 'assets/image-001.png': chart }, paths, []));
  const markdown = toMarkdown(sample, paths, new Date('2026-12-10T12:00:00Z'));
  const baseCSS = `*{box-sizing:border-box}body{margin:0;width:1280px;height:800px;overflow:hidden;font:18px/1.5 system-ui;color:#24312b;background:#f1f5f0}.top{height:96px;padding:24px 54px;border-bottom:1px solid #d7e2d7;background:#f8faf8;display:flex;align-items:center;gap:16px}.logo{background:#183c2d;color:white;border-radius:12px;padding:4px 11px;font:bold 29px Georgia}.top strong{font-size:23px}.tag{margin-left:auto;font-size:13px;color:#586b5e}.content{display:grid;grid-template-columns:720px 374px;gap:36px;margin:30px 54px}.paper{height:610px;padding:28px 36px;background:white;border-radius:14px;border:1px solid #dfe7df;overflow:hidden}.paper h1{font-size:32px;line-height:1.2;margin:7px 0 12px}.paper h2{font-size:23px;margin:20px 0 8px}.paper p{font-size:17px;margin:10px 0}.paper small{color:#66746d}.paper img{width:100%;height:200px;object-fit:contain;background:#edf3ee;margin:12px 0}.paper pre{font:14px/1.55 ui-monospace,monospace;background:#f2f5f1;padding:13px;border-radius:8px;white-space:pre-wrap;overflow-wrap:anywhere}.side iframe{border:1px solid #dfe7df;border-radius:12px;width:374px;height:480px;box-shadow:0 10px 28px #183c2d13;background:#f8faf8}.aside-note{padding:12px 6px;font-size:15px;color:#586b5e}.bottom{position:absolute;bottom:22px;left:54px;font-size:13px;color:#586b5e}.folder{font:15px/1.6 ui-monospace,monospace;padding:14px;background:#eaf1e9;border-radius:8px;margin:10px 0 16px}`;
  const top = '<div class="top"><span class="logo">M↓</span><strong>Medium Downloader</strong><span class="tag">DEMONSTRATION · ORIGINAL SAMPLE CONTENT</span></div>';
  const side = (complete: boolean) => `<aside class="side"><iframe title="Medium Downloader panel" src="panel/popup.html${complete ? '?complete' : ''}"></iframe><p class="aside-note">${complete ? 'Extract the ZIP. Keep article.md and assets/ together.' : 'One ZIP with Markdown, accessible images and supported displayed files.'}</p><p class="aside-note">${complete ? 'Ordinary links keep their names and original destinations.' : 'Local conversion. No extension account required.'}</p></aside>`;
  const article = `<article class="paper"><small>EXAMPLE ARTICLE · ${escape(sample.author!)}</small><h1>${sample.title}</h1><p>Keep an idea, its context and the source that helped you understand it.</p><h2>1. Keep the structure</h2><p>Headings, images and code make a useful reference easier to revisit.</p><img src="${pathToFileURL(join(output, 'demo-chart.png')).href}" alt="Example chart"><pre>${escape(sample.blocks[4].type === 'code' ? sample.blocks[4].text : '')}</pre><a href="https://example.com/reference.json">Example reference</a></article>`;
  await writeFile(join(temporary, 'ready.html'), `<!doctype html><html lang="en"><meta charset="utf-8"><style>${baseCSS}</style>${top}<div class="content">${article}${side(false)}</div><div class="bottom">Illustrative article and local panel preview. No third-party article content or personal account data.</div></html>`);
  await screenshot('ready.html', 'screenshot-01.png', 1280, 800);
  const exported = `<section class="paper"><small>EXAMPLE EXPORT · MARKDOWN BODY</small><h1>Your reading, saved locally.</h1><div class="folder">article-title.zip<br>├── article.md<br>└── assets/<br>&nbsp;&nbsp;&nbsp;&nbsp;└── image-001.png</div><pre style="font-size:12px;line-height:1.35">${escape(markdown.slice(markdown.indexOf("\n---\n") + 5).trimStart())}</pre></section>`;
  await writeFile(join(temporary, 'complete.html'), `<!doctype html><html lang="en"><meta charset="utf-8"><style>${baseCSS}</style>${top}<div class="content">${exported}${side(true)}</div><div class="bottom">Demonstration with an original sample export. The source URL is illustrative, not a live article.</div></html>`);
  await screenshot('complete.html', 'screenshot-02.png', 1280, 800);
  await writeFile(join(temporary, 'promo.html'), `<!doctype html><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;width:440px;height:280px;background:#183c2d;color:#fff;padding:27px 30px;font:17px/1.4 system-ui}.mark{font:bold 27px Georgia;color:#b9d8bd}h1{font-size:29px;line-height:1.12;letter-spacing:-.7px;margin:14px 0 12px}p{color:#d7e7d8;margin:0;font-size:16px}.small{margin-top:20px;font-size:12px;color:#b9d8bd}</style><div class="mark">M↓</div><h1>Medium Downloader</h1><p>Save your reading as Markdown.<br>Images included. One ZIP.</p><p class="small">FREE · OPEN SOURCE · LOCAL CONVERSION</p>`);
  await screenshot('promo.html', 'promo-440x280.png', 440, 280);
  await cp('public/icons/128.png', join(output, 'icon-128.png'));
  await writeFile(join(output, 'README.md'), `# Store graphics and example export\n\nGenerated with \`npm run store:assets\` after \`npm run build\`. Requires a local Chrome/Chromium executable (default: google-chrome; override STORE_SCREENSHOT_BROWSER).\n\nThe script creates disposable headless profiles in the OS temporary directory, blocks external host resolution and removes the profiles afterward. It never connects to an existing Chrome window or account.\n\n- screenshot-01.png and screenshot-02.png: 1280 × 800, real packaged popup HTML/CSS/JavaScript with a mocked Chrome adapter and original synthetic article data. The example article, Markdown source and folder view outside the panel illustrate input/output; they are not extra extension screens. Both images are labelled demonstrations.\n- icon-128.png: 128 × 128, project icon.\n- promo-440x280.png: optional 440 × 280 promotional tile.\n- demo-chart.png: original generated chart, used only in the sample.\n- example-export.zip: output produced by the real core packager from synthetic article data; no requests to Medium. The article URL is illustrative and not a live story.\n\nAll graphics are code-generated. No private accounts, browser screenshots or third-party articles were used. Generated sample content and graphics are covered by the project's MIT license.\n`);
  console.log('Prepared store graphics and a synthetic example export in store/assets/.');
} finally { await rm(temporary, { recursive: true, force: true }); }

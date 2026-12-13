import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { strFromU8, unzipSync } from 'fflate';
import { extractMediumArticle } from '../src/extractors/medium';
import { toMarkdown } from '../src/core/markdown';
import { makePackage } from '../src/core/package';
import { collectResources, downloadResources, resourceOrigins } from '../src/resources/download';

const source = 'https://medium.com/@example/story-123456abcdef';
const viewer = 'https://medium.com/media/' + 'a'.repeat(32);
const gistURL = 'https://gist.github.com/example/' + 'b'.repeat(32);
const before = '<div><blockquote><p class="pw-post-body-paragraph" id="aa01">le juicy part</p></blockquote></div>';
const after = '<div><h3 id="aa02">Code Comments</h3><p class="pw-post-body-paragraph" id="aa03">Visible comments</p></div>';
const frame = (attributes = '') => `<div><div><figure><div><iframe src="${viewer}" title="Source code" ${attributes}></iframe></div></figure></div></div>`;
const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
function gistFile(lines: string[], name = 'example.pine', attributes = '') {
  return `<div class="gist-file" ${attributes}><div class="gist-data"><table><tbody>${lines.map((line, i) =>
    `<tr><td class="blob-num">${i + 1}</td><td class="blob-code"><span>${escape(line) || '<br>'}</span></td></tr>`).join('')}</tbody></table></div>
    <div class="gist-meta"><a href="${gistURL}/raw/revision/${name}">view raw</a><a href="${gistURL}#file-example">${name}</a><a href="https://github.com/">GitHub</a></div></div>`;
}
function page(body = `<section>${before}${frame()}${after}</section>`) {
  const dom = new JSDOM(`<html><body><article><h1 class="pw-post-title">Gist article</h1>${body}</article></body></html>`, { url: source });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, location: dom.window.location });
  return dom;
}
function loadGist(frame: HTMLIFrameElement, files: string) {
  const doc = frame.contentDocument!;
  doc.open(); doc.write(`<html><body><nav>Viewer controls</nav><div class="gist">${files}</div><footer>Viewer footer</footer></body></html>`); doc.close();
  return doc;
}
const lines = ['//@version=5', '', 'strategy("Synthetic strategy")', '  if close > open', '\tstrategy.entry("long", strategy.long)', ''];

test('includes selectable Gist code in place with exact indentation, blank lines and no line numbers', async () => {
  const dom = page();
  loadGist(dom.window.document.querySelector('iframe')!, gistFile(lines));
  try {
    const article = extractMediumArticle();
    const code = article.blocks.find(block => block.type === 'code');
    assert.ok(code);
    assert.equal(code.text, lines.join('\n'));
    assert.equal(code.language, 'pine');
    const markdown = toMarkdown(article);
    assert.ok(markdown.indexOf('le juicy part') < markdown.indexOf('```pine'));
    assert.ok(markdown.indexOf('```pine') < markdown.indexOf('### Code Comments'));
    assert.ok(markdown.includes(gistURL + '#file-example'));
    assert.doesNotMatch(markdown, /Viewer controls|Viewer footer|view raw/);
    assert.deepEqual(article.warnings, []);
    const resources = collectResources(article);
    assert.deepEqual(resources, []);
    assert.deepEqual(resourceOrigins(resources), []);
    let fetched = false;
    const downloaded = await downloadResources(resources, () => {}, (async () => { fetched = true; throw new Error('Rendered code must not be fetched'); }) as typeof fetch);
    assert.equal(fetched, false);
    const files = unzipSync(makePackage(article, downloaded.files, downloaded.paths, []));
    assert.deepEqual(Object.keys(files), ['article.md']);
    assert.ok(strFromU8(files['article.md']).includes(lines.join('\n')));
  } finally { dom.window.close(); }
});

test('reads both rendered code viewers without Apollo and when it still contains another story', () => {
  for (const state of [undefined, { 'Post:000000000000': { title: 'Another story' } }]) {
    const dom = page(`<section>${before}${frame()}${frame()}${after}</section>`);
    Object.assign(dom.window, { __APOLLO_STATE__: state });
    const frames = dom.window.document.querySelectorAll('iframe');
    loadGist(frames[0], gistFile(lines, 'first.pine'));
    loadGist(frames[1], gistFile(['print("second")'], 'second.py'));
    try {
      const article = extractMediumArticle();
      const code = article.blocks.filter(block => block.type === 'code');
      assert.deepEqual(code.map(block => block.language), ['pine', 'python']);
      assert.deepEqual(code.map(block => block.text), [lines.join('\n'), 'print("second")']);
      assert.deepEqual(article.warnings, []);
    } finally { dom.window.close(); }
  }
});

test('does not export hidden viewers or files and keeps only visible cell content', () => {
  const dom = page(`<section>${before}${frame()}${frame('hidden')}${after}</section>`);
  const frames = dom.window.document.querySelectorAll('iframe');
  const doc = loadGist(frames[0], gistFile(['visible code']) + gistFile(['HIDDEN FILE'], 'hidden.pine', 'style="display:none"'));
  const cell = doc.querySelector('.blob-code')!;
  cell.insertAdjacentHTML('beforeend', '<button>Copy code</button><span hidden>HIDDEN TOKEN</span><span style="display:none">HIDDEN CSS</span><script>do_not_copy()</script>');
  loadGist(frames[1], gistFile(['HIDDEN VIEWER']));
  try {
    const article = extractMediumArticle();
    assert.deepEqual(article.blocks.filter(block => block.type === 'code').map(block => block.text), ['visible code']);
    assert.doesNotMatch(toMarkdown(article), /HIDDEN|Copy code|do_not_copy/);
  } finally { dom.window.close(); }
});

test('reports incomplete or inaccessible viewers and retains their link without extra downloads', () => {
  for (const blocked of [false, true]) {
    const dom = page();
    // Native contentDocument returns null for a cross-origin document.
    if (blocked) Object.defineProperty(dom.window.document.querySelector('iframe')!, 'contentDocument', { value: null });
    try {
      const article = extractMediumArticle();
      const embed = article.blocks.find(block => block.type === 'embed');
      assert.ok(embed);
      assert.equal(embed.url, viewer);
      assert.equal(embed.displayed, false);
      assert.equal(article.warnings.length, 1);
      assert.match(article.warnings[0], /viewer could not be read/);
      assert.deepEqual(collectResources(article), []);
      assert.ok(unzipSync(makePackage(article, {}, new Map(), article.warnings))['export-notes.txt']);
    } finally { dom.window.close(); }
  }
});

test('does not extract Gist code from recommendations outside the body or fetch ordinary Gist links', () => {
  const dom = page(`<section>${before}${after}<p class="pw-post-body-paragraph"><a href="${gistURL}">A Gist link</a></p></section>
    <div><h2>Reader recommendations</h2>${frame()}</div>`);
  loadGist(dom.window.document.querySelector('iframe')!, gistFile(['RECOMMENDATION CODE']));
  try {
    const article = extractMediumArticle();
    assert.equal(article.blocks.filter(block => block.type === 'code').length, 0);
    assert.ok(toMarkdown(article).includes(`[A Gist link](${gistURL})`));
    assert.doesNotMatch(toMarkdown(article), /RECOMMENDATION CODE/);
    assert.deepEqual(collectResources(article), []);
  } finally { dom.window.close(); }
});

test('reports code lines hidden in a rendered file and leaves oversized code linked', () => {
  const dom = page();
  const doc = loadGist(dom.window.document.querySelector('iframe')!, gistFile(['visible', 'hidden line', 'next']));
  (doc.querySelectorAll('tr')[1] as HTMLElement).style.display = 'none';
  try {
    const article = extractMediumArticle();
    assert.equal(article.blocks.find(block => block.type === 'code')?.text, 'visible\nnext');
    assert.ok(article.warnings.some(warning => warning.includes('Hidden lines')));
    loadGist(dom.window.document.querySelector('iframe')!, gistFile(['x'.repeat(2_000_001)]));
    const oversized = extractMediumArticle();
    assert.equal(oversized.blocks.filter(block => block.type === 'code').length, 0);
    assert.ok(toMarkdown(oversized).includes(gistURL));
    assert.ok(oversized.warnings.some(warning => warning.includes('2 MB')));
    assert.deepEqual(collectResources(oversized), []);
  } finally { dom.window.close(); }
});

const notebookRaw = gistURL + '/raw/' + 'c'.repeat(40) + '/example.ipynb';
const notebookViewer = 'https://notebooks.githubusercontent.com/view/ipynb';
function notebookFile(src = notebookViewer, attributes = '') {
  return `<div class="gist-file"><div class="gist-data"><iframe src="${src}" ${attributes}></iframe></div>
    <div class="gist-meta"><a href="${notebookRaw}">view raw</a><a href="${gistURL}#file-example-ipynb">example.ipynb</a></div></div>`;
}

test('keeps embedded notebooks named and linked without downloads, host permissions or export warnings', async () => {
  for (const viewerContent of [notebookFile(), notebookFile(notebookViewer, 'hidden'),
    notebookFile().replace(/<iframe[^>]+><\/iframe>/, ''),
    notebookFile('https://unrelated.example/view/ipynb')]) {
    const dom = page(`<section>${before}${frame()}<p class="pw-post-body-paragraph"><a href="${notebookRaw}">Ordinary notebook link</a></p>${after}</section>`);
    loadGist(dom.window.document.querySelector('iframe')!, viewerContent);
    try {
      const article = extractMediumArticle();
      const resources = collectResources(article);
      assert.deepEqual(article.warnings, []);
      assert.deepEqual(resources, []);
      assert.deepEqual(resourceOrigins(resources), []);
      let requested = false;
      const result = await downloadResources(resources, () => {}, (async () => {
        requested = true; throw new Error('Notebook must remain linked');
      }) as typeof fetch);
      assert.equal(requested, false);
      const files = unzipSync(makePackage(article, result.files, result.paths, result.warnings));
      assert.deepEqual(Object.keys(files), ['article.md']);
      const md = strFromU8(files['article.md']);
      assert.ok(md.includes(`[example.ipynb](${gistURL}#file-example-ipynb)`));
      assert.ok(md.includes(`[Ordinary notebook link](${notebookRaw})`));
      assert.ok(md.indexOf('le juicy part') < md.indexOf('[example.ipynb]'));
      assert.ok(md.indexOf('[example.ipynb]') < md.indexOf('### Code Comments'));
    } finally { dom.window.close(); }
  }
});

test('uses the raw notebook link only as an external fallback and still reports unknown viewers', () => {
  const dom = page();
  const doc = loadGist(dom.window.document.querySelector('iframe')!, notebookFile());
  doc.querySelector('.gist-meta a:last-child')!.remove();
  try {
    const article = extractMediumArticle();
    assert.ok(toMarkdown(article).includes(`[example.ipynb](${notebookRaw})`));
    assert.deepEqual(collectResources(article), []);
    assert.deepEqual(article.warnings, []);
    loadGist(dom.window.document.querySelector('iframe')!, notebookFile().replaceAll('/example.ipynb', '/example.txt'));
    const unknown = extractMediumArticle();
    assert.ok(unknown.warnings.some(w => w.includes('viewer could not be read')));
    assert.deepEqual(collectResources(unknown), []);
  } finally { dom.window.close(); }
});

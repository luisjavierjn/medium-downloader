import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { unzipSync, strFromU8 } from 'fflate';
import { extractMediumArticle } from '../src/extractors/medium';
import { toMarkdown, renderInline } from '../src/core/markdown';
import { makePackage, safeName } from '../src/core/package';
import { attachmentDownloadURL, collectResources, downloadResources, fetchResource, resourceOrigins } from '../src/resources/download';
import type { Article, Block } from '../src/core/model';

const base: Article = { title: 'A title: "quoted"', author: 'A Writer', source: 'https://medium.com/@writer/sample-123456abcdef', blocks: [], warnings: [] };
function extract(body: string, state?: Record<string, unknown>, host = base.source): Article {
  const dom = new JSDOM(`<html><head><script type="application/ld+json">{"@type":"SocialMediaPosting","author":{"name":"A Writer"},"datePublished":"2026-12-01"}</script></head><body><article><h1 class="pw-post-title" id="title">Sample</h1>${body}</article></body></html>`, { url: host });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, location: dom.window.location });
  Object.assign(dom.window, { __APOLLO_STATE__: state });
  try { return extractMediumArticle(); } finally { dom.window.close(); }
}
const samplePost = (paragraphs: unknown[]) => ({ 'Post:123456abcdef': { content: { isLockedPreviewOnly: false, bodyModel: { paragraphs } } } });

test('preserves eight legacy code containers instead of emitting 83 fragments', () => {
  const sizes = [6, 1, 1, 1, 13, 45, 12, 4];
  let index = 0;
  const paragraphs: unknown[] = [];
  const html = sizes.map(size => `<pre>${Array.from({ length: size }, () => {
    const name = `code-${index++}`; paragraphs.push({ name, type: 'PRE' });
    return `<span id="${name}">  line<br>next</span>`;
  }).join('')}</pre>`).join('');
  const result = extract(html, samplePost(paragraphs));
  assert.equal(result.blocks.length, 8);
  assert.equal(result.blocks[0].type, 'code');
  assert.match((result.blocks[0] as Extract<Block, { type: 'code' }>).text, /  line\nnext/);
  assert.equal((result.blocks[0] as Extract<Block, { type: 'code' }>).text, Array(6).fill('  line\nnext').join('\n'));
  assert.equal((toMarkdown(result).match(/^```$/gm) || []).length, 16);
});

test('exports 20 figures, their captions, and no author avatar', () => {
  const html = '<img alt="Author avatar" src="https://miro.medium.com/avatar.jpg">' + Array.from({ length: 20 }, (_, i) =>
    `<figure id="im${i}"><picture><source srcset="https://miro.medium.com/${i}-small.webp 640w, https://miro.medium.com/${i}-large.webp 1400w"><img loading="lazy" src="https://miro.medium.com/${i}.png" alt=""></picture><figcaption>Caption ${i}</figcaption></figure>`).join('');
  const paragraphs = Array.from({ length: 20 }, (_, i) => ({ name: `im${i}`, type: 'IMG' }));
  const result = extract(html, samplePost(paragraphs));
  const images = result.blocks.filter(b => b.type === 'image');
  assert.equal(images.length, 20);
  assert.equal(images[0].url, 'https://miro.medium.com/0-large.webp');
  assert.match(toMarkdown(result), /Caption 19/);
  assert.doesNotMatch(toMarkdown(result), /avatar/);
});

test('resolves Apollo references without importing hidden paragraphs or duplicating the title', () => {
  const state = { ...samplePost([{ __ref: 'Paragraph:body' }, { __ref: 'Paragraph:hidden' }]),
    'Paragraph:body': { name: 'body', type: 'H3' }, 'Paragraph:hidden': { name: 'hidden', type: 'P', text: 'Not rendered' } };
  const result = extract('<h2 id="body">Section</h2><p id="hidden" style="display:none">Not rendered</p>', state);
  const markdown = toMarkdown(result);
  assert.match(markdown, /^## Section$/m);
  assert.equal((markdown.match(/^# /gm) || []).length, 1);
  assert.doesNotMatch(markdown, /Not rendered/);
});

test('retains explicit code language and keeps backtick fences valid', () => {
  const result = extract('<pre><span id="c">const x = `hello`;<br>```</span></pre>', samplePost([{ name: 'c', type: 'PRE', codeBlockMetadata: { lang: 'javascript' } }]));
  const markdown = toMarkdown(result);
  assert.match(markdown, /^````javascript$/m);
  assert.match(markdown, /const x = `hello`;\n```/);
  assert.match(renderInline([{ type: 'code', text: 'a`b' }]), /^``a`b``$/);
});

test('preserves numbered headings and titles without a literal backslash before the number', () => {
  const article: Article = { ...base, title: '15. Chart techniques', blocks: [
    { type: 'heading', level: 2, children: [{ type: 'text', text: '14. The Histogram' }] },
    { type: 'heading', level: 3, children: [{ type: 'strong', children: [{ type: 'text', text: '2) Another chart' }] }] },
    { type: 'paragraph', children: [{ type: 'text', text: '14. A literal paragraph, not a list' }] },
  ] };
  const markdown = toMarkdown(article);
  assert.match(markdown, /^# 15\. Chart techniques$/m);
  assert.match(markdown, /^## 14\. The Histogram$/m);
  assert.match(markdown, /^### \*\*2\) Another chart\*\*$/m);
  assert.ok(markdown.includes('14\\. A literal paragraph, not a list'));
  assert.doesNotMatch(markdown, /\\\d/);
});

test('DOM fallback preserves nested lists, quotes, Unicode and safe links', () => {
  const result = extract('<p>😀 <strong>bold <em>and italic</em></strong> <a href="javascript:alert(1)">unsafe</a></p><ol start="3"><li>First<ul><li>Nested</li></ul></li><li>Second</li></ol><blockquote><p>A quote</p></blockquote>');
  const markdown = toMarkdown(result);
  assert.match(markdown, /😀 \*\*bold \*and italic\*\*\*/);
  assert.match(markdown, /3\. First\n(?:   \n)?   - Nested\n4\. Second/);
  assert.match(markdown, /> A quote/);
  assert.doesNotMatch(markdown, /javascript:/);
  assert.ok(result.warnings.some(w => w.includes('layout')));
});

test('preserves the full rendered story when Apollo still belongs to the previous article', () => {
  const staleState = { 'Post:000000000000': { content: { bodyModel: { paragraphs: [{ name: 'ffff', type: 'P', text: 'Previous story' }] } } } };
  const html = `<div><p>Reader controls</p><img src="https://miro.medium.com/avatar.jpg"></div>
    <div><h2 id="a001">Introduction</h2><p class="pw-post-body-paragraph" id="a002">Current story</p>
    ${Array.from({ length: 10 }, (_, i) => `<h2 id="${(0xb000 + i).toString(16)}">Section ${i}</h2><pre><span id="${(0xc000 + i).toString(16)}" style="display:block">  example ${i}<br>next line</span></pre>`).join('')}
    <ul><li id="d001">First item</li><li id="d002">Second item</li></ul>
    <blockquote><p id="d003">Quoted text</p></blockquote>
    <figure id="d004"><img src="https://miro.medium.com/chart.png"><figcaption>Chart caption</figcaption></figure></div>
    <div><h2>Reader recommendations</h2><p>Follow writer</p></div>`;
  const result = extract(html, staleState);
  assert.equal(result.blocks.filter(b => b.type === 'code').length, 10);
  assert.equal(result.blocks.filter(b => b.type === 'heading').length, 11);
  assert.equal(result.blocks.filter(b => b.type === 'list').length, 1);
  assert.equal(result.blocks.filter(b => b.type === 'quote').length, 1);
  assert.equal(result.blocks.filter(b => b.type === 'image').length, 1);
  const markdown = toMarkdown(result);
  assert.match(markdown, /  example 9\nnext line/);
  assert.match(markdown, /> Quoted text/);
  assert.match(markdown, /- First item\n- Second item/);
  assert.doesNotMatch(markdown, /Reader controls|Reader recommendations|Follow writer|Previous story|avatar/);
  assert.deepEqual(result.warnings, []);
});

test('uses sibling context for semantic blocks without paragraph IDs in the DOM fallback', () => {
  const result = extract('<div><p class="pw-post-body-paragraph">Body</p><div><h2 id="ab12">Wrapped heading</h2><pre><span id="cd34" style="display:block">wrapped code</span></pre></div><h2>Sibling heading</h2><pre>code without an id</pre><ol><li>Numbered item</li></ol><blockquote><p>A quote</p></blockquote></div>');
  assert.equal(result.blocks.filter(b => b.type === 'code').length, 2);
  assert.equal(result.blocks.filter(b => b.type === 'heading').length, 2);
  assert.equal(result.blocks.filter(b => b.type === 'list').length, 1);
  assert.equal(result.blocks.filter(b => b.type === 'quote').length, 1);
  assert.deepEqual(result.warnings, []);
});

test('marks accessible previews and rejects unsupported websites', () => {
  const state = { 'Post:123456abcdef': { content: { isLockedPreviewOnly: true, bodyModel: { paragraphs: [{ name: 'p', type: 'P' }] } } } };
  assert.ok(extract('<p id="p">Preview</p>', state).warnings.some(w => w.includes('preview')));
  assert.throws(() => extract('<p>Body</p>', undefined, 'https://medium.com.evil.example/story'), /identified as a Medium article/);
});

test('always makes a readable ZIP with safe YAML and no missing local references', () => {
  const article: Article = { ...base, blocks: [{ type: 'image', url: 'https://miro.medium.com/a.png', alt: 'A [chart]', caption: [] }] };
  const files = { 'assets/image-001.png': new Uint8Array([137, 80, 78, 71]) };
  const paths = new Map([['https://miro.medium.com/a.png', 'assets/image-001.png']]);
  const entries = unzipSync(makePackage(article, files, paths, ['Example warning']));
  const markdown = strFromU8(entries['article.md']);
  assert.match(markdown, /title: "A title: \\"quoted\\""/);
  for (const match of markdown.matchAll(/\]\((assets\/[^)]+)\)/g)) assert.ok(entries[match[1]]);
  assert.ok(entries['export-notes.txt']);
  assert.deepEqual(Object.keys(unzipSync(makePackage(base, {}, new Map(), []))), ['article.md']);
});

test('downloads displayed resources but never follows ordinary links, regardless of extension', () => {
  const article: Article = { ...base, blocks: [
    { type: 'image', url: 'https://miro.medium.com/a.png', alt: '', caption: [] },
    { type: 'image', url: 'https://miro.medium.com/a.png', alt: '', caption: [] },
    { type: 'paragraph', children: [
      ...['data.csv', 'file.txt', 'data.json', 'code.py', 'notebook.ipynb', 'README.md'].map(name => ({ type: 'link' as const, url: `https://example.com/${name}`, children: [{ type: 'text' as const, text: name }] })),
      { type: 'link', url: 'https://example.com/blog', children: [] },
    ] },
    { type: 'embed', url: 'https://github.com/example/project/blob/main/preview.md', description: 'Link preview' },
  ] };
  assert.deepEqual(collectResources(article), [{ kind: 'image', url: 'https://miro.medium.com/a.png' }]);
  assert.deepEqual(resourceOrigins(collectResources(article)), []);
  for (const name of ['data.csv', 'file.txt', 'data.json', 'code.py', 'notebook.ipynb', 'README.md']) assert.ok(toMarkdown(article).includes(`[${name}](https://example.com/${name})`));
  article.blocks.push({ type: 'embed', displayed: true, url: 'https://example.com/data.csv', description: 'Displayed dataset' });
  assert.equal(collectResources(article).length, 2);
  assert.deepEqual(resourceOrigins(collectResources(article)), ['https://example.com/*']);
  const markdown = toMarkdown(article, new Map([['https://example.com/data.csv', 'assets/data.csv']]));
  assert.ok(markdown.includes('[data.csv](https://example.com/data.csv)'));
  assert.ok(markdown.includes('[Displayed dataset](assets/data.csv)'));
});

const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0]);
test('validates image bytes, text attachments, and HTML error responses', async () => {
  const image = { kind: 'image' as const, url: 'https://example.com/image' };
  const valid = await fetchResource(image, (async () => new Response(png, { headers: { 'content-type': 'image/png' } })) as typeof fetch);
  assert.ok(valid);
  assert.equal(valid.extension, 'png');
  await assert.rejects(fetchResource(image, (async () => new Response('<html>login</html>', { headers: { 'content-type': 'text/html' } })) as typeof fetch), /web page/);
  await assert.rejects(fetchResource(image, (async () => new Response('invalid', { headers: { 'content-type': 'image/png' } })) as typeof fetch), /invalid image/);
  await assert.rejects(fetchResource({ kind: 'attachment', url: 'https://example.com/data.json' }, (async () => new Response('bad json', { headers: { 'content-type': 'application/json' } })) as typeof fetch));
});

test('reports failed resources while retaining originals in Markdown', async () => {
  const resources = [{ kind: 'image' as const, url: 'https://example.com/ok.png' }, { kind: 'image' as const, url: 'https://example.com/fail.png?secret=test' }];
  let completed = 0;
  const result = await downloadResources(resources, n => { completed = n; }, (async (input: string) => input.includes('fail') ? new Response('', { status: 403 }) : new Response(png, { headers: { 'content-type': 'image/png' } })) as typeof fetch);
  assert.equal(completed, 2); assert.equal(result.paths.size, 1); assert.equal(result.warnings.length, 1);
  assert.doesNotMatch(result.warnings.join(''), /secret/);
});

test('keeps HTML documentation links external without warnings but still downloads raw HTML source', async () => {
  const article: Article = { ...base, blocks: [{ type: 'paragraph', children: [
    { type: 'link', url: 'https://docs.example.com/examples/waffle.html', children: [{ type: 'text', text: 'Documentation' }] },
  ] },
    { type: 'embed', displayed: true, url: 'https://example.com/raw/example.html', description: 'HTML source' },
    { type: 'embed', displayed: true, url: 'https://example.com/data.csv', description: 'CSV attachment' },
  ] };
  let completed = 0;
  const result = await downloadResources(collectResources(article), n => { completed = n; }, (async (input: string) =>
    input.includes('/raw/') ? new Response('<!doctype html><p>Example source</p>', { headers: { 'content-type': 'text/plain' } }) :
    new Response('<html>Documentation or login page</html>', { headers: { 'content-type': 'text/html' } })) as typeof fetch);
  assert.equal(completed, 2);
  assert.equal(result.paths.size, 1);
  assert.equal(result.warnings.length, 1);
  assert.match(result.warnings[0], /Attachment 2/);
  const markdown = toMarkdown(article, result.paths);
  assert.match(markdown, /\[Documentation\]\(https:\/\/docs.example.com\/examples\/waffle.html\)/);
  assert.match(markdown, /\[HTML source\]\(assets\/attachment-001.html\)/);
  assert.match(markdown, /\[CSV attachment\]\(https:\/\/example.com\/data.csv\)/);
});

test('rejects local addresses and oversize resources without accepting their bytes', async () => {
  let requested = false;
  await assert.rejects(fetchResource({ kind: 'image', url: 'http://127.0.0.1/a.png' }, (async () => { requested = true; return new Response(png); }) as typeof fetch), /Unsupported/);
  assert.equal(requested, false);
  await assert.rejects(fetchResource({ kind: 'image', url: 'https://example.com/a.png' }, (async () => new Response(png, { headers: { 'content-length': '99999999' } })) as typeof fetch), /20 MB/);
});

test('requests only secure resource origins and keeps HTTP resources as original links', async () => {
  const resources = [
    { kind: 'image' as const, url: 'http://images.example.com/photo.png' },
    { kind: 'image' as const, url: 'https://images.example.com/photo.png' },
  ];
  assert.deepEqual(resourceOrigins(resources), ['https://images.example.com/*']);
  let requested = false;
  const result = await downloadResources(resources.slice(0, 1), () => {}, (async () => {
    requested = true; return new Response(png);
  }) as typeof fetch);
  assert.equal(requested, false);
  assert.equal(result.paths.size, 0);
  assert.equal(result.warnings.length, 1);
  const markdown = toMarkdown({ ...base, blocks: [{ type: 'image', url: resources[0].url, alt: 'Photo', caption: [] }] }, result.paths);
  assert.match(markdown, /http:\/\/images.example.com\/photo.png/);
});

test('sanitizes filenames and YAML dates without path traversal', () => {
  for (const value of ['../foo', '/root/file', 'CON', '..', 'a\\b', '']) assert.doesNotMatch(safeName(value), /[\\/]|\.\./);
  const markdown = toMarkdown({ ...base, title: 'Title\nsource: fake' }, new Map(), new Date('2026-12-10T12:00:00Z'));
  assert.match(markdown, /title: "Title\\nsource: fake"/);
  assert.match(markdown, /downloaded: "2026-12-10T12:00:00.000Z"/);
});

test('preserves the visible text of an unfamiliar structured block', () => {
  const result = extract('<div id="future"><span>Visible future content</span></div>', samplePost([{ name: 'future', type: 'FUTURE_BLOCK' }]));
  assert.match(toMarkdown(result), /Visible future content/);
  assert.ok(result.warnings.some(w => w.includes('unfamiliar')));
});

test('downloads UTF-8 attachments and rewrites their links in the package', async () => {
  const article: Article = { ...base, blocks: [{ type: 'embed', displayed: true, url: 'https://example.com/data.csv', description: 'Data' }] };
  const result = await downloadResources(collectResources(article), () => {}, (async () => new Response('name,value\nEspaña,1\n', { headers: { 'content-type': 'text/csv' } })) as typeof fetch);
  assert.equal(result.warnings.length, 0);
  const files = unzipSync(makePackage(article, result.files, result.paths, []));
  assert.match(strFromU8(files['article.md']), /\[Data\]\(assets\/attachment-001.csv\)/);
  assert.equal(strFromU8(files['assets/attachment-001.csv']), 'name,value\nEspaña,1\n');
});

test('resolves GitHub file viewers and GitHub-backed Colab notebooks to raw files', () => {
  assert.equal(attachmentDownloadURL('https://colab.research.google.com/github/example/charts/blob/main/notebook.ipynb?utm_source=test#scrollTo=cell'), 'https://raw.githubusercontent.com/example/charts/main/notebook.ipynb');
  assert.equal(attachmentDownloadURL('https://github.com/example/charts/blob/main/docs/README.md?plain=1#heading'), 'https://raw.githubusercontent.com/example/charts/main/docs/README.md');
  assert.equal(attachmentDownloadURL('https://github.com/example/charts/raw/refs/heads/main/my%20file.py'), 'https://raw.githubusercontent.com/example/charts/refs/heads/main/my%20file.py');
  for (const link of ['https://github.com/example/charts', 'https://github.com/example/charts/tree/main', 'https://colab.research.google.com/drive/notebook-id', 'https://github.com.evil.example/example/charts/blob/main/README.md', 'https://raw.githubusercontent.com/example/charts/main/code.py']) assert.equal(attachmentDownloadURL(link), link);
});

test('requests the raw host only for displayed notebook and README embeds', async () => {
  const notebook = 'https://colab.research.google.com/github/example/charts/blob/main/notebook.ipynb?utm_source=test';
  const readme = 'https://github.com/example/charts/blob/main/docs/README.md';
  const article: Article = { ...base, blocks: [
    { type: 'embed', displayed: true, url: notebook, description: 'Notebook' },
    { type: 'embed', displayed: true, url: readme, description: 'README' },
  ] };
  const resources = collectResources(article);
  assert.deepEqual(resourceOrigins(resources), ['https://raw.githubusercontent.com/*']);
  const requests: string[] = [];
  const notebookText = JSON.stringify({ nbformat: 4, nbformat_minor: 5, metadata: {}, cells: [] });
  const result = await downloadResources(resources, () => {}, (async (input: string, init?: RequestInit) => {
    requests.push(input);
    assert.equal(init?.credentials, 'omit');
    return new Response(input.endsWith('.ipynb') ? notebookText : '# A README\n', { headers: { 'content-type': 'text/plain' } });
  }) as typeof fetch);
  assert.deepEqual(requests.sort(), ['https://raw.githubusercontent.com/example/charts/main/docs/README.md', 'https://raw.githubusercontent.com/example/charts/main/notebook.ipynb']);
  assert.deepEqual(result.warnings, []);
  const files = unzipSync(makePackage(article, result.files, result.paths, []));
  assert.equal(strFromU8(files['assets/attachment-001.ipynb']), notebookText);
  assert.equal(strFromU8(files['assets/attachment-002.md']), '# A README\n');
  assert.match(strFromU8(files['article.md']), /\[Notebook\]\(assets\/attachment-001.ipynb\)/);
  assert.match(strFromU8(files['article.md']), /\[README\]\(assets\/attachment-002.md\)/);
});

test('retains the original Colab link and a warning when the raw notebook fails', async () => {
  const link = 'https://colab.research.google.com/github/example/charts/blob/main/notebook.ipynb';
  const article: Article = { ...base, blocks: [{ type: 'embed', displayed: true, url: link, description: 'Notebook' }] };
  const result = await downloadResources(collectResources(article), () => {}, (async () => new Response('Not found', { status: 404 })) as typeof fetch);
  assert.equal(result.paths.size, 0); assert.equal(result.warnings.length, 1);
  assert.match(toMarkdown(article, result.paths), /\]\(https:\/\/colab.research.google.com\/github\//);
  await assert.rejects(fetchResource({ url: link, kind: 'attachment' }, (async () => new Response('{"error":"not a notebook"}', { headers: { 'content-type': 'application/json' } })) as typeof fetch), /valid notebook/);
});

test('distinguishes visible file embeds from named links and hidden frames during extraction', () => {
  const article = extract(`<p class="pw-post-body-paragraph"><a href="https://example.com/link.txt">Text file name</a> and <a href="https://example.com/link.json">JSON file name</a></p>
    <iframe src="https://example.com/displayed.txt" title="Displayed text file"></iframe>
    <div hidden><iframe src="https://example.com/hidden.json"></iframe></div>
    <pre>Visible code stays in the Markdown</pre>`);
  assert.deepEqual(collectResources(article), [{ kind: 'attachment', url: 'https://example.com/displayed.txt' }]);
  const markdown = toMarkdown(article);
  assert.match(markdown, /\[Text file name\]\(https:\/\/example.com\/link.txt\)/);
  assert.match(markdown, /\[JSON file name\]\(https:\/\/example.com\/link.json\)/);
  assert.match(markdown, /Visible code stays in the Markdown/);
  assert.doesNotMatch(markdown, /hidden.json/);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { strFromU8, unzipSync } from 'fflate';
import { extractMediumArticle } from '../src/extractors/medium';
import { toMarkdown } from '../src/core/markdown';
import { makePackage } from '../src/core/package';
import { collectResources, downloadResources, resourceOrigins } from '../src/resources/download';

const source = 'https://medium.com/@example/video-story-123456abcdef';
const vimeo = 'https://player.vimeo.com/video/849702355';
const youtube = 'https://www.youtube.com/watch?v=abcdefghijk';
const wrapped = (href: string) => `https://cdn.embedly.com/widgets/media.html?url=${encodeURIComponent(href)}`;
const frame = (href: string, title = 'Video example') => `<div><div><figure><div><div><iframe src="${href.replaceAll('&', '&amp;')}" title="${title}"></iframe></div></div></figure></div></div>`;
const paragraph = (id: string, text: string) => `<div><p class="pw-post-body-paragraph" id="${id}">${text}</p></div>`;
const before = paragraph('d380', 'This is the final output:');
const after = paragraph('bbbb', 'The next paragraph.');
const state = { 'Post:123456abcdef': { __typename: 'Post', id: '123456abcdef', title: 'Video story', content: { bodyModel: { paragraphs: [
  { name: 'd380', type: 'P' }, { name: 'fdbe', type: 'IFRAME' }, { name: 'bbbb', type: 'P' },
] } } } };
function extract(body: string, apollo?: unknown) {
  const dom = new JSDOM(`<html><body><article><h1 class="pw-post-title">Video story</h1>${body}</article></body></html>`, { url: source });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, location: dom.window.location });
  Object.assign(dom.window, { __APOLLO_STATE__: apollo });
  try { return extractMediumArticle(); } finally { dom.window.close(); }
}

test('keeps nested Vimeo and YouTube links in place without Apollo or with stale/matching state', async () => {
  for (const apollo of [undefined, state, { 'Post:000000000000': { title: 'Previous story' } }]) {
    const article = extract(`<section>${before}${frame(wrapped(vimeo), 'TradingView Real-Time (Basic)')}${frame(wrapped(youtube), 'YouTube demo')}${after}</section>`, apollo);
    const markdown = toMarkdown(article);
    const first = '[TradingView Real-Time (Basic)](' + vimeo + ')';
    const second = '[YouTube demo](' + youtube + ')';
    assert.ok(markdown.indexOf('This is the final output:') < markdown.indexOf(first));
    assert.ok(markdown.indexOf(first) < markdown.indexOf(second));
    assert.ok(markdown.indexOf(second) < markdown.indexOf('The next paragraph.'));
    assert.deepEqual(article.warnings, []);
    assert.equal(article.blocks.filter(block => block.type === 'embed').length, 2);
    assert.ok(article.blocks.filter(block => block.type === 'embed').every(block => block.displayed === false));
    const resources = collectResources(article);
    assert.deepEqual(resources, []);
    assert.deepEqual(resourceOrigins(resources), []);
    let requested = false;
    const downloaded = await downloadResources(resources, () => {}, (async () => { requested = true; throw new Error('Video must not be fetched'); }) as typeof fetch);
    assert.equal(requested, false);
    const files = unzipSync(makePackage(article, downloaded.files, downloaded.paths, []));
    assert.deepEqual(Object.keys(files), ['article.md']);
    assert.ok(strFromU8(files['article.md']).includes(first));
  }
});

test('keeps three anonymous figures and leading/trailing videos inside the body flow', () => {
  const urls = [vimeo, 'https://player.vimeo.com/video/849849395', 'https://player.vimeo.com/video/849864352'];
  const article = extract(`<section>${frame(wrapped(urls[0]))}${before}${frame(wrapped(urls[1]))}${after}${frame(wrapped(urls[2]))}</section>`, state);
  assert.deepEqual(article.blocks.filter(block => block.type === 'embed').map(block => block.url), urls);
  assert.deepEqual(article.warnings, []);
});

test('does not pull media from hidden containers, navigation or recommendations outside the body', () => {
  const excluded = 'https://player.vimeo.com/video/999999999';
  const article = extract(`<div>${before}${frame(wrapped(vimeo))}
    <div hidden>${frame(wrapped(excluded))}</div>
    <div aria-hidden="true">${frame(wrapped(excluded))}</div>
    <div style="display:none">${frame(wrapped(excluded))}</div>
    <div style="visibility:hidden">${frame(wrapped(excluded))}</div>
    <nav>${frame(wrapped(excluded))}</nav><aside>${frame(wrapped(excluded))}</aside>
    <footer>${frame(wrapped(excluded))}</footer>${after}</div>
    <div><h2>Reader recommendations</h2>${frame(wrapped(excluded))}</div>
    <header>${frame(wrapped(excluded))}</header>`);
  assert.deepEqual(article.blocks.filter(block => block.type === 'embed').map(block => block.url), [vimeo]);
  assert.ok(!toMarkdown(article).includes(excluded));
  const broadRoot = extract(`${frame(wrapped(excluded))}${before}${frame(wrapped(vimeo))}${after}${frame(wrapped(excluded))}`);
  assert.deepEqual(broadRoot.blocks.filter(block => block.type === 'embed').map(block => block.url), [vimeo]);
});

test('retains the video link when its figure also contains an image and a linked caption', () => {
  const article = extract(`<section>${before}<div><figure>
    <picture><img src="https://miro.medium.com/thumbnail.png" alt="Visible thumbnail"></picture>
    <div><iframe src="${wrapped(vimeo)}" title="Chart demonstration"></iframe></div>
    <figcaption>Example caption with <a href="https://example.com/data.csv">a reference</a>.</figcaption>
    </figure></div>${after}</section>`);
  const markdown = toMarkdown(article);
  assert.ok(markdown.includes('[Chart demonstration](' + vimeo + ')'));
  assert.ok(markdown.includes('![Visible thumbnail](https://miro.medium.com/thumbnail.png)'));
  assert.ok(markdown.includes('[a reference](https://example.com/data.csv)'));
  assert.equal((markdown.match(/Example caption/g) || []).length, 1);
  assert.deepEqual(collectResources(article), [{ kind: 'image', url: 'https://miro.medium.com/thumbnail.png' }]);
});

test('handles lazy iframes, direct Vimeo/YouTube and native video source elements without downloading them', () => {
  const article = extract(`<section>${before}
    ${frame(vimeo, '')}
    ${frame('https://www.youtube-nocookie.com/embed/abcdefghijk', '')}
    <div><figure><iframe src="about:blank" data-src="${wrapped(youtube)}" title="Lazy video"></iframe></figure></div>
    <div><video aria-label="Native video"><source src="https://cdn.example.com/demo.mp4"></video></div>
    <div><audio title="Audio example" src="https://cdn.example.com/example.mp3"></audio></div>
    ${after}</section>`);
  const embeds = article.blocks.filter(block => block.type === 'embed');
  assert.equal(embeds.length, 5);
  assert.equal(embeds[0].description, 'Video on Vimeo');
  assert.equal(embeds[1].description, 'Video on YouTube');
  assert.equal(embeds[2].url, youtube);
  assert.equal(embeds[3].url, 'https://cdn.example.com/demo.mp4');
  assert.equal(embeds[3].description, 'Native video');
  assert.equal(embeds[4].description, 'Audio example');
  assert.deepEqual(collectResources(article), []);
  assert.deepEqual(article.warnings, []);
});

test('reports missing media links and malformed Embedly destinations without losing their position', () => {
  const malformed = 'https://cdn.embedly.com/widgets/media.html?url=javascript%3Aalert%281%29';
  const article = extract(`<section>${before}<div><figure><video title="Unresolved video"></video></figure></div>${frame(malformed, 'Broken embed')}${after}</section>`);
  const embeds = article.blocks.filter(block => block.type === 'embed');
  assert.equal(embeds.length, 2);
  assert.equal(embeds[0].url, source);
  assert.equal(embeds[1].url, malformed);
  assert.equal(article.warnings.length, 2);
  assert.deepEqual(collectResources(article), []);
  const files = unzipSync(makePackage(article, {}, new Map(), article.warnings));
  assert.ok(files['export-notes.txt']);
  assert.ok(strFromU8(files['article.md']).includes('[Unresolved video](' + source + ')'));
});

test('only unwraps actual Embedly hosts and preserves ordinary video links unchanged', () => {
  const impostor = `https://notembedly.com/media?url=${encodeURIComponent(vimeo)}`;
  const article = extract(`<div><p class="pw-post-body-paragraph"><a href="${youtube}">Original video link</a></p>
    <iframe src="${impostor}" title="External embed"></iframe></div>`);
  const embeds = article.blocks.filter(block => block.type === 'embed');
  assert.equal(embeds[0].url, impostor);
  assert.ok(toMarkdown(article).includes(`[Original video link](${youtube})`));
  assert.deepEqual(collectResources(article), []);
});

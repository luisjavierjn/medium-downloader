import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { buildSync } from 'esbuild';
import { extractMediumArticle } from '../src/extractors/medium';
import { activeArticle, canInspectURL } from '../src/browser/chrome';
import type { Article } from '../src/core/model';

const id = 'be02c6fa90e7';
const customURL = `https://python.plainenglish.io/a-synthetic-medium-story-${id}`;
const title = 'A synthetic Medium story';
const brand = '<meta property="og:site_name" content="Medium">';
const app = `<meta property="al:ios:url" content="medium://p/${id}">`;
const client = '<script src="https://cdn-client.medium.com/bundle.js"></script>';
const body = '<p class="pw-post-body-paragraph" id="aa01">Visible story content</p><pre id="aa02">print("local")</pre>';
const post = { __typename: 'Post', id, title, content: { bodyModel: { paragraphs: [] } } };
const currentState = { [`Post:${id}`]: post };

function page(options: { url?: string; head?: string; body?: string; state?: unknown; heading?: string; scripts?: boolean } = {}) {
  const dom = new JSDOM(`<html><head>${options.head || ''}</head><body><article>${options.heading ?? `<h1 class="pw-post-title">${title}</h1>`}${options.body ?? body}</article></body></html>`,
    { url: options.url || customURL, runScripts: options.scripts ? 'outside-only' : undefined });
  Object.assign(dom.window, { __APOLLO_STATE__: options.state });
  return dom;
}
function run(options: Parameters<typeof page>[0] = {}): Article {
  const dom = page(options);
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, location: dom.window.location });
  try { return extractMediumArticle(); } finally { dom.window.close(); }
}

test('recognizes the observed custom-domain signals and preserves its own canonical URL', () => {
  const result = run({ head: brand + app + client + `<link rel="canonical" href="${customURL}">`, state: currentState });
  assert.equal(result.title, title);
  assert.equal(result.source, customURL);
  assert.equal(result.blocks.filter(block => block.type === 'code').length, 1);
  assert.deepEqual(result.warnings, []);
});

test('recognizes Medium on a custom domain without Apollo, without app links, or without branding', () => {
  for (const options of [
    { head: brand + app },
    { head: brand + client },
    { head: client, state: currentState },
    { head: app + client },
    { head: brand, state: { [`Post:${id}`]: { __ref: 'ResolvedPost' }, ResolvedPost: post } },
  ]) {
    assert.equal(run(options).title, title);
  }
  assert.equal(run({ head: brand + app, state: { [`Post:${id}`]: { ...post, title: '  A synthetic\n Medium story  ' } } }).title, title);
});

test('custom-domain fallback keeps visible code and headings when Apollo belongs to another story', () => {
  const result = run({ head: brand + app, body: body + '<h2 id="aa03">Visible section</h2>',
    state: { 'Post:000000000000': { ...post, id: '000000000000', title: 'Previous story' } } });
  assert.equal(result.blocks.filter(block => block.type === 'code').length, 1);
  assert.equal(result.blocks.filter(block => block.type === 'heading').length, 1);
  assert.deepEqual(result.warnings, []);
  for (const state of ['malformed state', [], null]) assert.equal(run({ head: brand + app, state }).title, title);
});

test('ignores conflicting Apollo metadata even if its key matches the current post', () => {
  for (const conflicting of [{ title: 'Previous story' }, { id: '000000000000' }, { __typename: 'User' }]) {
    const state = { [`Post:${id}`]: { ...post, ...conflicting, creator: { name: 'Wrong author' }, firstPublishedAt: 1234 } };
    assert.throws(() => run({ head: brand, state }), /identified as a Medium article/);
    const result = run({ head: brand + app, state });
    assert.equal(result.author, undefined);
    assert.equal(result.published, undefined);
    assert.equal(result.title, title);
  }
});

test('rejects generic pages, isolated Medium hints and forged client hosts', () => {
  const rejected = [
    {},
    { head: brand },
    { head: app },
    { head: client },
    { state: currentState },
    { body: '<p>Ordinary article</p><img src="https://miro.medium.com/example.png">' },
    { head: brand + '<script src="https://cdn-client.medium.com.evil.example/bundle.js"></script>' },
    { head: brand + '<script src="https://cdn-client.medium.com:8443/bundle.js"></script>' },
    { head: brand + `<meta property="al:ios:url" content="medium://p:123/${id}">` },
    { head: brand + '<meta property="al:ios:url" content="medium://p/000000000000">' },
    { head: brand + app, heading: `<h1>${title}</h1>` },
    { head: brand + app, body: '<p>Generic body without Medium structure</p>' },
    { head: brand + app, body: '<section style="display:none"><p class="pw-post-body-paragraph">Hidden Medium content</p></section>' },
    { head: brand + app, heading: `<section hidden><h1 class="pw-post-title">${title}</h1></section>` },
    { head: brand + app, url: 'https://python.plainenglish.io/' },
    { url: `https://medium.com.evil.example/story-${id}` },
  ];
  for (const options of rejected) assert.throws(() => run(options), /Medium/);
});

test('validates HTTPS and requires an individual article even on medium.com', () => {
  for (const url of [undefined, '', 'not a URL', 'http://medium.com/story', 'file:///story', 'chrome://extensions', 'https://user:password@medium.com/story']) {
    assert.equal(canInspectURL(url), false);
  }
  assert.equal(canInspectURL(customURL), true);
  assert.equal(canInspectURL(`https://unrelated.example/story-${id}`), true, 'URL eligibility is not proof of Medium');
  assert.throws(() => run({ url: customURL.replace('https:', 'http:'), head: brand + app }), /HTTPS/);
  assert.throws(() => run({ url: 'https://medium.com/' }), /identified as a Medium article/);
  assert.throws(() => run({ url: `https://medium.com/story-${id}`, heading: `<h1>${title}</h1>`, body: '<p>A generic article without Medium signals</p>' }), /identified as a Medium article/);
  for (const url of [`https://medium.com/@writer/story-${id}`, `https://writer.medium.com/story-${id}`, `https://writer.medium.com/p/${id}/`]) {
    assert.equal(run({ url }).title, title);
    assert.equal(run({ url, heading: `<h1>${title}</h1>` }).title, title, 'Body markers still identify native articles without the title class');
  }
});

test('canonical metadata cannot select another article or change the base of relative links', () => {
  const canonical = `https://medium.com/@writer/a-canonical-story-${id}`;
  const relativeBody = body + '<p class="pw-post-body-paragraph"><a href="/reference.json">Named reference</a></p>';
  const result = run({ head: brand + app + `<link rel="canonical" href="${canonical}">`, body: relativeBody });
  assert.equal(result.source, canonical);
  assert.ok(JSON.stringify(result.blocks).includes('https://python.plainenglish.io/reference.json'));
  for (const wrong of [
    'https://medium.com/@writer/other-story-000000000000',
    `https://another.example/story-${id}`,
    customURL.replace('https:', 'http:'),
    customURL.replace('https://', 'https://user:password@'),
  ]) {
    assert.equal(run({ head: brand + app + `<link rel="canonical" href="${wrong}">` }).source, customURL);
  }
});

test('the Chrome adapter inspects a custom domain using only the explicitly selected tab', async () => {
  const original = globalThis.chrome;
  const dom = page({ head: brand + app });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, location: dom.window.location });
  let executed = false;
  Object.assign(globalThis, { chrome: {
    tabs: { query: async (options: unknown) => { assert.deepEqual(options, { active: true, currentWindow: true }); return [{ id: 7, url: customURL }]; } },
    scripting: { executeScript: async ({ target, world, func }: { target: unknown; world: unknown; func: () => Article }) => {
      assert.deepEqual(target, { tabId: 7 }); assert.equal(world, 'MAIN'); executed = true;
      return [{ result: func() }];
    } },
  } });
  try {
    const result = await activeArticle();
    assert.equal(executed, true);
    assert.equal(result.tabId, 7);
    assert.equal(result.article.source, customURL);
    dom.window.document.querySelector('meta[property="al:ios:url"]')?.remove();
    await assert.rejects(activeArticle(), /identified as a Medium article/);
  } finally { Object.assign(globalThis, { chrome: original }); dom.window.close(); }
});

test('the compiled extractor stays self-contained when Chrome serializes it into the page', () => {
  const bundle = buildSync({ entryPoints: ['src/extractors/medium.ts'], bundle: true, format: 'iife', globalName: 'MediumExtractor', target: 'chrome116', write: false }).outputFiles[0].text;
  const dom = page({ head: brand + app, scripts: true });
  try {
    const serialized = dom.window.eval(`${bundle}\nMediumExtractor.extractMediumArticle.toString()`) as string;
    const result = dom.window.eval(`(${serialized})()`) as Article;
    assert.equal(result.title, title);
    assert.equal(result.source, customURL);
    assert.equal(result.blocks.filter(block => block.type === 'code').length, 1);
  } finally { dom.window.close(); }
});

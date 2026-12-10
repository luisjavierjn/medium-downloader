import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Article } from '../src/core/model';

test('starts the export after permission is granted even if the popup has closed', { timeout: 5000 }, async () => {
  let listener: (message: unknown, sender: unknown, respond: (value: unknown) => void) => boolean | undefined;
  let grant!: (allowed: boolean) => void;
  let finish!: (message: { article: Article }) => void;
  const started = new Promise<{ article: Article }>(resolve => { finish = resolve; });
  let gesture = true, popupClosed = false, requested = false, created = false;
  let stored: Record<string, unknown> = {};
  const fake = {
    permissions: { request: ({ origins }: { origins: string[] }) => {
      assert.equal(gesture, true, 'Permissions must be requested during the click-triggered message');
      assert.deepEqual(origins, ['https://raw.githubusercontent.com/*']);
      requested = true;
      return new Promise<boolean>(resolve => { grant = resolve; });
    } },
    runtime: {
      id: 'test', ContextType: { OFFSCREEN_DOCUMENT: 'OFFSCREEN_DOCUMENT' },
      getURL: (path: string) => `chrome-extension://test/${path}`,
      getContexts: async () => created ? [{}] : [],
      onMessage: { addListener: (handler: typeof listener) => { listener = handler; } },
      sendMessage: async (message: { type: string; article: Article }) => { if (message.type === 'EXPORT') finish(message); return { ok: true }; },
    },
    offscreen: { Reason: { BLOBS: 'BLOBS' }, createDocument: async () => { created = true; } },
    storage: { session: { get: async () => stored, set: async (values: Record<string, unknown>) => { stored = { ...stored, ...values }; } } },
    downloads: { onChanged: { addListener: () => {} } },
  };
  Object.assign(globalThis, { chrome: fake });
  await import('../src/browser/background');
  const article: Article = { title: 'Notebook story', source: 'https://medium.com/@writer/sample-123456abcdef', warnings: [], blocks: [{ type: 'embed', displayed: true, url: 'https://colab.research.google.com/github/example/charts/blob/main/notebook.ipynb', description: 'Displayed notebook' }] };
  listener!({ target: 'background', type: 'START', article }, { id: 'test', url: 'chrome-extension://test/popup.html' }, () => { assert.equal(popupClosed, true); });
  assert.equal(requested, true);
  gesture = false; popupClosed = true;
  grant(true);
  const message = await started;
  assert.equal(message.article.title, article.title);
  assert.ok(stored.exportStatus);
});

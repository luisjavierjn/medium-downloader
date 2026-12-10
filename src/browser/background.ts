import type { Article, ExportStatus } from '../core/model';
import { isRunning } from '../core/model';
import { readStatus, writeStatus, requestOrigins } from './chrome';
import { collectResources, resourceOrigins } from '../resources/download';

let opening: Promise<void> | undefined;
let starting = false;

async function ensureOffscreen(): Promise<void> {
  if (opening) return opening;
  opening = (async () => {
    const contexts = await chrome.runtime.getContexts({ contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT] });
    if (!contexts.length) await chrome.offscreen.createDocument({
      url: 'offscreen.html', reasons: [chrome.offscreen.Reason.BLOBS],
      justification: 'Download article resources and create the ZIP independently of the popup.',
    });
  })();
  try { await opening; } finally { opening = undefined; }
}

async function start(article: Article) {
  if (starting) throw new Error('An export is already starting.');
  if (!article?.title || !Array.isArray(article.blocks) || article.blocks.length > 30_000 || JSON.stringify(article).length > 8_000_000) throw new Error('Invalid or oversized article.');
  starting = true;
  let jobId: string | undefined;
  try {
    // Runs synchronously from the click-triggered message before the first await.
    // The permission dialog may destroy the popup; this worker owns the snapshot.
    const granted = await requestOrigins(resourceOrigins(collectResources(article)));
    if (!granted) article = { ...article, warnings: [...(article.warnings || []), 'Access to some resource hosts was declined. Their files may be omitted.'] };
    const status = await readStatus();
    if (isRunning(status)) {
      const contexts = await chrome.runtime.getContexts({ contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT] });
      if (contexts.length) throw new Error('An export is already running.');
    }
    await ensureOffscreen();
    jobId = crypto.randomUUID();
    await writeStatus({ jobId, title: article.title, phase: 'preparing', done: 0, total: 0, warnings: article.warnings || [], updatedAt: Date.now() });
    const reply = await chrome.runtime.sendMessage({ target: 'offscreen', type: 'EXPORT', jobId, article });
    if (!reply?.ok) throw new Error('The export could not start.');
    return { ok: true };
  } catch (error) {
    const status = await readStatus();
    if (jobId && status?.jobId === jobId) await writeStatus({ ...status, phase: 'error', message: 'The export could not start. Please retry.', updatedAt: Date.now() });
    throw error;
  } finally { starting = false; }
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id || message?.target !== 'background') return;
  const allowed = sender.url?.startsWith(chrome.runtime.getURL(''));
  if (!allowed) return;
  const task = async () => {
    switch (message.type) {
      case 'START': return start(message.article);
      case 'PROGRESS': {
        const current = await readStatus();
        if (current?.jobId === message.status?.jobId && sender.url === chrome.runtime.getURL('offscreen.html')) await writeStatus(message.status as ExportStatus);
        return { ok: true };
      }
      case 'DOWNLOAD': {
        const current = await readStatus();
        if (sender.url !== chrome.runtime.getURL('offscreen.html') || current?.jobId !== message.jobId || !message.url?.startsWith(`blob:${chrome.runtime.getURL('')}`)) throw new Error('Invalid download request.');
        const id = await chrome.downloads.download({ url: message.url, filename: message.filename, saveAs: false, conflictAction: 'uniquify' });
        const latest = await readStatus();
        if (latest && latest.jobId === message.jobId) await writeStatus({ ...latest, downloadId: id, phase: 'downloading', updatedAt: Date.now() });
        return { ok: true, downloadId: id };
      }
      case 'RECOVER': {
        const current = await readStatus();
        if (isRunning(current) && current) {
          if (current.downloadId !== undefined) {
            const [download] = await chrome.downloads.search({ id: current.downloadId });
            if (download?.state === 'complete') await writeStatus({ ...current, phase: current.warnings.length ? 'partial' : 'complete', updatedAt: Date.now() });
            else if (!download || download.state === 'interrupted') await writeStatus({ ...current, phase: 'error', message: 'Download interrupted. Please retry.', updatedAt: Date.now() });
          } else {
            const contexts = await chrome.runtime.getContexts({ contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT] });
            const alive = contexts.length ? await chrome.runtime.sendMessage({ target: 'offscreen', type: 'PING', jobId: current.jobId }).catch(() => undefined) : undefined;
            if (!alive?.active) await writeStatus({ ...current, phase: 'error', message: 'The export was interrupted. Please retry.', updatedAt: Date.now() });
          }
        }
        return { ok: true };
      }
      default: throw new Error('Unknown request.');
    }
  };
  task().then(respond, error => respond({ ok: false, error: error instanceof Error ? error.message : 'Export failed.' }));
  return true;
});

chrome.downloads.onChanged.addListener(delta => {
  if (!delta.state) return;
  void (async () => {
    const status = await readStatus();
    if (status?.downloadId !== delta.id) return;
    if (delta.state?.current === 'complete' || delta.state?.current === 'interrupted') {
      await writeStatus({ ...status, phase: delta.state.current === 'complete' ? (status.warnings.length ? 'partial' : 'complete') : 'error', message: delta.state.current === 'interrupted' ? 'Download interrupted. Please retry.' : undefined, updatedAt: Date.now() });
      await chrome.runtime.sendMessage({ target: 'offscreen', type: 'RELEASE', jobId: status.jobId }).catch(() => undefined);
    }
  })();
});

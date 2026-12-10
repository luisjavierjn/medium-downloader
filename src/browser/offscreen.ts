import type { Article, ExportStatus } from '../core/model';
import { makePackage, safeName } from '../core/package';
import { collectResources, downloadResources } from '../resources/download';

let busy = false;
let activeJob: string | undefined;
const blobs = new Map<string, string>();

async function run(jobId: string, article: Article) {
  const warnings = [...article.warnings];
  const status: ExportStatus = { jobId, title: article.title, phase: 'resources', done: 0, total: 0, warnings, updatedAt: Date.now() };
  const update = async (change: Partial<ExportStatus>) => {
    Object.assign(status, change, { updatedAt: Date.now() });
    await chrome.runtime.sendMessage({ target: 'background', type: 'PROGRESS', status });
  };
  try {
    const resources = collectResources(article);
    await update({ total: Math.min(resources.length, 200) });
    const downloaded = await downloadResources(resources, (done, total) => update({ done, total }));
    warnings.push(...downloaded.warnings);
    await update({ phase: 'packaging', warnings });
    const zip = makePackage(article, downloaded.files, downloaded.paths, warnings);
    const objectURL = URL.createObjectURL(new Blob([zip as BlobPart], { type: 'application/zip' }));
    blobs.set(jobId, objectURL);
    // Safety cleanup if the browser never emits the download completion event.
    setTimeout(() => { URL.revokeObjectURL(objectURL); blobs.delete(jobId); }, 10 * 60_000);
    const reply = await chrome.runtime.sendMessage({ target: 'background', type: 'DOWNLOAD', jobId, url: objectURL, filename: `${safeName(article.title)}.zip` });
    if (!reply?.ok) throw new Error(reply?.error || 'Could not save the ZIP.');
  } catch {
    await update({ phase: 'error', message: 'The export failed. Reopen the article and try again.', warnings });
  } finally { busy = false; }
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id || message?.target !== 'offscreen') return;
  if (message.type === 'EXPORT') {
    if (busy) { respond({ ok: false }); return; }
    busy = true; activeJob = message.jobId;
    respond({ ok: true });
    void run(message.jobId, message.article);
  } else if (message.type === 'PING') {
    respond({ active: (busy && activeJob === message.jobId) || blobs.has(message.jobId) });
  } else if (message.type === 'RELEASE') {
    const blob = blobs.get(message.jobId);
    if (blob) { URL.revokeObjectURL(blob); blobs.delete(message.jobId); }
    respond({ ok: true });
  }
});

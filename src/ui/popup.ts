import type { Article, ExportStatus } from '../core/model';
import { isRunning } from '../core/model';
import { activeArticle, observeStatus, readStatus, sendMessage } from '../browser/chrome';
import { DONATION_URL } from '../config';

const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const title = get('title'), details = get('details'), statusText = get('status'), errorText = get('error');
const button = get<HTMLButtonElement>('download');
const progress = get<HTMLProgressElement>('progress');
let article: Article | undefined;
let running = false, launching = false;

function showWarnings(warnings: string[]) {
  get('warnings').hidden = !warnings.length;
  get('warning-count').textContent = `${warnings.length} export note${warnings.length === 1 ? '' : 's'}`;
  get('warning-list').replaceChildren(...warnings.map(w => { const li = document.createElement('li'); li.textContent = w; return li; }));
}
function error(message: string) { errorText.hidden = false; errorText.textContent = message; }
function paint(status?: ExportStatus) {
  running = isRunning(status);
  button.disabled = !article || running || launching;
  progress.hidden = !running;
  if (!status) { statusText.textContent = article ? 'Ready to export. Everything is processed on your device.' : 'Open a Medium article to get started.'; return; }
  if (running) { title.textContent = status.title; details.textContent = 'Export in progress. You can close this panel.'; }
  progress.max = status.total || 1; progress.value = status.done;
  const labels: Record<ExportStatus['phase'], string> = {
    preparing: 'Preparing export…', resources: `Downloading resources… ${status.done}/${status.total}`,
    packaging: 'Creating your ZIP…', downloading: 'Saving ZIP to Downloads…',
    complete: 'ZIP saved to Downloads. Extract it to read offline.',
    partial: 'ZIP saved with export notes. Some content may require the original link.',
    error: status.message || 'Export interrupted. Please try again.',
  };
  statusText.textContent = `${!running && article && status.title !== article.title ? 'Previous export: ' : ''}${labels[status.phase]}`;
  showWarnings(status.warnings);
  if (status.phase === 'error') error(status.message || labels.error);
  if (!running && article) { title.textContent = article.title; details.textContent = article.author || 'Medium article'; }
}

button.addEventListener('click', async () => {
  if (!article || running || launching) return;
  launching = true; button.disabled = true; errorText.hidden = true;
  try {
    const snapshot: Article = { ...article, warnings: [...article.warnings] };
    // The background owns permissions and the job: Chrome can close this popup
    // while showing a permission prompt, so no work may depend on its survival.
    const reply = await sendMessage<{ ok: boolean; error?: string }>({ target: 'background', type: 'START', article: snapshot });
    if (!reply.ok) throw new Error(reply.error || 'Could not start the export.');
    await refresh();
  } catch (e) { error(e instanceof Error ? e.message : 'Could not start the export.'); }
  finally { launching = false; button.disabled = !article || running; }
});

async function refresh() { await sendMessage({ target: 'background', type: 'RECOVER' }); paint(await readStatus()); }
observeStatus(paint);
void (async () => {
  try {
    const result = await activeArticle(); article = result.article;
    title.textContent = article.title; details.textContent = article.author || 'Medium article'; showWarnings(article.warnings);
  } catch (e) { title.textContent = 'Open a Medium article'; error(e instanceof Error ? e.message : 'Could not read the article.'); }
  await refresh();
})().catch(() => error('Could not connect to the extension. Reload it and try again.'));
setInterval(() => { if (running) void refresh().catch(() => error('Connection interrupted. Reopen this panel to check the export.')); }, 2000);

if (DONATION_URL) {
  try { const u = new URL(DONATION_URL); if (u.protocol === 'https:' && u.hostname === 'ko-fi.com') { const link = get<HTMLAnchorElement>('donation'); link.href = u.href; link.hidden = false; } } catch { /* leave unconfigured donations hidden */ }
}

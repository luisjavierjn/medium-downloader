import { extractMediumArticle } from '../extractors/medium';
import type { Article, ExportStatus } from '../core/model';

/** URL eligibility only; the page extractor must confirm Medium article signals. */
export function canInspectURL(value?: string): boolean {
  try { const u = new URL(value || ''); return u.protocol === 'https:' && !u.username && !u.password; } catch { return false; }
}

export async function activeArticle(): Promise<{ article: Article; tabId: number }> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !canInspectURL(tab.url)) throw new Error('Open a Medium article, then click the extension icon.');
  const results = await chrome.scripting.executeScript({ target: { tabId: tab.id }, world: 'MAIN', func: extractMediumArticle });
  const article = results[0]?.result;
  if (!article) throw new Error('Could not read the article. Reload the page and try again.');
  return { article, tabId: tab.id };
}

export const readStatus = async (): Promise<ExportStatus | undefined> => (await chrome.storage.session.get('exportStatus')).exportStatus as ExportStatus | undefined;
export const writeStatus = (exportStatus: ExportStatus): Promise<void> => chrome.storage.session.set({ exportStatus });

export const sendMessage = <T>(message: unknown): Promise<T> => chrome.runtime.sendMessage(message);

export function requestOrigins(origins: string[]): Promise<boolean> {
  return origins.length ? chrome.permissions.request({ origins }) : Promise.resolve(true);
}

export function observeStatus(callback: (status?: ExportStatus) => void): void {
  chrome.storage.onChanged.addListener((changes, area) => { if (area === 'session' && changes.exportStatus) callback(changes.exportStatus.newValue as ExportStatus | undefined); });
}

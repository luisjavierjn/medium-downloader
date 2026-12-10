import { strToU8, zipSync } from 'fflate';
import type { Article } from './model';
import { toMarkdown } from './markdown';

export function safeName(input: string): string {
  const value = input.normalize('NFKC').replace(/[\x00-\x1f\x7f<>:"/\\|?*]/g, '-')
    .replace(/\s+/g, '-').replace(/\.{2,}/g, '-').replace(/^[. -]+|[. -]+$/g, '').slice(0, 100);
  return !value || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(value) ? 'article' : value;
}

export function makePackage(article: Article, files: Record<string, Uint8Array>, paths: ReadonlyMap<string, string>, warnings: string[]): Uint8Array {
  const entries: Record<string, Uint8Array> = { 'article.md': strToU8(toMarkdown(article, paths)), ...files };
  if (warnings.length) entries['export-notes.txt'] = strToU8('Export warnings\n\n' + warnings.map(w => `- ${w}`).join('\n'));
  return zipSync(entries, { level: 0 });
}

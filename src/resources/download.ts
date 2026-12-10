import type { Article, Block, Resource } from '../core/model';

export const LIMITS = { resources: 200, perFile: 20 * 1024 * 1024, total: 128 * 1024 * 1024, concurrency: 3, timeout: 20_000 };
const sourceExtensions = new Set('txt csv json js jsx ts tsx py rb java kt kts go rs c h cpp hpp cs sh bash zsh sql yaml yml toml xml html css scss md markdown proto r swift scala php lua pl ex exs erl hs ipynb dockerfile'.split(' '));

export function attachmentExtension(url: string): string | undefined {
  try {
    const name = decodeURIComponent(new URL(url).pathname.split('/').pop() || '').toLowerCase();
    const extension = name === 'dockerfile' ? 'dockerfile' : name.split('.').pop() || '';
    return sourceExtensions.has(extension) ? extension : undefined;
  } catch { return undefined; }
}

/** Resolve known file viewers without following arbitrary links or fetching a repository. */
export function attachmentDownloadURL(input: string): string {
  try {
    const url = new URL(input);
    if (url.protocol !== 'https:' || url.port || url.username || url.password) return input;
    const parts = url.pathname.split('/').filter(Boolean);
    if (url.hostname === 'colab.research.google.com' && parts[0] === 'github') parts.shift();
    else if (url.hostname !== 'github.com' && url.hostname !== 'www.github.com') return input;
    if (parts.length < 5 || !['blob', 'raw'].includes(parts[2])) return input;
    const raw = new URL('https://raw.githubusercontent.com');
    raw.pathname = '/' + [...parts.slice(0, 2), ...parts.slice(3)].join('/');
    return raw.href;
  } catch { return input; }
}

export function publicURL(input: string): URL {
  const u = new URL(input);
  const h = u.hostname.toLowerCase();
  if (u.protocol !== 'https:' || u.username || u.password ||
      h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || !h.includes('.') ||
      /^127\.|^10\.|^192\.168\.|^169\.254\.|^0\.|^172\.(1[6-9]|2\d|3[01])\./.test(h) ||
      h.includes(':') || /^(22[4-9]|23\d|24\d|25[0-5])\./.test(h)) {
    throw new Error('Unsupported resource address');
  }
  return u;
}

export function collectResources(article: Article): Resource[] {
  const found = new Map<string, Resource>();
  function add(url: string, kind: Resource['kind']) {
    if (!found.has(url) || kind === 'image') found.set(url, { url, kind });
  }
  function walk(blocks: Block[]) {
    for (const b of blocks) {
      if (b.type === 'image') add(b.url, 'image');
      if (b.type === 'quote') walk(b.blocks);
      if (b.type === 'list') b.items.forEach(walk);
      // Link labels, captions and preview cards do not make a file part of the
      // displayed article. Only a rendered file embed can request its bytes.
      if (b.type === 'embed' && b.displayed === true && attachmentExtension(b.url)) add(b.url, 'attachment');
    }
  }
  walk(article.blocks);
  return [...found.values()];
}

export function resourceOrigins(resources: Resource[]): string[] {
  const origins = new Set<string>();
  for (const r of resources) {
    try { const u = publicURL(r.kind === 'attachment' ? attachmentDownloadURL(r.url) : r.url); if (u.origin !== 'https://miro.medium.com') origins.add(`${u.origin}/*`); } catch { /* reported on download */ }
  }
  return [...origins];
}

function imageExtension(bytes: Uint8Array): string | undefined {
  const prefix = new TextDecoder('latin1').decode(bytes.slice(0, 40));
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
  if (bytes[0] === 137 && prefix.slice(1, 4) === 'PNG' && bytes[4] === 13 && bytes[5] === 10) return 'png';
  if (/^GIF8[79]a/.test(prefix)) return 'gif';
  if (prefix.startsWith('RIFF') && prefix.slice(8, 12) === 'WEBP') return 'webp';
  if (prefix.slice(4, 8) === 'ftyp' && /avif|avis/.test(prefix.slice(8))) return 'avif';
  return undefined;
}

export async function fetchResource(resource: Resource, fetcher: typeof fetch = fetch): Promise<{ bytes: Uint8Array; extension: string } | undefined> {
  publicURL(resource.url);
  const downloadURL = resource.kind === 'attachment' ? attachmentDownloadURL(resource.url) : resource.url;
  publicURL(downloadURL);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LIMITS.timeout);
  try {
    const response = await fetcher(downloadURL, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: controller.signal, redirect: 'error' });
    if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
    if (Number(response.headers.get('content-length')) > LIMITS.perFile) throw new Error('File exceeds 20 MB');
    const type = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (type === 'text/html' || type === 'application/xhtml+xml') {
      // .html and .php links commonly point to ordinary documentation pages.
      // Keep those links external; a raw source file served as text is still eligible.
      if (resource.kind === 'attachment' && ['html', 'php'].includes(attachmentExtension(resource.url) || '')) {
        await response.body.cancel();
        return undefined;
      }
      throw new Error('The server returned a web page instead of a file');
    }
    const reader = response.body.getReader();
    const parts: Uint8Array[] = [];
    let length = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        length += value.byteLength;
        if (length > LIMITS.perFile) { controller.abort(); throw new Error('File exceeds 20 MB'); }
        parts.push(value);
      }
    } finally { reader.releaseLock(); }
    if (!length) throw new Error('Empty file');
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const part of parts) { bytes.set(part, offset); offset += part.length; }
    if (resource.kind === 'image') {
      const extension = imageExtension(bytes);
      if (!extension || (type && !type.startsWith('image/') && type !== 'application/octet-stream')) throw new Error('Unsupported or invalid image');
      return { bytes, extension };
    }
    const extension = attachmentExtension(resource.url);
    if (!extension) throw new Error('Unsupported attachment type');
    if (type && !type.startsWith('text/') && !/json|javascript|xml|yaml|toml/.test(type) && type !== 'application/octet-stream') throw new Error('Attachment is not a text file');
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    if (text.includes('\0') || /^\s*(<!doctype html|<html\b)/i.test(text) && extension !== 'html') throw new Error('Attachment contains binary data or an HTML error page');
    if (extension === 'json' || extension === 'ipynb') {
      const parsed = JSON.parse(text);
      if (extension === 'ipynb' && (!parsed || typeof parsed.nbformat !== 'number' || !Array.isArray(parsed.cells))) throw new Error('Attachment is not a valid notebook');
    }
    return { bytes, extension };
  } finally { clearTimeout(timer); }
}

export async function downloadResources(resources: Resource[], progress: (done: number, total: number) => void | Promise<void>, fetcher: typeof fetch = fetch) {
  const files: Record<string, Uint8Array> = {};
  const paths = new Map<string, string>();
  const warnings: string[] = [];
  const selected = resources.slice(0, LIMITS.resources);
  if (resources.length > selected.length) warnings.push(`Only the first ${LIMITS.resources} resources were attempted. Remaining links point to the originals.`);
  let next = 0, completed = 0, totalBytes = 0;
  await Promise.all(Array.from({ length: Math.min(LIMITS.concurrency, selected.length) }, async () => {
    while (next < selected.length) {
      const index = next++;
      const resource = selected[index];
      try {
        const downloaded = await fetchResource(resource, fetcher);
        if (downloaded) {
          const { bytes, extension } = downloaded;
          if (totalBytes + bytes.length > LIMITS.total) throw new Error('Export resources exceed 128 MB');
          totalBytes += bytes.length;
          const path = `assets/${resource.kind}-${String(index + 1).padStart(3, '0')}.${extension}`;
          files[path] = bytes; paths.set(resource.url, path);
        }
      } catch (error) {
        const host = (() => { try { return new URL(resource.url).hostname; } catch { return 'unknown host'; } })();
        // Avoid retaining private query strings or credentials in diagnostics.
        const reason = error instanceof Error && /^(HTTP \d+|File exceeds|Export resources exceed|Unsupported|Empty file|The server returned|Attachment)/.test(error.message) ? error.message : 'Download failed or timed out';
        warnings.push(`${resource.kind === 'image' ? 'Image' : 'Attachment'} ${index + 1} (${host}): ${reason}. The original link was retained.`);
      }
      completed++;
      await progress(completed, selected.length);
    }
  }));
  return { files, paths, warnings };
}

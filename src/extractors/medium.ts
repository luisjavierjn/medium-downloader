import type { Article, Block, Inline } from '../core/model';

/** Self-contained: Chrome serializes this function into the selected page. */
export function extractMediumArticle(): Article {
  type Data = Record<string, any>;
  const warnings = new Set<string>();
  const locationURL = new URL(location.href);
  if (locationURL.protocol !== 'https:' || !(locationURL.hostname === 'medium.com' || locationURL.hostname.endsWith('.medium.com'))) {
    throw new Error('Open an article on medium.com to export it.');
  }
  const article = document.querySelector('article');
  const titleNode = article?.querySelector('h1.pw-post-title, h1');
  if (!article || !titleNode?.textContent?.trim()) throw new Error('No article found. Open an individual Medium story and try again.');
  const title = titleNode.textContent.trim();
  const subtitle = article.querySelector('.pw-subtitle-paragraph');
  const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href;
  let source = location.origin + location.pathname;
  if (canonical) {
    try { const u = new URL(canonical); if (u.protocol === 'https:' && (u.hostname === 'medium.com' || u.hostname.endsWith('.medium.com'))) source = u.href; } catch { /* use current URL */ }
  }
  const id = source.match(/([a-f0-9]{12})(?:[/?#]|$)/i)?.[1];
  const state: Data = (window as Window & { __APOLLO_STATE__?: Data }).__APOLLO_STATE__ || {};
  function resolve(value: any): any {
    const seen = new Set<string>();
    for (let i = 0; i < 8 && value && typeof value === 'object' && typeof value.__ref === 'string'; i++) {
      if (seen.has(value.__ref)) return undefined;
      seen.add(value.__ref); value = state[value.__ref];
    }
    return value?.__ref ? undefined : value;
  }
  const post = id ? resolve(state[`Post:${id}`]) as Data | undefined : undefined;
  const content = resolve(Object.entries(post || {}).find(([k, v]) => /^content(?:\(|$)/.test(k) && resolve(v)?.bodyModel)?.[1]);
  const body = resolve(content?.bodyModel);
  const paragraphs: Data[] = Array.isArray(body?.paragraphs) ? body.paragraphs.slice(0, 20_000).map(resolve).filter(Boolean) : [];
  const byName = new Map<string, Data>(paragraphs.filter(p => typeof p.name === 'string').map(p => [p.name, p]));
  let metadata: Data = {};
  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    if ((script.textContent?.length || 0) > 2_000_000) continue;
    try {
      const value = JSON.parse(script.textContent || 'null');
      const entries: Data[] = Array.isArray(value) ? value : value?.['@graph'] || [value];
      const found = entries.find(v => v && /Article|Posting/.test(String(v['@type'])));
      if (found) { metadata = found; break; }
    } catch { /* invalid metadata does not prevent DOM extraction */ }
  }
  const creator = resolve(post?.creator);
  const authorData = Array.isArray(metadata.author) ? metadata.author[0] : metadata.author;
  const author = typeof authorData?.name === 'string' ? authorData.name : typeof creator?.name === 'string' ? creator.name : undefined;
  const rawDate = metadata.datePublished || post?.firstPublishedAt;
  const date = rawDate ? new Date(rawDate) : undefined;
  const published = date && Number.isFinite(date.getTime()) ? date.toISOString() : undefined;
  const preview = content?.isLockedPreviewOnly === true;
  const paywall = article.querySelector('[data-testid="paywall"], .meteredContent [data-testid="paywall"], [data-testid="paywall-message"]');
  if (preview || paywall) warnings.add('Only the accessible preview may be included. Open the full story with your Medium account and retry.');
  const bodyParagraphs = Array.from(article.querySelectorAll('.pw-post-body-paragraph'));
  if (!paragraphs.length && !bodyParagraphs.length) warnings.add('The article layout could not be fully identified. Please compare the export with the original.');

  function url(input: string | null | undefined, image = false): string | undefined {
    if (!input) return undefined;
    try {
      const u = new URL(input, source);
      if (u.username || u.password) return undefined;
      if (u.protocol === 'https:' || u.protocol === 'http:' || (!image && u.protocol === 'mailto:')) return u.href;
    } catch { /* discard invalid destinations */ }
    return undefined;
  }
  function textWithBreaks(node: Node): string {
    if (node.nodeType === 3) return node.textContent || '';
    if (node.nodeType !== 1) return '';
    const el = node as Element;
    if (el.tagName === 'BR') return '\n';
    if (el.matches('script,style,button,[aria-hidden="true"]')) return '';
    let output = '', previousBlock = false;
    for (const child of el.childNodes) {
      const part = textWithBreaks(child);
      if (!part) continue;
      const block = child.nodeType === 1 && (['block', 'list-item', 'flex', 'grid'].includes(window.getComputedStyle(child as Element).display) || byName.get((child as Element).id)?.type === 'PRE');
      if ((block || previousBlock) && output && !output.endsWith('\n') && !part.startsWith('\n')) output += '\n';
      output += part; previousBlock = block;
    }
    return output;
  }
  function inline(root: Node): Inline[] {
    const out: Inline[] = [];
    for (const node of root.childNodes) {
      if (node.nodeType === 3) { out.push({ type: 'text', text: (node.textContent || '').replace(/\s+/g, ' ') }); continue; }
      if (node.nodeType !== 1) continue;
      const el = node as Element;
      if (el.matches('script,style,button,svg,[hidden],[aria-hidden="true"]') || window.getComputedStyle(el).display === 'none' || window.getComputedStyle(el).visibility === 'hidden') continue;
      if (el.tagName === 'BR') { out.push({ type: 'break' }); continue; }
      if (el.tagName === 'CODE') { out.push({ type: 'code', text: textWithBreaks(el) }); continue; }
      const children = inline(el);
      if (el.matches('strong,b')) out.push({ type: 'strong', children });
      else if (el.matches('em,i')) out.push({ type: 'emphasis', children });
      else if (el.tagName === 'A') {
        const href = url(el.getAttribute('href'));
        if (href) out.push({ type: 'link', url: href, children }); else out.push(...children);
      } else if (el.tagName === 'SUP') {
        out.push(...children); warnings.add('Superscript is preserved as plain text.');
      } else out.push(...children);
    }
    return out;
  }
  const hasMarkers = bodyParagraphs.length > 0 || paragraphs.length > 0;
  const bodyContainers = new Set(bodyParagraphs.map(p => p.parentElement));
  // Medium's initial Apollo snapshot can refer to a previous story after client-side
  // navigation. Rendered paragraph IDs and sibling blocks must work independently.
  function hasRenderedParagraphID(el: Element): boolean {
    return /^[a-f\d]{4}$/i.test(el.id) && el.matches('p,h1,h2,h3,h4,h5,h6,pre,span,li,figure,blockquote');
  }
  function belongs(el: Element): boolean {
    return byName.has(el.id) || el.classList.contains('pw-post-body-paragraph') || hasRenderedParagraphID(el) ||
      Array.from(el.querySelectorAll('[id]')).some(n => byName.has(n.id) || hasRenderedParagraphID(n)) ||
      (el.matches('h1,h2,h3,h4,h5,h6,pre,ul,ol,blockquote,figure,iframe,video,audio') && bodyContainers.has(el.parentElement)) || !hasMarkers;
  }
  function imageURL(img: HTMLImageElement): string | undefined {
    const candidates: { url: string; width: number }[] = [];
    for (const el of [...Array.from(img.closest('picture')?.querySelectorAll('source') || []), img]) {
      for (const part of (el.getAttribute('srcset') || '').split(',')) {
        const match = part.trim().match(/^(\S+)\s+(\d+)(w|x)$/);
        const href = url(match?.[1], true);
        if (href && match) candidates.push({ url: href, width: Number(match[2]) * (match[3] === 'x' ? 1000 : 1) });
      }
    }
    candidates.sort((a, b) => b.width - a.width);
    return candidates.find(c => c.width <= 2400)?.url || candidates.at(-1)?.url || url(img.currentSrc || img.getAttribute('src') || img.getAttribute('data-src'), true);
  }
  function figure(el: Element): Block[] {
    const blocks: Block[] = [];
    const imgs = el.tagName === 'IMG' ? [el as HTMLImageElement] : Array.from(el.querySelectorAll('img'));
    for (const img of imgs) {
      if (img.closest('button') || img.closest('figcaption')) continue;
      const href = imageURL(img);
      if (!href) { warnings.add('An article image has no downloadable URL.'); continue; }
      const caption = el.querySelector('figcaption');
      blocks.push({ type: 'image', url: href, alt: img.alt || '', caption: caption ? inline(caption) : [], href: url(img.closest('a')?.getAttribute('href')) });
    }
    if (!imgs.length) blocks.push(...walk(el, true));
    return blocks;
  }
  function code(el: Element): Block {
    const p = byName.get(el.id) || Array.from(el.querySelectorAll('[id]')).map(n => byName.get(n.id)).find(Boolean);
    const language = resolve(p?.codeBlockMetadata)?.lang || el.querySelector('code')?.className.match(/language-([\w+-]+)/)?.[1];
    return { type: 'code', text: textWithBreaks(el), language: typeof language === 'string' ? language : undefined };
  }
  function embed(el: Element): Block[] {
    let href = url(el.getAttribute('data-href') || el.getAttribute('src'));
    const anchor = el.querySelector('a[href]');
    if (anchor) href = url(anchor.getAttribute('href')) || href;
    if (href) {
      const u = new URL(href);
      if (u.hostname.endsWith('embedly.com') || u.hostname.endsWith('embed.ly')) href = url(u.searchParams.get('url') || u.searchParams.get('src')) || href;
      const description = el.getAttribute('title') || anchor?.textContent?.trim() || 'Embedded content';
      return [{ type: 'embed', url: href, description, displayed: el.tagName === 'IFRAME' }];
    }
    warnings.add('An embedded element could not be resolved. Check the original article.');
    return [];
  }
  function walk(root: Element, trusted = false): Block[] {
    const result: Block[] = [];
    for (const el of Array.from(root.children)) {
      if (el === titleNode || el === subtitle) continue;
      if (el.matches('script,style,nav,aside,footer,header,button,svg,form,[hidden],[aria-hidden="true"]') || window.getComputedStyle(el).display === 'none' || window.getComputedStyle(el).visibility === 'hidden') continue;
      if (el.matches('pre')) { if (trusted || belongs(el)) result.push(code(el)); continue; }
      if (el.matches('figure')) { if (trusted || belongs(el) || el.querySelector('picture')) result.push(...figure(el)); continue; }
      if (el.matches('iframe,video,audio')) { if (trusted || belongs(el)) result.push(...embed(el)); continue; }
      if (el.matches('blockquote')) {
        if (trusted || belongs(el)) {
          const blocks = walk(el, true);
          result.push({ type: 'quote', blocks: blocks.length ? blocks : [{ type: 'paragraph', children: inline(el) }] });
        }
        continue;
      }
      if (el.matches('ul,ol')) {
        if (trusted || belongs(el)) {
          const items = Array.from(el.children).filter(n => n.tagName === 'LI').map(li => {
            const clone = li.cloneNode(true) as Element;
            for (const child of clone.querySelectorAll('ul,ol')) child.remove();
            const blocks: Block[] = [{ type: 'paragraph', children: inline(clone) }];
            for (const nested of Array.from(li.children).filter(n => n.matches('ul,ol'))) {
              const container = document.createElement('div'); container.append(nested.cloneNode(true)); blocks.push(...walk(container, true));
            }
            return blocks;
          });
          result.push({ type: 'list', ordered: el.tagName === 'OL', start: Number(el.getAttribute('start')) || 1, items });
        }
        continue;
      }
      if (el.matches('table')) {
        if (el.querySelector('[rowspan],[colspan]')) warnings.add('A table with merged cells was flattened; check its layout.');
        result.push({ type: 'table', rows: Array.from(el.querySelectorAll('tr')).map(tr => Array.from(tr.children).map(inline)) }); continue;
      }
      if (el.matches('hr')) { result.push({ type: 'separator' }); continue; }
      if (el.matches('h1,h2,h3,h4,h5,h6')) {
        if (trusted || belongs(el)) result.push({ type: 'heading', level: Number(el.tagName[1]), children: inline(el) }); continue;
      }
      if (el.matches('p')) {
        if ((trusted || belongs(el)) && el.textContent?.trim()) result.push({ type: 'paragraph', children: inline(el) }); continue;
      }
      if (el.matches('img')) { if (trusted || byName.has(el.id)) result.push(...figure(el)); continue; }
      const internal = byName.get(el.id);
      if (internal && !['P', 'H1', 'H2', 'H3', 'H4', 'IMG', 'PRE', 'ULI', 'OLI', 'BQ', 'PQ', 'IFRAME', 'MIXTAPE_EMBED'].includes(internal.type)) {
        warnings.add('An unfamiliar Medium block was preserved from its rendered content.');
        if (!el.querySelector('p,pre,figure,ul,ol,blockquote,table,h1,h2,h3,h4,h5,h6,iframe') && el.textContent?.trim()) { result.push({ type: 'paragraph', children: inline(el) }); continue; }
      }
      result.push(...walk(el, trusted));
    }
    return result;
  }
  const blocks = walk(article);
  if (subtitle?.textContent?.trim()) blocks.unshift({ type: 'paragraph', children: inline(subtitle) });
  // Cards do not always expose their paragraph name as a DOM id. Require a rendered link.
  for (const p of paragraphs.filter(p => p.type === 'MIXTAPE_EMBED')) {
    const href = url(resolve(p.mixtapeMetadata)?.href);
    if (!href) continue;
    const present = Array.from(article.querySelectorAll('a[href]')).some(a => url(a.getAttribute('href')) === href);
    if (present && !JSON.stringify(blocks).includes(JSON.stringify(href).slice(1, -1))) {
      blocks.push({ type: 'embed', url: href, description: typeof p.text === 'string' && p.text ? p.text : 'Linked content' });
      warnings.add('A link preview was preserved at the end of the document.');
    }
  }
  if (!blocks.length) throw new Error('The article body is not available. Wait for the story to load and try again.');
  const result = { title, author, published, source, blocks, warnings: [...warnings] };
  if (JSON.stringify(result).length > 8_000_000) throw new Error('This article exceeds the 8 MB extraction limit.');
  return result;
}

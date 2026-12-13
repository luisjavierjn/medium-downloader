import type { Article, Block, Inline } from '../core/model';

/** Self-contained: Chrome serializes this function into the selected page. */
export function extractMediumArticle(): Article {
  type Data = Record<string, any>;
  const warnings = new Set<string>();
  const locationURL = new URL(location.href);
  if (locationURL.protocol !== 'https:' || locationURL.username || locationURL.password) {
    throw new Error('Open a Medium article over HTTPS to export it.');
  }
  const isMediumHost = (hostname: string) => hostname === 'medium.com' || hostname.endsWith('.medium.com');
  const storyID = (pathname: string) => pathname.match(/(?:^|[-/])([a-f0-9]{12})\/?$/i)?.[1].toLowerCase();
  const id = storyID(locationURL.pathname);
  function visible(element: Element): boolean {
    for (let node: Element | null = element; node; node = node.parentElement) {
      if (node.matches('[hidden],[aria-hidden="true"]')) return false;
      const view = node.ownerDocument.defaultView;
      if (!view) return false;
      const style = view.getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
    }
    return true;
  }
  const article = document.querySelector('article');
  const titleNode = Array.from(article?.querySelectorAll('h1.pw-post-title, h1') || []).find(node => visible(node) && node.textContent?.trim());
  if (!article || !titleNode?.textContent?.trim()) throw new Error('No article found. Open an individual Medium story and try again.');
  const title = titleNode.textContent.trim();
  const subtitle = article.querySelector('.pw-subtitle-paragraph');
  const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href;
  let source = location.origin + location.pathname;
  if (canonical) {
    try {
      const u = new URL(canonical);
      if (id && u.protocol === 'https:' && !u.username && !u.password && storyID(u.pathname) === id &&
          (u.origin === locationURL.origin || isMediumHost(u.hostname))) source = u.href;
    } catch { /* use current URL */ }
  }
  const stateValue = (window as Window & { __APOLLO_STATE__?: Data }).__APOLLO_STATE__;
  const state: Data = stateValue && typeof stateValue === 'object' && !Array.isArray(stateValue) ? stateValue : {};
  function resolve(value: any): any {
    const seen = new Set<string>();
    for (let i = 0; i < 8 && value && typeof value === 'object' && typeof value.__ref === 'string'; i++) {
      if (seen.has(value.__ref)) return undefined;
      seen.add(value.__ref); value = state[value.__ref];
    }
    return value?.__ref ? undefined : value;
  }
  const candidatePost = id ? resolve(state[`Post:${id}`]) as Data | undefined : undefined;
  const normalizeTitle = (value: string) => value.replace(/\s+/g, ' ').trim();
  // Ignore a stale/inconsistent entry even when its Apollo key matches the URL.
  const post = candidatePost && typeof candidatePost === 'object' && !Array.isArray(candidatePost) &&
    (candidatePost.id === undefined || candidatePost.id === id) &&
    (candidatePost.__typename === undefined || candidatePost.__typename === 'Post') &&
    (candidatePost.title === undefined || typeof candidatePost.title === 'string' && normalizeTitle(candidatePost.title) === normalizeTitle(title)) ? candidatePost : undefined;
  const bodyParagraphs = Array.from(article.querySelectorAll('.pw-post-body-paragraph'));
  const mediumTitle = titleNode.matches('h1.pw-post-title');
  const mediumDOM = mediumTitle &&
    [...bodyParagraphs, ...article.querySelectorAll('pre,figure')].some(node => visible(node) && (node.textContent?.trim() || node.querySelector('img')));
  const mediumBrand = ['og:site_name', 'al:ios:app_name', 'al:android:app_name', 'twitter:app:name:iphone'].some(name =>
    Array.from(document.querySelectorAll<HTMLMetaElement>(`meta[property="${name}"],meta[name="${name}"]`)).some(node => node.content.trim().toLowerCase() === 'medium'));
  const matchingAppLink = !!id && Array.from(document.querySelectorAll<HTMLMetaElement>('meta[property="al:ios:url"],meta[property="al:android:url"]')).some(node => {
    try {
      const u = new URL(node.content);
      return u.protocol === 'medium:' && u.hostname === 'p' && !u.port && !u.username && !u.password && u.pathname.toLowerCase() === `/${id}`;
    } catch { return false; }
  });
  const mediumClient = Array.from(document.scripts).some(script => {
    try { const u = new URL(script.src); return u.protocol === 'https:' && !u.port && !u.username && !u.password && u.hostname === 'cdn-client.medium.com'; } catch { return false; }
  });
  const matchingPost = post?.__typename === 'Post' && post.id === id && typeof post.title === 'string';
  // Identification is a compatibility check, not an origin authenticity guarantee.
  // Custom domains need visible Medium structure and independent platform signals;
  // the DOM path still works when Apollo is absent or belongs to a previous story.
  const platformSignals = mediumBrand || mediumClient;
  const customMedium = mediumDOM && platformSignals && (matchingAppLink || matchingPost || (mediumBrand && mediumClient));
  const nativeMedium = isMediumHost(locationURL.hostname) && (mediumTitle || matchingPost ||
    bodyParagraphs.some(node => visible(node) && node.textContent?.trim()));
  if (!id || !(nativeMedium || customMedium)) {
    throw new Error('This page could not be identified as a Medium article. Open an individual Medium story and try again.');
  }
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
  if (!paragraphs.length && !bodyParagraphs.length) warnings.add('The article layout could not be fully identified. Please compare the export with the original.');

  function url(input: string | null | undefined, image = false): string | undefined {
    if (!input) return undefined;
    try {
      const u = new URL(input, locationURL.href);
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
  // Medium wraps media in anonymous figures several levels away from its paragraphs.
  // Limit this fallback to the body flow, not every iframe inside the article shell.
  const bodyAnchors = Array.from(article.querySelectorAll('p')).filter(node =>
    (node.classList.contains('pw-post-body-paragraph') || byName.get(node.id)?.type === 'P' || hasRenderedParagraphID(node)) &&
    !node.closest('figure,nav,aside,header,footer,form,button') && visible(node));
  let bodyRoot = bodyAnchors[0]?.parentElement || null;
  for (const anchor of bodyAnchors) {
    while (bodyRoot && !bodyRoot.contains(anchor)) bodyRoot = bodyRoot.parentElement;
  }
  function inBodyFlow(el: Element): boolean {
    if (!article!.contains(el) || !bodyAnchors.length) return false;
    if (bodyRoot && bodyRoot !== article && bodyRoot.contains(el)) return true;
    const first = bodyAnchors[0], last = bodyAnchors.at(-1)!;
    // FOLLOWING=4, PRECEDING=2. When the common root is the article itself,
    // require paragraph anchors on both sides rather than admitting its footer.
    return !!(first.compareDocumentPosition(el) & 4) && !!(last.compareDocumentPosition(el) & 2);
  }
  function embedlyHost(host: string): boolean {
    return host === 'embedly.com' || host.endsWith('.embedly.com') || host === 'embed.ly' || host.endsWith('.embed.ly');
  }
  function videoProvider(href?: string): string | undefined {
    if (!href) return undefined;
    const host = new URL(href).hostname;
    if (host === 'vimeo.com' || host.endsWith('.vimeo.com')) return 'Vimeo';
    if (['youtube.com', 'youtube-nocookie.com', 'youtu.be'].some(domain => host === domain || host.endsWith('.' + domain))) return 'YouTube';
    return undefined;
  }
  function embedLocation(el: Element): { href?: string; unresolved: boolean } {
    const inputs = [el.getAttribute('data-href'), el.getAttribute('src'), el.getAttribute('data-src'),
      el.querySelector('source[src]')?.getAttribute('src'), el.querySelector('a[href]')?.getAttribute('href')];
    let href = inputs.map(input => url(input)).find(value => value && /^https?:/.test(value));
    for (let depth = 0; href && depth < 3; depth++) {
      const wrapper = new URL(href);
      if (!embedlyHost(wrapper.hostname)) return { href, unresolved: false };
      const target = url(wrapper.searchParams.get('url') || wrapper.searchParams.get('src'));
      if (!target || !/^https?:/.test(target) || target === href) return { href, unresolved: true };
      href = target;
    }
    return { href, unresolved: !!href && embedlyHost(new URL(href).hostname) };
  }
  function mediumMedia(href?: string): boolean {
    if (!href) return false;
    const u = new URL(href);
    return u.protocol === 'https:' && (isMediumHost(u.hostname) || u.origin === locationURL.origin) && /^\/media\/[a-f0-9]{32}\/?$/i.test(u.pathname);
  }
  function bodyMedia(el: Element): boolean {
    const media = el.matches('iframe,video,audio') ? [el] : Array.from(el.querySelectorAll('iframe,video,audio'));
    return media.some(node => {
      if (!visible(node) || !inBodyFlow(node)) return false;
      const { href } = embedLocation(node);
      return node.matches('video,audio') || !!videoProvider(href) || mediumMedia(href) || !!href && embedlyHost(new URL(href).hostname);
    });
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
    // A thumbnail must not cause the iframe in the same figure to disappear.
    if (Array.from(el.querySelectorAll('iframe,video,audio')).some(visible)) return walk(el, true);
    const blocks: Block[] = [];
    const imgs = el.tagName === 'IMG' ? [el as HTMLImageElement] : Array.from(el.querySelectorAll('img'));
    for (const img of imgs) {
      if (!visible(img) || img.closest('button') || img.closest('figcaption')) continue;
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
  function embeddedCode(el: Element): Block[] | undefined {
    if (el.tagName !== 'IFRAME' || !visible(el)) return undefined;
    let doc: Document | null;
    try { doc = (el as HTMLIFrameElement).contentDocument; } catch { return undefined; }
    if (!doc?.defaultView) return undefined;
    const blocks: Block[] = [];
    // Read only the already rendered code cells, not the viewer's textContent:
    // line numbers, controls, hidden files and account/navigation text stay out.
    function cellText(node: Node): string {
      if (node.nodeType === 3) return node.textContent || '';
      if (node.nodeType !== 1) return '';
      const element = node as Element;
      if (element.matches('script,style,button,br,[hidden],[aria-hidden="true"]') || !visible(element)) return '';
      return Array.from(element.childNodes).map(cellText).join('');
    }
    const languages: Record<string, string> = { pine: 'pine', py: 'python', js: 'javascript', jsx: 'jsx', ts: 'typescript', tsx: 'tsx',
      rb: 'ruby', rs: 'rust', go: 'go', java: 'java', kt: 'kotlin', c: 'c', h: 'c', cpp: 'cpp', cs: 'csharp',
      sh: 'bash', bash: 'bash', sql: 'sql', json: 'json', html: 'html', css: 'css', yaml: 'yaml', yml: 'yaml', md: 'markdown', txt: 'text' };
    for (const file of Array.from(doc.querySelectorAll('.gist .gist-file')).filter(visible)) {
      const allRows = Array.from(file.querySelectorAll('.blob-code'));
      const rows = allRows.filter(visible);
      if (rows.length !== allRows.length) warnings.add('Hidden lines were omitted from an embedded code file. Check its original link.');
      const links = Array.from(file.querySelectorAll<HTMLAnchorElement>('.gist-meta a[href]')).filter(visible).flatMap(anchor => {
        try {
          const u = new URL(anchor.href);
          if (u.protocol !== 'https:' || u.username || u.password || u.port || u.hostname !== 'gist.github.com' ||
              !/^\/[^/]+\/[a-f0-9]+(?:\/|$)/i.test(u.pathname)) return [];
          return [{ anchor, url: u }];
        } catch { return []; }
      });
      const raw = links.find(link => link.url.pathname.includes('/raw/'));
      const original = links.find(link => link.url.hash.startsWith('#file-')) || raw;
      let filename: string | undefined;
      try { filename = raw ? decodeURIComponent(raw.url.pathname.split('/').pop() || '') : original?.anchor.textContent?.trim(); } catch { /* omit unknown language */ }
      if (!rows.length) {
        // A notebook viewer remains an external link by the owner's choice,
        // even when its cross-origin rendering has not loaded successfully.
        if (!original || !filename?.toLowerCase().endsWith('.ipynb')) continue;
        blocks.push({ type: 'embed', url: original.url.href, description: filename, displayed: false });
        continue;
      }
      if (rows.length > 20_000) {
        warnings.add('An embedded code file exceeds the 20,000-line extraction limit. Check its original link.');
      } else {
        const text = rows.map(cellText).join('\n');
        if (text.length <= 2_000_000) {
          blocks.push({ type: 'code', text, language: languages[filename?.split('.').pop()?.toLowerCase() || ''] });
        } else warnings.add('An embedded code file exceeds the 2 MB extraction limit. Check its original link.');
      }
      if (original) blocks.push({ type: 'paragraph', children: [{ type: 'link', url: original.url.href,
        children: [{ type: 'text', text: filename || original.anchor.textContent?.trim() || 'Original code' }] }] });
    }
    return blocks.length ? blocks : undefined;
  }
  function embed(el: Element): Block[] {
    const { href, unresolved } = embedLocation(el);
    const mediaViewer = el.tagName === 'IFRAME' && mediumMedia(href);
    if (mediaViewer) {
      const codeBlocks = embeddedCode(el);
      if (codeBlocks) return codeBlocks;
      warnings.add('An embedded code or interactive viewer could not be read. Its link was retained; check the original article.');
    }
    const anchor = el.querySelector('a[href]');
    const provider = videoProvider(href);
    const description = el.getAttribute('title') || el.getAttribute('aria-label') || anchor?.textContent?.trim() ||
      el.closest('figure')?.querySelector('figcaption')?.textContent?.trim() ||
      (provider ? `Video on ${provider}` : el.matches('video') ? 'Video' : el.matches('audio') ? 'Audio' : 'Embedded content');
    if (href) {
      if (unresolved) warnings.add('An embedded media destination could not be resolved. The original embed link was retained.');
      return [{ type: 'embed', url: href, description, displayed: el.tagName === 'IFRAME' && !provider && !unresolved && !mediaViewer }];
    }
    warnings.add('An embedded element has no usable link. The original article link was retained.');
    return [{ type: 'embed', url: source, description, displayed: false }];
  }
  function walk(root: Element, trusted = false): Block[] {
    const result: Block[] = [];
    for (const el of Array.from(root.children)) {
      if (el === titleNode || el === subtitle) continue;
      if (el.matches('script,style,nav,aside,footer,header,button,svg,form,[hidden],[aria-hidden="true"]') || window.getComputedStyle(el).display === 'none' || window.getComputedStyle(el).visibility === 'hidden') continue;
      if (el.matches('pre')) { if (trusted || belongs(el)) result.push(code(el)); continue; }
      if (el.matches('figure')) { if (trusted || belongs(el) || el.querySelector('picture') || bodyMedia(el)) result.push(...figure(el)); continue; }
      if (el.matches('iframe,video,audio')) { if (trusted || belongs(el) || bodyMedia(el)) result.push(...embed(el)); continue; }
      if (el.matches('figcaption')) { if (trusted && el.textContent?.trim()) result.push({ type: 'paragraph', children: inline(el) }); continue; }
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

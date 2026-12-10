import type { Article, Block, Inline } from './model';

function escapeText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/([`*_[\]<>])/g, '\\$1');
}

function escapeParagraphStart(text: string): string {
  return text.replace(/(^|\n)([ \t]*)([#>+\-])(?=\s)/g, '$1$2\\$3')
    .replace(/(^|\n)([ \t]*)(\d+)([.)])(?=\s)/g, '$1$2$3\\$4');
}

function destination(url: string): string {
  return url.replace(/[\s()<>"\\]/g, c => encodeURIComponent(c));
}

function codeSpan(text: string): string {
  const runs = text.match(/`+/g) || [];
  const fence = '`'.repeat(Math.max(0, ...runs.map(x => x.length)) + 1);
  const padding = /^[` ]|[` ]$/.test(text) ? ' ' : '';
  return `${fence}${padding}${text}${padding}${fence}`;
}

export function renderInline(nodes: Inline[], paths: ReadonlyMap<string, string> = new Map()): string {
  return nodes.map(n => {
    switch (n.type) {
      case 'text': return escapeText(n.text);
      case 'break': return '  \n';
      case 'code': return codeSpan(n.text);
      case 'link': return `[${renderInline(n.children, paths)}](${destination(n.url)})`;
      case 'strong':
      case 'emphasis': {
        const inner = renderInline(n.children, paths);
        const marker = n.type === 'strong' ? '**' : '*';
        const match = inner.match(/^(\s*)([\s\S]*?)(\s*)$/)!;
        return match[2] ? `${match[1]}${marker}${match[2]}${marker}${match[3]}` : inner;
      }
    }
  }).join('');
}

export function renderBlocks(blocks: Block[], paths: ReadonlyMap<string, string> = new Map()): string {
  return blocks.map(b => {
    switch (b.type) {
      case 'paragraph': return escapeParagraphStart(renderInline(b.children, paths).trim());
      case 'heading': return `${'#'.repeat(Math.max(2, Math.min(6, b.level)))} ${renderInline(b.children, paths).trim()}`;
      case 'separator': return '---';
      case 'code': {
        const fence = '`'.repeat(Math.max(2, ...(b.text.match(/`+/g) || []).map(x => x.length)) + 1);
        const language = (b.language || '').replace(/[^\w+-]/g, '');
        return `${fence}${language}\n${b.text.replace(/\r\n?/g, '\n')}\n${fence}`;
      }
      case 'quote': return renderBlocks(b.blocks, paths).split('\n').map(line => `> ${line}`.trimEnd()).join('\n');
      case 'list': return b.items.map((item, index) => {
        const marker = b.ordered ? `${b.start + index}. ` : '- ';
        const lines = renderBlocks(item, paths).split('\n');
        return lines.map((line, i) => (i ? ' '.repeat(marker.length) : marker) + line).join('\n');
      }).join('\n');
      case 'image': {
        let image = `![${escapeText(b.alt)}](${destination(paths.get(b.url) || b.url)})`;
        if (b.href) image = `[${image}](${destination(b.href)})`;
        const caption = escapeParagraphStart(renderInline(b.caption, paths).trim());
        return image + (caption ? `\n\n${caption}` : '');
      }
      case 'embed': return `[${escapeText(b.description || 'Embedded content')}](${destination(b.displayed ? paths.get(b.url) || b.url : b.url)})`;
      case 'table': {
        if (!b.rows.length) return '';
        const width = Math.max(...b.rows.map(r => r.length));
        const row = (cells: Inline[][]) => '| ' + Array.from({ length: width }, (_, i) =>
          renderInline(cells[i] || [], paths).replace(/\|/g, '\\|').replace(/\n/g, ' ')).join(' | ') + ' |';
        return [row(b.rows[0]), '| ' + Array(width).fill('---').join(' | ') + ' |', ...b.rows.slice(1).map(row)].join('\n');
      }
    }
  }).filter(Boolean).join('\n\n');
}

export function toMarkdown(article: Article, paths: ReadonlyMap<string, string> = new Map(), downloaded = new Date()): string {
  const metadata: Record<string, string | undefined> = {
    title: article.title, author: article.author, source: article.source,
    published: article.published, downloaded: downloaded.toISOString(),
  };
  const yaml = Object.entries(metadata).filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join('\n');
  const attribution = `${article.author ? `By ${escapeText(article.author)} · ` : ''}[Original article](${destination(article.source)})`;
  return `---\n${yaml}\n---\n\n# ${escapeText(article.title)}\n\n${attribution}\n\n${renderBlocks(article.blocks, paths)}\n`;
}

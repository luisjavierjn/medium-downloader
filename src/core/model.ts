export type Inline =
  | { type: 'text'; text: string }
  | { type: 'break' }
  | { type: 'code'; text: string }
  | { type: 'strong' | 'emphasis'; children: Inline[] }
  | { type: 'link'; url: string; children: Inline[] };

export type Block =
  | { type: 'paragraph'; children: Inline[] }
  | { type: 'heading'; level: number; children: Inline[] }
  | { type: 'code'; text: string; language?: string }
  | { type: 'quote'; blocks: Block[] }
  | { type: 'list'; ordered: boolean; start: number; items: Block[][] }
  | { type: 'image'; url: string; alt: string; caption: Inline[]; href?: string }
  | { type: 'embed'; url: string; description: string; displayed?: boolean }
  | { type: 'table'; rows: Inline[][][] }
  | { type: 'separator' };

export interface Article {
  title: string;
  author?: string;
  published?: string;
  source: string;
  blocks: Block[];
  warnings: string[];
}

export interface Resource {
  url: string;
  kind: 'image' | 'attachment';
}

export interface ExportStatus {
  jobId: string;
  title: string;
  phase: 'preparing' | 'resources' | 'packaging' | 'downloading' | 'complete' | 'partial' | 'error';
  done: number;
  total: number;
  warnings: string[];
  message?: string;
  downloadId?: number;
  updatedAt: number;
}

export const isRunning = (s?: ExportStatus): boolean =>
  !!s && !['complete', 'partial', 'error'].includes(s.phase);

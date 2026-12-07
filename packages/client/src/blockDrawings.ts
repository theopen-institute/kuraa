// Blocks drawn by block renderers in the editor (0196, §8, step 12; given an editor as `kuraa.blocks`, 0423 §4). The page has the renderers its shell passes in
// (0242: Mermaid, in Kuraa's own shells) and those of components' client halves; a fenced block whose language one claims is drawn by it, what it draws checked
// before it is shown (`@kuraa-writer/drawing-check`, the core's). Drawn in the person's scheme and theme to show; and, for renders,
// in Kuraa's own light theme, sent to the host, which checks it again and keeps it (0196: the page draws, the host
// keeps), so that an export or Preview shows the block as it is drawn here.
import { blockLanguage, drawingText, type BlockRenderer, type BlockRenderOptions } from '@kuraa-writer/format-kit';
import type { BlockNeed, BlocksService } from '@kuraa-writer/page-kit';
import { checkDrawing } from '@kuraa-writer/drawing-check';
import { keptTheme, onThemeShown, shownTheme } from './theme.js';
import type { ToolInfo } from './apiTypes.js';
import { S } from './strings.js';

/** A block drawn: SVG checked, or what is wrong (the block's, or the renderer's). */
export type Drawn = { svg: string } | { error: string };

/** What the page sends the host to keep. */
export interface KeptDrawing {
  language: string;
  text: string;
  renderer: string;
  version: string;
  svg: string;
}

const renderers: BlockRenderer[] = [];
const changed = new Set<() => void>();

/** The renderers the page has: its shell's, then components'. */
export const blockRenderers = (): readonly BlockRenderer[] => renderers;

/**
 * A component's renderer (or the shell's: `from` null; a component's version is checked, by its manifest, before its
 * module is loaded, 0403); one claiming a language another has claimed already is left out, saying so: the first keeps it.
 */
export function addBlockRenderer(r: BlockRenderer, from: string | null): void {
  const whose = from === null ? 'the shell' : `the component ${from}`;
  if (renderers.some((x) => x.id === r.id)) return;
  const taken = r.languages.filter((l) => renderers.some((x) => x.languages.includes(l)));
  if (taken.length) console.warn(`[kuraa] ${whose}'s block renderer ${r.id} claims ${taken.join(', ')}, which another draws already: not for those`);
  const own = r.languages.filter((l) => !taken.includes(l));
  if (!own.length) return;
  renderers.push({ ...r, languages: own });
  for (const fn of [...changed]) fn();
}

/** Told when a renderer is added; returns how to stop. */
export function onBlockRenderers(fn: () => void): () => void {
  changed.add(fn);
  return () => changed.delete(fn);
}

/**
 * The renderer that draws a block with this info string, if one does: its first class's, or, written as a chunk
 * (```{mermaid}), only where no engine here runs that language.
 */
export function rendererFor(info: string, engineRuns: (language: string) => boolean = () => false): { renderer: BlockRenderer; language: string } | null {
  const b = blockLanguage(info);
  if (!b) return null;
  if (b.chunk && engineRuns(b.language)) return null;
  const renderer = renderers.find((r) => r.languages.includes(b.language));
  return renderer ? { renderer, language: b.language } : null;
}

/** A short hash of a string (cyrb53), for ids: not for anything kept apart by it. */
function hash(s: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/** The id a drawing's root has: one for each renderer, text and theme, so that the same block drawn twice is the same. */
const drawingId = (r: BlockRenderer, language: string, text: string, o: Omit<BlockRenderOptions, 'id' | 'width'>) =>
  `kd-${hash(JSON.stringify([r.id, r.version, language, text, o.scheme, o.tokens]))}`;

const drawings = new Map<string, Promise<Drawn>>();
const MAX_KEPT_HERE = 200;

// --- What renderers need downloaded (0475) ------------------------------------------------------------------------

/** The host's downloads, as the blocks are given them (the open workspace's: its tools' list, and where it serves files). */
export interface BlockDownloads {
  list(): Promise<{ tools: Pick<ToolInfo, 'id' | 'label' | 'state' | 'downloadBytes' | 'error' | 'unavailable'>[] }>;
  /** Start one (or join it under way). */
  download(id: string): Promise<{ ok: boolean; message: string }>;
  /** Be told when the host says one changed (fetched, removed). Returns how to stop. */
  onChanged(fn: () => void): () => void;
  /** The workspace's address, which a download's files are served under (`<base>/downloads/<id>/<file>`). */
  base(): string;
}

let hostDownloads: BlockDownloads | null = null;
let listed: Promise<Map<string, Pick<ToolInfo, 'id' | 'label' | 'state' | 'downloadBytes' | 'error' | 'unavailable'>>> | null = null;

/** The downloads, as the host says they stand: read once until one changes. */
function downloadStates() {
  const d = hostDownloads;
  if (!d) return Promise.resolve(new Map());
  return (listed ??= d.list().then((l) => new Map(l.tools.map((t) => [t.id, t])), (e: Error) => {
    listed = null;
    throw e;
  }));
}

/** What a renderer needs that is not on this computer: each as people know it. */
async function missing(r: BlockRenderer): Promise<BlockNeed[]> {
  if (!r.needs?.length) return [];
  if (!hostDownloads) return r.needs.map((id) => ({ id, label: id, bytes: 0, unavailable: S.blocks.noHost }));
  const states = await downloadStates();
  return r.needs.flatMap((id) => {
    const t = states.get(id);
    if (!t) return [{ id, label: id, bytes: 0, unavailable: S.blocks.unknownDownload(r.label, id) }];
    return t.state === 'ready' ? [] : [{ id, label: t.label, bytes: t.downloadBytes, unavailable: t.unavailable }];
  });
}

/** Where each download a renderer needs is served, once all are here; null where one is not. */
async function downloadsOf(r: BlockRenderer): Promise<{ [id: string]: string } | null> {
  if (!r.needs?.length) return {};
  if ((await missing(r)).length || !hostDownloads) return null;
  const base = hostDownloads.base().replace(/\/$/, '');
  return Object.fromEntries(r.needs.map((id) => [id, `${base}/downloads/${encodeURIComponent(id)}/`]));
}

/** Fetch what a renderer needs, at the person's asking: resolves once all is here. */
async function fetchNeeds(r: BlockRenderer): Promise<void> {
  const d = hostDownloads;
  if (!d) throw new Error(S.blocks.noHost);
  for (const need of await missing(r)) {
    if (need.unavailable) throw new Error(need.unavailable);
    const started = await d.download(need.id);
    if (!started.ok) throw new Error(started.message);
  }
  // Until the host says each is here, or that it failed: told as it changes, and asked again now and then besides.
  await new Promise<void>((resolve, reject) => {
    let stop = () => undefined as unknown;
    const timer = setInterval(() => void look(), 1500);
    const look = async () => {
      listed = null;
      try {
        const states = await downloadStates();
        const failed = (r.needs ?? []).map((id) => states.get(id)).find((t) => t && t.state === 'absent' && t.error);
        if (failed) throw new Error(failed.error!);
        if (!(await missing(r)).length) {
          done();
          resolve();
        }
      } catch (e) {
        done();
        reject(e as Error);
      }
    };
    const done = () => {
      clearInterval(timer);
      stop();
    };
    stop = d.onChanged(() => void look());
  });
}

/**
 * The host's downloads, for renderers that need one (0475): the open workspace's, as App gives them; drawn again when one
 * comes or goes.
 */
export function useBlockDownloads(d: BlockDownloads): () => void {
  hostDownloads = d;
  listed = null;
  const stop = d.onChanged(() => {
    listed = null;
    for (const fn of [...changed]) fn();
  });
  return () => {
    stop();
    if (hostDownloads === d) hostDownloads = null;
    listed = null;
  };
}

/** A block drawn by its renderer, checked; the same drawing once for each text and theme while the page is open. */
export function drawBlock(r: BlockRenderer, language: string, text: string, o: Omit<BlockRenderOptions, 'id'>): Promise<Drawn> {
  const t = drawingText(text);
  const id = drawingId(r, language, t, o);
  const known = drawings.get(id);
  if (known) return known;
  const made = (async (): Promise<Drawn> => {
    let d;
    try {
      const downloads = await downloadsOf(r);
      if (!downloads) {
        // Not kept: drawn once what it needs is here.
        drawings.delete(id);
        return { error: S.blocks.needs(r.label, (await missing(r)).map((n) => n.label).join(', ')) };
      }
      d = await r.render(t, { ...o, id, ...(r.needs?.length ? { downloads } : {}) });
    } catch (e) {
      return { error: (e as Error)?.message || String(e) };
    }
    if (!d || typeof d !== 'object') return { error: `${r.label} drew nothing.` };
    if ('error' in d) return { error: String(d.error) };
    const checked = checkDrawing(String(d.svg), id);
    return 'problem' in checked ? { error: `What ${r.label} drew is not shown: ${checked.problem}.` } : { svg: checked.svg };
  })();
  drawings.set(id, made);
  // What is drawn again as it is typed is not all kept.
  if (drawings.size > MAX_KEPT_HERE) drawings.delete(drawings.keys().next().value!);
  return made;
}

/** A block drawn as the person sees it now: their scheme and theme. */
export const drawShown = (r: BlockRenderer, language: string, text: string, width: number) => drawBlock(r, language, text, { ...shownTheme(), width });

/** The drawings sent to the host from this page, by what they were drawn from: each once. */
const sent = new Set<string>();

/**
 * A block drawn for renders (Kuraa's light theme, at the width a page of text has), sent to the host to keep; once
 * for each text while the page is open. What fails to draw is not sent: the block is rendered as its text.
 */
export async function keepBlock(r: BlockRenderer, language: string, text: string, send: (d: KeptDrawing) => Promise<unknown>): Promise<void> {
  const t = drawingText(text);
  const key = JSON.stringify([r.id, r.version, language, t]);
  if (sent.has(key)) return;
  sent.add(key);
  const d = await drawBlock(r, language, t, { ...keptTheme(), width: 680 });
  if (!('svg' in d)) {
    // Tried again when it is next drawn: what it needs may have come (0475); what it says wrong is not drawn again.
    sent.delete(key);
    return;
  }
  await send({ language, text: t, renderer: r.id, version: r.version, svg: d.svg }).catch((e: Error) => {
    sent.delete(key);
    console.warn(`[kuraa] a ${language} block's drawing was not kept for renders: ${e.message}`);
  });
}

/** Told when the theme shown changes (the system's scheme, or the person's theme): blocks are drawn again. */
export const onDrawingTheme = onThemeShown;

/**
 * The blocks block renderers draw, as an editor is given them (0423 §4: `kuraa.blocks` 1.0): the registry and the check
 * of what is drawn stay here, the core's; `send` keeps a render's drawing at the host (the workspace's open now).
 */
export function blocksService(send: (d: KeptDrawing) => Promise<unknown>): BlocksService {
  const byId = (id: string) => renderers.find((r) => r.id === id) ?? null;
  return {
    claims: (info, engineRuns) => {
      const c = rendererFor(info, engineRuns);
      return c ? { renderer: c.renderer.id, label: c.renderer.label, language: c.language, edits: typeof c.renderer.edit === 'function' } : null;
    },
    draw: async (claim, text, width) => {
      const r = byId(claim.renderer);
      return r ? drawShown(r, claim.language, text, width) : { error: `${claim.label} draws nothing here now.` };
    },
    keep: (claim, text) => {
      const r = byId(claim.renderer);
      if (r) void keepBlock(r, claim.language, text, send);
    },
    needs: async (claim) => {
      const r = byId(claim.renderer);
      return r ? missing(r) : [];
    },
    fetch: async (claim) => {
      const r = byId(claim.renderer);
      if (!r) return;
      await fetchNeeds(r);
      // Every block it draws, drawn again now that it can be.
      listed = null;
      for (const fn of [...changed]) fn();
    },
    edit: async (claim, el, text, width, change) => {
      const r = byId(claim.renderer);
      if (!r?.edit) return null;
      const downloads = await downloadsOf(r);
      if (!downloads) return null;
      const t = drawingText(text);
      const o = { ...shownTheme(), width };
      return r.edit(el, t, { ...o, id: drawingId(r, claim.language, t, o), ...(r.needs?.length ? { downloads } : {}), change });
    },
    onChange: (fn) => {
      const themes = onDrawingTheme(fn);
      const added = onBlockRenderers(fn);
      return () => {
        themes();
        added();
      };
    },
  };
}

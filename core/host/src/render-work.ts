// Renders as work between devices (0368, step 4; 1000 M4): what is asked of another device, as this one reads it, and what a
// device offers of it (the documents its renderers take, and the formats they make), said and read. One of the kinds of
// work device-work.ts gives the peer layer (peers/work.ts), which carries it, says who may ask, and knows nothing of
// renders.
import { type Asker, isHexKey, MOST_PATH, offeredFor, offeredWords, type Offer, type OfferedFor, type StreamWork, type WorkMade } from './peers/index.js';
import type { Runner } from './runner.js';

/** The kind's name between devices: an offer's `work`, and an ask's `kind`. */
export const RENDER = 'render';

/** A render asked of another device (0368, step 4): a document, as the asker has it committed, to a format. */
export interface RenderAsk {
  path: string;
  format: string;
  /** The document's content as the asker committed it, by its SHA-256: rendered only once the doer's is that. */
  hash: string;
  /** Its comments, for a format that takes them (0216). */
  comments?: unknown[];
  /** The name to give as the author in what it makes, where that names none (0458, 1000 M5); a device of before passes it over. */
  author?: string;
}

/** The most comments sent with a render. */
const MOST_COMMENTS = 5000;
/** The longest author's name sent with a render. */
const MOST_AUTHOR = 400;

/** A render asked, as this device reads what another said: bounded, of the right shape; null where it is not. */
export function readRenderAsk(said: unknown): RenderAsk | null {
  if (!said || typeof said !== 'object') return null;
  const v = said as Record<string, unknown>;
  if (v.kind !== RENDER) return null;
  if (typeof v.path !== 'string' || !v.path || v.path.length > MOST_PATH || v.path.endsWith('/')) return null;
  if (typeof v.format !== 'string' || !/^[a-z0-9][a-z0-9-]{0,40}(?:\.[a-z0-9][a-z0-9-]{0,40})?$/.test(v.format)) return null;
  if (!isHexKey(v.hash)) return null;
  if (v.author !== undefined && (typeof v.author !== 'string' || v.author.length > MOST_AUTHOR)) return null;
  if (v.comments !== undefined && (!Array.isArray(v.comments) || v.comments.length > MOST_COMMENTS)) return null;
  return { path: v.path, format: v.format, hash: v.hash, ...(Array.isArray(v.comments) && v.comments.length ? { comments: v.comments as unknown[] } : {}), ...(v.author ? { author: v.author } : {}) };
}

/**
 * Rendering documents of these file types (`.md`, lower case, with the dot) to these formats (`html`, `pdf`…), offered.
 * `code`: through an engine, where code runs (R Markdown, a PDF with LaTeX), not sealed as pandoc.wasm and Typst are.
 */
export interface RenderOffer extends Offer {
  readonly work: typeof RENDER;
  readonly extensions: string[];
  readonly formats: string[];
  readonly code: boolean;
  readonly for: OfferedFor;
}

/** An offer to render, as another device says it: its words bounded; null where it renders nothing. */
export function readRenderOffer(x: Record<string, unknown>): RenderOffer | null {
  const extensions = offeredWords(x.extensions, 16).map((e) => e.toLowerCase()).filter((e) => e.startsWith('.'));
  const formats = offeredWords(x.formats, 32);
  return extensions.length && formats.length ? { work: RENDER, extensions, formats, code: x.code === true, for: offeredFor(x.for) } : null;
}

/** The formats `offers` render a file of this extension (`.md`) to. */
export const formatsFor = (offers: readonly Offer[], extension: string): string[] =>
  offers.flatMap((o) => (o.work === RENDER && (o as RenderOffer).extensions.includes(extension.toLowerCase()) ? (o as RenderOffer).formats : []));

/** Whether `offers` render a file of this extension (`.md`) to `format`. */
export const rendersTo = (offers: readonly Offer[], extension: string, format: string): boolean => formatsFor(offers, extension).includes(format);

/**
 * What this host can render now (0368): the renderers that need no environment, each to the formats it can make here, and,
 * where code runs and that place is there and sandboxed, the engines'. For whom (`forWhom`), as its operator says: those
 * that run no code, `render`; those that do, `run`, whom it runs code for.
 */
export async function renderOffers(runner: Pick<Runner, 'standaloneRenderers' | 'enabled' | 'describe' | 'engineRenderers'>, forWhom: { render: OfferedFor; run: OfferedFor }): Promise<RenderOffer[]> {
  const out: RenderOffer[] = [];
  for (const r of runner.standaloneRenderers) {
    const formats: string[] = [];
    for (const f of r.formats) if (!(await r.unavailable(f).catch(() => 'failed'))) formats.push(f);
    if (formats.length && r.extensions.length) out.push({ work: RENDER, extensions: r.extensions.map((e) => e.toLowerCase()), formats, code: false, for: forWhom.render });
  }
  if (!runner.enabled) return out;
  const { environment } = await runner.describe();
  // Only where code runs is there now, and sandboxed: code run for another device never runs unsandboxed (0018, 0368).
  if (!environment?.available || !environment.sandboxed) return out;
  for (const { renderer } of runner.engineRenderers) {
    if (renderer.extensions.length && renderer.formats.length) out.push({ work: RENDER, extensions: renderer.extensions.map((e) => e.toLowerCase()), formats: [...renderer.formats], code: true, for: forWhom.run });
  }
  return out;
}

/** What renders asked by other devices are made by: this host's runner, once there is one, and making one as a person here would have it made. */
export interface RendersHere {
  runner(): Pick<Runner, 'standaloneRenderers' | 'enabled' | 'describe' | 'engineRenderers' | 'renderFor' | 'runFor'> | undefined;
  /**
   * Render it, with this device's own renderers only, once its copy of the document is the asker's; with code only where
   * `mayRunCode`. Refused (why) where it will not; else what it made.
   */
  render(asker: Asker, ask: RenderAsk, mayRunCode: boolean, progress: (m: string) => void, signal: AbortSignal): Promise<WorkMade>;
}

const NOT_FOR_YOU = 'This device does not render for other devices.';

/** Renders as a kind of work, asked over a stream: a render's file may be far larger than a message. */
export const renderKind = (here: RendersHere): StreamWork<RenderAsk> => ({
  kind: RENDER,
  by: 'stream',
  words: {
    people: 'This device renders only for people in the workspace.',
    nobody: NOT_FOR_YOU,
    own: NOT_FOR_YOU,
    enough: 'This device has enough of your work waiting: try again once it is done.',
    undone: 'The render was stopped.',
  },
  offers: async () => {
    const runner = here.runner();
    return runner ? renderOffers(runner, { render: runner.renderFor, run: runner.runFor }) : [];
  },
  readOffer: readRenderOffer,
  read: readRenderAsk,
  // For whom it renders without running code (its own person's devices by default), and whom it runs code for: either.
  forWhom: () => {
    const either = [here.runner()?.renderFor, here.runner()?.runFor];
    return either.includes('members') ? 'members' : either.includes('own') ? 'own' : 'nobody';
  },
  doing: (ask) => `rendering ${ask.path} to ${ask.format}`,
  // With code only for those it runs code for: a render that needs code is refused for the others, saying so.
  do: (asker, ask, may, progress, signal) => here.render(asker, ask, may.have(here.runner()?.runFor ?? 'nobody'), progress, signal),
});

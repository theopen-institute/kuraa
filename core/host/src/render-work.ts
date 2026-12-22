// Renders as work between devices (0368, step 4; 1000 M4): what a device offers of it (the documents its renderers take,
// and the formats they make), said and read. One of the kinds of work device-work.ts gives the peer layer
// (peers/work.ts).
import { offeredFor, offeredWords, type Offer, type OfferedFor } from './peers/index.js';
import type { Runner } from './runner.js';

/** The kind's name between devices: an offer's `work`. */
export const RENDER = 'render';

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

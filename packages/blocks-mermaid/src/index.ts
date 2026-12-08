// Mermaid's diagrams (```mermaid, and Quarto's ```{mermaid}), Kuraa's first block renderer (0196, step 12). Mermaid
// lays a diagram out by measuring its text in the page, so it draws in the page alone; what it draws in the light
// scheme the page sends the host, which puts it in renders (0196 §8: the page draws, the host keeps).
//
// It is drawn as SVG with nothing of HTML in it (`htmlLabels: false`): what the check allows (no foreignObject), and
// what Typst, Word and EPUB can show. Mermaid itself is loaded the first time a diagram is drawn, not with the page.
//
// Mermaid is downloaded, not carried (0491): the renderer `needs` it (kuraa.block 1.2), the host part fetches it when
// the person asks (host.ts), and the page imports it from where the host serves it. The iPhone app, which may download
// no code, carries it instead: its page is built with KURAA_CARRY_MERMAID=1 (apps/ios/build.mjs), which apps/web's
// Vite config gives here as __KURAA_CARRY_MERMAID__; every other build leaves Mermaid out of the page.
import { defineBlockRenderer, type BlockDrawing, type BlockRenderOptions } from '@kuraa-writer/format-kit';

/** Mermaid's version, which is this renderer's (its package.json's and sources.json's; a test sees that they agree). */
export const MERMAID_VERSION = '12.4.0';

declare const __KURAA_CARRY_MERMAID__: boolean | undefined;
/** Whether this page carries Mermaid (the iPhone app's), rather than needing it downloaded. */
export const CARRIED = typeof __KURAA_CARRY_MERMAID__ === 'boolean' && __KURAA_CARRY_MERMAID__;

/** The module the page imports from where the host serves the download (host.ts's MERMAID_ENTRY). */
const ENTRY = 'mermaid.esm.min.mjs';

type Mermaid = typeof import('mermaid').default;
let loading: Promise<Mermaid> | null = null;
/** Mermaid, loaded once: carried, or from where its download is served (`base`). One that fails is tried again. */
const load = (base: string | undefined) =>
  (loading ??= (CARRIED ? import('mermaid') : (import(/* @vite-ignore */ `${base}${ENTRY}`) as Promise<{ default: Mermaid }>))
    .then((m) => m.default)
    .catch((e: unknown) => {
      loading = null;
      throw e;
    }));

/** One drawing at a time: Mermaid's settings are its own, for the whole page. */
let queue: Promise<unknown> = Promise.resolve();

/** Mermaid's theme variables from the theme's (BlockRenderOptions.tokens), where it has them. */
function themeVariables(t: BlockRenderOptions['tokens'], dark: boolean): Record<string, string | boolean> {
  const v: Record<string, string | boolean> = { darkMode: dark };
  if (t.bg) v.background = t.bg;
  if (t.surface) v.primaryColor = t.surface;
  if (t.text) {
    v.primaryTextColor = t.text;
    v.textColor = t.text;
  }
  if (t.border) v.primaryBorderColor = t.border;
  if (t.muted) v.lineColor = t.muted;
  if (t['accent-soft']) v.secondaryColor = t['accent-soft'];
  if (t.panel) v.tertiaryColor = t.panel;
  if (t.font) v.fontFamily = t.font;
  return v;
}

async function draw(text: string, o: BlockRenderOptions): Promise<BlockDrawing> {
  const base = o.downloads?.mermaid;
  if (!CARRIED && !base) return { error: 'Mermaid is not on this computer.' };
  let mermaid: Mermaid;
  try {
    mermaid = await load(base);
  } catch {
    return { error: 'Mermaid could not be loaded from this computer. Try downloading it again in Settings › Components.' };
  }
  const dark = o.scheme === 'dark';
  mermaid.initialize({
    startOnLoad: false,
    // Its own sanitizing of labels, besides Kuraa's check of what it draws.
    securityLevel: 'strict',
    suppressErrorRendering: true,
    htmlLabels: false,
    flowchart: { htmlLabels: false },
    theme: 'base',
    themeVariables: themeVariables(o.tokens, dark),
    fontFamily: o.tokens.font ?? 'sans-serif',
    deterministicIds: true,
    deterministicIDSeed: o.id,
  });
  try {
    await mermaid.parse(text);
  } catch (e) {
    return { error: said(e) };
  }
  try {
    const { svg } = await mermaid.render(o.id, text);
    return { svg };
  } catch (e) {
    return { error: said(e) };
  } finally {
    // What Mermaid leaves in the page as it draws (its measuring element, where it failed).
    document.getElementById(`d${o.id}`)?.remove();
  }
}

/** What Mermaid says is wrong, in a line or a few: its parser's message, without its stack. */
function said(e: unknown): string {
  const m = (e as { message?: unknown })?.message ?? String(e);
  return String(m).split('\n').filter((l) => l.trim()).slice(0, 4).join('\n') || 'Mermaid could not draw this.';
}

export const mermaidRenderer = defineBlockRenderer({
  id: 'mermaid',
  label: 'Mermaid',
  version: MERMAID_VERSION,
  languages: ['mermaid'],
  // Downloaded first, but where the page carries it.
  ...(CARRIED ? {} : { needs: ['mermaid'] }),
  acknowledges: [{ name: 'Mermaid', licence: 'MIT', url: 'https://mermaid.js.org', about: 'Diagrams drawn from text in a document.', group: 'editing' }],
  render(text, o) {
    const run = queue.then(() => draw(text, o));
    queue = run.catch(() => undefined);
    return run;
  },
});

// Its manifest's client module (0333): the block renderer.
export default mermaidRenderer;

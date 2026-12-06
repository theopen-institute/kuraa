// Mermaid's diagrams (```mermaid, and Quarto's ```{mermaid}), Kuraa's first block renderer (0196, step 12). Mermaid
// lays a diagram out by measuring its text in the page, so it draws in the page alone; what it draws in the light
// scheme the page sends the host, which puts it in renders (0196 §8: the page draws, the host keeps).
//
// It is drawn as SVG with nothing of HTML in it (`htmlLabels: false`): what the check allows (no foreignObject), and
// what Typst, Word and EPUB can show. Mermaid itself is loaded the first time a diagram is drawn, not with the page.
import { defineBlockRenderer, type BlockDrawing, type BlockRenderOptions } from '@kuraa-writer/editor-kit';

/** Mermaid's version, which is this renderer's (its package.json's; a test sees that they agree). */
export const MERMAID_VERSION = '12.4.0';

type Mermaid = typeof import('mermaid').default;
let loading: Promise<Mermaid> | null = null;
const load = () => (loading ??= import('mermaid').then((m) => m.default));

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
  const mermaid = await load();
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
  acknowledges: [{ name: 'Mermaid', licence: 'MIT', url: 'https://mermaid.js.org', about: 'Diagrams drawn from text in a document.', group: 'editing' }],
  render(text, o) {
    const run = queue.then(() => draw(text, o));
    queue = run.catch(() => undefined);
    return run;
  },
});

// Its manifest's client module (0333): the block renderer.
export default mermaidRenderer;

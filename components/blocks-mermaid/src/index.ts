// Mermaid's diagrams (```mermaid, and Quarto's ```{mermaid}), Kuraa's first block renderer (0196, step 12). Mermaid
// lays a diagram out by measuring its text in the page, so it draws in the page alone; what it draws in the light
// scheme the page sends the host, which puts it in renders (0196 §8: the page draws, the host keeps).
//
// It is drawn as SVG with nothing of HTML in it (`htmlLabels: false`): what the check allows (no foreignObject), and
// what Typst, Word and EPUB can show. Mermaid itself is loaded the first time a diagram is drawn, not with the page.
//
// Mermaid is downloaded, not carried (0492): the renderer `needs` it (kuraa.block 1.2), the host part fetches it when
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

/**
 * Mermaid's settings no diagram may change by its own (`%%{init: …}%%`, or `config:` in its front matter): Mermaid's
 * own, and those by which a diagram would have every reader's page load something from the web as it is drawn, before
 * Kuraa's check of the drawing (0969): HTML in its labels (an `<img>`), CSS of its own (`url(…)`), its fonts (CSS too),
 * and what DOMPurify lets through. Mermaid takes each out wherever a diagram's settings name it, at any depth
 * (`flowchart.htmlLabels` too).
 */
export const SECURE = [
  'secure', 'securityLevel', 'startOnLoad', 'maxTextSize', 'suppressErrorRendering', 'maxEdges',
  'htmlLabels', 'themeCSS', 'fontFamily', 'altFontFamily', 'dompurifyConfig', 'legacyMathML', 'forceLegacyMathML',
  'deterministicIds', 'deterministicIDSeed',
];

/** Mermaid's settings for drawing one block. */
export function mermaidSettings(o: Pick<BlockRenderOptions, 'scheme' | 'tokens' | 'id'>) {
  return {
    startOnLoad: false,
    // Its own sanitizing of labels, besides Kuraa's check of what it draws.
    securityLevel: 'strict' as const,
    suppressErrorRendering: true,
    htmlLabels: false,
    flowchart: { htmlLabels: false },
    theme: 'base' as const,
    themeVariables: themeVariables(o.tokens, o.scheme === 'dark'),
    fontFamily: o.tokens.font ?? 'sans-serif',
    deterministicIds: true,
    deterministicIDSeed: o.id,
    secure: SECURE,
  };
}

/** CSS's escapes read (`\75 `, `\r`), as CSS reads them, so that `u\72l(` is `url(`. */
const cssUnescaped = (text: string) =>
  text.replace(/\\(?:([0-9a-fA-F]{1,6})[ \t\n\r\f]?|([^\n\r\f0-9a-fA-F]))/g, (_m, hex: string | undefined, char: string | undefined) => {
    if (char !== undefined) return char;
    const code = Number.parseInt(hex!, 16);
    return code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff) ? '\ufffd' : String.fromCodePoint(code);
  });
/** An address that loads from elsewhere than the page's own host, as a browser reads one: a scheme that fetches, or `//host/…`. */
const FETCHES = /^(?:(?:https?|ftp|wss?|file|blob):|[/\\]{2})/i;
/** Whether one of what a CSS function names (its address, or each of an image set's) loads from elsewhere: white space and controls before it, and tabs and line ends in it, left out, as a browser reads an address. */
const outside = (args: string) =>
  args.replace(/[\t\n\r]/g, '').split(/[\u0000-\u0020"',]+/).some((a) => FETCHES.test(a));
/** A CSS function that loads what an address names (`url(…)`, `image-set("…")`), and what follows its bracket. */
const CSS_LOAD = /(?:^|[^\w-])(?:-webkit-)?(?:url|src|image|image-set|cross-fade)\(([^)]*)/gi;
/** A key of a shape's own data that names a picture Mermaid loads as it draws it (a node's `img`, an actor's `icon`), and its value. */
const PICTURE = /(?:^|[^\w-])(?:img|image|icon)["']?\s*[:=]\s*([^,}\n]*)/gi;
/** What such a key may name: one word, plain (an icon's name, `fa:car`, `@clock`, or a path of the page's own host), quoted or not. */
const PLAIN = /^\s*(["']?)[@\w./:-]+\1\s*$/;
const unquoted = (value: string) => value.trim().replace(/^["']|["']$/g, '');

/**
 * Where a diagram gives its shapes data of their own, in which a picture is named: each `@{ … }` (to its closing
 * bracket outside quotes, or the text's end), and each line of a sequence's `properties`.
 */
function shapeData(text: string): string[] {
  const found: string[] = [];
  for (let at = text.indexOf('@{'); at >= 0; at = text.indexOf('@{', at + 2)) {
    let depth = 0;
    let quote = '';
    let end = text.length;
    for (let i = at + 1; i < text.length; i++) {
      const c = text[i];
      if (quote) {
        if (c === '\\') i++;
        else if (c === quote) quote = '';
      } else if (c === '"' || c === "'") quote = c;
      else if (c === '{') depth++;
      else if (c === '}' && --depth === 0) {
        end = i + 1;
        break;
      }
    }
    found.push(text.slice(at, end));
  }
  for (const line of text.split('\n')) if (/^\s*properties\b/i.test(line)) found.push(line);
  return found;
}

/**
 * Whether a diagram's text names something on the web to load as it is drawn: a picture of one of its shapes (an
 * address, or anything not plainly an icon's name or a path, in the shape's own data), or CSS of its own (`classDef`, `style`, its settings)
 * that loads an address. Mermaid would load it in the reader's page as it draws, before Kuraa's check of the drawing:
 * its server would learn who opened the document, and when (0969).
 */
export function loadsFromOutside(text: string): boolean {
  const css = cssUnescaped(text);
  for (const m of css.matchAll(CSS_LOAD)) if (outside(m[1] ?? '')) return true;
  for (const data of shapeData(text)) {
    // A key written by escapes (`"\x69mg"`) or named by an alias of YAML (`*k`) is read as `img` by Mermaid, not here.
    if (data.includes('\\') || /(?:^|[\s,{[:])\*[\w-]/.test(data)) return true;
    for (const m of data.matchAll(PICTURE)) {
      const value = m[1] ?? '';
      if (!PLAIN.test(value) || FETCHES.test(unquoted(value))) return true;
    }
  }
  return false;
}

async function draw(text: string, o: BlockRenderOptions): Promise<BlockDrawing> {
  const base = o.downloads?.mermaid;
  if (!CARRIED && !base) return { error: 'Mermaid is not on this computer.' };
  let mermaid: Mermaid;
  try {
    mermaid = await load(base);
  } catch {
    return { error: 'Mermaid could not be loaded. Download it again in Settings.' };
  }
  if (loadsFromOutside(text)) return { error: 'A diagram may not load pictures or styles from the web.' };
  mermaid.initialize(mermaidSettings(o));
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

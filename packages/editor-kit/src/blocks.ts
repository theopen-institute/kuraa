// Block renderers (0196, §8, step 12): a fenced block whose language a component claims (```mermaid) shown as what it
// describes, a diagram, a chart, a tune, drawn from its text alone. A renderer is the page's: it is given the block's
// text and answers with SVG, or with what is wrong with the block. What it draws is checked before it is shown or kept
// (`@kuraa/drawing-check`, the core's), and the page sends the host what it drew in the light scheme, which the host keeps
// and puts in place of the block when the document is rendered (exports, Preview). Nothing of it is stored in the
// document: without the renderer, a block is its text, as it was.

import type { Acknowledgment } from '@kuraa/kernel';
import { POINTS, versionParts } from './points.js';

/**
 * The block contract's version: major and minor, as every contract's (0196). A renderer written for 1.n
 * (`defineBlockRenderer` stamps the kit's) is refused where the minor is older. A manifest names it as
 * `"contracts": { "block": "1.0" }`.
 */
export const BLOCK_API_VERSION = versionParts(POINTS['kuraa.block']).major;
/** The block contract's minor version (BLOCK_API_VERSION is its major). 1.1: `acknowledges`. */
export const BLOCK_API_MINOR = versionParts(POINTS['kuraa.block']).minor;

/** What a renderer is told as it draws a block. */
export interface BlockRenderOptions {
  /** The scheme it is drawn for: the person's in the editor, `light` for what the host keeps for renders. */
  scheme: 'light' | 'dark';
  /**
   * The theme's colours and fonts, by their names in a theme (`@kuraa/feature-kit/theme`'s THEME_COLOURS and
   * THEME_FONTS: `accent`: `#3b6ea8`, `font`: `system-ui, sans-serif`): for the editor, the person's theme in their
   * scheme; for what is kept, Kuraa's own light theme, the same for everyone.
   */
  tokens: { [name: string]: string };
  /** The width it is shown in, in CSS pixels. */
  width: number;
  /**
   * An id for the drawing's root element, unique to this block's text and scheme: a renderer whose output names ids
   * (markers, gradients, its own styles' scope) starts each with it, so that two drawings in one page or export
   * never take each other's.
   */
  id: string;
}

/**
 * What a renderer answers: SVG (one `<svg>` element, its styles scoped to its root's id: `#id .node { … }`), or what
 * is wrong with the block, shown where the drawing would be, as a chunk's error is.
 */
export type BlockDrawing = { svg: string } | { error: string };

/** A block renderer, as a component gives it from its client module (each `defineBlockRenderer(...)`, or a list). */
export interface BlockRenderer {
  /** The major version of the contract it was written for; stamped by defineBlockRenderer. */
  apiVersion: number;
  /** The minor version of the contract it was written for; stamped by defineBlockRenderer. Absent, 0. */
  apiMinor?: number;
  /** Marks it as a block renderer among what a client module gives. */
  kind: 'block-renderer';
  /** Its id: Kuraa's own a word (`mermaid`), one from elsewhere its publisher's (`acme.abc`), as any component's. */
  id: string;
  /** Its name for people: Settings › Components lists it so. */
  label: string;
  /**
   * Its version: what it draws is kept by it, and a drawing kept by an older version is still used until a page
   * with the newer one draws the block again.
   */
  version: string;
  /**
   * The languages it claims, by a fenced block's first class (```mermaid, ```{.mermaid}), lowercase. A block with a
   * chunk's header (```{r}) is an engine's, never a renderer's, unless no engine here runs its language: Quarto
   * writes some diagrams so (```{mermaid}), and those are drawn.
   */
  languages: string[];
  /** Draws a block's text. A drawing that fails says why (`{ error }`); one that throws is said as its message. */
  render(text: string, o: BlockRenderOptions): Promise<BlockDrawing>;
  /** The open-source projects it rests on, for Settings › Acknowledgments (0267). @since 1.1 */
  acknowledges?: Acknowledgment[];
}

export function defineBlockRenderer(renderer: Omit<BlockRenderer, 'apiVersion' | 'apiMinor' | 'kind'>): BlockRenderer {
  return { apiVersion: BLOCK_API_VERSION, apiMinor: BLOCK_API_MINOR, kind: 'block-renderer', ...renderer };
}

/** Whether something a component gives is a block renderer (made with defineBlockRenderer). */
export function isBlockRenderer(v: unknown): v is BlockRenderer {
  const r = v as Partial<BlockRenderer> | null;
  return !!r && typeof r === 'object' && r.kind === 'block-renderer' && typeof r.apiVersion === 'number' && typeof r.id === 'string'
    && Array.isArray(r.languages) && typeof r.render === 'function';
}

/** A language as a renderer claims it: lowercase letters, digits, and `-`, `_`, `+`, `.` within. */
export const BLOCK_LANGUAGE = /^[a-z0-9](?:[a-z0-9_+.-]{0,38}[a-z0-9+])?$/;

/**
 * A fenced block's language, from its info string as written after the fence: its first word (`mermaid`, `mermaid
 * title="x"`), or the first class of its attributes (`{.mermaid}`, `{#d1 .mermaid}`); and whether it is written as a
 * chunk (`{mermaid}`, `{mermaid echo=false}`: Quarto's and R Markdown's). Lowercase; null where it names none.
 */
export function blockLanguage(info: string): { language: string; chunk: boolean } | null {
  const s = info.trim();
  if (!s) return null;
  if (s.startsWith('{')) {
    const inner = s.replace(/^\{\s*/, '').replace(/\s*\}\s*$/, '');
    const cls = /(?:^|\s)\.([A-Za-z0-9_+.-]+)/.exec(inner);
    if (cls) return { language: cls[1]!.toLowerCase(), chunk: false };
    const chunk = /^([A-Za-z0-9_+.-]+)(?=[\s,]|$)/.exec(inner);
    return chunk ? { language: chunk[1]!.toLowerCase(), chunk: true } : null;
  }
  const word = /^\.?([A-Za-z0-9_+.-]+)/.exec(s);
  return word ? { language: word[1]!.toLowerCase(), chunk: false } : null;
}

/**
 * A block's text as drawings are kept by it: its lines' ends as `\n`, without the blank lines and spaces it ends
 * with. The editor, the host and a render's pandoc each have a block's text slightly otherwise; this is what they
 * agree on (the kernel's, as run-kit's `renderDrawingText` too).
 */
export { drawingText } from '@kuraa/kernel';

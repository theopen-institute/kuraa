// A document's column, in characters of the face it is drawn in (decision 0274, step 2). `ch`, the width of a "0",
// misjudges a line in most faces (64ch holds some 72 letters of a quasi-proportional face, and 90 of Georgia), so the page measures
// the face it is showing: the average width of the letters of a paragraph of ordinary English prose, as a share of the
// text's size, set as `--doc-char`, which style.css's `--doc-column` multiplies by the measure (`--doc-measure`).
// Measured again whenever the theme or the person's font changes (theme.ts's paint) and whenever a font has loaded.

/** Ordinary prose, its letters, spaces and punctuation in the proportions writing has them. */
const SAMPLE = 'It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want '
  + 'of a wife. However little known the feelings or views of such a man may be on his first entering a neighbourhood, '
  + 'this truth is so well fixed in the minds of the surrounding families, that he is considered the rightful property '
  + 'of some one or other of their daughters. The quick brown fox jumps over the lazy dog; she wrote 1,234 words, then '
  + 'stopped—“enough,” she said—and went out into the rain.';

/** Beyond these, a measure is of a face not drawn (none loaded, or a symbol font): the column is left as it was. */
const LEAST = 0.3;
const MOST = 0.9;

let canvas: HTMLCanvasElement | null = null;
let asked = 0;

/** The page's `--doc-char` set from the face a document's text is drawn in now, once that face has loaded. */
export function measureDocChar(): void {
  if (typeof document === 'undefined' || !document.fonts || typeof getComputedStyle !== 'function') return;
  const root = document.documentElement;
  const stack = getComputedStyle(root).getPropertyValue('--serif').trim();
  if (!stack) return;
  const font = `100px ${stack}`;
  const n = ++asked;
  void document.fonts.load(font, SAMPLE).catch(() => []).then(() => {
    if (n !== asked) return;
    const ctx = (canvas ??= document.createElement('canvas')).getContext('2d');
    if (!ctx) return;
    ctx.font = font;
    const share = ctx.measureText(SAMPLE).width / SAMPLE.length / 100;
    if (share > LEAST && share < MOST) root.style.setProperty('--doc-char', share.toFixed(3));
  });
}

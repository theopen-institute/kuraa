// A document's column, in characters of the face it is drawn in (decision 0274, step 2). `ch`, the width of a "0",
// misjudges a line in most faces (64ch holds some 72 letters of a quasi-proportional face, and 90 of Georgia), so the page measures
// the face it is showing: the average width of the letters of a paragraph of ordinary English prose, as a share of the
// text's size, set as `--doc-char`, which style.css's `--doc-column` multiplies by the measure (`--doc-measure`).
//
// Measured as the page draws a document's text: a line of the sample, unseen, in the document's face at its size
// (`--serif`, `--doc-size`), so a face with optical sizes (Source Serif, Literata, Newsreader, Inter: step 8) is
// measured in the cut its text is drawn in, wider at small sizes than at large. Measured again whenever that line's
// width changes (a ResizeObserver): a theme or a person's font changed, the text's size changed, a font loaded.

/** Ordinary prose, its letters, spaces and punctuation in the proportions writing has them. */
const SAMPLE = 'It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want '
  + 'of a wife. However little known the feelings or views of such a man may be on his first entering a neighbourhood, '
  + 'this truth is so well fixed in the minds of the surrounding families, that he is considered the rightful property '
  + 'of some one or other of their daughters. The quick brown fox jumps over the lazy dog; she wrote 1,234 words, then '
  + 'stopped—“enough,” she said—and went out into the rain.';

/** Beyond these, a measure is of a face not drawn (none loaded, or a symbol font): the column is left as it was. */
const LEAST = 0.3;
const MOST = 0.9;

let probe: HTMLSpanElement | null = null;
/** A narrow letter and a wide one, as many of each: the same width in a monospaced face. */
let narrow: HTMLSpanElement | null = null;
let wide: HTMLSpanElement | null = null;

function measure(): void {
  if (!probe) return;
  const size = parseFloat(getComputedStyle(probe).fontSize);
  const width = probe.getBoundingClientRect().width;
  if (!size || !width) return;
  const share = width / SAMPLE.length / size;
  if (share > LEAST && share < MOST) document.documentElement.style.setProperty('--doc-char', share.toFixed(3));
  // A document's text in a monospaced face (0678: Recursive's MONO axis, a code face chosen for prose): said on the
  // page's root (`data-doc-mono`), so that what suits proportional text alone, punctuation hung in the margin, is not
  // done; in a grid of letters it breaks the grid.
  const n = narrow?.getBoundingClientRect().width ?? 0;
  const w = wide?.getBoundingClientRect().width ?? 0;
  if (n && w) document.documentElement.toggleAttribute('data-doc-mono', Math.abs(n - w) < 0.5);
}

/** The page's `--doc-char` measured now, from the face and size a document's text is drawn in; and again as they change. */
export function measureDocChar(): void {
  if (typeof document === 'undefined' || !document.body || typeof getComputedStyle !== 'function') return;
  if (!probe) {
    probe = document.createElement('span');
    probe.setAttribute('aria-hidden', 'true');
    probe.dataset.docMeasure = '';
    // As a document's text is drawn (the editor's .editor-prose): its face, its axes and weight (0561), size and figures; never seen, never wrapped.
    probe.style.cssText = 'position: fixed; left: -100000px; top: 0; visibility: hidden; pointer-events: none; white-space: pre; '
      + 'font-family: var(--serif); font-variation-settings: var(--serif-axes); font-weight: var(--serif-weight); font-size: var(--doc-size); font-variant-numeric: oldstyle-nums; font-variant-ligatures: no-common-ligatures; letter-spacing: normal;';
    probe.textContent = SAMPLE;
    narrow = probe.cloneNode() as HTMLSpanElement;
    narrow.textContent = 'i'.repeat(20);
    wide = probe.cloneNode() as HTMLSpanElement;
    wide.textContent = 'M'.repeat(20);
    document.body.append(probe, narrow, wide);
    if (typeof ResizeObserver === 'function') {
      const seen = new ResizeObserver(measure);
      for (const e of [probe, narrow, wide]) seen.observe(e);
    }
  }
  measure();
}

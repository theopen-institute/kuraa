/**
 * A library's stylesheet kept to what the editor draws (0426 §3): each of its selectors put under `scope` (KaTeX's
 * `.katex .mfrac` as `.editor-typeset .katex .mfrac`), so that it styles nothing another component draws. Plain CSS
 * out, not nesting, which the oldest WebKit the desktop app runs on (macOS 11) cannot read. At-rules with a block of
 * rules (`@media`, `@supports`) are scoped within; others (`@font-face`, `@keyframes`, `@import`) are kept as they are.
 */
export function scopeCss(css: string, scope: string): string {
  let out = '';
  let i = 0;
  while (i < css.length) {
    const open = blockStart(css, i);
    if (open < 0) {
      out += css.slice(i);
      break;
    }
    const close = blockEnd(css, open);
    const prelude = css.slice(i, open);
    const body = css.slice(open + 1, close);
    const head = prelude.trim();
    if (head.startsWith('@')) {
      out += /^@(media|supports|container|layer)\b/i.test(head) ? `${prelude}{${scopeCss(body, scope)}}` : css.slice(i, close + 1);
    } else {
      out += `${splitTop(prelude, ',').map((s) => (s.trim() ? `${scope} ${s.trim()}` : s)).join(',')}{${body}}`;
    }
    i = close + 1;
  }
  return out;
}

/** Where the next `{` outside strings is, from `from`; -1 if none. An at-rule without a block (`@import …;`) is passed. */
function blockStart(css: string, from: number): number {
  for (let i = from; i < css.length; i++) {
    const c = css[i];
    if (c === '"' || c === "'") i = stringEnd(css, i);
    else if (c === '{') return i;
  }
  return -1;
}

/** The `}` that closes the block opened at `open`, nested blocks and strings passed over. */
function blockEnd(css: string, open: number): number {
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    const c = css[i];
    if (c === '"' || c === "'") i = stringEnd(css, i);
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return i;
  }
  return css.length - 1;
}

/** The quote ending the string opened at `at`. */
function stringEnd(css: string, at: number): number {
  for (let i = at + 1; i < css.length; i++) {
    if (css[i] === '\\') i++;
    else if (css[i] === css[at]) return i;
  }
  return css.length - 1;
}

/** `text` split at each `sep` outside brackets and strings (a selector list's commas, not `:is(a, b)`'s). */
function splitTop(text: string, sep: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'") i = stringEnd(text, i);
    else if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (c === sep && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts;
}

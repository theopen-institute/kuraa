// Callouts, proofs and epigraphs in renders (0498), as the editor draws them, on Pandoc's tree before it is written
// (theorems are numbered by crossrefs.ts). pandoc keeps each as a div with its classes and gives it no look, so:
//
//   a callout   `::: {.callout-note}`: a title line in its colour, bold (its `title`, else a heading it starts with,
//               else Note, Tip, Warning, Caution, Important), over its text; in HTML and EPUB a box with a coloured
//               rule at its left (inline styles), in a PDF a Typst block so, in Word its text as a quote under the line;
//   a proof     `::: proof`: "Proof." (or its `name`) in italic before its text, ∎ at its end;
//   an epigraph `::: epigraph`: its text in italic, set to the right (HTML's margin, Typst's pad, Word's quote), its
//               last paragraph, whose it is, aligned right.
//
// The title's colour is a colour class (`.blue`), given its look by looks.ts, which runs after. The callouts and their
// colours are format-pandoc's divs.ts's (the editor's), kept the same by a test.
import { DEFAULT_COLOURS } from '@kuraa-writer/theme-kit';
import type { LayoutFormat } from './layout.js';

type Attr = [string, string[], [string, string][]];
interface El { t: string; c?: unknown }
type Inline = El;
type Block = El;

export const CALLOUTS: Readonly<Record<string, { label: string; colour: 'blue' | 'green' | 'orange' | 'red' | 'purple' }>> = Object.freeze({
  note: { label: 'Note', colour: 'blue' },
  tip: { label: 'Tip', colour: 'green' },
  warning: { label: 'Warning', colour: 'orange' },
  caution: { label: 'Caution', colour: 'red' },
  important: { label: 'Important', colour: 'purple' },
});

const kv = (a: Attr, key: string) => a[2].find(([k]) => k === key)?.[1] ?? null;
const words = (text: string): Inline[] => text.split(/(\s+)/).filter(Boolean).map((w) => (/^\s+$/.test(w) ? { t: 'Space' } : { t: 'Str', c: w }));
const rawBlock = (text: string): Block => ({ t: 'RawBlock', c: ['typst', text] });
const typstColour = (hex: string) => `rgb("${hex}")`;
const withStyle = (a: Attr, style: string): Attr => {
  const was = kv(a, 'style');
  return [a[0], a[1], [...a[2].filter(([k]) => k !== 'style'), ['style', was ? `${was};${style}` : style]]];
};
const isText = (b: Block | undefined): b is Block => !!b && (b.t === 'Para' || b.t === 'Plain');
/** Attributes without keys said in its words (a title, a name): HTML would show a `title` again as a tooltip. */
const without = (a: Attr, ...keys: string[]): Attr => [a[0], a[1], a[2].filter(([k]) => !keys.includes(k))];

/** A callout: its title line over its text, boxed in its colour. */
function callout(attr: Attr, inner: Block[], type: string, format: LayoutFormat): Block[] {
  const { label, colour } = CALLOUTS[type]!;
  let title: Inline[] = kv(attr, 'title') ? words(kv(attr, 'title')!) : [];
  // Quarto's other way: a heading it starts with is its title.
  if (!title.length && inner[0]?.t === 'Header') {
    title = (inner[0].c as [number, Attr, Inline[]])[2];
    inner = inner.slice(1);
  }
  if (!title.length) title = words(label);
  const head: Block = { t: 'Para', c: [{ t: 'Span', c: [['', [colour], []], [{ t: 'Strong', c: title }]] }] };
  attr = without(attr, 'title');
  const text = DEFAULT_COLOURS.light[`text-${colour}`];
  const bg = DEFAULT_COLOURS.light[`bg-${colour}`];
  if (format === 'html' || format === 'epub') {
    return [{ t: 'Div', c: [withStyle(attr, `border-left:3px solid ${text};background:${bg};padding:0.1em 1em;border-radius:3px;margin:1em 0`), [head, ...inner]] }];
  }
  if (format === 'pdf') {
    return [{ t: 'Div', c: [attr, [
      rawBlock(`#block(width: 100%, inset: (x: 10pt, y: 8pt), radius: 3pt, fill: ${typstColour(bg)}, stroke: (left: 3pt + ${typstColour(text)}))[`),
      head, ...inner,
      rawBlock(']'),
    ]] }];
  }
  return [{ t: 'Div', c: [attr, [head, { t: 'BlockQuote', c: inner }]] }];
}

/** A proof: "Proof." before it, ∎ after. */
function proof(attr: Attr, inner: Block[], format: LayoutFormat): Block[] {
  const said: Inline = { t: 'Emph', c: [...words(kv(attr, 'name') ?? kv(attr, 'title') ?? 'Proof'), { t: 'Str', c: '.' }] };
  const first = inner[0];
  if (isText(first)) (first.c as Inline[]).unshift(said, { t: 'Space' });
  else inner = [{ t: 'Para', c: [said] }, ...inner];
  const end: Inline[] = format === 'pdf'
    ? [{ t: 'RawInline', c: ['typst', '#h(1fr)∎'] }]
    : format === 'html' || format === 'epub'
      ? [{ t: 'Span', c: [['', [], [['style', 'float:right']]], [{ t: 'Str', c: '∎' }]] }]
      : [{ t: 'Space' }, { t: 'Str', c: '∎' }];
  const last = inner.at(-1);
  if (isText(last)) (last.c as Inline[]).push(...(format === 'pdf' ? [{ t: 'Space' }] : []), ...end);
  else inner = [...inner, { t: 'Para', c: end }];
  return [{ t: 'Div', c: [without(attr, 'name', 'title'), inner] }];
}

/** An epigraph: in italic, to the right, its last paragraph (whose it is) aligned right. */
function epigraph(attr: Attr, inner: Block[], format: LayoutFormat): Block[] {
  const whose = inner.length > 1 && isText(inner.at(-1)) ? inner.at(-1)! : null;
  const quote = (whose ? inner.slice(0, -1) : inner).map((b) => (isText(b) ? { t: b.t, c: [{ t: 'Emph', c: b.c }] } : b));
  // Its alignment is a class, as `::: text-right` is, given its look by looks.ts in every format.
  const body: Block[] = [...quote, ...(whose ? [{ t: 'Div', c: [['', ['text-right'], []], [whose]] }] : [])];
  if (format === 'html' || format === 'epub') return [{ t: 'Div', c: [withStyle(attr, 'margin:1em 0 1.5em 35%'), body] }];
  if (format === 'pdf') return [{ t: 'Div', c: [attr, [rawBlock('#pad(left: 35%)['), ...body, rawBlock(']')]] }];
  return [{ t: 'Div', c: [attr, [{ t: 'BlockQuote', c: body }]] }];
}

function blocks(list: Block[], format: LayoutFormat): Block[] {
  return list.flatMap((b) => block(b, format));
}

function block(b: Block, format: LayoutFormat): Block[] {
  switch (b.t) {
    case 'Div': {
      const [attr, inner0] = b.c as [Attr, Block[]];
      const inner = blocks(inner0, format);
      const type = attr[1].map((c) => /^callout-(\w+)$/.exec(c)?.[1]).find((t) => t && t in CALLOUTS);
      if (type) return callout(attr, inner, type, format);
      if (attr[1].includes('proof')) return proof(attr, inner, format);
      if (attr[1].includes('epigraph')) return epigraph(attr, inner, format);
      return [{ t: 'Div', c: [attr, inner] }];
    }
    case 'BlockQuote':
      return [{ t: 'BlockQuote', c: blocks(b.c as Block[], format) }];
    case 'BulletList':
      return [{ t: 'BulletList', c: (b.c as Block[][]).map((item) => blocks(item, format)) }];
    case 'OrderedList': {
      const c = b.c as [unknown, Block[][]];
      return [{ t: 'OrderedList', c: [c[0], c[1].map((item) => blocks(item, format))] }];
    }
    default:
      return [b];
  }
}

/** pandoc's tree with its callouts, proofs and epigraphs given their look in the format. */
export function shapeBlocks(tree: { blocks?: Block[] }, format: LayoutFormat): void {
  if (Array.isArray(tree.blocks)) tree.blocks = blocks(tree.blocks, format);
}

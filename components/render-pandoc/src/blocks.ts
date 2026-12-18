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
// colours are format-pandoc's (its contract's `readCallouts`, the editor's own reading): Quarto's five, and those the
// workspace's components add (0906, `format-pandoc.callouts`, as the host gives them: `RendererContext.contributions`),
// a hex colour's title in it in HTML and EPUB (looks.ts colours the theme's alone); any other `callout-<name>` a box of its
// own, named by its class, in grey, as the editor draws it.
//
// And what the document makes where it is written (0499; the lists of figures and tables are crossrefs.ts's):
//
//   contents    `::: toc`: its headings, levels 1 to 3, not those `.unlisted` nor in a made div; in HTML, EPUB and
//               Word a list of links, in a PDF Typst's outline (with page numbers);
//   references  `::: {#refs}`: Pandoc's citeproc puts the bibliography there; what it holds, its title, put before it;
//   a glossary  `::: glossary`: its definition list's terms in alphabetical order.
//
// One with nothing in it and no heading before it is given the title the editor shows: Contents, References.
import { DEFAULT_COLOURS } from '@kuraa-writer/theme-kit';
import { BUILT_IN_CALLOUTS, calloutClass, type Callouts, type ShownCallout } from '@kuraa-writer/format-pandoc/contract';
import type { LayoutFormat } from './layout.js';

type Attr = [string, string[], [string, string][]];
interface El { t: string; c?: unknown }
type Inline = El;
type Block = El;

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

/** A hex colour mixed with white, `share` of it: a hex colour's tint behind its box, as the editor's `color-mix` gives it. */
function tint(hex: string, share: number): string {
  const full = hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join('')}` : hex;
  const mix = (i: number) => Math.round(255 - (255 - parseInt(full.slice(i, i + 2), 16)) * share).toString(16).padStart(2, '0');
  return `#${mix(1)}${mix(3)}${mix(5)}`;
}

/** A kind's colours as paper has them: a theme's light ones by its name, else its hex and a tint of it. */
function coloursOf(kind: ShownCallout): { text: string; bg: string; named: string | null } {
  if (kind.colour.startsWith('#')) return { text: kind.colour, bg: tint(kind.colour, 0.12), named: null };
  const c = kind.colour as 'blue';
  return { text: DEFAULT_COLOURS.light[`text-${c}`], bg: DEFAULT_COLOURS.light[`bg-${c}`], named: c };
}

/** A callout: its title line over its text, boxed in its colour. */
function callout(attr: Attr, inner: Block[], kind: ShownCallout, format: LayoutFormat): Block[] {
  const { label } = kind;
  const { text, bg, named } = coloursOf(kind);
  let title: Inline[] = kv(attr, 'title') ? words(kv(attr, 'title')!) : [];
  // Quarto's other way: a heading it starts with is its title.
  if (!title.length && inner[0]?.t === 'Header') {
    title = (inner[0].c as [number, Attr, Inline[]])[2];
    inner = inner.slice(1);
  }
  if (!title.length) title = words(label);
  // A theme's colour by its class, given its look by looks.ts; a hex colour said in HTML and EPUB, which take a style.
  const headAttr: Attr = named ? ['', [named], []] : ['', [], format === 'html' || format === 'epub' ? [['style', `color:${text}`]] : []];
  const head: Block = { t: 'Para', c: [{ t: 'Span', c: [headAttr, [{ t: 'Strong', c: title }]] }] };
  attr = without(attr, 'title');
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

const MADE = ['toc', 'lof', 'lot', 'glossary'];
const isMade = (a: Attr) => a[0] === 'refs' || MADE.some((c) => a[1].includes(c));
const plain = (inlines: Inline[]): string => inlines.map((i) => (i.t === 'Str' ? String(i.c) : i.t === 'Space' || i.t === 'SoftBreak' ? ' ' : i.t === 'Note' ? '' : Array.isArray(i.c) ? plain((i.c as unknown[]).filter((x): x is Inline[] => Array.isArray(x) && x.every((y) => y && typeof y === 'object' && 't' in (y as object))).flat()) : '')).join('');
const title = (text: string, listed: boolean): Block => ({ t: 'Header', c: [1, ['', listed ? ['unnumbered'] : ['unnumbered', 'unlisted'], []], words(text)] });

interface Heading { id: string; level: number; text: Inline[] }

/** The headings for the contents: levels 1 to 3, not `.unlisted`, not in a made div. */
function headingsOf(list: Block[], out: Heading[] = []): Heading[] {
  for (const b of list) {
    if (b.t === 'Header') {
      const [level, attr, text] = b.c as [number, Attr, Inline[]];
      if (level <= 3 && attr[0] && !attr[1].includes('unlisted')) out.push({ id: attr[0], level, text: (JSON.parse(JSON.stringify(text)) as Inline[]).filter((x) => x.t !== 'Note') });
    } else if (b.t === 'Div') {
      // Not a callout's: a heading it starts with is its title.
      const [attr, inner] = b.c as [Attr, Block[]];
      if (!isMade(attr) && !attr[1].some((c) => c.startsWith('callout-'))) headingsOf(inner, out);
    }
  }
  return out;
}

/** The contents as a list of links, each level a list in its parent's item. */
function contents(heads: Heading[]): Block | null {
  if (!heads.length) return null;
  const top = Math.min(...heads.map((h) => h.level));
  const build = (from: number, level: number): [Block[][], number] => {
    const items: Block[][] = [];
    let i = from;
    while (i < heads.length && heads[i]!.level >= level) {
      const h = heads[i]!;
      if (h.level > level && items.length) {
        const [sub, next] = build(i, h.level);
        items.at(-1)!.push({ t: 'BulletList', c: sub });
        i = next;
        continue;
      }
      items.push([{ t: 'Plain', c: [{ t: 'Link', c: [['', [], []], h.text, [`#${h.id}`, '']] }] }]);
      i++;
    }
    return [items, i];
  };
  return { t: 'BulletList', c: build(0, top)[0] };
}

/** What the document makes, where it is written; its title, else the editor's where it has none. */
function made(attr: Attr, inner: Block[], format: LayoutFormat, before: Block | undefined, heads: Heading[]): Block[] {
  const untitled = !inner.length && before?.t !== 'Header';
  if (attr[0] === 'refs') {
    // citeproc fills the div; what it held goes before it.
    return [...(untitled ? [title('References', true)] : []), ...inner, { t: 'Div', c: [attr, []] }];
  }
  if (attr[1].includes('toc')) {
    const list = format === 'pdf' ? rawBlock('#outline(title: none, depth: 3)') : contents(heads);
    return [{ t: 'Div', c: [attr, [...(untitled ? [title('Contents', false)] : []), ...inner, ...(list ? [list] : [])]] }];
  }
  if (attr[1].includes('glossary')) {
    // Its terms in alphabetical order, each with its meanings.
    const sorted = inner.map((b) => (b.t === 'DefinitionList'
      ? { t: 'DefinitionList', c: [...(b.c as [Inline[], Block[][]][])].sort((x, y) => plain(x[0]).localeCompare(plain(y[0]), undefined, { sensitivity: 'base' })) }
      : b));
    return [{ t: 'Div', c: [attr, sorted] }];
  }
  return [{ t: 'Div', c: [attr, inner] }];
}

/** What the blocks are shaped with: the format, the document's headings, and the callout kinds there are. */
interface Shaping { format: LayoutFormat; heads: Heading[]; callouts: Callouts }

function blocks(list: Block[], o: Shaping): Block[] {
  return list.flatMap((b, i) => block(b, o, list[i - 1]));
}

function block(b: Block, o: Shaping, before?: Block): Block[] {
  const { format, heads } = o;
  switch (b.t) {
    case 'Div': {
      const [attr, inner0] = b.c as [Attr, Block[]];
      const inner = blocks(inner0, o);
      if (isMade(attr)) return made(attr, inner, format, before, heads);
      // Any kind by its class (0906): Quarto's, a component's, or one none here adds, as the editor reads it.
      const type = calloutClass(attr[1]);
      if (type) return callout(attr, inner, o.callouts.of(type), format);
      if (attr[1].includes('proof')) return proof(attr, inner, format);
      if (attr[1].includes('epigraph')) return epigraph(attr, inner, format);
      return [{ t: 'Div', c: [attr, inner] }];
    }
    case 'BlockQuote':
      return [{ t: 'BlockQuote', c: blocks(b.c as Block[], o) }];
    case 'BulletList':
      return [{ t: 'BulletList', c: (b.c as Block[][]).map((item) => blocks(item, o)) }];
    case 'OrderedList': {
      const c = b.c as [unknown, Block[][]];
      return [{ t: 'OrderedList', c: [c[0], c[1].map((item) => blocks(item, o))] }];
    }
    default:
      return [b];
  }
}

/**
 * pandoc's tree with its callouts, proofs and epigraphs given their look in the format, and what it makes made; the
 * callout kinds those there are (0906: Quarto's alone where none is given).
 */
export function shapeBlocks(tree: { blocks?: Block[] }, format: LayoutFormat, callouts: Callouts = BUILT_IN_CALLOUTS): void {
  if (Array.isArray(tree.blocks)) tree.blocks = blocks(tree.blocks, { format, heads: headingsOf(tree.blocks), callouts });
}

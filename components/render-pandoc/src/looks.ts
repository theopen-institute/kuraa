// Text colour, background and alignment by named classes (0439): `[words]{.red}`, `[words]{.yellow-background}`,
// `::: text-center`, `# Title {.text-center}`. pandoc keeps the classes but gives them no look in any format, so its
// tree is changed before it writes one, as images and columns are (layout.ts):
//
//   HTML, EPUB  an inline style (`color`, `background-color`, `text-align`), the classes kept;
//   PDF         Typst: `#text(fill: …)[…]`, `#highlight(fill: …)[…]`, `#align(…)[…]` in a block
//               of the line's width, `#set par(justify: true)`;
//   Word        a character style for a span's colours (`Red Text`, `Yellow Background`, `Red Text, Yellow
//               Background`), a paragraph style for a div's alignment (`Text Centre`), given their look in styles.xml
//               after pandoc makes them (`lookWordStyles`); a heading's alignment, its own or its div's, on the
//               heading's paragraph itself (`lookWordHeadings`), as pandoc gives a heading its Heading style whatever
//               it is in or asks for.
//
// Exports are not themed: they take Kuraa's light colours, as paper is light.
import { DEFAULT_COLOURS, TEXT_COLOURS } from '@kuraa-writer/theme-kit';
import type { LayoutFormat } from './layout.js';

type Attr = [string, string[], [string, string][]];
type Node = { t: string; c?: unknown };
type Colour = (typeof TEXT_COLOURS)[number];
type Align = 'left' | 'center' | 'right' | 'justify';

const COLOUR_SET = new Set<string>(TEXT_COLOURS);
const ALIGNS: Align[] = ['left', 'center', 'right', 'justify'];
const NAMES: Record<Colour, string> = { gray: 'Grey', brown: 'Brown', orange: 'Orange', yellow: 'Yellow', green: 'Green', blue: 'Blue', purple: 'Purple', pink: 'Pink', red: 'Red' };
const ALIGN_NAMES: Record<Align, string> = { left: 'Left', center: 'Centre', right: 'Right', justify: 'Justified' };

const textHex = (c: Colour) => DEFAULT_COLOURS.light[`text-${c}`];
const bgHex = (c: Colour) => DEFAULT_COLOURS.light[`bg-${c}`];

interface Looks { text: Colour | null; background: Colour | null; align: Align | null }

/** What an element's classes say of its look. */
function looksOf(attr: Attr): Looks {
  const classes = attr[1];
  const text = classes.find((c) => COLOUR_SET.has(c)) as Colour | undefined;
  const bg = classes.find((c) => c.endsWith('-background') && COLOUR_SET.has(c.slice(0, -11)))?.slice(0, -11) as Colour | undefined;
  const align = ALIGNS.find((a) => classes.includes(`text-${a}`));
  return { text: text ?? null, background: bg ?? null, align: align ?? null };
}

const said = (l: Looks) => !!(l.text || l.background || l.align);
const kv = (a: Attr, key: string) => a[2].find(([k]) => k === key)?.[1] ?? null;
/** The attributes with CSS added to their own `style`, after it. */
const withStyle = (a: Attr, css: string): Attr => {
  const own = kv(a, 'style');
  return [a[0], a[1], [...a[2].filter(([k]) => k !== 'style'), ['style', own ? `${own.replace(/;?\s*$/, ';')}${css}` : css]]];
};
const withKv = (a: Attr, key: string, value: string): Attr => [a[0], a[1], [...a[2].filter(([k]) => k !== key), [key, value]]];

const rawInline = (text: string): Node => ({ t: 'RawInline', c: ['typst', text] });
const rawBlock = (text: string): Node => ({ t: 'RawBlock', c: ['typst', text] });
const typstColour = (hex: string) => `rgb("${hex}")`;
/** Blocks aligned in Typst, across the line: pandoc's block for a div is as wide as its words, which leaves nothing to align them in (1113). */
const typstAligned = (align: Align, list: Node[]): Node[] => [rawBlock(`#block(width: 100%)[#align(${align})[`), ...list, rawBlock(']]')];

/** The CSS for a look. */
function css(l: Looks): string {
  return [
    l.text ? `color:${textHex(l.text)}` : '',
    l.background ? `background-color:${bgHex(l.background)}` : '',
    l.align ? `text-align:${l.align}` : '',
  ].filter(Boolean).join(';');
}

/** Word's name for a span's character style: `Red Text`, `Yellow Background`, `Red Text, Yellow Background`. */
export function wordCharacterStyle(text: Colour | null, background: Colour | null): string {
  return [text ? `${NAMES[text]} Text` : '', background ? `${NAMES[background]} Background` : ''].filter(Boolean).join(', ');
}

/** Word's name for a paragraph style of an alignment: `Text Centre`. */
export const wordParagraphStyle = (a: Align): string => `Text ${ALIGN_NAMES[a]}`;

/** Inlines with their looks, for the format. */
function inlines(list: Node[], format: LayoutFormat, push?: Looks): Node[] {
  return list.flatMap((n) => inline(n, format, push));
}

function inline(n: Node, format: LayoutFormat, push?: Looks): Node[] {
  if (n.t !== 'Span') {
    walkChildren(n, format, push);
    return [n];
  }
  const [attr, content] = n.c as [Attr, Node[]];
  const c: [Attr, Node[]] = [attr, inlines(content, format, push)];
  const l = looksOf(attr);
  if (!l.text && !l.background) return [{ t: 'Span', c }];
  if (format === 'html' || format === 'epub') return [{ t: 'Span', c: [withStyle(c[0], css({ ...l, align: null })), c[1]] }];
  if (format === 'pdf') {
    let inner = c[1];
    if (l.background) inner = [rawInline(`#highlight(fill: ${typstColour(bgHex(l.background))})[`), ...inner, rawInline('];')];
    if (l.text) inner = [rawInline(`#text(fill: ${typstColour(textHex(l.text))})[`), ...inner, rawInline('];')];
    return [{ t: 'Span', c: [c[0], inner] }];
  }
  // Word: one character style for both, as a run has one; a div's colours under the span's own.
  if (kv(c[0], 'custom-style')) return [{ t: 'Span', c }];
  const style = wordCharacterStyle(l.text ?? push?.text ?? null, l.background ?? push?.background ?? null);
  return [{ t: 'Span', c: [withKv(c[0], 'custom-style', style), c[1]] }];
}

/** Blocks with their looks, for the format. */
function blocks(list: Node[], format: LayoutFormat, push?: Looks): Node[] {
  return list.flatMap((b) => block(b, format, push));
}

function block(b: Node, format: LayoutFormat, push?: Looks): Node[] {
  if (b.t === 'Div') {
    const [attr, inner] = b.c as [Attr, Node[]];
    const l = looksOf(attr);
    if (!said(l)) return [{ t: 'Div', c: [attr, blocks(inner, format, push)] }];
    if (format === 'html' || format === 'epub') return [{ t: 'Div', c: [withStyle(attr, css(l)), blocks(inner, format, push)] }];
    if (format === 'pdf') {
      let out = blocks(inner, format);
      if (l.align === 'justify') out = [rawBlock('#[#set par(justify: true);'), ...out, rawBlock(']')];
      else if (l.align) out = typstAligned(l.align, out);
      if (l.text) out = [rawBlock(`#[#set text(fill: ${typstColour(textHex(l.text))});`), ...out, rawBlock(']')];
      if (l.background) out = [rawBlock(`#block(fill: ${typstColour(bgHex(l.background))}, inset: 0.6em, radius: 2pt, width: 100%)[`), ...out, rawBlock(']')];
      return [{ t: 'Div', c: [attr, out] }];
    }
    // Word: a paragraph style for the alignment, on the div's paragraphs (pandoc leaves its headings, lists and tables
    // their own: its headings are aligned on their own paragraphs, below); its colours under each span's, on its text.
    const pushed: Looks = { text: l.text ?? push?.text ?? null, background: l.background ?? push?.background ?? null, align: l.align ?? push?.align ?? null };
    const out = blocks(inner, format, said(pushed) ? pushed : undefined);
    const a = l.align && !kv(attr, 'custom-style') ? withKv(attr, 'custom-style', wordParagraphStyle(l.align)) : attr;
    return [{ t: 'Div', c: [a, out] }];
  }
  if (b.t === 'Header') {
    const [level, attr, content] = b.c as [number, Attr, Node[]];
    const l = looksOf(attr);
    // Word: its own alignment, else its div's (which pandoc's paragraph style does not reach), marked for
    // lookWordHeadings to put on its paragraph. HTML and PDF have the div's already, inherited or around it.
    const align = format === 'docx' ? (l.align ?? push?.align ?? null) : l.align;
    const text = colouredText(content, format, push);
    const header: Node = { t: 'Header', c: [level, align && (format === 'html' || format === 'epub') ? withStyle(attr, `text-align:${align}`) : attr, align && format === 'docx' ? [{ t: 'RawInline', c: ['openxml', `<!--${WORD_ALIGN}${align}-->`] }, ...text] : text] };
    if (format === 'pdf' && align) return align === 'justify' ? [header] : typstAligned(align, [header]);
    return [header];
  }
  if (b.t === 'Para' || b.t === 'Plain') return [{ t: b.t, c: colouredText(b.c as Node[], format, push) }];
  walkChildren(b, format, push);
  return [b];
}

/** A paragraph's inlines, in Word under a span of the div's colours where it has some. */
function colouredText(list: Node[], format: LayoutFormat, push?: Looks): Node[] {
  const out = inlines(list, format, push);
  if (format !== 'docx' || !push || !(push.text || push.background) || !out.length) return out;
  return [{ t: 'Span', c: [['', [], [['custom-style', wordCharacterStyle(push.text, push.background)]]], out] }];
}

/** Lists, quotes, tables, notes and the like: their blocks and inlines, wherever they hold them, given their looks. */
function walkChildren(n: Node, format: LayoutFormat, push?: Looks): void {
  const visit = (v: unknown): unknown => {
    if (!Array.isArray(v)) {
      // A node alone in its place (a cell's alignment): walked into, never made a list.
      if (v && typeof v === 'object' && 't' in v) walkChildren(v as Node, format, push);
      return v;
    }
    // A list of nodes (blocks or inlines) is mapped, each to one or more; anything else is walked into.
    if (v.length && v.every((x) => x && typeof x === 'object' && 't' in x)) {
      return (v as Node[]).flatMap((x) => (BLOCKS.has(x.t) ? block(x, format, push) : inline(x, format, push)));
    }
    return v.map(visit);
  };
  if (n.c !== undefined && n.t !== 'Div' && n.t !== 'Span' && n.t !== 'Header' && n.t !== 'Para' && n.t !== 'Plain') n.c = visit(n.c);
}

const BLOCKS = new Set(['Plain', 'Para', 'LineBlock', 'CodeBlock', 'RawBlock', 'BlockQuote', 'OrderedList', 'BulletList', 'DefinitionList', 'Header', 'HorizontalRule', 'Table', 'Figure', 'Div']);

/** pandoc's tree with text colours, backgrounds and alignment given their look in the format. */
export function applyLooks(tree: { blocks?: Node[] }, format: LayoutFormat): void {
  if (Array.isArray(tree.blocks)) tree.blocks = blocks(tree.blocks, format);
}

/**
 * Word's styles.xml with the character and paragraph styles pandoc made for looks given them: a colour (`w:color`), a
 * background (`w:shd`), an alignment (`w:jc`); one a reference document already gives its look is left as it is.
 */
export function lookWordStyles(styles: string): string {
  const byName = Object.fromEntries(TEXT_COLOURS.map((c) => [NAMES[c], c])) as Record<string, Colour>;
  return styles.replace(/<w:style\b[^>]*>[\s\S]*?<\/w:style>/g, (found) => {
    const name = /<w:name w:val="([^"]*)"/.exec(found)?.[1] ?? '';
    const id = /w:styleId="([^"]*)"/.exec(found)?.[1] ?? '';
    const para = /^Text (Left|Centre|Right|Justified)$/.exec(name);
    if (para && /w:type="paragraph"/.test(found)) {
      if (/<w:jc\b/.test(found)) return found;
      const jc = { Left: 'left', Centre: 'center', Right: 'right', Justified: 'both' }[para[1]!];
      return `<w:style w:type="paragraph" w:customStyle="1" w:styleId="${id}"><w:name w:val="${name}" /><w:basedOn w:val="BodyText" /><w:qFormat /><w:pPr><w:jc w:val="${jc}" /></w:pPr></w:style>`;
    }
    const chars = /^(?:(\w+) Text)?(?:, )?(?:(\w+) Background)?$/.exec(name);
    const text = chars?.[1] ? byName[chars[1]] : undefined;
    const bg = chars?.[2] ? byName[chars[2]] : undefined;
    if (!name || !chars || (chars[1] && !text) || (chars[2] && !bg) || !/w:type="character"/.test(found)) return found;
    if (/<w:color\b|<w:shd\b/.test(found)) return found;
    const rPr = `${text ? `<w:color w:val="${textHex(text).slice(1).toUpperCase()}" />` : ''}${bg ? `<w:shd w:val="clear" w:color="auto" w:fill="${bgHex(bg).slice(1).toUpperCase()}" />` : ''}`;
    return `<w:style w:type="character" w:customStyle="1" w:styleId="${id}"><w:name w:val="${name}" /><w:basedOn w:val="BodyTextChar" /><w:rPr>${rPr}</w:rPr></w:style>`;
  });
}

/** The mark a heading's alignment leaves in Word's document.xml for lookWordHeadings: `<!--kuraa-align:center-->`. */
const WORD_ALIGN = 'kuraa-align:';
const WORD_JC: Record<Align, string> = { left: 'left', center: 'center', right: 'right', justify: 'both' };

/**
 * Word's document.xml with each heading's alignment (`# Title {.text-center}`, or a heading in `::: text-center`) on
 * its paragraph (`w:jc` in its `w:pPr`, after its Heading style), the marks applyLooks left in it taken out. A
 * paragraph aligned already keeps its own.
 */
export function lookWordHeadings(xml: string): string {
  if (!xml.includes(`<!--${WORD_ALIGN}`)) return xml;
  const marks = [...xml.matchAll(/<!--kuraa-align:(left|center|right|justify)-->/g)];
  let out = xml;
  // From the last, so that each place found before it stays where it was.
  for (const m of marks.reverse()) {
    const at = m.index!;
    out = out.slice(0, at) + out.slice(at + m[0].length);
    // Its paragraph: the last one opened before it (pandoc writes `<w:p>`).
    const start = Math.max(out.lastIndexOf('<w:p>', at), out.lastIndexOf('<w:p ', at));
    if (start < 0) continue;
    const after = out.indexOf('>', start) + 1;
    const jc = `<w:jc w:val="${WORD_JC[m[1] as Align]}" />`;
    if (!out.startsWith('<w:pPr>', after)) {
      out = `${out.slice(0, after)}<w:pPr>${jc}</w:pPr>${out.slice(after)}`;
      continue;
    }
    const end = out.indexOf('</w:pPr>', after);
    const pPr = out.slice(after, end);
    if (/<w:jc\b/.test(pPr)) continue;
    // In the schema's order: after the style, its spacing and indents; before its run properties and section.
    const before = pPr.search(/<w:(?:textDirection|textAlignment|textboxTightWrap|outlineLvl|divId|cnfStyle|rPr|sectPr|pPrChange)\b/);
    const put = before >= 0 ? after + before : end;
    out = `${out.slice(0, put)}${jc}${out.slice(put)}`;
  }
  return out;
}

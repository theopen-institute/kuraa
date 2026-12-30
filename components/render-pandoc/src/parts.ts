// A book's parts, and the numbers its headings have on a line of their own (1116), as Compile's book.ts writes them:
//
//   # Part I[: ]{.kuraa-number-line}The Shore {.kuraa-part .unnumbered}
//   # Chapter One[: ]{.kuraa-number-line}Arrival
//
// A part is a heading of the first level, as a chapter is, but neither numbered nor counted: so it is listed beside the
// chapters in every format's contents, and a chapter outside any part is as those in one. It is centred on a page of its
// own, with what is written under it: a page begins before it, and before the next heading of the first level (an EPUB
// begins one at each such heading by itself).
//
// What is between a number and its title is a line's end in the heading and `: ` in the contents, which each format makes
// from the headings themselves:
//
//   HTML, EPUB  the headings pandoc wrote changed after, the contents left as they are;
//   PDF         a colon, in the PDF's outline too, that Typst shows as a line's end but in the contents;
//   Word        a space and a line's end, as Word makes its contents itself, from the headings: no colon there.
import { strFromU8, strToU8, unzipSync } from 'fflate';
import { zipEpub } from './author.js';
import { WORD_BREAK } from './front-matter.js';
import type { LayoutFormat } from './layout.js';

type Attr = [string, string[], [string, string][]];
interface Node { t: string; c?: unknown }
type Header = [level: number, attr: Attr, words: Node[]];

/** The classes Compile's book.ts gives them (a test keeps them the same). */
export const PART = 'kuraa-part';
export const NUMBER_LINE = 'kuraa-number-line';

const raw = (format: string, text: string): Node => ({ t: 'RawBlock', c: [format, text] });
/** What goes before a heading that begins a page: Word's says so of itself (`wordParts`), and an EPUB's each do. */
const PAGE: Record<LayoutFormat, Node[]> = {
  html: [raw('html', '<div style="break-before:page"></div>')],
  epub: [],
  docx: [],
  pdf: [raw('typst', '#pagebreak(weak: true)')],
};
/** A part's place on its page, beside its being centred. */
const PLACE: Record<LayoutFormat, { before: Node[]; attributes: [string, string][] }> = {
  html: { before: [], attributes: [['style', 'margin:4em 0 2em']] },
  epub: { before: [], attributes: [['style', 'margin:4em 0 2em'], ['epub:type', 'part']] },
  docx: { before: [], attributes: [] },
  pdf: { before: [raw('typst', '#v(30%)')], attributes: [] },
};
/** The marks left in Word's headings that begin a page, for `wordParts`: a part's, and the first after a part. */
const WORD_PAGE = 'kuraa-page';
const WORD_PART = 'kuraa-part-page';

/** What is between a number and its title where the number has a line of its own, for the format; null where it is changed after. */
const between = (format: LayoutFormat): Node[] | null => {
  // In brackets of its own, as a label ends the heading it is in.
  if (format === 'pdf') return [{ t: 'RawInline', c: ['typst', `#[#text[:]<${NUMBER_LINE}>] `] }];
  return format === 'docx' ? [{ t: 'Space' }, { t: 'LineBreak' }] : null;
};

/** The tree's parts placed, and its headings' numbers on their lines, for the format; whether it has any of either. Before the looks, which centre a part. */
export function placeParts(tree: { blocks?: Node[] }, format: LayoutFormat): boolean {
  let any = false;
  let afterPart = false;
  tree.blocks = (tree.blocks ?? []).flatMap((b) => {
    if (b.t !== 'Header' || (b.c as Header)[0] !== 1) return [b];
    const [level, [id, classes, more], inlines] = b.c as Header;
    const part = classes.includes(PART);
    const begins = part || afterPart;
    afterPart = part;
    const words = inlines.flatMap((w) => {
      if (w.t !== 'Span' || !(w.c as [Attr])[0][1].includes(NUMBER_LINE)) return [w];
      any = true;
      return between(format) ?? [w];
    });
    if (!begins) return [{ t: 'Header', c: [level, [id, classes, more], words] }];
    any = true;
    if (format === 'docx') words.unshift({ t: 'RawInline', c: ['openxml', `<!--${part ? WORD_PART : WORD_PAGE}-->`] });
    if (!part) return [...PAGE[format], { t: 'Header', c: [level, [id, classes, more], words] }];
    const { before, attributes } = PLACE[format];
    return [...PAGE[format], ...before, { t: 'Header', c: [level, [id, [...classes, 'text-center'], [...more, ...attributes]], words] }];
  });
  return any;
}

const WORD_HEADING = new RegExp(`(?:${WORD_BREAK}\\s*)?<w:p><w:pPr>(<w:pStyle [^>]*/>)((?:(?!<w:p[ >])[\\s\\S])*?)<!--(${WORD_PAGE}|${WORD_PART})-->`, 'g');

/**
 * Word's document.xml with each heading so marked beginning a page, as its own setting (so with a template whose
 * headings do too there is one page, not two), and a part's down that page. A page's end just before it, the front
 * matter's where there are no contents, goes.
 */
export const wordParts = (xml: string): string => xml.replace(WORD_HEADING, (_, style: string, rest: string, mark: string) =>
  `<w:p><w:pPr>${style}<w:pageBreakBefore />${mark === WORD_PART ? '<w:spacing w:before="3600" />' : ''}${rest}`);

/** Typst that shows what is between a number and its title: a line's end, but in the contents. */
export const TYPST_NUMBER_LINES = `#show <${NUMBER_LINE}>: linebreak()\n#show outline: it => { show <${NUMBER_LINE}>: [:]; it }\n`;

const BETWEEN = new RegExp(`<span class="${NUMBER_LINE}">:\\s*</span>`, 'g');

/** A page pandoc wrote with its headings' numbers on their lines. */
export const numberLines = (page: string): string => page.replace(/<h1\b[\s\S]*?<\/h1>/g, (heading) => heading.replace(BETWEEN, '<br />'));

const PART_STYLE = new RegExp(`(<section [^>]*\\b${PART}\\b[^>]*?) style="[^"]*"`, 'g');

/** An EPUB with its headings' numbers on their lines, and a part's look on its heading alone: pandoc gives it to all the part's page too. */
export function epubParts(bytes: Uint8Array): Uint8Array {
  const files = unzipSync(bytes);
  for (const [name, page] of Object.entries(files)) if (/^EPUB\/text\/ch\d+\.xhtml$/.test(name)) files[name] = strToU8(numberLines(strFromU8(page)).replace(PART_STYLE, '$1'));
  return zipEpub(files);
}

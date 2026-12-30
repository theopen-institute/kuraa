// A book's front matter (1115): the documents its folder's Export marks so (a dedication, an epigraph), each of which
// Compile joins as a div of its own, `::: {.kuraa-front-matter}`, at the book's start. Each goes after the title and
// before the contents, on a page of its own; its headings are not numbered, nor in the contents. pandoc has no place
// there for a document's text (its `include-before` comes before an HTML page's title, is in every chapter of an EPUB,
// and in Word loses its notes), so the tree has them first in its text, and what pandoc wrote is changed after:
//
//   HTML    each a block of its own, on a page of its own where the page is printed; the contents moved after them;
//   PDF     a page each, by Typst's page breaks; the contents (Typst's outline) moved after them;
//   Word    a page each, by page breaks; the contents (Word's field) moved after them;
//   EPUB    a chapter each, with no heading and not in the contents, before the contents in the order it is read in.
import { strFromU8, strToU8, unzipSync } from 'fflate';
import { zipEpub } from './author.js';
import type { LayoutFormat } from './layout.js';

type Attr = [string, string[], [string, string][]];
interface Block { t: string; c?: unknown }

/** The class of a front matter document's div, as Compile's book.ts gives it (a test keeps them the same). */
export const FRONT_MATTER = 'kuraa-front-matter';

const isFront = (b: Block): boolean => b.t === 'Div' && (b.c as [Attr])[0][1].includes(FRONT_MATTER);
const raw = (format: string, text: string): Block => ({ t: 'RawBlock', c: [format, text] });

/** The headings in the front matter marked neither numbered nor listed, before anything counts or lists the tree's headings. */
export function unlistFrontMatter(tree: { blocks?: Block[] }): void {
  const walk = (list: Block[]) => {
    for (const b of list) {
      if (b.t === 'Div') walk((b.c as [Attr, Block[]])[1]);
      if (b.t !== 'Header') continue;
      const attr = (b.c as [number, Attr])[1];
      attr[1] = [...new Set([...attr[1], 'unnumbered', 'unlisted'])];
    }
  };
  walk((tree.blocks ?? []).filter(isFront));
}

/** Where the contents go, left at the end of the front matter: a comment, in the words of each format that has it moved. */
const HERE: Record<Exclude<LayoutFormat, 'epub'>, [format: string, text: string]> = {
  html: ['html', '<!--kuraa-contents-->'],
  docx: ['openxml', '<!--kuraa-contents-->'],
  pdf: ['typst', '// kuraa-contents'],
};
/** The contents as pandoc's templates write them. */
const CONTENTS: Record<keyof typeof HERE, RegExp> = {
  html: /<nav id="TOC"[\s\S]*?<\/nav>\s*/,
  docx: /<w:sdt><w:sdtPr><w:docPartObj><w:docPartGallery w:val="Table of Contents" \/>[\s\S]*?<\/w:sdt>\s*/,
  pdf: /#outline\(\n {2}title: auto,\n[^)]*\);\n/,
};
/** A page's end in Word, as a paragraph. */
export const WORD_BREAK = '<w:p><w:r><w:br w:type="page" /></w:r></w:p>';
const PAGE_BREAK = {
  docx: raw('openxml', WORD_BREAK),
  pdf: raw('typst', '#pagebreak()'),
};

/** The front matter put first in the tree, laid out for the format; whether there is any. The last change to the tree. */
export function placeFrontMatter(tree: { meta?: Record<string, unknown>; blocks?: Block[] }, format: LayoutFormat): boolean {
  const all = tree.blocks ?? [];
  const front = all.filter(isFront);
  if (!front.length) return false;
  const text = all.filter((b) => !isFront(b));
  if (format === 'epub') {
    // pandoc begins a chapter at each heading of the first level: an empty one for each, taken out of the file after. A
    // text that begins with no heading is given the book's title as one, as pandoc gives it where nothing is before it.
    const begins = text[0]?.t === 'Header' || (text[0]?.t === 'Div' && (text[0].c as [Attr, Block[]])[1][0]?.t === 'Header');
    const title = (tree.meta?.title as { c?: unknown } | undefined)?.c;
    tree.blocks = [
      ...front.flatMap((b) => {
        const [[id], blocks] = b.c as [Attr, Block[]];
        return [{ t: 'Header', c: [1, [id, [FRONT_MATTER, 'unnumbered', 'unlisted'], []], []] }, ...blocks];
      }),
      ...(begins || !text.length ? [] : [{ t: 'Header', c: [1, ['', ['unnumbered'], []], Array.isArray(title) ? title : []] }]),
      ...text,
    ];
    return true;
  }
  const page = format === 'html' ? null : PAGE_BREAK[format];
  tree.blocks = [
    ...front.flatMap((b) => {
      if (page) return [page, b];
      const [attr, blocks] = b.c as [Attr, Block[]];
      return [{ t: 'Div', c: [[attr[0], attr[1], [...attr[2], ['style', 'margin:4em 0;break-before:page;break-after:page']]], blocks] }];
    }),
    ...(page ? [page] : []),
    raw(...HERE[format]),
    ...text,
  ];
  return true;
}

/** What pandoc wrote (a page, Typst's text, Word's document.xml) with its contents after the front matter. */
export function contentsAfterFrontMatter(written: string, format: keyof typeof HERE): string {
  const [, here] = HERE[format];
  if (!written.includes(here)) return written;
  const contents = CONTENTS[format].exec(written)?.[0] ?? '';
  return written.replace(contents, '').replace(here, () => contents);
}

/** An EPUB with its front matter's chapters before its contents in the order it is read in, without their empty headings. */
export function epubFrontMatter(bytes: Uint8Array): Uint8Array {
  const files = unzipSync(bytes);
  const opf = 'EPUB/content.opf';
  let said = strFromU8(files[opf]!);
  const moved: string[] = [];
  for (const name of Object.keys(files).filter((n) => /^EPUB\/text\/ch\d+\.xhtml$/.test(n)).sort()) {
    const chapter = strFromU8(files[name]!);
    if (!new RegExp(`<section [^>]*class="[^"]*\\b${FRONT_MATTER}\\b`).test(chapter)) continue;
    files[name] = strToU8(chapter.replace(/<h1[^>]*><\/h1>\s*/, '').replace('<body epub:type="bodymatter">', '<body epub:type="frontmatter">'));
    const id = new RegExp(`<item id="([^"]+)" href="${name.slice('EPUB/'.length)}"`).exec(said)?.[1];
    const place = id && new RegExp(`\\s*<itemref idref="${id}"[^>]*/>`).exec(said)?.[0];
    if (!place) continue;
    said = said.replace(place, '');
    moved.push(place);
  }
  files[opf] = strToU8(said.replace(/\s*<itemref idref="nav"/, (nav) => moved.join('') + nav));
  return zipEpub(files);
}

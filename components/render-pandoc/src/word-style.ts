// A Word file given its export style's settings (0471, step 2), where no Word template is named: the parts of the file
// pandoc wrote (word/styles.xml, word/document.xml, its relationships and content types) changed as Word reads them,
// as 0439's looks already change its styles.
//
//   mainfont         the fonts the styles take from the file's theme (its body and heading fonts) named instead
//   monofont         the code's (Verbatim Char)
//   fontsize         the text's size; every other size the styles give scaled with it, as pandoc's are for 12pt
//   linestretch      the lines' spacing (auto, a multiple of a single line)
//   papersize        the page's size, for the sizes Typst names that Word has
//   margin           the page's margins (a side not given, Word's inch)
//   columns          the text's columns
//   page-numbering   page numbers in a footer, centred, as Typst's pattern says (1, i, I, a, A; `1 / 1` the count too)
//
// Word is given each font by name alone: it is not embedded.
import type { StyleSettings } from './style.js';

/** Word's measure: twentieths of a point. */
const TWIPS: Record<string, number> = { pt: 20, in: 1440, cm: 1440 / 2.54, mm: 144 / 2.54 };
const twips = (length: string): number | null => {
  const m = /^(\d+(?:\.\d+)?)(pt|mm|cm|in)$/.exec(length);
  return m ? Math.round(Number(m[1]) * TWIPS[m[2]!]!) : null;
};

/** Paper sizes Typst names that Word is given, in twips (width, height). */
const PAPER: Record<string, [number, number]> = {
  'a3': [16838, 23811], 'a4': [11906, 16838], 'a5': [8391, 11906], 'a6': [5953, 8391],
  'iso-b5': [9978, 14173], 'jis-b5': [10319, 14571],
  'us-letter': [12240, 15840], 'us-legal': [12240, 20160], 'us-executive': [10440, 15120],
};

/** A name in an attribute. */
const attr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** One style's element in styles.xml (by its id) changed by `fn`; the rest as it was. */
function inStyle(xml: string, id: string, fn: (style: string) => string): string {
  return xml.replace(new RegExp(`<w:style [^>]*w:styleId="${id}"[^>]*>[\\s\\S]*?</w:style>`), fn);
}

/** word/styles.xml with the style's fonts, sizes and spacing. */
export function styleWordStyles(xml: string, s: StyleSettings): string {
  let out = xml;
  if (s.mainfont) {
    // Every font taken from the theme (its body's, minor, and its headings', major), for Latin text: named instead,
    // the theme's kept for East Asian and complex scripts, which a Latin face may not have.
    const name = attr(s.mainfont);
    out = out.replace(/<w:rFonts\b([^>]*?)\s*\/>/g, (whole, attrs: string) => {
      if (!/w:(asciiTheme|hAnsiTheme|eastAsiaTheme|cstheme)=/.test(attrs) || /w:ascii="/.test(attrs)) return whole;
      const kept = attrs.replace(/\s*w:(asciiTheme|hAnsiTheme)="[^"]*"/g, '');
      return `<w:rFonts w:ascii="${name}" w:hAnsi="${name}"${kept} />`;
    });
  }
  if (s.monofont) {
    const name = attr(s.monofont);
    out = inStyle(out, 'VerbatimChar', (st) => (/<w:rFonts\b/.test(st)
      ? st.replace(/<w:rFonts\b[^>]*\/>/, `<w:rFonts w:ascii="${name}" w:hAnsi="${name}" />`)
      : st.replace(/<w:rPr>/, `<w:rPr><w:rFonts w:ascii="${name}" w:hAnsi="${name}" />`)));
  }
  if (s.fontsize) {
    // pandoc's sizes are for 12pt text (its default's 24 half-points): each scaled to the style's.
    const by = s.fontsize / 12;
    out = out.replace(/<w:(sz|szCs) w:val="(\d+)"/g, (_, tag: string, v: string) => `<w:${tag} w:val="${Math.max(2, Math.round(Number(v) * by))}"`);
  }
  if (s.linestretch) {
    const line = `w:line="${Math.round(240 * s.linestretch)}" w:lineRule="auto"`;
    out = out.replace(/<w:pPrDefault>([\s\S]*?)<\/w:pPrDefault>/, (whole, inner: string) => {
      if (/<w:spacing\b/.test(inner)) return whole.replace(/<w:spacing\b([^>]*?)\s*\/>/, (_, a: string) => `<w:spacing${a.replace(/\s*w:(line|lineRule)="[^"]*"/g, '')} ${line} />`);
      if (/<w:pPr>/.test(inner)) return whole.replace('<w:pPr>', `<w:pPr><w:spacing ${line} />`);
      return `<w:pPrDefault><w:pPr><w:spacing ${line} /></w:pPr></w:pPrDefault>`;
    });
  }
  return out;
}

/** Typst's numbering pattern as Word's fields: its first counter the page's number, a second the number of pages. */
function pageNumberRuns(pattern: string): string {
  const FORMAT: Record<string, string> = { '1': '', 'i': ' \\* roman', 'I': ' \\* ROMAN', 'a': ' \\* alphabetic', 'A': ' \\* ALPHABETIC' };
  const run = (text: string) => (text ? `<w:r><w:t xml:space="preserve">${attr(text)}</w:t></w:r>` : '');
  let runs = '';
  let text = '';
  let counters = 0;
  for (const ch of pattern) {
    if (ch in FORMAT && counters < 2) {
      runs += run(text);
      text = '';
      const field = counters === 0 ? 'PAGE' : 'NUMPAGES';
      runs += `<w:fldSimple w:instr=" ${field}${FORMAT[ch]} "><w:r><w:t>1</w:t></w:r></w:fldSimple>`;
      counters++;
    } else text += ch;
  }
  return runs + run(text);
}

/** The footer's part, its name and relationship's id: names pandoc never gives. */
export const FOOTER_PART = 'word/footer-kuraa.xml';
const FOOTER_ID = 'rIdKuraaFooter';

/**
 * The page as the style has it, in word/document.xml's last section (the body's): its size, margins and columns, and a
 * footer of page numbers, whose part (FOOTER_PART) is `footer`; what Word is not given, in `left`.
 */
export function styleWordPage(document: string, s: StyleSettings): { document: string; footer: string | null; left: string[] } {
  const left: string[] = [];
  const parts: string[] = [];
  if (s.papersize) {
    const size = PAPER[s.papersize];
    if (size) parts.push(`<w:pgSz w:w="${size[0]}" w:h="${size[1]}" />`);
    else left.push(`papersize ${s.papersize}, which Word is not given (${Object.keys(PAPER).join(', ')})`);
  }
  if (s.margin) {
    const m = s.margin;
    const side = (a: string | undefined, b: string | undefined) => twips(a ?? b ?? '') ?? 1440;
    parts.push(`<w:pgMar w:top="${side(m.top, m.y)}" w:right="${side(m.right, m.x)}" w:bottom="${side(m.bottom, m.y)}" w:left="${side(m.left, m.x)}" w:header="720" w:footer="720" w:gutter="0" />`);
  }
  if (s.columns && s.columns > 1) parts.push(`<w:cols w:num="${s.columns}" w:space="720" />`);
  const footer = s.pageNumbering
    ? '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
      + `<w:p><w:pPr><w:jc w:val="center" /></w:pPr>${pageNumberRuns(s.pageNumbering)}</w:p></w:ftr>`
    : null;
  if (!parts.length && !footer) return { document, footer: null, left };
  const at = document.lastIndexOf('<w:sectPr');
  const reference = footer ? `<w:footerReference w:type="default" r:id="${FOOTER_ID}" />` : '';
  if (at < 0) {
    // No section: one at the body's end, as Word reads the last.
    return { document: document.replace(/<\/w:body>/, `<w:sectPr>${reference}${parts.join('')}</w:sectPr></w:body>`), footer, left };
  }
  const end = document.indexOf('</w:sectPr>', at);
  const open = document.indexOf('>', at) + 1;
  let inner = document.slice(open, end).replace(/<w:(pgSz|pgMar|cols)\b[^>]*\/>/g, '');
  if (footer) inner = inner.replace(/<w:footerReference\b[^>]*w:type="default"[^>]*\/>/g, '');
  // In the order Word's schema has them: its references first, then notes' and the section's kind, then its size,
  // margins and columns.
  const after = /^(\s*(?:<w:(?:headerReference|footerReference)\b[^>]*\/>\s*)*(?:<w:footnotePr>[\s\S]*?<\/w:footnotePr>\s*)?(?:<w:endnotePr>[\s\S]*?<\/w:endnotePr>\s*)?(?:<w:type\b[^>]*\/>\s*)?)/.exec(inner)?.[1] ?? '';
  const refs = /^\s*(?:<w:(?:headerReference|footerReference)\b[^>]*\/>\s*)*/.exec(after)?.[0] ?? '';
  inner = `${reference}${refs}${after.slice(refs.length)}${parts.join('')}${inner.slice(after.length)}`;
  return { document: document.slice(0, open) + inner + document.slice(end), footer, left };
}

/** The document's relationships with the footer's added. */
export const withFooterRelationship = (rels: string): string => (rels.includes(`Id="${FOOTER_ID}"`) ? rels
  : rels.replace('</Relationships>', `<Relationship Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Id="${FOOTER_ID}" Target="${FOOTER_PART.slice('word/'.length)}" /></Relationships>`));

/** The package's content types with the footer's added. */
export const withFooterType = (types: string): string => (types.includes(`/${FOOTER_PART}`) ? types
  : types.replace('</Types>', `<Override PartName="/${FOOTER_PART}" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml" /></Types>`));

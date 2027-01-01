// A Pandoc document's header fields (its YAML front matter), read and set by
// name (0096, 0123): the type's `header`, for what reads or changes fields of a
// document that may not be open (a corkboard's synopsis, an outline's status,
// a document's details and target). Setting fields changes only those named;
// the rest of the header (comments, order, how each is written) and the
// document after it stay as they were.
import { Document, isMap, isScalar, parseDocument } from 'yaml';
import type { Node as PMNode, Schema } from 'prosemirror-model';
import { bibliographyPaths, formerFieldName, type DocumentHeader, type DocumentHeaderBlock, type DocumentHeaderFields, type HeaderField, type HeaderWords } from '@kuraa-writer/format-kit';
import { pandocTitle, withTitle } from './title.js';
import { fieldsRead } from './fields.js';
import { inMarkup, quoteFor, quotesFor } from './quotes.js';

const HEADER = /^(\uFEFF?)---[ \t]*\r?\n([\s\S]*?)(\r?\n)(---|\.\.\.)([ \t]*)(?:\r?\n|$)/;

/** A copy of what was read, for whoever asked: what is kept is never handed out, as a reader may change what it gets. */
function copied<T>(v: T): T {
  if (Array.isArray(v)) return v.map(copied) as T;
  if (v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, copied(x)])) as T;
  return v;
}

/** A document's header as YAML, as written, and where in the text it begins; null where there is none. */
export function headerText(text: string): { yaml: string; at: number } | null {
  const m = HEADER.exec(text);
  return m ? { yaml: m[2]!, at: m[0].indexOf('\n') + 1 } : null;
}

/** The fields in a header's text, or null where they cannot be read as fields. */
function readFields(text: string): Record<string, unknown> | null {
  const m = HEADER.exec(text);
  if (!m) return {};
  return copied(fieldsRead(m[2]!));
}

/**
 * A document's text with header fields set: undefined, null, '' or [] takes
 * one away. A header is made where there is none (and it gains a field); one
 * left with no fields goes. Throws where the header there does not parse, as
 * YAML fields, rather than write over it.
 */
export function withHeaderFields(text: string, fields: Record<string, unknown>): string {
  const m = HEADER.exec(text);
  const yaml = m ? m[2]! : '';
  const parsed = parseDocument(yaml);
  if (parsed.errors.length) throw new Error(`The document's header is not valid YAML: ${parsed.errors[0]!.message.split('\n')[0]}`);
  if (parsed.contents !== null && !isMap(parsed.contents)) throw new Error('The document’s header is not a set of fields');
  const doc = parsed.contents ? parsed : new Document({});
  const gone = (value: unknown) => value === undefined || value === null || value === '' || (Array.isArray(value) && !value.length);
  // A field Kuraa keeps for itself written by its name now, its name before 0207 taken away (`writingFields`): renamed
  // where it is, so the header reads as it did.
  const done = new Set<string>();
  for (const [key, value] of Object.entries(fields)) {
    const former = formerFieldName(key);
    if (!former || gone(value) || !(former in fields) || !gone(fields[former]) || doc.has(key) || !isMap(doc.contents)) continue;
    const pair = doc.contents.items.find((p) => (isScalar(p.key) ? p.key.value : p.key) === former);
    if (!pair) continue;
    pair.key = doc.createNode(key);
    pair.value = doc.createNode(value);
    done.add(key).add(former);
  }
  for (const [key, value] of Object.entries(fields)) {
    if (done.has(key)) continue;
    if (gone(value)) doc.delete(key);
    else doc.set(key, value);
  }
  const map = doc.contents;
  const empty = !map || (isMap(map) && map.items.length === 0);
  const body = m ? text.slice(m[0].length) : text;
  if (empty) return m ? body.replace(/^\r?\n/, '') : text;
  const eol = m?.[3] ?? '\n';
  const head = doc.toString({ lineWidth: 0 }).replace(/\n$/, '').replace(/\n/g, eol);
  return `${m?.[1] ?? ''}---${eol}${head}${eol}${m?.[4] ?? '---'}${m?.[5] ?? ''}${eol}${m ? body : `${eol}${body}`}`;
}

/** A document's text after its header, the blank lines after it taken away; the whole text where there is none. */
export function headerBody(text: string): string {
  const m = HEADER.exec(text);
  return (m ? text.slice(m[0].length) : text).replace(/^\s*\n/, '');
}

/** A document's text with this body after its header (kept as written), a blank line between; the body alone where there is none. */
export function withHeaderBody(text: string, body: string): string {
  const m = HEADER.exec(text);
  if (!m) return body;
  const head = m[0].endsWith('\n') ? m[0] : `${m[0]}${m[3]}`;
  return `${head}${m[3]}${body}`;
}

export const pandocHeader: DocumentHeaderFields = {
  read: readFields,
  recall(text, fields) {
    const m = HEADER.exec(text);
    if (m) fieldsRead.take(m[2]!, fields);
  },
  write: withHeaderFields,
  body: headerBody,
  withBody: withHeaderBody,
};

// ── The one header (0428 §2, format 3.4) ─────────────────────────────────────────────────────────────────────────
//
// The type's header as every reader of a header will use it: its fields in the text (above), its title, the block that
// holds it in the document (`front_matter`, its YAML without the `---` lines), and what its fields mean (Pandoc's own
// metadata and the template variables people most often set, what Document settings offers to add). The core and the
// features read the title and the block from here (0428 step 2), and the editor writes through them from step 3; what
// each writes is what the editor's header code writes today, byte for byte (test/header-recorded.test.ts).

const TITLE = 'Title and authors';
const LANGUAGE = 'Language';
const CITATIONS = 'Citations';
const CONTENTS = 'Contents and numbering';
const PDF = 'Page and fonts (PDF)';
const HTML = 'Web page (HTML)';
const SLIDES = 'Slides';
const INCLUDES = 'Raw additions';

export const pandocHeaderFields: HeaderField[] = [
  { key: 'title', label: 'Title', group: TITLE, kind: 'text' },
  { key: 'subtitle', label: 'Subtitle', group: TITLE, kind: 'text' },
  { key: 'author', label: 'Authors', description: 'One per line.', group: TITLE, kind: 'list' },
  { key: 'date', label: 'Date', description: 'Written as you want it shown.', group: TITLE, kind: 'date' },
  { key: 'abstract', label: 'Abstract', group: TITLE, kind: 'paragraph' },
  { key: 'abstract-title', label: 'Abstract heading', description: 'Instead of “Abstract”.', group: TITLE, kind: 'text' },
  { key: 'keywords', label: 'Keywords', description: 'Stored in the PDF, HTML, EPUB or Word file’s properties.', group: TITLE, kind: 'list' },
  { key: 'subject', label: 'Subject', description: 'Stored in the file’s properties.', group: TITLE, kind: 'text' },
  { key: 'description', label: 'Description', description: 'Stored in the file’s properties.', group: TITLE, kind: 'paragraph' },
  { key: 'category', label: 'Category', description: 'Stored in the Word file’s properties.', group: TITLE, kind: 'text' },
  { key: 'thanks', label: 'Thanks', description: 'A footnote on the title (PDF).', group: TITLE, kind: 'text' },

  { key: 'lang', label: 'Language', description: 'For hyphenation, quotation marks and spell checking in the output.', group: LANGUAGE, kind: 'text', choices: ['en', 'en-US', 'en-GB', 'de', 'de-DE', 'fr', 'fr-FR', 'es', 'it', 'nl', 'pt', 'pt-BR', 'sv', 'da', 'nb', 'fi', 'pl', 'ru', 'ja', 'zh', 'ko', 'ar', 'he'] },
  { key: 'dir', label: 'Text direction', description: 'ltr or rtl.', group: LANGUAGE, kind: 'text', choices: ['ltr', 'rtl'] },

  { key: 'bibliography', label: 'Bibliography files', description: 'BibTeX, CSL JSON or other bibliography files, relative to this one.', group: CITATIONS, kind: 'list', choices: ['references.bib'] },
  { key: 'csl', label: 'Citation style', description: 'A CSL style file or its URL; Chicago author-date if not set.', group: CITATIONS, kind: 'text', choices: ['apa.csl', 'chicago-note-bibliography.csl', 'ieee.csl', 'nature.csl'] },
  { key: 'link-citations', label: 'Link citations', description: 'Citations link to their entry in the bibliography.', group: CITATIONS, kind: 'boolean' },
  { key: 'link-bibliography', label: 'Link bibliography', description: 'DOIs and URLs in the bibliography are links.', group: CITATIONS, kind: 'boolean' },
  { key: 'reference-section-title', label: 'Bibliography heading', description: 'A heading put above the bibliography.', group: CITATIONS, kind: 'text', choices: ['References', 'Bibliography', 'Works cited'] },
  { key: 'nocite', label: 'Also list', description: 'Entries listed though not cited: @key @key, or @* for every entry.', group: CITATIONS, kind: 'text', choices: ['@*'] },
  { key: 'suppress-bibliography', label: 'No bibliography', description: 'Format citations but leave out the bibliography.', group: CITATIONS, kind: 'boolean' },
  { key: 'notes-after-punctuation', label: 'Notes after punctuation', description: 'In note styles, a footnote mark goes after a following comma or full stop.', group: CITATIONS, kind: 'boolean', initial: false },

  { key: 'toc', label: 'Table of contents', description: 'In PDF output. (Elsewhere, Pandoc’s --toc.)', group: CONTENTS, kind: 'boolean' },
  { key: 'toc-title', label: 'Contents heading', description: 'Instead of “Contents”.', group: CONTENTS, kind: 'text' },
  { key: 'toc-depth', label: 'Contents depth', description: 'How many heading levels the contents list.', group: CONTENTS, kind: 'number', initial: 3 },
  { key: 'numbersections', label: 'Number sections', description: 'In PDF output. (Elsewhere, Pandoc’s --number-sections.)', group: CONTENTS, kind: 'boolean' },
  { key: 'secnumdepth', label: 'Numbering depth', description: 'How many heading levels are numbered (PDF).', group: CONTENTS, kind: 'number', initial: 3 },
  { key: 'lof', label: 'List of figures', description: 'In PDF output.', group: CONTENTS, kind: 'boolean' },
  { key: 'lot', label: 'List of tables', description: 'In PDF output.', group: CONTENTS, kind: 'boolean' },

  { key: 'documentclass', label: 'Document class', description: 'The LaTeX class: the overall look of a PDF.', group: PDF, kind: 'text', choices: ['article', 'report', 'book', 'memoir', 'scrartcl', 'scrreprt', 'scrbook'] },
  { key: 'classoption', label: 'Class options', group: PDF, kind: 'list', choices: ['oneside', 'twoside', 'twocolumn', 'landscape'] },
  { key: 'papersize', label: 'Paper size', group: PDF, kind: 'text', choices: ['a4', 'letter', 'a5', 'legal'] },
  { key: 'geometry', label: 'Margins', description: 'Options for the geometry package, one per line.', group: PDF, kind: 'list', choices: ['margin=1in', 'margin=2.5cm', 'left=3cm', 'right=3cm', 'top=2cm', 'bottom=2cm'] },
  { key: 'fontsize', label: 'Font size', group: PDF, kind: 'text', choices: ['10pt', '11pt', '12pt'] },
  { key: 'mainfont', label: 'Main font', description: 'A font installed on the computer that makes the PDF (XeLaTeX or LuaLaTeX).', group: PDF, kind: 'text' },
  { key: 'sansfont', label: 'Sans-serif font', group: PDF, kind: 'text' },
  { key: 'monofont', label: 'Monospace font', group: PDF, kind: 'text' },
  { key: 'mathfont', label: 'Maths font', group: PDF, kind: 'text' },
  { key: 'fontfamily', label: 'Font package', description: 'A LaTeX font package (pdfLaTeX).', group: PDF, kind: 'text', choices: ['lmodern', 'libertinus', 'mathpazo', 'times', 'charter'] },
  { key: 'linestretch', label: 'Line spacing', description: '1.25 for a little more, 2 for double.', group: PDF, kind: 'number', initial: 1.25 },
  { key: 'indent', label: 'Indent paragraphs', description: 'Instead of a space between them.', group: PDF, kind: 'boolean' },
  { key: 'pagestyle', label: 'Page style', group: PDF, kind: 'text', choices: ['plain', 'empty', 'headings'] },
  { key: 'colorlinks', label: 'Coloured links', group: PDF, kind: 'boolean' },
  { key: 'linkcolor', label: 'Link colour', description: 'Also for HTML.', group: PDF, kind: 'text', choices: ['blue', 'red', 'teal', 'magenta'] },
  { key: 'urlcolor', label: 'URL colour', group: PDF, kind: 'text', choices: ['blue', 'red', 'teal', 'magenta'] },
  { key: 'citecolor', label: 'Citation colour', group: PDF, kind: 'text', choices: ['blue', 'red', 'teal', 'magenta'] },
  { key: 'links-as-notes', label: 'Links as footnotes', description: 'Print each link’s address in a footnote.', group: PDF, kind: 'boolean' },

  { key: 'document-css', label: 'Pandoc’s styles', description: 'Use Pandoc’s built-in CSS even with a stylesheet of your own.', group: HTML, kind: 'boolean' },
  { key: 'css', label: 'Stylesheets', description: 'CSS files, relative to this one.', group: HTML, kind: 'list' },
  { key: 'maxwidth', label: 'Maximum width', group: HTML, kind: 'text', choices: ['36em', '48em', '60em'] },
  { key: 'backgroundcolor', label: 'Background colour', group: HTML, kind: 'text' },
  { key: 'fontcolor', label: 'Text colour', group: HTML, kind: 'text' },
  { key: 'monobackgroundcolor', label: 'Code background', group: HTML, kind: 'text' },

  { key: 'theme', label: 'Theme', description: 'For Beamer or reveal.js slides.', group: SLIDES, kind: 'text', choices: ['default', 'metropolis', 'Madrid', 'Warsaw', 'black', 'white', 'moon', 'serif'] },
  { key: 'colortheme', label: 'Colour theme', description: 'Beamer.', group: SLIDES, kind: 'text', choices: ['default', 'beaver', 'dolphin', 'seahorse', 'whale'] },
  { key: 'aspectratio', label: 'Aspect ratio', description: 'Beamer: 169 for 16:9, 43 for 4:3.', group: SLIDES, kind: 'text', choices: ['169', '1610', '43'] },
  { key: 'institute', label: 'Institutes', description: 'Beamer.', group: SLIDES, kind: 'list' },

  { key: 'header-includes', label: 'Header includes', description: 'Raw LaTeX or HTML added to the output’s preamble, one per line.', group: INCLUDES, kind: 'list' },
  { key: 'include-before', label: 'Before the text', description: 'Raw content put before the document’s text.', group: INCLUDES, kind: 'list' },
  { key: 'include-after', label: 'After the text', description: 'Raw content put after the document’s text.', group: INCLUDES, kind: 'list' },
];

/** Pandoc's fields, with a type's own after them (one with the same key replaces Pandoc's). */
export function headerFieldsWith(extra: HeaderField[] = []): HeaderField[] {
  const keys = new Set(extra.map((f) => f.key));
  return [...pandocHeaderFields.filter((f) => !keys.has(f.key)), ...extra];
}

/** What Document settings says of a Pandoc header (1008): "header", and what Pandoc reads. */
export const pandocHeaderWords: HeaderWords = {
  title: 'Header',
  about: 'what Pandoc reads from the top of the file',
  empty: 'This document has no header yet.',
  emptyAbout: 'The title, authors, date, bibliography and export settings.',
  customAbout: 'A field of your own. Pandoc passes it to templates and filters.',
  yamlLabel: 'Header as YAML',
  discardAsk: 'The header is not valid, so your changes can’t be saved. Discard them?',
  changedMeanwhile: 'Someone changed the header meanwhile. Saving changes only your fields.',
  overwriteAsk: 'Someone changed the header meanwhile. Save yours over theirs?',
  byHand: 'Options for Pandoc',
  byHandAbout: 'For when you render this document yourself. Run Pandoc in the document’s folder with these, and it finds the works you cite from your libraries.',
};

/** The block that holds a Pandoc header: its first block, `front_matter`. */
export const HEADER_NODE = 'front_matter';

/** The header's YAML, its `---` lines put round it, for what reads and writes a header in a text. */
const asText = (yaml: string | null) => (yaml === null ? '' : `---\n${yaml}\n---\n`);

/** The header block of a type of this schema (`DocumentHeader.block`). */
export function pandocHeaderBlock(schema: Schema): DocumentHeaderBlock {
  const type = schema.nodes[HEADER_NODE];
  if (!type) throw new Error(`A Pandoc type's schema has no ${HEADER_NODE}`);
  const is = (node: PMNode) => node.type === type;
  return {
    is,
    read: (node) => (is(node) ? readFields(asText(node.textContent)) : null),
    write(node, fields) {
      const yaml = node && is(node) ? node.textContent : null;
      const written = withHeaderFields(asText(yaml), fields);
      return /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(written)?.[1] ?? null;
    },
    title: (node, title) => withTitle(node && is(node) ? node.textContent : '', title.replace(/\s+/g, ' ').trim()),
    // A quotation mark or an apostrophe typed in the title, as the text's smart punctuation makes it (0902): the title
    // had none, so a title closed a quotation with a straight mark.
    typed: (before, typed, language) => ((typed === '"' || typed === "'") && !inMarkup(before) ? quoteFor(typed, before, quotesFor(language)) : null),
    make: (text) => type.create(null, text ? schema.text(text) : null),
  };
}

/** A word as a shell reads it back: quoted where it has more than plain characters. */
const shellWord = (word: string) => (/^[\w./@%+:~-]+$/.test(word) ? word : `'${word.replace(/'/g, `'\\''`)}'`);

/** A Pandoc type's whole header (`DocumentType.header`), for its schema, with its own fields after Pandoc's. */
export function pandocHeaderOf(schema: Schema, extra: HeaderField[] = []): DocumentHeader {
  return {
    ...pandocHeader,
    title: { field: 'title', ...pandocTitle },
    block: pandocHeaderBlock(schema),
    fields: headerFieldsWith(extra),
    // Every document has a title: the sidebar shows it, and filenames are made from it.
    required: ['title'],
    words: pandocHeaderWords,
    // The header's own files after the workspace's, as Kuraa's renders give them (a key both hold is the header's file's):
    // named on the command line, a bibliography takes the place of the header's.
    byHand: (fields, bibliography) => ['--citeproc', ...[bibliography, ...bibliographyPaths(fields)].map((p) => `--bibliography=${shellWord(p)}`)].join(' '),
  };
}

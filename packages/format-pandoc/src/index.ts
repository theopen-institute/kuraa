import { Schema, type MarkSpec, type NodeSpec } from 'prosemirror-model';
import type { DocumentOutline, DocumentSemantics, DocumentType, FileIcon, HeaderField, NodeViewHint } from '@kuraa-writer/kernel';
import { pandocMarks, pandocNodes } from './schema.js';
import { createParser, type ParseHooks } from './parse.js';
import { createSerializer, type SerializeHooks } from './serialize.js';
import { pandocTitle } from './title.js';
import { countConflicts, createMerge } from './merge.js';
import { pandocReferences } from './references.js';
import { pandocHeaderOf } from './header.js';
import { markdownProse } from './prose.js';
import { pandocLinks, pandocSemantics } from './semantics.js';

export { DOC_SCHEME, DOCUMENT_ID, documentIdOf, documentLinkOf, HEADING_ANCHOR, pandocMarks, pandocNodes, safeUrl } from './schema.js';
export { parseFragment, type MdNode, type ParseContext, type ParseHooks } from './parse.js';
export { pandocTitle } from './title.js';
export { pandocReferences } from './references.js';
export { headerBody, headerFieldsWith, pandocHeader, pandocHeaderBlock, pandocHeaderFields, pandocHeaderOf, withHeaderBody, withHeaderFields } from './header.js';
export { fenceLanguage, pandocLinks, pandocSemantics } from './semantics.js';
export { markdownProse, markdownWords } from './prose.js';
export { conflictBlock, countConflicts, createMerge, isConflictAttrs, isOriginalAttrs, isVersionAttrs } from './merge.js';
export { CITATION_KEY, citeKey, readCitation, type Citation, type CitationItem } from './citations.js';
export { authorsShort, bibliographyPaths, entryLabel, headerReferences, headerWithBibliography, readBibliography, readBibtex, readCslJson, readCslYaml, type BibEntry } from './bibliography.js';
export { escapeText, escapeLineStarts, prefixLines, preserve, type SerializeContext, type SerializeHooks } from './serialize.js';

/**
 * The extension point other markdown-family types build on. Every field is
 * general: nothing here knows about any particular dialect built on top.
 */
export interface PandocExtension {
  id: string;
  version: number;
  label: string;
  priority?: number;
  match(path: string, head: string): boolean;
  /** Extensions for new files, the usual one first. */
  extensions?: string[];
  /** Added after the Pandoc nodes. A spec with an existing name replaces it. */
  nodes?: Record<string, NodeSpec>;
  marks?: Record<string, MarkSpec>;
  parse?: ParseHooks;
  serialize?: SerializeHooks;
  nodeViews?: Record<string, NodeViewHint>;
  /** Its files' icon; a document page if not given. */
  icon?: FileIcon;
  /** What its own nodes mean (0428 §3): each reader asked first, Pandoc's where it answers null (format 3.4). */
  semantics?: DocumentSemantics;
  /** Header fields of its own, after Pandoc's (one with the same key replaces Pandoc's): its header's `fields` (0428 §2). */
  headerFields?: HeaderField[];
}

/** A page with a folded corner and lines of text. */
export const DOCUMENT_ICON: FileIcon = {
  paths: ['M4 1.5h5.5l3 3v10H4z', 'M9.5 1.5v3h3', 'M6 7.5h4.5', 'M6 9.5h4.5', 'M6 11.5h3'],
};

/**
 * Part of a room's name (and its seed): a client or device of another version
 * never joins its rooms. 3: marks on what is not text (an image, maths, a
 * citation) go through rooms, so a room made before, without them, is not resumed.
 * 4: a grid table the editor can hold is a table (its cells' lines, its
 * columns' widths), not raw text, so merges of one differ (0102).
 * 5: display math that is not a block of its own (`$$\begin{aligned}`, `$$ x $$`)
 * is math within its paragraph, and no longer takes in the rest of the file (0136).
 * 6: a table's cells have prosemirror-tables' spans (always 1), and a pipe table's
 * short rows are read as wide as the rest (0159).
 * 7: a link to a document by its id, `<doc:k7f3q2>`, is an element of its own (0182).
 * 8: and `[doc:k7f3q2](doc:k7f3q2)`, which every Markdown reads as a link, its form kept (0182).
 * 9: and to a heading in it, `doc:k7f3q2#the-harbour` (0182).
 */
export const PANDOC_VERSION = 9;

export const pandocNodeViews: Record<string, NodeViewHint> = {
  code_block: { kind: 'code', languageAttr: 'info' },
  front_matter: { kind: 'code', language: 'yaml', header: { attr: '', prefix: 'front matter' } },
  raw_block: { kind: 'code', language: 'markdown', header: { attr: '', prefix: 'raw' } },
  math_display: { kind: 'code', language: 'latex', header: { attr: '', prefix: 'math' } },
  raw_inline: { kind: 'atom', attr: 'text', className: 'raw-inline' },
  citation: { kind: 'atom', attr: 'text', className: 'citation' },
  math_inline: { kind: 'atom', attr: 'tex', className: 'math-inline', prefix: '$', suffix: '$' },
  // Footnotes, inline notes and their references are drawn by the editor module (./editor/notes.ts).
};

/** Pandoc's headings and its header (`DocumentType.outline`), for what reads documents of any type. */
export const pandocOutline: DocumentOutline = {
  heading: (node) => (node.type.name === 'heading' ? Number(node.attrs.level) || 1 : null),
  header: (node) => node.type.name === 'front_matter',
};

export function createPandocType(ext?: PandocExtension): DocumentType {
  const nodes: Record<string, NodeSpec> = { ...pandocNodes };
  // Keep `text` and the inline nodes after the block nodes, as ProseMirror prefers.
  for (const [name, spec] of Object.entries(ext?.nodes ?? {})) nodes[name] = spec;
  const marks: Record<string, MarkSpec> = { ...pandocMarks, ...(ext?.marks ?? {}) };
  const schema = new Schema({ nodes, marks });
  const parse = createParser(schema, ext?.parse ? [ext.parse] : []);
  const serialize = createSerializer(ext?.serialize ? [ext.serialize] : []);
  return {
    id: ext?.id ?? 'pandoc-markdown',
    version: ext ? ext.version : PANDOC_VERSION,
    label: ext?.label ?? 'Pandoc markdown',
    priority: ext?.priority ?? 0,
    match: ext?.match ?? ((path) => /\.(md|markdown)$/i.test(path)),
    extensions: ext?.extensions ?? (ext ? [] : ['.md', '.markdown']),
    // What New file makes; a type made from this one (R Markdown) is not.
    ...(ext ? {} : { defaultNew: true }),
    schema,
    parse,
    serialize,
    title: pandocTitle,
    prose: markdownProse,
    // The one header (0428 §2): its fields in the text, as before, and its title, block and fields' meaning.
    header: pandocHeaderOf(schema, ext?.headerFields),
    markdown: true,
    // Pandoc's Markdown is itself the interchange (0428 §4); so is a dialect built on it (R Markdown's chunks are
    // fenced blocks Pandoc reads).
    toPandoc: (text) => text,
    semantics: pandocSemantics(schema, ext?.semantics),
    merge: createMerge(parse),
    conflicts: countConflicts,
    references: pandocReferences,
    outline: pandocOutline,
    links: pandocLinks,
    icon: () => ext?.icon ?? DOCUMENT_ICON,
    editor: { nodeViews: { ...pandocNodeViews, ...(ext?.nodeViews ?? {}) } },
  };
}

export const pandocMarkdown: DocumentType = createPandocType();

import { Schema, type MarkSpec, type NodeSpec } from 'prosemirror-model';
import type { DocumentSemantics, DocumentType, FileIcon, HeaderField } from '@kuraa-writer/format-kit';
import { pandocMarks, pandocNodes } from './schema.js';
import { createParser, type ParseHooks } from './parse.js';
import { createSerializer, type SerializeHooks } from './serialize.js';
import { countConflicts, createMerge } from './merge.js';
import { pandocReferences } from './references.js';
import { pandocHeaderOf } from './header.js';
import { markdownProse } from './prose.js';
import { pandocSemantics } from './semantics.js';

export { DOC_SCHEME, documentIdOf, documentLinkOf, pandocMarks, pandocNodes, safeUrl } from './schema.js';
export { parseFragment, type MdNode, type ParseContext, type ParseHooks } from './parse.js';
export { pandocTitle } from './title.js';
export { pandocReferences } from './references.js';
export { headerBody, headerFieldsWith, pandocHeader, pandocHeaderBlock, pandocHeaderFields, pandocHeaderOf, pandocHeaderWords, withHeaderBody, withHeaderFields } from './header.js';
export { fenceLanguage, pandocLinks, pandocSemantics } from './semantics.js';
export { markdownProse, markdownWords } from './prose.js';
export { conflictBlock, countConflicts, createMerge, isConflictAttrs, isOriginalAttrs, isVersionAttrs } from './merge.js';
export { CITATION_KEY, citeKey, readCitation, type Citation, type CitationItem } from './citations.js';
export { authorsShort, bibliographyPaths, entryLabel, headerReferences, headerWithBibliography, readBibliography, readBibtex, readCslJson, readCslYaml, type BibEntry } from './bibliography.js';
export { escapeText, escapeLineStarts, prefixLines, preserve, type SerializeContext, type SerializeHooks } from './serialize.js';

/**
 * The extension point other markdown-family types build on (`format-pandoc.extension`, its contract's: 0428 §7). Every
 * field is general: nothing here knows about any particular dialect built on top. How its nodes look in the editor is
 * its editor's (`PandocEditorExtension.views`).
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
 * 10: display math with its label, `$$` … `$$ {#eq-x}`, is a block of math with its attributes (0501).
 * Opening `.qmd` too, Quarto's documents, which are Pandoc's Markdown (1158), is no version of its own: it adds no node,
 * mark or attribute, and another number would only keep devices from editing any document together.
 */
export const PANDOC_VERSION = 10;

/**
 * Its merge's own version (merge.ts), bumped where the merge changes and the schema does not (0428 §8): devices tell
 * each other a type's merge as `id@mergeVersion`, here its `version` and this. Every type built on Pandoc's merges by
 * it, so each says it with its own version.
 * 1: the header merged by its fields, not its lines (0247, as amended in 0513).
 * 2: an emptied document's blocks deleted, not changed; blocks both sides put in at one place both kept (0892).
 * 3: a passage in conflict changed again: its versions go on in it, no conflict within a conflict (1127).
 * 4: a block both put in that one side typed on in is one, the longer (1142).
 * 5: what a side typed in a conflict's original comes after the conflict; what is beside a conflict is merged apart (1160).
 * 6: a block both put in is one, though one side deleted or changed what is beside it (1161).
 * 7: a clash is split at a block both sides only typed on in (1164).
 */
const PANDOC_MERGE_VERSION = 7;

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
    mergeVersion: (ext ? ext.version : PANDOC_VERSION) * 100 + PANDOC_MERGE_VERSION,
    label: ext?.label ?? 'Pandoc markdown',
    priority: ext?.priority ?? 0,
    match: ext?.match ?? ((path) => /\.(md|markdown|qmd)$/i.test(path)),
    extensions: ext?.extensions ?? (ext ? [] : ['.md', '.markdown', '.qmd']),
    // What New file makes; a type made from this one (R Markdown) is not.
    ...(ext ? {} : { defaultNew: true }),
    schema,
    parse,
    serialize,
    prose: markdownProse,
    // The one header (0428 §2): its fields in the text, as before, and its title, block and fields' meaning.
    header: pandocHeaderOf(schema, ext?.headerFields),
    // Pandoc's Markdown is itself the interchange (0428 §4); so is a dialect built on it (R Markdown's chunks are
    // fenced blocks Pandoc reads).
    interchange: { pandoc: (text) => text },
    semantics: pandocSemantics(schema, ext?.semantics),
    merge: createMerge(parse),
    conflicts: countConflicts,
    references: pandocReferences,
    icon: () => ext?.icon ?? DOCUMENT_ICON,
  };
}

export const pandocMarkdown: DocumentType = createPandocType();

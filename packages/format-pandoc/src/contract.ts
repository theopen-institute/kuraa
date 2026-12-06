// format-pandoc's contract (0003, 0428 §7): its extension point, `format-pandoc.extension`, what other markdown-family
// formats build on (R Markdown). Published and shared, as 0426's H3 shares a component's contract: one copy, the
// provider's, so a type built on it parses, writes and merges with format-pandoc's own code, and a change to Pandoc's
// schema still changes the room key of every type built on it (its `version`, 0428 §8). Host and page: it imports
// `prosemirror-model` alone. What a type built on it does in the editor is its editor contract's
// (`@kuraa-writer/format-pandoc/editor-contract`, the page's).
export { createPandocType, pandocMarkdown, pandocMarks, PANDOC_VERSION, type PandocExtension } from './index.js';
export { readCitation, type Citation, type CitationItem } from './citations.js';
export type { ParseContext, ParseHooks, MdNode } from './parse.js';
export type { SerializeContext, SerializeHooks } from './serialize.js';

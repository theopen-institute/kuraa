// format-pandoc's contract (0426 H6, 0428 §7): what other components may use of @kuraa-writer/format-pandoc, imported
// by name and given by the host, one copy, the provider's. A citation's Markdown read (`readCitation`), for a component
// that turns citations into another form and back (references-zotero's notes). Plain functions and types, no framework,
// no state. The rest 0428 §7 puts here (`createPandocType`, `createPandocEditor`, `PandocExtension`,
// `PandocEditorExtension`) and its version (`pandoc.extension` 1.0) come with Format 4.0's major (0428 step 3); a type
// itself is asked of the core (`kuraa.formats`' `type('pandoc-markdown')`), not imported.
export { CITATION_KEY, citeKey, readCitation, type Citation, type CitationItem } from './citations.js';

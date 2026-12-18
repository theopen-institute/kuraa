// format-pandoc's contract (0003, 0426 H6, 0428 §7): what other components may use of @kuraa-writer/format-pandoc,
// imported by name and given by the host, one copy, the provider's. Its extension point, `format-pandoc.extension`, what
// other markdown-family formats build on (R Markdown), so a type built on it parses, writes and merges with
// format-pandoc's own code, and a change to Pandoc's schema still changes the room key of every type built on it (its
// `version`, 0428 §8); and a citation's Markdown read (`readCitation`), for a component that turns citations into
// another form and back (references-zotero's notes). And its point `format-pandoc.callouts` (0906): the callout kinds
// other components add (`CALLOUT_KINDS`), and the one reading of them, the editor's and Kuraa's renders' alike
// (`readCallouts`, `calloutClass`). Host and page: it imports `prosemirror-model` alone. A type itself
// is asked of the core (`kuraa.formats`' `type('pandoc-markdown')`), not imported. What a type built on it does in the
// editor is its editor contract's (`@kuraa-writer/format-pandoc/editor-contract`, the page's).
export { createPandocType, pandocMarkdown, pandocMarks, PANDOC_VERSION, type PandocExtension } from './index.js';
export { CITATION_KEY, citeKey, readCitation, type Citation, type CitationItem } from './citations.js';
export type { ParseContext, ParseHooks, MdNode } from './parse.js';
export type { SerializeContext, SerializeHooks } from './serialize.js';
export { BUILT_IN_CALLOUTS, CALLOUT_KINDS, CALLOUT_THEME_COLOURS, CALLOUTS, calloutClass, isCalloutColour, readCallouts, type CalloutIcon, type CalloutKind, type CalloutKinds, type CalloutPoint, type CalloutProblem, type Callouts, type ShownCallout } from './callouts.js';

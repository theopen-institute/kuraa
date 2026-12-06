// format-pandoc's editor contract (0003, 0428 §7): its extension point in the editor, what a type built on its contract
// (`@kuraa-writer/format-pandoc/contract`) does there: Pandoc's editor module with its own fences, keys, cues and nodes'
// looks (`createPandocEditor`). Published and shared with the page alone, at the same point (`format-pandoc.extension`):
// it imports ProseMirror's editor packages, which a host half never loads. The header's form and the Source view's look
// (`pandocPage`, Vue and CodeMirror) are not in it yet: R Markdown's page half takes them from format-pandoc's package
// until its seal (0426 step 6).
export { createPandocEditor, insertNode, pandocEditor, pandocViews, type PandocEditorExtension } from './editor/index.js';

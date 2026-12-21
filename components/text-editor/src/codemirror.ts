// What the editor draws with CodeMirror, in one module loaded when first wanted (codemirrorLater.ts, 0997): a code
// block's editor, the languages and their highlighter, and Lezer's parse trees for a source file's highlighting.
export { Compartment } from '@codemirror/state';
export { EditorView, keymap, drawSelection, lineNumbers } from '@codemirror/view';
export { defaultKeymap, indentWithTab } from '@codemirror/commands';
export { syntaxHighlighting } from '@codemirror/language';
export { TreeFragment } from '@lezer/common';
export { highlightTree } from '@lezer/highlight';
export { highlightedNames, highlighter, language, languagePending, languageSupport, loadLanguage } from './languages.js';

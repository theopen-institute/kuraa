// Coding's page part (./index has its host half; docs/decisions/0299-comments-and-coding-on-one-base.md; 0417 §3):
// drawn in the annotations base's editor (its point, annotations.kinds), with a command, surfaces and keys of its own.
// All of it in ./client/coding.
//
// Sealed (0426): it imports only what the page shares (the kit, the editor's and the annotations' contracts,
// ProseMirror and its kit's undo step) and its own files; its look is its own (`styles`, from styles.css, every class it draws starting
// "coding-"), beside the annotations' kit it draws with (`annotations-…`, the base's look, through its contract).
// dev/tools/component-test/test/sealed.test.ts builds and checks it as a component from elsewhere. It works in
// ProseMirror's view it is given (`editor.plugins`): what is code, where # is typed as text, by ProseMirror's `spec.code`.
export { codingPage, codingKind, codesOf, type Codes } from './client/coding.js';
import { codingPage } from './client/coding.js';

export const clients = { coding: codingPage };

// Its manifest's page module (0333): the feature's page part.
export { codingPage as default } from './client/coding.js';

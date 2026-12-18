// Comments' page part (./index has its host half; docs/decisions/0299-comments-and-coding-on-one-base.md; 0417 §3):
// drawn in the annotations base's editor (its point, annotations.kinds), with commands, surfaces and keys of its own.
// All of it in ./client/comments.
//
// Sealed (0426): it imports only what the page shares (the kit, the editor's, the annotations' and Devices' contracts,
// ProseMirror) and its own files; its look is its own (`styles`, from styles.css, every class it draws starting
// "comments-"), beside the annotations' kit it draws with (`annotations-…`, the base's look, through its contract).
// dev/tools/component-test/test/sealed.test.ts builds and checks it as a component from elsewhere. It works in
// ProseMirror's view it is given (`editor.plugins`): a passage's place, a thread after its block (a table by
// prosemirror-tables' own `tableRole`, not a node's name), what is code by ProseMirror's `spec.code`.
export { commentsPage, commentsKind } from './client/comments.js';
import { commentsPage } from './client/comments.js';

export const clients = { comments: commentsPage };

// Its manifest's page module (0333): the feature's page part.
export { commentsPage as default } from './client/comments.js';

// The annotations feature's page part (./index has its host part; 0417 §3): the base every type of annotation is built
// on (./client/base; docs/decisions/0299-comments-and-coding-on-one-base.md). It draws nothing of its own: the types in
// use (comments, coding, components of their own) contribute to its point `annotations.kinds`, and it gives each open
// document's annotations to them (`editor.plugins`), and their drawings to the editor; and a file shown as it is
// (`shown.places`) to the types that show annotations there.
//
// Yours are in the room, changed live; everyone else's are in the room while a device of theirs is, else read from
// their files and found again by quote. Drawn with the DOM alone: a feature does not depend on the client's framework.
import { contribute, definePage } from '@kuraa-writer/feature-kit/client';
import { EDITOR_PLUGINS, SHOWN_PLACES } from '@kuraa-writer/editor/contract';
import { STYLES, editor, shown } from './client/base.js';

export const annotationsPage = definePage('annotations', (ctx) => ({
  contributes: [
    // Each open document: the base's context for it is its own and the document's.
    contribute(EDITOR_PLUGINS, { open: (document) => editor({ ...ctx, ...document }) }),
    // A file shown as it is (0202: a PDF): the types that show annotations there (comments).
    contribute(SHOWN_PLACES, { open: (file) => shown({ ...ctx, ...file }) }),
  ],
  styles: STYLES,
}));

// Its manifest's page module (0333): the feature's page part.
export default annotationsPage;

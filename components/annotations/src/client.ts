// The annotations feature's page part (./index has its host part; 0417 §3): the base every type of annotation is built
// on (./client/base; docs/decisions/0299-comments-and-coding-on-one-base.md). It draws nothing of its own: the types in
// use (comments, coding, components of their own) contribute to its point `annotations.kinds`, and it gives each open
// document's annotations to them (`editor.plugins`), and their drawings to the editor, their actions on the document
// as a whole in the row above its title (`editor.overTitle`, 0530); and a file shown as it is
// (`shown.places`) to the types that show annotations there.
//
// Yours are in the room, changed live; everyone else's are in the room while a device of theirs is, else read from
// their files and found again by quote. Drawn with the DOM alone: a feature does not depend on the client's framework.
//
// Sealed (0426): it imports only what the page shares (the kit, the editor's contract, ProseMirror) and its own files;
// its look is its own (`styles`, from styles.css, every class starting "annotations-"), the kit's that the types draw
// with among it. dev/tools/component-test/test/sealed.test.ts builds and checks it as a component from elsewhere. It
// reads an open document's header by its type's meaning (`header.block`), and works in ProseMirror's view it is given
// (`editor.plugins`), as its passages' anchors and decorations are the view's.
import { contribute, definePage } from '@kuraa-writer/page-kit';
import { EDITOR_OVER_TITLE, EDITOR_PLUGINS, SHOWN_PLACES } from '@kuraa-writer/editor/contract';
import { editor, overTitle, shown } from './client/base.js';
import STYLES from './styles.css?inline';

export const annotationsPage = definePage('annotations', (ctx) => ({
  contributes: [
    // Each open document: the base's context for it is its own and the document's.
    contribute(EDITOR_PLUGINS, { open: (document) => editor({ ...ctx, ...document }), marksMargin: true }),
    // The row above its title (0530): each type's action there (Comment, Code), beside Add icon. Nothing drawn in the
    // band over the title.
    contribute(EDITOR_OVER_TITLE, { id: 'document', mount: (_element, document) => overTitle(document) }),
    // A file shown as it is (0202: a PDF): the types that show annotations there (comments).
    contribute(SHOWN_PLACES, { open: (file) => shown({ ...ctx, ...file }) }),
  ],
  styles: STYLES,
}));

// Its manifest's page module (0333): the feature's page part.
export default annotationsPage;

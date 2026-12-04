// The annotations feature's client half (./index has its host half): the base every type of annotation is built on
// (./client/base; docs/decisions/0299-comments-and-coding-on-one-base.md). It draws nothing of its own: the types in
// use (comments, coding, components of their own) contribute to its point `annotations.kinds`, and it gives each open
// document's annotations to them, and their drawings to the editor.
//
// Yours are in the room, changed live; everyone else's are in the room while a device of theirs is, else read from
// their files and found again by quote. Drawn with the DOM alone: a feature does not depend on the client's framework.
import { defineClientFeature } from '@kuraa/feature-kit/client';
import { KINDS } from './kinds.js';
import { editor, shown } from './client/base.js';

export const annotationsClient = defineClientFeature({
  id: 'annotations',
  provides: [KINDS],
  editor,
  // A file shown as it is (0202: a PDF): the types that show annotations there (comments).
  shown,
});

export const clients = { annotations: annotationsClient };

// Its manifest's client module (0332): the feature's client half.
export default annotationsClient;

// Comments' page part (./index has its host half; docs/decisions/0299-comments-and-coding-on-one-base.md; 0417 §3):
// drawn in the annotations base's editor (its point, annotations.kinds), with commands, surfaces and keys of its own.
// All of it in ./client/comments.
export { commentsPage, commentsKind } from './client/comments.js';
import { commentsPage } from './client/comments.js';

export const clients = { comments: commentsPage };

// Its manifest's page module (0333): the feature's page part.
export { commentsPage as default } from './client/comments.js';

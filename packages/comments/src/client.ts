// Comments' client half (./index has its host half; docs/decisions/0299-comments-and-coding-on-one-base.md): drawn in
// the annotations base's editor (its point, annotations.kinds), with commands, panels and keys of its own. All of it
// in ./client/comments.
export { commentsClient, commentsKind } from './client/comments.js';
import { commentsClient } from './client/comments.js';

export const clients = { comments: commentsClient };

// Its manifest's client module (0332): the feature's client half.
export { commentsClient as default } from './client/comments.js';

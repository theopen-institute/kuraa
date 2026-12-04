// Coding's client half (./index has its host half; docs/decisions/0299-comments-and-coding-on-one-base.md): drawn in
// the annotations base's editor (its point, annotations.kinds), with a command, panels and keys of its own. All of it
// in ./client/coding.
export { codingClient, codingKind, codesOf, type Codes } from './client/coding.js';
import { codingClient } from './client/coding.js';

export const clients = { coding: codingClient };

// Its manifest's client module (0332): the feature's client half.
export { codingClient as default } from './client/coding.js';

// Coding's client half (./index has its host half; docs/decisions/0290-comments-and-coding-on-one-base.md): drawn in
// the annotations base's editor (its point, annotations.kinds), with a command, panels and keys of its own. All of it
// in ./client/coding.
export { codingClient, codingKind, codesOf, type Codes } from './client/coding.js';
import { codingClient } from './client/coding.js';

export const clients = { coding: codingClient };

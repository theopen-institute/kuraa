// Coding's page part (./index has its host half; docs/decisions/0299-comments-and-coding-on-one-base.md; 0417 §3):
// drawn in the annotations base's editor (its point, annotations.kinds), with a command, surfaces and keys of its own.
// All of it in ./client/coding.
export { codingPage, codingKind, codesOf, type Codes } from './client/coding.js';
import { codingPage } from './client/coding.js';

export const clients = { coding: codingPage };

// Its manifest's page module (0333): the feature's page part.
export { codingPage as default } from './client/coding.js';

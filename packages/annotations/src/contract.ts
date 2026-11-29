// Annotations's contract (docs/decisions/0146-components-own-extension-points.md):
// what other components may use of @kuraa/annotations. Types and pure functions, no
// framework and no state; a component imports another only through its
// /contract.
export { EXTENSION, SUFFIX, readPage, writePage, type Item } from './format.js';

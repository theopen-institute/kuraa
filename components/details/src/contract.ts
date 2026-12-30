// Document details's contract (docs/decisions/0146-components-own-extension-points.md):
// what other components may use of @kuraa-writer/details. Types and pure functions, no
// framework and no state; a component imports another only through its
// /contract.
export { DEFAULT_STATUSES, detailsOf, detailsOfText, labelColour, type Details } from './details.js';

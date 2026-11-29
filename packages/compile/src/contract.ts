// Compile's contract (docs/decisions/0143-components-own-extension-points.md):
// what other components may use of @kuraa/compile. Types and pure functions, no
// framework and no state; a component imports another only through its
// /contract.
export { emptyCompile, writeCompile, type FolderCompile } from './settings.js';

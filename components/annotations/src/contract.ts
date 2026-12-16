// Annotations's contract (docs/decisions/0146-components-own-extension-points.md): what other components may use of
// @kuraa-writer/annotations. The files' format (W3C Web Annotations, one file per person beside each document); the base's
// point, `annotations.kinds`, and what a type of annotation is given there (docs/decisions/0299-comments-and-coding-on-one-base.md);
// and what the types draw with, the same everywhere (its classes `annotations-…`, styled by the base's own styles while it
// is in use, 0426). No framework and no state of the base's; a component imports
// another only through its /contract. Nothing here touches the page as it is loaded: the host loads it too.
export * from './format.js';
export * from './kinds.js';
export * from './host-kinds.js';
export { SHOWN } from './routes.js';
export * from './kit/dom.js';
export * from './kit/people.js';
export * from './kit/view.js';

// Document sets' contract (docs/decisions/0146-components-own-extension-points.md):
// what other components may use of @kuraa-writer/sets. Types and pure functions, no
// framework and no state; a component imports another only through its
// /contract. Search (0203) reads a set's file with them, so that a document in a
// set is searched by its properties as the set's list shows them: a property's
// type, and its default where the document has no field; and each document's
// history read as a set's columns from it are. The inspector's fields (0210) are
// the same kinds of field as a set's properties, read and made the same way.
export { KEY, keyFor, nameFor, PROPERTY_TYPES, readProperty, readSet, setFolder, SET_FILE, type DocumentSet, type Property, type PropertyType, type Sort, type Value } from './set.js';
// And a list by its columns, as the outline of a folder is too (1118): sorted by one, by its headings.
export { asWritten, coerce, dayOf, nextSort, shown, sorted, valueOf, type FileHistory, type SetItem, type Stamp } from './values.js';
// A document's first and last change, and who made them, from the history (0166): Search's `created:`, `modified:`, `by:`.
export { historiesFrom, withEdited } from './history.js';

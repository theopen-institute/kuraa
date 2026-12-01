// Document sets' contract (docs/decisions/0146-components-own-extension-points.md):
// what other components may use of @kuraa/sets. A set's properties (0142) and how
// a header field's value is read as one: the same kinds of field a workspace's own
// fields are (0200: the inspector), read the same way. Types and pure functions,
// no framework and no state.
export { KEY, keyFor, nameFor, PROPERTY_TYPES, readProperty, SET_FILE, setFolder, type Property, type PropertyType, type Value } from './set.js';
export { coerce, shown } from './values.js';

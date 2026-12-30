// Search's contract (docs/decisions/0146-components-own-extension-points.md): what other components may use of
// @kuraa-writer/search. Its extension point, `search.properties` (0218): properties other components add to what a search can
// be narrowed by, beside the header's fields and the built-ins (0203), suggested as they are (0217). Plain data and
// types, no framework and no state; a component imports another only through its /contract.
import { contributionPoint, type Json } from '@kuraa-writer/feature-kit';
import type { PropertyKind } from './keys.js';

export { ADDED_KEY, BUILT_IN, type PropertyKind } from './keys.js';

/** A property a component adds: `code:Harbour`, `comments:>2`. */
export interface SearchProperty {
  /**
   * What is typed before the colon: small letters, digits and dashes, from a letter (ADDED_KEY). Not a built-in's
   * (`words`, `tag`, `in`…: BUILT_IN), nor one another component in use added first; a header field of the same name is
   * still reached as `header.<key>`.
   */
  key: string;
  /**
   * Its values' kind, which says how a condition compares them and what is suggested after its colon: text (holds what
   * is typed; the values in use suggested), tags (a list, an item matched whole; suggested), a number, a date (a day,
   * `YYYY-MM-DD`; periods suggested), or a checkbox (true or false; yes or no suggested).
   */
  kind: PropertyKind;
  /** A few words on what it is, for the list of what a search can be narrowed by: 'the codes on its passages'. */
  about: string;
}

/**
 * Files' values for a component's properties, by path, each its keys' values: text, a number, true or false, a day
 * (`YYYY-MM-DD`), or a list of text. A file with nothing for a key (none, or no value) leaves it out, as a file left
 * out has none: `has:<key>` is then not true of it.
 */
export type PropertyValues = { [path: string]: { [key: string]: Json } };

/** What a component brings to `search.properties`, usually made from its own context (contributeOpened). */
export interface PropertySource {
  properties: readonly SearchProperty[];
  /**
   * The values of these of its properties (`keys`) for these files (`paths`). Asked for at a search with a condition on
   * one of them, for the files it might keep (every file, where nothing else narrows them), and for the field's
   * suggestions, for every file. Not waited for beyond a few seconds: then, and where it fails, taken as nothing.
   */
  values(paths: readonly string[], keys: readonly string[]): Promise<PropertyValues> | PropertyValues;
  /**
   * What it calls fields of documents' headers, by their keys (Document details' `label`, called POV here, 1118): each
   * shown by that name where a set's property would be by its column's, still typed and kept by its key. Asked as the
   * field's suggestions are. @since search.properties 1.1
   */
  names?(): { [field: string]: string };
}

/** `search.properties` 1.x, a contribution point: Search's point, on the host: properties other components add (0218). */
export const PROPERTIES = contributionPoint<PropertySource>('search.properties', 1);

// Document details's contract (docs/decisions/0146-components-own-extension-points.md):
// what other components may use of @kuraa-writer/details. Types, a service's token and
// pure functions, no framework and no state; a component imports another only through its
// /contract.
import { servicePoint } from '@kuraa-writer/feature-kit';
import type { Property } from '@kuraa-writer/sets/contract';

export { DEFAULT_STATUSES, detailsOf, detailsOfText, labelColour, type Details } from './details.js';

/**
 * What the workspace says of its documents' details (1118): what its fields are called, its statuses, its colours. Each
 * asked as it is drawn: a Vue `computed` of it follows the workspace's settings. @since details.fields 1.0
 */
export interface DetailsFields {
  /**
   * What header fields are called here, by their keys: the workspace's own (0210), and `label` and `status` where it
   * calls them something else. A key left out goes by its usual name. @since details.fields 1.0
   */
  names(): { [key: string]: string };
  /** The statuses offered. @since details.fields 1.0 */
  statuses(): string[];
  /** A label's colour (CSS): the one chosen for it here, else always the same one for its name. @since details.fields 1.0 */
  labelColour(label: string): string;
  /** A keyword's colour (CSS), likewise. @since details.fields 1.0 */
  keywordColour(keyword: string): string;
  /** The workspace's own fields, every document's (0210), of a set's properties' shape. @since details.fields 1.0 */
  own(): Property[];
  /**
   * Fields made the workspace's own, after those it has (one of the same key stays as it is): what an import's documents
   * have. False where this person may not change the workspace's settings. @since details.fields 1.1
   */
  add?(fields: readonly (Pick<Property, 'key' | 'name' | 'type'> & { options?: string[]; default?: Property['default'] })[]): Promise<boolean>;
}

/** `details.fields` 1.x, a service point on the page: `ctx.service(DETAILS_FIELDS)`, null while Document details is not in use. */
export const DETAILS_FIELDS = servicePoint<DetailsFields>('details.fields', 1);

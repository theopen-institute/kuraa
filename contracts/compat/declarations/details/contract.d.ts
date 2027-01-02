import * as _kuraa_writer_feature_kit from '../feature-kit/index.js';
import { DocumentType } from '../feature-kit/index.js';
import { Property } from '../sets/contract.js';

interface Details {
    synopsis: string | null;
    label: string | null;
    status: string | null;
    keywords: string[];
}
/** The statuses offered where the workspace names none: a draft's usual stages. */
declare const DEFAULT_STATUSES: string[];
/** A document's details from its header's fields. */
declare function detailsOf(fields: (key: string) => unknown): Details;
/** A document's details from its file's text, as its type reads its header (none where it has none, or it cannot be read). */
declare function detailsOfText(type: DocumentType | undefined, source: string): Details;
declare function labelColour(label: string): string;

/**
 * What the workspace says of its documents' details (1118): what its fields are called, its statuses, its colours. Each
 * asked as it is drawn: a Vue `computed` of it follows the workspace's settings. @since details.fields 1.0
 */
interface DetailsFields {
    /**
     * What header fields are called here, by their keys: the workspace's own (0210), and `label` and `status` where it
     * calls them something else. A key left out goes by its usual name. @since details.fields 1.0
     */
    names(): {
        [key: string]: string;
    };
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
    add?(fields: readonly (Pick<Property, 'key' | 'name' | 'type'> & {
        options?: string[];
        default?: Property['default'];
    })[]): Promise<boolean>;
}
/** `details.fields` 1.x, a service point on the page: `ctx.service(DETAILS_FIELDS)`, null while Document details is not in use. */
declare const DETAILS_FIELDS: _kuraa_writer_feature_kit.ServicePoint<DetailsFields>;

export { DEFAULT_STATUSES, DETAILS_FIELDS, detailsOf, detailsOfText, labelColour };
export type { Details, DetailsFields };

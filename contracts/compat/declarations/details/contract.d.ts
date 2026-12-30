import { DocumentType } from '../feature-kit/index.js';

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

export { DEFAULT_STATUSES, detailsOf, detailsOfText, labelColour };
export type { Details };

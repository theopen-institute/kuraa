/**
 * An identifier made from words, as pandoc's auto_identifiers makes one (Pandoc's Markdown, not GitHub's):
 * a heading's, which a link may name after its document's id (`doc:k7f3q2#the-harbour`).
 */
declare function pandocIdentifier(words: string): string;
/**
 * Where each id is, as the host half says (`GET ids`): the path of the document
 * that carries it; the title of each such document as its header says now (null
 * where it has none); and, where more than one carries the same id (a copy made
 * outside the app), all of them, the one a link goes to first.
 */
interface IdLookup {
    ids: {
        [id: string]: string;
    };
    titles: {
        [path: string]: string | null;
    };
    twice: {
        [id: string]: string[];
    };
    /** Each such document's headings (a link may go to one: `doc:k7f3q2#the-harbour`), with their lines in the file. */
    headings?: {
        [path: string]: {
            anchor: string;
            text: string;
            line: number | null;
        }[];
    };
    /** What its headings were renamed from, as this device saw them reworded: a link naming one still goes to it. */
    aliases?: {
        [path: string]: {
            [from: string]: string;
        };
    };
}

export { pandocIdentifier };
export type { IdLookup };

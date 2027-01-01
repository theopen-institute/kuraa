import * as _kuraa_writer_feature_kit from '../feature-kit/index.js';
import { FolderCompile } from '../compile/contract.js';

/**
 * Why a .zip is not unpacked to import, in words, or null where it may be (1156): more in it than can be imported at
 * once. Told before any of it is unpacked, by the sizes the .zip gives: `list` goes through its files with the filter it
 * is given, which takes none (`(filter) => unzipSync(bytes, { filter })`), through several .zips where they are one
 * import. @since import.sources 1.1
 */
declare function tooMuchIn(list: (filter: (file: {
    originalSize: number;
}) => boolean) => void): string | null;
/** A document's details (0094), as its header keeps them. */
interface Details {
    synopsis?: string;
    label?: string;
    status?: string;
    keywords?: string[];
}
interface PlannedDocument {
    kind: 'document';
    /** Its title, in its header and the tree; null: none (its folder's heading is its heading in a book), named by `name`. */
    title: string | null;
    /** What its file is named from where it has no title. */
    name?: string;
    details?: Details;
    /**
     * Other fields of its header (a set's properties, `kuraa-document-id`), after its title and details: plain
     * values (text, numbers, booleans, lists of them). `title` and the details' own are not taken from here.
     */
    header?: Record<string, unknown>;
    /**
     * Its text (pandoc's Markdown), naming its images and other files by the names in `media` (as its header's fields may: a
     * cover), and a document of the import it includes by its id, `{{< include doc:k7f3q2 >}}` on a line of its own (1158).
     */
    body: string;
    /** Files its text names (an image, an attachment), kept in its own files folder (0109): by the name its text uses. */
    media: {
        name: string;
        bytes: Uint8Array;
    }[];
    /** Comments on it (Scrivener's, imported). */
    comments?: ImportedComment[];
    /** Left out of Compile. */
    leftOut?: boolean;
}
/** A comment to make on a document: on a passage (the words it quotes, and a little of what is around them), or on the whole document. */
interface ImportedComment {
    /** Its text (Markdown). */
    body: string;
    /** Who wrote it, and when, as the project says (Scrivener 3 keeps them). */
    author: string | null;
    date: string | null;
    quote: {
        exact: string;
        prefix: string;
        suffix: string;
    } | null;
    /** What it was written in, said with it where its author is someone else (`— Ada, in Word`): 'Scrivener' where unsaid. */
    source?: string;
    /**
     * Its replies, in order, each made as a reply to it.
     * @since import.plans 1.1
     */
    replies?: {
        body: string;
        author: string | null;
        date: string | null;
    }[];
    /**
     * Its thread is resolved.
     * @since import.plans 1.1
     */
    resolved?: boolean;
}
interface PlannedFile {
    kind: 'file';
    title: string;
    /** With its dot: '.pdf'. */
    extension: string;
    bytes: Uint8Array;
    leftOut?: boolean;
}
interface PlannedFolder {
    kind: 'folder';
    title: string;
    items: Planned[];
    /** Its own text (0147: a document with documents in it), written as its `index.md`; its title is the folder's heading. */
    text?: PlannedDocument;
    /**
     * Kuraa's own files of the folder, by name: `.kuraa-set.yml` (0142), say. Only names that begin
     * `.kuraa-`; never its order or Compile's file, which are the plan's.
     */
    own?: {
        name: string;
        text: string;
    }[];
    /** What Compile keeps for it (its title, author, target, numbering…), besides what is left out. */
    compile?: Partial<FolderCompile>;
    leftOut?: boolean;
}
type Planned = PlannedDocument | PlannedFile | PlannedFolder;
/** A file among what was dropped or chosen: its path within it ('/'-separated), its size, and its bytes when asked. */
interface SourceEntry {
    path: string;
    size: number;
    bytes(): Promise<Uint8Array>;
}
/** What was dropped or chosen, as a source is shown it. */
interface Offered {
    /** Its name: the folder's or the file's, without its extension. */
    name: string;
    /** How it came: a folder (dropped or chosen), a .zip (unpacked), or one file. */
    from: 'folder' | 'zip' | 'file';
    entries: SourceEntry[];
}
/** A source's answer: what to send, and the name the import's folder starts from; or why it cannot be imported as it is. */
type Recognized = {
    name: string;
    files: SourceEntry[];
} | {
    problem: string;
};
/** A kind of thing to import, on the page (`contribute(SOURCES, …)`). */
interface ImportSource {
    /** What one is called, after "a" or "an" is said: 'a Notion export'. */
    label: string;
    /** Its name in the dialog's list of kinds: 'Notion'. Where unsaid, its label without "a" or "an". */
    name?: string;
    /** No longer shown: the dialog lists the kinds, not what each becomes. */
    about?: string;
    /** How to give one, beside its name in the dialog's list of kinds: 'An export, as HTML or Markdown & CSV'. */
    hint: string;
    /** Extensions of one file it takes, for the file chooser ('.zip'). */
    accept?: string[];
    /** Whether what was dropped or chosen is one of its own: what to send of it; null if it is not. */
    recognize(offered: Offered): Promise<Recognized | null> | Recognized | null;
}
/** What a source's host half is given to plan from. */
interface PlanInput {
    /** What was sent, by its path. */
    files: ReadonlyMap<string, Uint8Array>;
    /** The name it was chosen by, for the folder where it says none of its own. */
    name: string;
    /** A file converted into pandoc's Markdown by the host (0116: Word, OpenDocument, RTF, EPUB, HTML). */
    /** The answers to what it asked before (ImportQuestion), by each question's id. */
    answers?: Readonly<Record<string, string>>;
    /** The locale of the person's system (`en-GB`), for what it suggests. */
    locale?: string;
    convert(name: string, bytes: Uint8Array): Promise<{
        ok: true;
        markdown: string;
        media: {
            name: string;
            bytes: Uint8Array;
        }[];
    } | {
        ok: false;
        message: string;
    }>;
}
/**
 * What a planner asks before it plans, where what was sent does not say (0957: Notion's dates written `05/01/2024`, day
 * or month first?): asked in the dialog, a choice each, and planned again with the answers (`PlanInput.answers`).
 */
interface ImportQuestion {
    /** What its answer is given back by. */
    id: string;
    /** The question, short. */
    text: string;
    choices: {
        value: string;
        label: string;
    }[];
    /** The choice chosen at first (from the person's locale, say); the first where unsaid. */
    suggested?: string;
}
type PlanResult = {
    ok: true;
    folder: PlannedFolder;
    left: string[];
} | {
    ok: false;
    message: string;
    ask?: undefined;
} | {
    ok: false;
    ask: ImportQuestion[];
    message?: undefined;
};
/** A kind of thing to import, on the host (`contribute(PLANS, …)`): the folder what was sent makes. */
interface ImportPlanner {
    plan(input: PlanInput): Promise<PlanResult>;
}
/** `import.sources` 1.x, a contribution point: the page's point: kinds of things to import, recognised among what is dropped or chosen. */
declare const SOURCES: _kuraa_writer_feature_kit.ContributionPoint<ImportSource>;
/** `import.plans` 1.x, a contribution point: the host's point: the folder what was sent makes. */
declare const PLANS: _kuraa_writer_feature_kit.ContributionPoint<ImportPlanner>;

export { PLANS, SOURCES, tooMuchIn };
export type { Details, ImportPlanner, ImportQuestion, ImportSource, ImportedComment, Offered, PlanInput, PlanResult, Planned, PlannedDocument, PlannedFile, PlannedFolder, Recognized, SourceEntry };

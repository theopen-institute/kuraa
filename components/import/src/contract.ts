// Import's contract (docs/decisions/0116-importing.md, 0146, 0194): what other
// components may rely on of @kuraa-writer/import. Types, its two extension points and
// nothing of its own state.
//
// A component that brings another kind of thing to import contributes to both:
//
//   on the page   SOURCES: told what was dropped or chosen (a folder's files, a
//                 .zip's, or one file), it says whether it is one of its own and
//                 which of its files to send
//   on the host   PLANS: given the files sent, it plans the folder they make
//                 (PlannedFolder), which Import names, writes and adds at once;
//                 or it asks what the files do not say (ImportQuestion, 0957),
//                 and plans again with the answers given in the dialog
//
// The two halves are matched by the contributing component's id.
import { contributionPoint } from '@kuraa-writer/feature-kit';
import type { FolderCompile } from '@kuraa-writer/compile/contract';

/** The most a .zip chosen to import is unpacked to, all its files together. */
const MOST_UNPACKED = 2_000_000_000;
/** The most files in it. */
const MOST_FILES = 100_000;

/**
 * Why a .zip is not unpacked to import, in words, or null where it may be (1156): more in it than can be imported at
 * once. Told before any of it is unpacked, by the sizes the .zip gives: `list` goes through its files with the filter it
 * is given, which takes none (`(filter) => unzipSync(bytes, { filter })`), through several .zips where they are one
 * import. @since import.sources 1.1
 */
export function tooMuchIn(list: (filter: (file: { originalSize: number }) => boolean) => void): string | null {
  let bytes = 0;
  let files = 0;
  list((file) => {
    bytes += file.originalSize;
    files += 1;
    return false;
  });
  return bytes > MOST_UNPACKED || files > MOST_FILES ? 'This .zip holds more than can be imported at once. Unzip it, and import its folder.' : null;
}

/** A document's details (0094), as its header keeps them. */
export interface Details {
  synopsis?: string;
  label?: string;
  status?: string;
  keywords?: string[];
}

export interface PlannedDocument {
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
  media: { name: string; bytes: Uint8Array }[];
  /** Comments on it (Scrivener's, imported). */
  comments?: ImportedComment[];
  /** Left out of Compile. */
  leftOut?: boolean;
}

/** A comment to make on a document: on a passage (the words it quotes, and a little of what is around them), or on the whole document. */
export interface ImportedComment {
  /** Its text (Markdown). */
  body: string;
  /** Who wrote it, and when, as the project says (Scrivener 3 keeps them). */
  author: string | null;
  date: string | null;
  quote: { exact: string; prefix: string; suffix: string } | null;
  /** What it was written in, said with it where its author is someone else (`— Ada, in Word`): 'Scrivener' where unsaid. */
  source?: string;
  /**
   * Its replies, in order, each made as a reply to it.
   * @since import.plans 1.1
   */
  replies?: { body: string; author: string | null; date: string | null }[];
  /**
   * Its thread is resolved.
   * @since import.plans 1.1
   */
  resolved?: boolean;
}

export interface PlannedFile {
  kind: 'file';
  title: string;
  /** With its dot: '.pdf'. */
  extension: string;
  bytes: Uint8Array;
  leftOut?: boolean;
}

export interface PlannedFolder {
  kind: 'folder';
  title: string;
  items: Planned[];
  /** Its own text (0147: a document with documents in it), written as its `index.md`; its title is the folder's heading. */
  text?: PlannedDocument;
  /**
   * Kuraa's own files of the folder, by name: `.kuraa-set.yml` (0142), say. Only names that begin
   * `.kuraa-`; never its order or Compile's file, which are the plan's.
   */
  own?: { name: string; text: string }[];
  /** What Compile keeps for it (its title, author, target, numbering…), besides what is left out. */
  compile?: Partial<FolderCompile>;
  leftOut?: boolean;
}

export type Planned = PlannedDocument | PlannedFile | PlannedFolder;

/** A file among what was dropped or chosen: its path within it ('/'-separated), its size, and its bytes when asked. */
export interface SourceEntry {
  path: string;
  size: number;
  bytes(): Promise<Uint8Array>;
}

/** What was dropped or chosen, as a source is shown it. */
export interface Offered {
  /** Its name: the folder's or the file's, without its extension. */
  name: string;
  /** How it came: a folder (dropped or chosen), a .zip (unpacked), or one file. */
  from: 'folder' | 'zip' | 'file';
  entries: SourceEntry[];
}

/** A source's answer: what to send, and the name the import's folder starts from; or why it cannot be imported as it is. */
export type Recognized = { name: string; files: SourceEntry[] } | { problem: string };

/** A kind of thing to import, on the page (`contribute(SOURCES, …)`). */
export interface ImportSource {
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
export interface PlanInput {
  /** What was sent, by its path. */
  files: ReadonlyMap<string, Uint8Array>;
  /** The name it was chosen by, for the folder where it says none of its own. */
  name: string;
  /** A file converted into pandoc's Markdown by the host (0116: Word, OpenDocument, RTF, EPUB, HTML). */
  /** The answers to what it asked before (ImportQuestion), by each question's id. */
  answers?: Readonly<Record<string, string>>;
  /** The locale of the person's system (`en-GB`), for what it suggests. */
  locale?: string;
  convert(name: string, bytes: Uint8Array): Promise<{ ok: true; markdown: string; media: { name: string; bytes: Uint8Array }[] } | { ok: false; message: string }>;
}

/**
 * What a planner asks before it plans, where what was sent does not say (0957: Notion's dates written `05/01/2024`, day
 * or month first?): asked in the dialog, a choice each, and planned again with the answers (`PlanInput.answers`).
 */
export interface ImportQuestion {
  /** What its answer is given back by. */
  id: string;
  /** The question, short. */
  text: string;
  choices: { value: string; label: string }[];
  /** The choice chosen at first (from the person's locale, say); the first where unsaid. */
  suggested?: string;
}

export type PlanResult = { ok: true; folder: PlannedFolder; left: string[] } | { ok: false; message: string; ask?: undefined } | { ok: false; ask: ImportQuestion[]; message?: undefined };

/** A kind of thing to import, on the host (`contribute(PLANS, …)`): the folder what was sent makes. */
export interface ImportPlanner {
  plan(input: PlanInput): Promise<PlanResult>;
}

/** `import.sources` 1.x, a contribution point: the page's point: kinds of things to import, recognised among what is dropped or chosen. */
export const SOURCES = contributionPoint<ImportSource>('import.sources', 1);
/** `import.plans` 1.x, a contribution point: the host's point: the folder what was sent makes. */
export const PLANS = contributionPoint<ImportPlanner>('import.plans', 1);

// The core's own points on the host (0417 §5, 0418 §2): `kuraa.compile-folder`, `.new-document`, `.send-back`,
// `.moved-in`, `.draft-text`, `.render-links`, `.document-comments` (0999), `.outside-links`, `.folder-text` and
// `.commit-line`, what the core asks of the features in use, each a contribution point of its own, and what each is
// given and gives.
import type { ResolvedLinks, SentComment } from '@kuraa-writer/kernel';
import { contributionPoint, type Json, type Person } from '@kuraa-writer/feature-kit';

/**
 * A folder compiled into one document to render (COMPILE_FOLDER,
 * 0126): its text, pandoc's Markdown; the workspace's folders where what it
 * refers to is found (its documents' images, say); and workspace files to put
 * beside it by a name its text gives them (a Word template, a cover: 0106).
 */
export interface CompiledFolder {
  text: string;
  folders: string[];
  files: { name: string; path: string }[];
  /**
   * Where each document begins in the book, by its path: the identifier of its
   * heading (0182), for links to it to go there. A document without one (no
   * heading of its own) is not linked to.
   */
  anchors?: { [path: string]: string };
  /**
   * Its documents' comments asked for (0999: a Word book with comments): the core puts each document's in, as the
   * features in use give them (`DOCUMENT_COMMENTS`), each on its words in that document's part of the book (by its
   * anchor), where what renders it puts comments into the format. True: everyone's; `mine` (1.2): only those of the
   * person whose device this is.
   * @since kuraa.compile-folder 1.1
   */
  comments?: boolean | 'mine';
}

/** What a render is of, for links in it to be resolved (0182). */
export interface RenderOf {
  /** The text rendered: a document's, or a book joined from several. */
  text: string;
  /** The document rendered, or null for a book. */
  path: string | null;
  /** Where each document begins in a book (CompiledFolder.anchors); none for a document. */
  anchors: { [path: string]: string };
}

/** Links resolved for a render (0182): by address, where each goes (null: its words alone), and the text an autolink reads as. The kernel's, the same as run-kit's (0792 R7). */
export type { ResolvedLinks };

/**
 * The core's own points (0417 §5, 0418 §2): what the core asks of the features in use, each a point a feature
 * contributes to as to any other, its manifest naming it (`"uses": { "kuraa.compile-folder": "1.0" }`). A workspace
 * part's contributions are made for its workspace (`WorkspacePart.contributes`); `FOLDER_TEXT` and `COMMIT_LINE`, which
 * read nothing of one, are the feature's own (`HostFeature.contributes`). Where the core takes one answer (compiling a
 * folder, sending back, a draft's text, links in a render, a folder's text), the point is a slot (0417 §7): it asks the
 * feature chosen for it in Settings › Workspace, kept in the workspace (`.kuraa/features.json`'s `$slots`, the same for
 * everyone in it), or, none chosen or the chosen not in use, the first in use in the order components are listed (Kuraa's
 * own first). Where it asks all, each in turn.
 */

/**
 * A folder ('' the top level) joined into one document, to render it in a format (`html`, `docx`, `pdf`, `epub`), as
 * `request` asks (what that holds is the feature's to say: 0126). The core renders a folder (a path ending in `/`) by
 * asking the one that fills the slot (`compileFolder`), and keeps its outputs as for a document. A string says why
 * there is nothing to render.
 *
 * `request` null (1.3): as the folder's own settings have it, nobody asking anything of their own. `at` (1.3): the
 * workspace as it was at a version (a book published: 1159), to read in place of it as it is now.
 */
export interface CompileFolder {
  compile(folder: string, request: Json, format: string, at?: FilesAt): Promise<CompiledFolder | string>;
}
/** The workspace's files as they were at a version: their paths, and one's text. @since kuraa.compile-folder 1.3 */
export interface FilesAt {
  list(): Promise<string[]>;
  read(path: string): Promise<string | null>;
}
/** `kuraa.compile-folder` 1.x, a contribution point: a folder compiled (0126), by the one that fills the slot (`compileFolder`). */
export const COMPILE_FOLDER = contributionPoint<CompileFolder>('kuraa.compile-folder', 1);

/**
 * Header fields for a document as it is made here, by its path and its text as it is to be written: asked of every
 * feature in use, in turn, for each new document made with a header (New file, an import, a split, a note copied in),
 * and set in it, so they are in its first version, in the commit that adds it, and no one else's change. A file made
 * without a header (a plain README) is not asked about. The first feature to give a field has it. Its id
 * (`kuraa-document-id`, 0182) is the core's to give (1000 M6): a feature's is passed over. Null for none. Asked while the host makes the file: quick, at once (not a promise), and never throwing (one
 * that throws is logged and taken as giving none).
 */
export interface NewDocument {
  fields(path: string, text: string): { [field: string]: Json } | null;
}
/** `kuraa.new-document` 1.x, a contribution point: fields for a new document's header, the first feature to give one having it. */
export const NEW_DOCUMENT = contributionPoint<NewDocument>('kuraa.new-document', 1);

/**
 * A person's own file beside a document imported from another workspace (0415, step 3: their comments on the copy), as
 * it goes back to the document there: the text for their own file beside it there (null: none), or undefined to leave
 * that as it is. Asked of the feature whose companion it is (the slot's, `sendBack`, where more than one has it), in
 * the workspace the document is in; quick, and never throwing.
 */
export interface SendBackTo {
  send(o: SendBack): string | null | undefined;
}
/** `kuraa.send-back` 1.x, a contribution point: what goes back to a document from its companion elsewhere (the slot, `sendBack`). */
export const SEND_BACK = contributionPoint<SendBackTo>('kuraa.send-back', 1);

/**
 * Files moved into the workspace from another of the person's (0393, 0798): told to each feature in use here once they
 * are committed here, with the paths they arrived at and the workspace they came from (its key, the same on all its
 * devices, and its name), so that what of its own they need can follow them (coding: the codes their codings name).
 * Returns a sentence for the move's note (what it did), or null. One that throws or rejects is logged, and the move
 * stands.
 */
export interface MovedIn {
  arrived(o: { paths: string[]; from: { workspace: string; name: string } }): Promise<string | null> | string | null;
}
/** `kuraa.moved-in` 1.x, a contribution point: files moved into the workspace from another of the person's (0798). */
export const MOVED_IN = contributionPoint<MovedIn>('kuraa.moved-in', 1);

/**
 * What a new document begins with before anything is typed in it (0211: its folder's template): a draft (0097, New
 * document, ＋), by its path, the file not made yet. Asked of the one that fills the slot (`draftText`) as its room
 * opens; null for none. The host begins the draft with that text, the fields features give a new document
 * (`NEW_DOCUMENT`) set in its header; it is still written only once something is typed in it. Never throwing (one that
 * throws or rejects is logged and taken as giving none). `by`: who makes it, where the host was told.
 */
export interface DraftText {
  text(path: string, by?: DraftBy | null): Promise<string | DraftBegun | null> | string | DraftBegun | null;
}
/**
 * What a draft begins with where its text names files of its own (1143: its template's pictures): each by its place
 * beside the draft (in `filesFolderOf` its path), and the workspace file it is a copy of. The first is shown as the
 * second until the draft is written; then those its text still names are copied.
 * @since kuraa.draft-text 1.2
 */
export interface DraftBegun {
  text: string;
  files: readonly { path: string; from: string }[];
}
/**
 * Who makes a draft, as their page says: their name, and the day it is where they are (YYYY-MM-DD).
 * @since kuraa.draft-text 1.1
 */
export interface DraftBy {
  name: string;
  date: string;
}
/** `kuraa.draft-text` 1.x, a contribution point: the text a new draft begins with. */
export const DRAFT_TEXT = contributionPoint<DraftText>('kuraa.draft-text', 1);

/**
 * Links of its own in what is about to be rendered (0182: `doc:` links), resolved: each by its address as written, to
 * a section of the book (`#` and its anchor) or to its words alone, and the text an autolink reads as. Asked of the
 * one that fills the slot (`renderLinks`).
 */
export interface RenderLinks {
  resolve(of: RenderOf): Promise<ResolvedLinks> | ResolvedLinks;
}
/** `kuraa.render-links` 1.x, a contribution point: links of its own in what is rendered, resolved (0182; the slot, `renderLinks`). */
export const RENDER_LINKS = contributionPoint<RenderLinks>('kuraa.render-links', 1);

/**
 * A document's comments as they are sent out with it (0999, after 0216: a book's documents' comments, in its Word
 * render), everyone's this device holds: each comment or highlight with something written, on its passage or the
 * whole document, with its replies, by whose own file it is in, by the name the workspace knows them by (`names`, by
 * identity ID; else the name written in it). By document, for the documents asked for; none for one with none. Asked
 * of every feature in use, in turn: what each gives is put in. `of` (1.1): only this person's, by identity ID.
 */
export interface DocumentComments {
  comments(paths: readonly string[], names: { readonly [person: string]: string }, of?: string): Promise<{ [path: string]: SentComment[] }>;
}
/** `kuraa.document-comments` 1.x, a contribution point: documents' comments, for a book's render (0999) or a document's (1118). */
export const DOCUMENT_COMMENTS = contributionPoint<DocumentComments>('kuraa.document-comments', 1);

/**
 * `kuraa.outside-links` 1.x, a contribution point: its documents linked to something outside the workspace (0191: a note in a reference library), for the banner above
 * a linked document (`OutsideLinks`). Asked of every feature in use.
 */
export const OUTSIDE_LINKS = contributionPoint<OutsideLinks>('kuraa.outside-links', 1);

/**
 * Which file in a folder is the folder's own text (0147: a document with documents in it, as `chapter/index.md`), by
 * its name among `names` (what is directly in the folder); null for none. The core asks the one that fills the slot
 * (`folderText`, the same choice as the page's `shell.folder-text`), and gives it to every view and every host half (`folderText`), so a folder with text is
 * the same thing in the file tree, the corkboard and Compile.
 */
export interface FolderText {
  of(folder: string, names: readonly string[]): string | null;
}
/** `kuraa.folder-text` 1.x, a contribution point and provider contract, passed on by `kuraa.host` (`folderText()`): which file in a folder is its text (0147; the slot, `folderText`). */
export const FOLDER_TEXT = contributionPoint<FolderText>('kuraa.folder-text', 1);

/**
 * A line for an automatic commit that changed one of its files (its companions, or a file by one of its `names`): "2
 * marks added"; null to say nothing (the core says what changed). Asked of the feature whose file it is; quick, and
 * never throwing.
 */
export interface CommitLine {
  line(change: { path: string; before: string | null; after: string | null }): string | null;
}
/** `kuraa.commit-line` 1.x, a contribution point: a line for an automatic commit that changed one of its files. */
export const COMMIT_LINE = contributionPoint<CommitLine>('kuraa.commit-line', 1);

/** A feature's documents linked to something outside the workspace (`OUTSIDE_LINKS`, 0191). */
export interface OutsideLinks {
  statuses(): Promise<OutsideLinkView[]>;
  sync(): Promise<void>;
  unlink(path: string, by: Person | null): Promise<boolean>;
  /**
   * A link kept in step by another computer (`elsewhere`), kept in step by this one instead: whether it was one of its
   * own (false: not). Rejects, with words to show, where it cannot be (another person's link; the document and what
   * it is linked to differ, so nothing tells which side changed). Without it, its links are not taken over from the
   * banner.
   */
  takeOver?(path: string, by: Person | null): Promise<boolean>;
}

/** A person's own file beside an import, to go back to the document it was imported from (0415, step 3). */
export interface SendBack {
  /** Whose file it is (their identity ID). */
  person: string;
  mine: string | null;
  there: string | null;
  from: string;
  document: string;
}

/** A link, and how it stands, as the banner above its document shows it (0191). */
export interface OutsideLinkView {
  path: string;
  /** The header field naming what it is linked to. */
  field: string;
  /** Its source, as people know it: Zotero, reMarkable. */
  source: string;
  /**
   * What it is linked to, in the feature's own words (0329): the banner's few (`Linked to Zotero`, `Linked to your
   * reMarkable`), and in full on hovering (`A note in Zotero (My Library)`). How it is kept in step (both ways, or
   * read only here) the core says after it.
   */
  label: string;
  about: string;
  /** Its name, shown beside the banner's words where it has no page of the feature's (`shownAt`): a notebook's, where known. */
  name: string | null;
  /** Kept in step both ways (a note), or from there only (a notebook: read only here). */
  both: boolean;
  /** Who linked it, and whether it is the person this host serves. */
  by: { name: string; you: boolean } | null;
  /** Whether this computer keeps it in step. */
  keptHere: boolean;
  /**
   * in-step: the same both sides; not-sent: the document holds what the source cannot (why), or may not write;
   * conflict: both changed the same part, to be resolved in the document; elsewhere: kept in step by another computer
   * (the linker's, or another of theirs); gone: not in the source as it is reached here; problem: the last try failed
   * (why); waiting: not yet tried; pinned: a copy as the source was at a time (`at`), never kept in step on its own,
   * and nothing to unlink (0415: a document imported from another workspace; feature 4.19 on).
   */
  state: 'in-step' | 'not-sent' | 'conflict' | 'elsewhere' | 'gone' | 'problem' | 'waiting' | 'pinned';
  why?: string[];
  at?: string;
  /**
   * Where it is, as a page of the feature's own (the Library's item a note is on), for the banner's link to it: the
   * page's id, what it is shown with, and the link's words; none where it has no such page.
   */
  shownAt?: { page: string; arg: Json; label: string };
}

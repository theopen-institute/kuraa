// File marks (0417 §6, 0418 §6): facts about files, which every surface that shows files reads (the file tree, a
// folder view, a tab's title, a second sidebar) without knowing which component gave them. A component gives them; it
// draws nothing. A contribution to the core's point, `kuraa.file-marks` (`contribute(KURAA_FILE_MARKS, { mark })`),
// named in its manifest (`"uses": { "kuraa.file-marks": "1.0" }`). Marks are asked for again when the component says
// they changed (`marksChanged`).
import type { FileIcon } from '@kuraa-writer/kernel';
import { contributionPoint } from '@kuraa-writer/feature-kit';

/**
 * How a file stands with something outside the workspace, in a word (0417 §6): a document waiting on the tablet, out
 * of step with Zotero. `ok`, as it should be; `behind`, waiting for something to catch up; `trouble`, something went
 * wrong (the word says what). @since kuraa.file-marks 1.0
 */
export interface FileState {
  /** What it is, in a word or two: 'On the tablet', 'Waiting for Zotero'. */
  word: string;
  level: 'ok' | 'behind' | 'trouble';
}

/** A component's mark on a file or folder (0093): a fact about it, drawn by whatever shows the file. */
export interface FileMark {
  /** What it means, in words: shown on pointing, and said to screen readers. */
  label: string;
  /** Drawn beside the name. */
  icon?: FileIcon;
  /** The file shown faded (left out of something). */
  muted?: boolean;
  /** A colour (CSS), drawn as a dot by the name where there is no icon (0094: a document's label). */
  color?: string;
  /**
   * On a folder: the folder is one thing, not a container to open (0149: a document set, seen in its
   * own view). Navigation draws this mark's icon in place of the folder's, and does not open the
   * folder to list what is in it; clicked, the folder is shown.
   */
  whole?: boolean;
  /**
   * On a folder: the folder is a section of what is beside it (0684), not a container to go into: a heading over what is
   * in it, which is listed under it as though it were beside it. Still a folder (dropped into, renamed, folded). A
   * surface draws it as headings are drawn there; one that draws no headings, as a folder. @since kuraa.file-marks 1.1
   */
  section?: boolean;
  /** How the file stands with something outside the workspace (0417 §6). @since kuraa.file-marks 1.0 */
  state?: FileState;
  /** For tests. */
  testid?: string;
}

/**
 * A contribution to `kuraa.file-marks`: its mark on a file, or a folder (its path ending in `/`), or null. Asked
 * wherever files are shown, and again when its component says its marks changed. @since kuraa.file-marks 1.0
 */
export interface FileMarks {
  mark(path: string): FileMark | null;
}

/** `kuraa.file-marks` 1.x, a contribution point and provider contract, passed on by the tab's frame (`TabNavigation.marks()`): file marks: `contribute(KURAA_FILE_MARKS, { mark(path) { … } })`. @since kuraa.file-marks 1.0 */
export const KURAA_FILE_MARKS = contributionPoint<FileMarks>('kuraa.file-marks', 1);

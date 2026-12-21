// Shapes more than one contract gives (0326, step 3): the run contract, the feature contract and the format contract
// each export them under their own names, and each had its own copy, kept the same by hand. They are defined here once,
// and each contract gives this one.

/**
 * A comment sent out of Kuraa with the passage it is on (as an annotation names it; null: on the whole document), by
 * whom, its text and its replies: drawn into a PDF sent to a device (0181, step 4) or put into a render (0216).
 */
export interface SentComment {
  quote: { exact: string; prefix?: string; suffix?: string } | null;
  by: string;
  text: string;
  /** A highlight kept, with nothing written: only its passage highlighted, no box. */
  highlightOnly?: boolean;
  replies: { by: string; text: string }[];
  /**
   * In a book joined from several documents (0093), the identifier where the comment's own document begins in it (its
   * anchor, 0182): its words are found only in that document's part, which runs to where the next document begins
   * (RenderRequest.parts). One
   * on the whole document is at the start of that part; one whose words are not found there is left out (0999).
   * @since kuraa.run.renderers 1.2
   */
  within?: string;
}

/**
 * How a converted file's Markdown marks where a comment is (0199): `start` before the words it is on, `end` after
 * them, both together where it is on no words.
 */
export const commentMarks = (id: string): { start: string; end: string } => ({ start: `⟦c:${id}⟧`, end: `⟦/c:${id}⟧` });

/**
 * A block's text as drawings are kept and matched by it: its lines' ends as `\n`, without the blank lines and spaces
 * it ends with. The editor, the host and a render's pandoc each have a block's text slightly otherwise; this is what
 * they agree on.
 */
export function drawingText(text: string): string {
  return text.replace(/\r\n?/g, '\n').replace(/\s+$/, '');
}

/** What installing or removing packages came to (0014). */
export interface PackageResult {
  ok: boolean;
  /** What to tell the person. */
  message: string;
  /** The installer's output, for when something went wrong. */
  log: string;
  /** A fresh session is needed to use what changed (e.g. system libraries were added). */
  restart: boolean;
}

/** A package as a workspace has it (0014), as the run contract's package managers list it and the page shows it. */
export interface PackageInfo {
  name: string;
  version: string;
  /** In the workspace's own library, or part of the environment (its image). */
  source: 'workspace' | 'environment';
}

/**
 * A format a document is rendered to, by its id: one of Kuraa's own ('html', 'docx', 'pdf', 'epub'), or one a renderer
 * describes (0196, step 9), its id its publisher's (`acme.slides`).
 */
export type RenderFormat = string;

/**
 * Links the host resolved for a render (0182: a document by its id, `doc:k7f3q2`), by their address as written: where
 * each goes (`#…`, a section of a book joined from several), or null for its words alone; and, for one whose text is its
 * address (an autolink), the text it reads as (null: as written). What a component resolving them gives (host-kit's
 * `RenderLinks.resolve`), and what a renderer is given (run-kit's `RenderRequest.links`).
 */
export type ResolvedLinks = { [href: string]: { to: string | null; text: string | null } };

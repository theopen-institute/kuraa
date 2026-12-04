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

// `kuraa.renders` (0041, 0081, 0196 step 9, 0458): a document's renders, the formats it renders to, and your name in
// the files you export, as the core's service to page parts gives them. Apart from index.ts since 0792 R7.
import type { RenderFormat, SentComment } from '@kuraa-writer/kernel';
import type { Json } from '@kuraa-writer/feature-kit';
import { coreServicePoint } from './services.js';

/** `kuraa.renders` 1.x, a service point of the core's, always given: a document's renders (0089); 1.1 your name in them (0484). @since kuraa.renders 1.0 */
export const KURAA_RENDERS = coreServicePoint<RenderService>('kuraa.renders', 1);

/**
 * A format a document renders to (the host's renders, 0041), by its id: Kuraa's own ('html', 'docx', 'pdf', 'epub'),
 * or one a renderer on the host describes (0196, step 9: `acme.slides`). What each is, `RenderInfo.described` says. The
 * kernel's, the same as run-kit's (0792 R7).
 */
export type { RenderFormat };

/** A format as people see it and as its output is named (0196, step 9). */
export interface RenderFormatInfo {
  id: RenderFormat;
  /** What people call it: 'Word', 'Slides'. */
  label: string;
  /** Its output's file extension, with the dot: '.docx'. */
  extension: string;
  /** Its output's media type. */
  mediaType: string;
}

/** A document's latest render in one format. */
export interface RenderState {
  path: string;
  format: RenderFormat;
  state: 'rendering' | 'done' | 'failed';
  message: string;
  progress: string | null;
  log: string;
  by: string | null;
  startedAt: string;
  finishedAt: string | null;
  /** The latest output, and what it was made from (0081): the files that differed from the commit, and how many more. */
  output: { at: string; size: number; madeFrom?: { uncommitted: readonly unknown[]; more?: number } } | null;
  /** A tool the document needs that this computer lacks, and people may download. */
  needs?: { tool: string; label: string; downloadBytes: number } | null;
}

export interface RenderInfo {
  /** Formats the document can be rendered to here, Kuraa's own first; none if it cannot be. */
  formats: RenderFormat[];
  /** Each of them as people see it and as its output is named (0196, step 9). */
  described: RenderFormatInfo[];
  /** Why it cannot be rendered now, if it cannot. */
  unavailable: string | null;
  renders: RenderState[];
}

/** Rendering documents (0041), and what their outputs were made from (0081). */
export interface RenderService {
  /** A document's renders, or a folder's (its path ending in `/`, the top level `/`: 0093): what it can be rendered to, and how its latest ones stand. */
  info(path: string): Promise<RenderInfo>;
  /**
   * Render a document (as you, for the record); a render that cannot start says
   * why, as a failed one. A folder (its path ending in `/`, the top level `/`)
   * is joined into one document by the feature that compiles folders (0093,
   * 0126: its COMPILE_FOLDER), as `compile` asks: what that holds
   * is that feature's to say. A document's Word render may put in comments, as
   * Word's own, each on the words it quotes (0216: `o.comments`): those given, or those the workspace holds on it,
   * everyone's or only yours (1118; from `kuraa.renders` 1.2).
   */
  render(path: string, format: RenderFormat, compile?: Json, o?: { comments?: SentComment[] | 'everyone' | 'mine' }): Promise<RenderState>;
  /** A document's latest output in a format. */
  output(path: string, format: RenderFormat): Promise<Blob>;
  /** The files a document's latest output was made from, as they were, in a zip (0081). */
  madeFrom(path: string, format: RenderFormat): Promise<Blob>;
  /**
   * Your name as the author of the files you export (0458), which a panel that exports shows and changes (0484): the
   * core puts it in each render it asks for while it is on.
   * @since kuraa.renders 1.1
   */
  nameInFiles: NameInFiles;
}

/**
 * Whether your name is put in the files you export as their author, where the document names none (0458): one of your
 * settings, kept in step among your computers, on unless you turned it off. @since kuraa.renders 1.1
 */
export interface NameInFiles {
  /** Whether it is put in now. */
  on(): boolean;
  /** Put it in, or not, from now on (on your other computers too). */
  set(on: boolean): void;
  /** Be told when it changes, here or from another of your computers. Returns how to stop. */
  onChange(fn: () => void): () => void;
}

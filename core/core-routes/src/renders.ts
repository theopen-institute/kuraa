// A document's renders (0831 R10e): what it renders to here and its latest renders (0041), one asked for, its latest
// output and what that was made from (0081); and a block's drawing kept for renders (0196, step 12). The host's
// render-routes.ts answers them, the page's hostApi.ts asks them.
import type { RenderFormat, SentComment } from '@kuraa-writer/kernel';
import type { MadeFrom, RenderFormatInfo } from '@kuraa-writer/run-kit';
import type { Json } from '@kuraa-writer/feature-kit';
import { BYTES, coreRoute, wire } from './route.js';
import type { Asker } from './files.js';

export type { RenderFormat, RenderFormatInfo };

/** A document's latest render in one format (the host's renders.ts). */
export interface RenderState {
  path: string;
  format: RenderFormat;
  state: 'rendering' | 'done' | 'failed';
  /** What to tell people, in plain words. */
  message: string;
  /** While rendering: what is happening now (building the environment, say). */
  progress: string | null;
  /** What the tools said, for a Details disclosure. */
  log: string;
  by: string | null;
  startedAt: string;
  finishedAt: string | null;
  /**
   * The latest output of this format, if there is one (it may be from before a failed render), and what it
   * was made from (0081; absent on renders from before).
   */
  output: { at: string; size: number; madeFrom?: MadeFrom } | null;
  /** A tool the document needs that this computer lacks, and people may download: what to offer. */
  needs?: { tool: string; label: string; downloadBytes: number } | null;
}

/** What the app is told about rendering a document. */
export interface RenderInfo {
  /** Formats it can be rendered to here, Kuraa's own first; none if it cannot be. */
  formats: RenderFormat[];
  /** Each of those formats as people see it and as its output is named (0196, step 9). */
  described: RenderFormatInfo[];
  /** Why it cannot be rendered now, if it cannot. */
  unavailable: string | null;
  renders: RenderState[];
}

/** A render asked for (0041, 0093, 0216, 0458). */
export interface RenderRequest {
  /** A document's path, or a folder's to compile it (0093): ending in `/`, the top level `/`. */
  path: string;
  format: RenderFormat;
  by: Asker;
  /** How a folder is compiled (0106). */
  compile?: Json;
  /** The comments a document's Word render puts in (0216): these, or those the workspace holds on it, everyone's or yours (1118). */
  comments?: SentComment[] | 'everyone' | 'mine';
  /** The name its file gives as its author where the document names none (0458). */
  author?: string;
}

/** A block's drawing the page sends the host to keep (blockDrawings.ts). */
export interface KeptDrawing {
  language: string;
  text: string;
  renderer: string;
  version: string;
  svg: string;
}

/** A document's (or folder's) output in a format. */
const OUTPUT = wire<{ path: string; format: RenderFormat }>();

export const RENDERS = {
  /** What a document renders to here, and its latest renders. */
  info: coreRoute({ method: 'GET', path: '/api/renders', query: wire<{ path: string }>(), reply: wire<RenderInfo>() }),
  /** A render started, or joined (202); one that could not start, failed (422, said as the reply). */
  render: coreRoute({ method: 'POST', path: '/api/renders', body: wire<RenderRequest>(), reply: wire<RenderState>() }),
  /** Its latest output in a format, named and typed as its format says. */
  file: coreRoute({ method: 'GET', path: '/api/renders/file', query: OUTPUT, reply: BYTES }),
  /** The files the latest output was made from, as they were (0081), as a zip. */
  madeFrom: coreRoute({ method: 'GET', path: '/api/renders/made-from', query: OUTPUT, reply: BYTES }),
} as const;

export const DRAWINGS = {
  /** A block's drawing, drawn in a page, kept for renders (0196, step 12): checked again by the host, refused (422) saying why. */
  keep: coreRoute({ method: 'POST', path: '/api/drawings', body: wire<KeptDrawing>(), reply: wire<{ kept: true }>() }),
} as const;

// Tools (0831 R10e): TeX, say, downloaded on request and kept once per computer (0045), and what components download
// when first needed (pandoc, Typst: 0135). The host's tool-routes.ts answers them, the page's hostApi.ts asks them.
import { coreRoute, wire } from './route.js';
import type { Asker } from './files.js';

export type ToolState = 'absent' | 'downloading' | 'ready' | 'adding' | 'removing';

/** A tool, as the app is told about it (the host's tools.ts and downloads.ts). */
export interface ToolInfo {
  id: string;
  label: string;
  description: string;
  version: string;
  downloadBytes: number;
  state: ToolState;
  /** While downloading or adding: what is happening now. */
  progress: string | null;
  /** Why the last download, addition or removal failed, if it did. */
  error: string | null;
  /** Once downloaded: bytes on this computer, and when. */
  size: number | null;
  installedAt: string | null;
  /** Why it cannot be downloaded here, if it cannot (no build for this kind of computer). */
  unavailable: string | null;
  /** Something to know: it was downloaded for another kind of computer only, say. */
  note: string | null;
  /** If it has parts: what they are called, and how many were added on this computer. */
  parts: { label: string; added: number } | null;
  /** Fetched by the host itself (a renderer's: pandoc, Typst, 0135): downloadable and removable whether or not code runs here. */
  always?: boolean;
  /** The component it is of, which Settings lists it under (0427 §6): a feature's id (a tool's, a renderer's, its own download's), a format's. */
  component?: string | null;
}

/** Every tool and download, and whether people here may download and remove them. */
export interface ToolsInfo {
  /** People here may download tools and remove them. */
  allowInstalls: boolean;
  arch: string | null;
  tools: ToolInfo[];
}

/** What an addition of parts did: ok, in words, and its installer's output. */
export interface ToolResult {
  ok: boolean;
  message: string;
  log: string;
}

/** A download or removal started (202), in words. */
const started = wire<{ ok: boolean; message: string }>();

export const TOOLS = {
  /** Every tool, its state, size and progress: the downloads first. */
  list: coreRoute({ method: 'GET', path: '/api/tools', reply: wire<ToolsInfo>() }),
  /** A download started, or joined (202); 422 where it could not start. */
  download: coreRoute({ method: 'POST', path: '/api/tools/download', body: wire<{ id: string }>(), reply: started }),
  /** One removed once no render uses it (202); 422 where it could not be. */
  remove: coreRoute({ method: 'POST', path: '/api/tools/remove', body: wire<{ id: string }>(), reply: started }),
  /** Parts added (LaTeX packages), recorded in the workspace, crediting `by` (422 where it did not go through, said as the reply). */
  parts: coreRoute({ method: 'POST', path: '/api/tools/parts', body: wire<{ id: string; names: string[]; by: Asker }>(), reply: wire<ToolResult>() }),
} as const;

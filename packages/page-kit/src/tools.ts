// `kuraa.tools` (0045): the tools this computer has or may download, as the core's service to page parts gives them.
// Apart from index.ts since 0792 R7.
import { coreServicePoint } from './services.js';

/** `kuraa.tools` 1.x, a service point of the core's, always given: the tools a render needs (0045). @since kuraa.tools 1.0 */
export const KURAA_TOOLS = coreServicePoint<ToolService>('kuraa.tools', 1);

/** A tool (TeX, say) as far as a component follows it (0045). */
export interface ToolState {
  id: string;
  label: string;
  state: 'absent' | 'downloading' | 'ready' | 'adding' | 'removing';
  progress: string | null;
  error: string | null;
}

/** The tools this computer has or may download (0045). */
export interface ToolService {
  list(): Promise<{ tools: ToolState[] }>;
  /** Download a tool; follow it with list(). */
  download(id: string): Promise<void>;
  /** Be told when the host says a tool changed (downloaded, removed). Returns how to stop. */
  onChanged(fn: () => void): () => void;
}

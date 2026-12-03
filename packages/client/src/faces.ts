// A document's font (decision 0274): the faces Kuraa bundles (IBM Plex Mono, the default; IBM Plex Serif; IBM Plex
// Sans) and the system's serif, a short list chosen in Settings › You, kept in this browser for this person alone, as their theme
// is (0173). A choice wins over the theme's `serif`; none (the first, "as the theme has it") leaves the theme's.
// The files are in ./fonts/, written by scripts/fonts.mjs with their @font-face rules (faces.css).
import { browserStorage } from '@kuraa/feature-kit/storage';

export type FaceId = 'mono' | 'serif' | 'sans' | 'system';

export interface Face {
  id: FaceId;
  /** Its name for people: the face's own. */
  label: string;
  /** The page's font list for a document's text in it: the face, then the system's for what it lacks. */
  stack: string;
}

export const FACES: readonly Face[] = [
  { id: 'mono', label: 'IBM Plex Mono', stack: "'Kuraa Mono', ui-monospace, 'SF Mono', Menlo, Consolas, monospace" },
  { id: 'serif', label: 'IBM Plex Serif', stack: "'Kuraa Serif', 'Iowan Old Style', 'Palatino Linotype', Georgia, serif" },
  { id: 'sans', label: 'IBM Plex Sans', stack: "'Kuraa Sans', system-ui, -apple-system, 'Segoe UI', sans-serif" },
  { id: 'system', label: '', stack: "'Iowan Old Style', 'Palatino Linotype', Georgia, serif" },
];

const KEY = 'kuraa:face';

/** The face chosen in this browser, or null: the theme's. */
export function chosenFace(): Face | null {
  const id = browserStorage().local.get(KEY);
  return FACES.find((f) => f.id === id) ?? null;
}

/** Keep a choice (null: the theme's again). The page is shown in it by theme.ts's paint. */
export function keepFace(id: FaceId | null): void {
  if (id) browserStorage().local.set(KEY, id);
  else browserStorage().local.remove(KEY);
}

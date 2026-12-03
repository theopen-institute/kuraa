// A document's font (decision 0274): the faces Kuraa bundles (feature-kit's BUNDLED_FACES: IBM Plex Mono, the
// default, and the faces for writing and reading of step 8) and the system's serif, a list chosen in Settings › You,
// kept in this browser for this person alone, as their theme is (0173). A choice wins over the theme's `serif`; none
// (the first, "as the theme has it") leaves the theme's.
// The files are in ./fonts/, written by scripts/fonts.mjs with their @font-face rules (faces.css).
import { BUNDLED_FACES, type FaceKind } from '@kuraa/feature-kit/theme';
import { browserStorage } from '@kuraa/feature-kit/storage';

export type FaceId = string;

export interface Face {
  id: FaceId;
  /** Its name for people: the face's own; the system's serif's is said by the chooser. */
  label: string;
  kind: FaceKind;
  /** The page's font list for a document's text in it: the face, then the system's for what it lacks. */
  stack: string;
}

export const FACES: readonly Face[] = [
  ...BUNDLED_FACES.map(({ id, label, kind, stack }) => ({ id, label, kind, stack })),
  { id: 'system', label: '', kind: 'serif', stack: "'Iowan Old Style', 'Palatino Linotype', Georgia, serif" },
];

const KEY = 'kuraa:face';

/** The face chosen in this browser, or null: the theme's (also where the face kept is no longer offered). */
export function chosenFace(): Face | null {
  const id = browserStorage().local.get(KEY);
  return FACES.find((f) => f.id === id) ?? null;
}

/** Keep a choice (null: the theme's again). The page is shown in it by theme.ts's paint. */
export function keepFace(id: FaceId | null): void {
  if (id) browserStorage().local.set(KEY, id);
  else browserStorage().local.remove(KEY);
}

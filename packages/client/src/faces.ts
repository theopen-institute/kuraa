// A document's font (decision 0274): the faces Kuraa bundles (feature-kit's BUNDLED_FACES: IBM Plex Mono, the
// default, and the faces for writing and reading of step 8), the system's serif, and the fonts this person's own
// themes bring (step 8: Your fonts), a list chosen in Settings › You, kept in this browser for this person alone, as
// their theme is (0173). A choice wins over the theme's `serif`; none (the first, "as the theme has it") leaves the
// theme's. Kuraa's files are in ./fonts/, written by scripts/fonts.mjs with their @font-face rules (faces.css).
import { BUNDLED_FACES, FACE_FALLBACKS, fontFileFamily, fontNames, type FaceKind, type FontFile, type NamedTheme } from '@kuraa/feature-kit/theme';
import { browserStorage } from '@kuraa/feature-kit/storage';

export type FaceId = string;

export interface Face {
  id: FaceId;
  /** Its name for people: the face's own; the system's serif's is said by the chooser. */
  label: string;
  /** Its kind, or `own`: a font one of this person's themes brings. */
  kind: FaceKind | 'own';
  /** The page's font list for a document's text in it: the face, then the system's for what it lacks. */
  stack: string;
  /** A font of one's own: the theme that brings it, and its files there (each with its place in the theme's list). */
  own?: { theme: string; themeLabel: string; files: { file: FontFile; n: number }[] };
}

export const FACES: readonly Face[] = [
  ...BUNDLED_FACES.map(({ id, label, kind, stack }) => ({ id, label, kind, stack })),
  { id: 'system', label: '', kind: 'serif', stack: "'Iowan Old Style', 'Palatino Linotype', Georgia, serif" },
];

/** The id of a font of one's own: its family, which names it in the page too. */
const OWN = 'own:';

/**
 * The fonts this person's own themes bring, each family once (from the first theme that brings it), with all its files
 * there (its weights and styles). After it, the system's of the kind its theme puts it among: monospaced where the
 * theme names it for code alone, else serif.
 */
export function ownFaces(themes: readonly NamedTheme[]): Face[] {
  const out: Face[] = [];
  for (const { id, theme } of themes) {
    for (const [n, file] of (theme.fontFiles ?? []).entries()) {
      const family = file.family;
      const faceId = `${OWN}${family.toLowerCase()}`;
      const known = out.find((f) => f.id === faceId);
      if (known) {
        if (known.own!.theme === id) known.own!.files.push({ file, n });
        continue;
      }
      const named = (k: 'serif' | 'mono') => fontNames(theme.fonts?.[k] ?? '').some((x) => x.toLowerCase() === family.toLowerCase());
      const kind: FaceKind = named('mono') && !named('serif') ? 'mono' : 'serif';
      out.push({ id: faceId, label: family, kind: 'own', stack: `'${fontFileFamily(family)}', ${FACE_FALLBACKS[kind]}`, own: { theme: id, themeLabel: theme.label, files: [{ file, n }] } });
    }
  }
  return out;
}

/** Every font a document may be drawn in, with those of these themes of one's own. */
export const facesWith = (themes: readonly NamedTheme[]): Face[] => [...FACES, ...ownFaces(themes)];

/** What a face is chosen for: a document's text (Document font), or its title and headings (Title font, step 8). */
export type FaceRole = 'text' | 'title';
const KEYS: Record<FaceRole, string> = { text: 'kuraa:face', title: 'kuraa:title-face' };

/**
 * The face chosen in this browser for a document's text or its title, among Kuraa's and those of these themes of
 * one's own, or null: the theme's (also where the face kept is no longer offered, a theme of one's own that brought it
 * removed).
 */
export function chosenFace(themes: readonly NamedTheme[] = [], role: FaceRole = 'text'): Face | null {
  const id = browserStorage().local.get(KEYS[role]);
  if (!id) return null;
  return (id.startsWith(OWN) ? ownFaces(themes) : FACES).find((f) => f.id === id) ?? null;
}

/** Keep a choice (null: the theme's again). The page is shown in it by theme.ts's paint. */
export function keepFace(id: FaceId | null, role: FaceRole = 'text'): void {
  if (id) browserStorage().local.set(KEYS[role], id);
  else browserStorage().local.remove(KEYS[role]);
}

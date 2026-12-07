// `shell.surfaces` 1 → 2 (0434 §4, §5): a provider contract alone (the shell gives a surface nothing but its frame, which
// `mount` is given, the same object in both majors). 2 is 1 with the editor's views (`SurfaceFrame.editor`,
// `SurfaceDocument.view()`, ProseMirror's) `kuraa.prosemirror`'s, so that a ProseMirror major majors that point alone.
// A component built against 1 (its manifest naming `shell.surfaces` 1.x) has its surfaces read as they are (2 takes
// them unchanged), and its manifest naming `shell.surfaces` 1 names `kuraa.prosemirror` 1.2 too (`names`), as
// `kuraa.rooms` 1's does (kuraa-rooms-1.ts).
import { translation } from '@kuraa-writer/feature-kit';
import type { Surface, Surface1 } from '../surfaces.js';

/** The points `shell.surfaces` 2 left 1's members to, at the version they started at: a part naming 1 names them. */
export const MOVED_FROM_SURFACES_1 = Object.freeze({
  // A surface's frame's editor view and the open document's beside it (0434 §5).
  'kuraa.prosemirror': '1.2',
} as const);

/** The step: the same surface, and the point it named in 1 without saying so. */
export const SHELL_SURFACES_1 = translation<Surface, Surface1>('shell.surfaces', 1, {
  contributed: (old) => old,
  names: MOVED_FROM_SURFACES_1,
});

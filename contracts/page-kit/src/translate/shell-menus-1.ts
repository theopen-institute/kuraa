// `shell.menus` 1 → 2 (0434 §4, §5): a provider contract alone (the shell gives a menu's entries nothing but the open
// document they are made for, `DocumentMenuContext`, the same object in both majors). 2 is 1 with the ⋯ menu's editor
// view (`DocumentMenuContext.view()`, ProseMirror's) `kuraa.prosemirror`'s, so that a ProseMirror major majors that point
// alone. A component built against 1 (its manifest naming `shell.menus` 1.0) has its contributions read as they are (2
// takes them unchanged), and its manifest naming `shell.menus` 1 names `kuraa.prosemirror` 1.2 too (`names`), as
// `kuraa.rooms` 1's does (kuraa-rooms-1.ts).
import { translation } from '@kuraa-writer/feature-kit';
import type { ShellMenus, ShellMenus1 } from '../shell.js';

/** The points `shell.menus` 2 left 1's members to, at the version they started at: a part naming 1 names them. */
export const MOVED_FROM_MENUS_1 = Object.freeze({
  // The ⋯ menu's editor view (0434 §5).
  'kuraa.prosemirror': '1.2',
} as const);

/** The step: the same contribution, and the point it named in 1 without saying so. */
export const SHELL_MENUS_1 = translation<ShellMenus, ShellMenus1>('shell.menus', 1, {
  contributed: (old) => old,
  names: MOVED_FROM_MENUS_1,
});

// The translations that serve page-kit's older majors (0434 §4; SERVED, in points.ts): one step from each served major to
// the next, each in a file of its own beside this one (`shell-tabs-1.ts`: `translation<Tab2, Tab>('shell.tabs', 1, …)`),
// pure functions over the two majors' declarations, listed here; and a retired point's last step (0434 §5:
// `shell.providers` 1, split into a point per provider).
import type { AnyTranslation } from '@kuraa-writer/feature-kit';
import { KURAA_CODE_1 } from './kuraa-code-1.js';
import { KURAA_FORMATS_1 } from './kuraa-formats-1.js';
import { KURAA_PAGE_5 } from './kuraa-page-5.js';
import { KURAA_ROOMS_1 } from './kuraa-rooms-1.js';
import { SHELL_MENUS_1 } from './shell-menus-1.js';
import { SHELL_PROVIDERS_1 } from './shell-providers-1.js';
import { SHELL_SURFACES_1 } from './shell-surfaces-1.js';
import { SHELL_TABS_1 } from './shell-tabs-1.js';

/**
 * Every step of page-kit's translations: `kuraa.page` 5 → 6 (0434 §5: `kuraa.drag`, `kuraa.page.files` and
 * `kuraa.page.window` split out), `kuraa.rooms` 1 → 2 and `kuraa.formats` 1 → 2 (0434 §6: their ProseMirror members
 * now `kuraa.prosemirror`'s), `kuraa.code` 1 → 2 (1000 M2: a document's runner now Running code's `code.runner`), `shell.providers` 1 retired (0434 §5, a point per provider), `shell.tabs` 1 → 2
 * (0434 §5: a document's surface split out, `shell.document-surface`), and `shell.surfaces` 1 → 2 and `shell.menus`
 * 1 → 2 (0434 §5: their editor views now `kuraa.prosemirror`'s).
 */
export const TRANSLATIONS: readonly AnyTranslation[] = [KURAA_PAGE_5, KURAA_ROOMS_1, KURAA_FORMATS_1, KURAA_CODE_1, SHELL_PROVIDERS_1, SHELL_TABS_1, SHELL_SURFACES_1, SHELL_MENUS_1];

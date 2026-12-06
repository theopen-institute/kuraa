// The translations that serve page-kit's older majors (0434 §4; SERVED, in points.ts): one step from each served major to
// the next, each in a file of its own beside this one (`shell-tabs-1.ts`: `translation<Tab2, Tab>('shell.tabs', 1, …)`),
// pure functions over the two majors' declarations, listed here.
import type { AnyTranslation } from '@kuraa-writer/feature-kit';
import { KURAA_FORMATS_1 } from './kuraa-formats-1.js';
import { KURAA_PAGE_5 } from './kuraa-page-5.js';
import { KURAA_ROOMS_1 } from './kuraa-rooms-1.js';

/**
 * Every step of page-kit's translations: `kuraa.page` 5 → 6 (0434 §5: `kuraa.drag`, `kuraa.page.files` and
 * `kuraa.page.window` split out), `kuraa.rooms` 1 → 2 and `kuraa.formats` 1 → 2 (0434 §6: their ProseMirror members
 * now `kuraa.prosemirror`'s).
 */
export const TRANSLATIONS: readonly AnyTranslation[] = [KURAA_PAGE_5, KURAA_ROOMS_1, KURAA_FORMATS_1];

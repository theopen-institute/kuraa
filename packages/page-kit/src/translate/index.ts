// The translations that serve page-kit's older majors (0434 §4; SERVED, in points.ts): one step from each served major to
// the next, each in a file of its own beside this one (`shell-tabs-1.ts`: `translation<Tab2, Tab>('shell.tabs', 1, …)`),
// pure functions over the two majors' declarations, listed here.
import type { AnyTranslation } from '@kuraa-writer/feature-kit';
import { KURAA_PAGE_5 } from './kuraa-page-5.js';

/** Every step of page-kit's translations: `kuraa.page` 5 → 6 (0434 §5, `kuraa.drag` split out). */
export const TRANSLATIONS: readonly AnyTranslation[] = [KURAA_PAGE_5];

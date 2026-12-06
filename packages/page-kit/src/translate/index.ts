// The translations that serve page-kit's older majors (0434 §4; SERVED, in points.ts): one step from each served major to
// the next, each in a file of its own beside this one (`shell-tabs-1.ts`: `translation<Tab2, Tab>('shell.tabs', 1, …)`),
// pure functions over the two majors' declarations, listed here; and a retired point's last step (0434 §5:
// `shell.providers` 1, split into a point per provider).
import type { AnyTranslation } from '@kuraa-writer/feature-kit';
import { SHELL_PROVIDERS_1 } from './shell-providers-1.js';

/** Every step of page-kit's translations. */
export const TRANSLATIONS: readonly AnyTranslation[] = [SHELL_PROVIDERS_1];

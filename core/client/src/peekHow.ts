// How a peek over the page was last shown (0596): at its right or in its middle, as the person last had one, turned in
// its bar or opened so; the way a link's Peek shows the next. A choice kept in this browser, affecting no one else.

import { browserStorage } from '@kuraa-writer/feature-kit/storage';
import type { PeekHow } from './layout.js';

const KEY = 'kuraa:peek-how';

/** How the next peek opened as `peek` is shown: as the last one was; at first, at the side. */
export function loadPeekHow(): PeekHow {
  return browserStorage().local.get(KEY) === 'center' ? 'center' : 'side';
}

export function savePeekHow(how: PeekHow): void {
  browserStorage().local.set(KEY, how);
}

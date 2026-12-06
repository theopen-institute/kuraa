// Which format editor modules (markdown cues, footnote ordering, chunk fences)
// are off for this person: a choice kept in this browser, affecting no one else.

import { browserStorage } from '@kuraa-writer/feature-kit/storage';

const KEY = 'kuraa:editors-off';

/** Type ids whose editor module this person has turned off. */
export function loadEditorsOff(): string[] {
  try {
    const v = JSON.parse(browserStorage().local.get(KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveEditorsOff(ids: string[]): void {
  browserStorage().local.set(KEY, JSON.stringify(ids));
}

const BAR_KEY = 'kuraa:format-bar';

/** The formatting bar over the text, on a computer (0396): shown unless this person hid it. */
export function loadFormatBar(): boolean {
  return browserStorage().local.get(BAR_KEY) !== 'hidden';
}

export function saveFormatBar(shown: boolean): void {
  browserStorage().local.set(BAR_KEY, shown ? 'shown' : 'hidden');
}

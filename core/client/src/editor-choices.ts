// Which format editor modules (markdown cues, footnote ordering, chunk fences)
// are off for this person: a choice kept in this browser, affecting no one else.

import { browserStorage } from '@kuraa-writer/feature-kit/storage';
import { exceptionsOf, type PersonExceptions } from './features.js';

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

const IN_KEY = 'kuraa:editing-in';
const HERE_KEY = 'kuraa:editing-here';

/**
 * Formatting as you type set otherwise for a workspace (0662), by workspace, each format on or off there: yours, as the
 * default is, kept with your settings where the hub keeps them, and in this browser too.
 */
export function loadEditingIn(): PersonExceptions {
  try {
    return exceptionsOf(JSON.parse(browserStorage().local.get(IN_KEY) ?? '{}'));
  } catch {
    return {};
  }
}
export function saveEditingIn(all: PersonExceptions): void {
  browserStorage().local.set(IN_KEY, JSON.stringify(all));
}
/** Formatting as you type set otherwise on this device (0662), each format on or off: this device's alone. */
export function loadEditingHere(): Record<string, boolean> {
  try {
    const v = JSON.parse(browserStorage().local.get(HERE_KEY) ?? '{}') as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([, on]) => typeof on === 'boolean')) as Record<string, boolean> : {};
  } catch {
    return {};
  }
}
export function saveEditingHere(switches: Record<string, boolean>): void {
  browserStorage().local.set(HERE_KEY, JSON.stringify(switches));
}

const BAR_KEY = 'kuraa:format-bar';

/** The formatting bar over the text, on a computer (0396): shown unless this person hid it. */
export function loadFormatBar(): boolean {
  return browserStorage().local.get(BAR_KEY) !== 'hidden';
}

export function saveFormatBar(shown: boolean): void {
  browserStorage().local.set(BAR_KEY, shown ? 'shown' : 'hidden');
}

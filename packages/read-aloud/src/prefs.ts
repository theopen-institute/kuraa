// Reading aloud's settings (0254): the speed, and the voice chosen for each language. Kept in this browser, as
// composition mode's are (0120): the voices one computer has are not another's.
import { browserStorage } from '@kuraa-writer/feature-kit/client';

export interface ReadAloudPrefs {
  /** 1 is the voice's own pace. */
  speed: number;
  /** The voice chosen, by a language's first part ('en', 'de'). */
  voices: Record<string, string>;
}

export const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];
const KEY = 'kuraa.read-aloud';

function read(): ReadAloudPrefs {
  try {
    const v = JSON.parse(browserStorage().local.get(KEY) ?? 'null') as Partial<ReadAloudPrefs> | null;
    const speed = typeof v?.speed === 'number' && v.speed >= 0.5 && v.speed <= 4 ? v.speed : 1;
    const voices = v?.voices && typeof v.voices === 'object' ? Object.fromEntries(Object.entries(v.voices).filter(([, id]) => typeof id === 'string')) : {};
    return { speed, voices };
  } catch {
    return { speed: 1, voices: {} };
  }
}

let current: ReadAloudPrefs | null = null;

export const prefs = (): ReadAloudPrefs => (current ??= read());

export function setPrefs(change: Partial<ReadAloudPrefs>): void {
  current = { ...prefs(), ...change };
  try {
    browserStorage().local.set(KEY, JSON.stringify(current));
  } catch {
    // Where nothing can be kept (a private window): for this page only.
  }
}

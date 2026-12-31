// What the Devices view keeps of itself (0429, step 2): the person's, whichever workspace is open. What was chosen in it
// (the filter, the folders open, the devices listed already, how far down) is kept for them in this browser (0173: their
// own storage); what it showed, while the page lives, so the view drawn again when the open workspace changes starts as
// it was, looking again meanwhile.
import { browserStorage } from '@kuraa-writer/page-kit';
import type { DeviceLibraryEntry, DeviceOverview } from './contract.js';

const KEPT = 'kuraa:devices-view';

/** What is kept for you: the filter, the folders open (`device:folder`), the devices whose library was listed once, how far down. */
export interface KeptView { filter?: string; expanded?: string[]; listed?: string[]; scroll?: number }

export function keptView(): KeptView {
  try {
    return JSON.parse(browserStorage().local.get(KEPT) ?? '{}') as KeptView;
  } catch {
    return {};
  }
}

export function keepView(v: KeptView): void {
  try {
    browserStorage().local.set(KEPT, JSON.stringify({ ...keptView(), ...v }));
  } catch { /* not kept: no matter */ }
}

/** A device's library as last listed. */
export type ListedLibrary = { entries: DeviceLibraryEntry[]; own: string | null; changes: boolean; linked: string[]; folders?: { id: string; path: string }[]; adds?: boolean; moves?: boolean; trashed?: DeviceLibraryEntry[] };

/** What the view last showed, while the page lives. */
export const lastShown: { overview: DeviceOverview[] | null; libraries: Map<string, ListedLibrary>; changesOff: Set<string> } = {
  overview: null,
  libraries: new Map(),
  changesOff: new Set(),
};

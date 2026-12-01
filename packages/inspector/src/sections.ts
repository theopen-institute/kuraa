// Which sections the inspector shows, and in what order (0200): pure, for the panel and its tests.
import type { InspectorSection } from './contract.js';

/** A section with whose it is: `from:id`. */
export interface Placed {
  key: string;
  from: string;
  section: InspectorSection;
}

/**
 * The sections to show: a workspace's always, a document's while one is open
 * (and it says it shows for it), lower `order` first (absent: 50); equal, in the
 * order given (components' as they are listed).
 */
export function shownSections(all: readonly Placed[], path: string | null, failed?: (p: Placed, e: unknown) => void): Placed[] {
  const shows = (p: Placed): boolean => {
    if (p.section.about === 'workspace') return true;
    if (!path) return false;
    try {
      return p.section.shows ? p.section.shows(path) : true;
    } catch (e) {
      failed?.(p, e);
      return false;
    }
  };
  return all
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => shows(p))
    .sort((a, b) => (a.p.section.order ?? 50) - (b.p.section.order ?? 50) || a.i - b.i)
    .map(({ p }) => p);
}

/** Whether a section is open: as it was left on this device, else open unless it starts shut. */
export const isOpen = (left: Readonly<Record<string, boolean>>, p: Placed): boolean => left[p.key] ?? !p.section.shut;

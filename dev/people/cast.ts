// The sim's people (dev/people): who they are, what they tend to do, and what befalls their devices in a day. A person's
// habits are weights: how often each act is chosen against the others.
import type { Shape } from '../netsim/net.js';

export interface Person {
  name: string;
  engine: 'chromium' | 'webkit';
  size: 'desk' | 'phone';
  /** Where they are at first, and where they go: the world's networks, by name (world.ts). */
  home: string;
  away: string;
  line?: Shape;
  habits: Record<string, number>;
  /** What befalls their device in a day, and how likely each is. */
  mishaps: Record<Mishap, number>;
}
/** lid: asleep and then awake; travel: another network; offline: no network; quit: closed and opened; crash: gone with no warning. */
export type Mishap = 'lid' | 'travel' | 'offline' | 'quit' | 'crash';

export const people: Person[] = [
  {
    // Writes most, at a desk, on a good line.
    name: 'Ana', engine: 'chromium', size: 'desk', home: 'ana-home', away: 'cafe',
    habits: { write: 8, addTo: 4, newDocument: 5, openDocument: 5, cut: 2, embolden: 1, comment: 1, answer: 2, rename: 1, bin: 0.7, search: 1, history: 0.7, people: 0.5, reload: 0.3 },
    mishaps: { lid: 0.3, travel: 0.2, offline: 0.3, quit: 0.3, crash: 0.15 },
  },
  {
    // Restructures what others wrote, on the move, behind a carrier's NAT.
    name: 'Ben', engine: 'webkit', size: 'desk', home: 'ben-home', away: 'hotspot',
    habits: { write: 3, addTo: 5, newDocument: 1, openDocument: 6, cut: 4, embolden: 2, comment: 3, answer: 1, rename: 3, bin: 1.5, search: 2, history: 1, people: 0.5, switchWorkspace: 2, reload: 0.5 },
    mishaps: { lid: 0.4, travel: 0.5, offline: 0.4, quit: 0.3, crash: 0.2 },
  },
  {
    // Reads and comments from a phone on a poor line, away and back all day.
    name: 'Carla', engine: 'webkit', size: 'phone', home: 'hotspot', away: 'ana-home', line: { delayMs: 60, jitterMs: 20, lossPct: 1 },
    habits: { write: 3, addTo: 3, newDocument: 1, openDocument: 7, comment: 4, answer: 3, search: 1.5, people: 0.5, switchWorkspace: 3, reload: 0.5 },
    mishaps: { lid: 0.9, travel: 0.5, offline: 0.4, quit: 0.4, crash: 0.2 },
  },
];

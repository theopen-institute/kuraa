// The sim's people (dev/people): who they are, on which devices, what they tend to do, and what befalls their devices in a
// day; the workspaces they share, and the servers that keep them. Most have Kuraa closed most of the time: a few are on
// at once, by turns (world.ts, `rota`), each back at what they left. A person's habits are weights: how often each act is
// chosen against the others.
import type { Shape } from '../netsim/net.js';

export interface Person {
  /** Their device's name in the sim, and theirs where it is their only one. */
  name: string;
  /** Whose device it is, where they have another. */
  person?: string;
  engine: 'chromium' | 'webkit';
  size: 'desk' | 'phone';
  /** Where they are at first, and where they go: the world's networks, by name (world.ts). */
  home: string;
  away: string;
  line?: Shape;
  habits: Record<string, number>;
  /** What befalls their device in a day, and how likely each is. */
  mishaps: Record<Mishap, number>;
  /** How much they are on, against the others. */
  around?: number;
  /** Not there at first: they come by a link one day (comings.ts). */
  later?: boolean;
}
/** lid: asleep and then awake; travel: another network; offline: no network; quit: closed and opened; crash: gone with no warning. */
export type Mishap = 'lid' | 'travel' | 'offline' | 'quit' | 'crash';

/** A workspace of theirs: who made it, who is in it from the first, and on which servers it is. */
export interface Shared {
  name: string;
  by: string;
  with: string[];
  /** Those of them who may only read it. */
  reads?: string[];
  servers: string[];
  /** End-to-end encrypted as it is made: its servers carry it and cannot read it. */
  sealed?: boolean;
  /** A folder in it that only some of them read, encrypted: neither the others' devices nor a server have its text. */
  quiet?: { folder: string; readers: string[] };
}
export interface Server {
  name: string;
  /** What it calls itself; with no web side, by its computer's name. */
  label: string;
  address: string;
  /** With accounts, mail and the app on its web side, for whoever has a browser alone. */
  web?: boolean;
}

export const servers: Server[] = [
  { name: 'server', label: 'Field server', address: '11.0.0.20', web: true },
  { name: 'archive', label: 'archive', address: '11.0.0.21' },
];

export const workspaces: Shared[] = [
  { name: 'Harbour book', by: 'Ana', with: ['Ben', 'Carla', 'Dora', 'Emil', 'Farid', 'Greta', 'Hugo', 'Ines'], servers: ['server'], quiet: { folder: 'interviews', readers: ['Ana', 'Ben', 'Dora'] } },
  { name: 'Grant proposal', by: 'Ben', with: ['Carla', 'Farid', 'Emil'], reads: ['Emil'], servers: ['archive'] },
  { name: 'Two of us', by: 'Dora', with: ['Carla'], servers: ['server', 'archive'], sealed: true },
  // On no server: what is written in it moves only while two of them are on together. People come to it and leave it (comings.ts).
  { name: 'Ferry notes', by: 'Farid', with: ['Hugo', 'Greta'], servers: [] },
];

const reader = { openDocument: 7, search: 2, history: 1, people: 0.5, switchWorkspace: 3 };
const writer = { write: 5, addTo: 4, newDocument: 2, openDocument: 6, cut: 2, embolden: 1, comment: 2, answer: 2, rename: 1, bin: 0.7, search: 1, history: 0.7, people: 0.5, switchWorkspace: 2, reload: 0.4 };
const calm: Person['mishaps'] = { lid: 0.3, travel: 0.2, offline: 0.3, quit: 0.2, crash: 0.1 };
const moving: Person['mishaps'] = { lid: 0.6, travel: 0.5, offline: 0.4, quit: 0.3, crash: 0.15 };
const poor: Shape = { delayMs: 60, jitterMs: 20, lossPct: 1 };

export const people: Person[] = [
  {
    // Writes most, at a desk, on a good line.
    name: 'Ana', engine: 'chromium', size: 'desk', home: 'ana-home', away: 'cafe', around: 3, mishaps: calm,
    habits: { write: 8, addTo: 4, newDocument: 5, openDocument: 5, cut: 2, embolden: 1, comment: 1, answer: 2, rename: 1, bin: 0.7, search: 1, history: 0.7, people: 0.5, reload: 0.3 },
  },
  // Her phone: what she wrote at her desk, looked through and mended elsewhere, both on at once now and then.
  { name: 'AnaPhone', person: 'Ana', engine: 'webkit', size: 'phone', home: 'ana-home', away: 'hotspot', line: poor, around: 1.5, mishaps: moving, habits: { ...reader, write: 2, addTo: 4, comment: 2, answer: 2 } },
  {
    // Restructures what others wrote, on the move, behind a carrier's NAT.
    name: 'Ben', engine: 'webkit', size: 'desk', home: 'ben-home', away: 'hotspot', around: 2.5, mishaps: { lid: 0.4, travel: 0.5, offline: 0.4, quit: 0.3, crash: 0.2 },
    habits: { write: 3, addTo: 5, newDocument: 1, openDocument: 6, cut: 4, embolden: 2, comment: 3, answer: 1, rename: 3, bin: 1.5, search: 2, history: 1, people: 0.5, switchWorkspace: 2, reload: 0.5 },
  },
  {
    // Reads and comments from a phone on a poor line, away and back all day.
    name: 'Carla', engine: 'webkit', size: 'phone', home: 'hotspot', away: 'ana-home', line: poor, around: 2.5, mishaps: { lid: 0.9, travel: 0.5, offline: 0.4, quit: 0.4, crash: 0.2 },
    habits: { write: 3, addTo: 3, newDocument: 1, openDocument: 7, comment: 4, answer: 3, search: 1.5, people: 0.5, switchWorkspace: 3, reload: 0.5 },
  },
  { name: 'Dora', engine: 'chromium', size: 'desk', home: 'ana-home', away: 'cafe', around: 2, mishaps: calm, habits: writer },
  { name: 'DoraPhone', person: 'Dora', engine: 'webkit', size: 'phone', home: 'ana-home', away: 'hotspot', line: poor, around: 1, mishaps: moving, habits: { ...reader, write: 2, addTo: 3, comment: 2 } },
  // Reads one of theirs only, and writes in the other.
  { name: 'Emil', engine: 'chromium', size: 'desk', home: 'cafe', away: 'ben-home', around: 1.5, mishaps: calm, habits: { ...writer, openDocument: 9, switchWorkspace: 4 } },
  { name: 'Farid', engine: 'webkit', size: 'desk', home: 'ben-home', away: 'cafe', around: 1.5, mishaps: calm, habits: writer },
  { name: 'Greta', engine: 'chromium', size: 'phone', home: 'hotspot', away: 'ben-home', line: poor, around: 1.5, mishaps: moving, habits: { ...writer, switchWorkspace: 4 } },
  { name: 'Hugo', engine: 'chromium', size: 'desk', home: 'hotspot', away: 'cafe', around: 1, mishaps: moving, habits: writer },
  // On now and then alone: days behind each time.
  { name: 'Ines', engine: 'chromium', size: 'desk', home: 'cafe', away: 'ana-home', around: 0.5, mishaps: calm, habits: writer },
  { name: 'Jonas', engine: 'chromium', size: 'desk', home: 'ben-home', away: 'hotspot', around: 1, later: true, mishaps: calm, habits: writer },
  { name: 'Kira', engine: 'webkit', size: 'phone', home: 'ana-home', away: 'hotspot', around: 1, later: true, mishaps: moving, habits: { ...writer, reload: 1 } },
  { name: 'Lev', engine: 'chromium', size: 'desk', home: 'cafe', away: 'ana-home', around: 1, later: true, mishaps: calm, habits: writer },
];

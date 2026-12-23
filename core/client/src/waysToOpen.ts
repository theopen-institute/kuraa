// The ways a document can be opened (1016): one list, each with its name, where it fits, and which others it stands for
// where they do not. The file menu, a component's menu and a set's Open in read it (`ctx.window.waysToOpen`), so a way
// added here is offered by all of them. What each does is openTarget's (paneCommands.ts).
import type { OpenIn, WayToOpen } from '@kuraa-writer/page-kit';
import { S } from './strings.js';

/** What the window has room for, and what the shell can do: what decides which ways are offered. */
export interface Room {
  /** A phone's width (0294): a peek is one sheet, whichever way it is asked for. */
  phone: boolean;
  /** One pane seen at a time (0343): a pane beside is a tab. */
  onePane: boolean;
  /** Another window can be opened (a browser's, the desktop app's). */
  windows: boolean;
}

type Way = Exclude<OpenIn, 'here'>;
interface Kind {
  in: OpenIn;
  /** What it is called as a choice of where (a set's Open in), and as something to do (a file's menu). */
  name: () => string;
  menu: () => string;
  fits: (room: Room) => boolean;
  /** The ones it stands for where they do not fit: opened so, they open as it does. */
  standsFor?: readonly Way[];
}

const KINDS: readonly Kind[] = [
  { in: 'here', name: () => S.ways.page, menu: () => S.peek.openAsPage, fits: () => true },
  { in: 'tab', name: () => S.ways.tab, menu: () => S.panes.newTab, fits: () => true, standsFor: ['beside', 'window'] },
  { in: 'beside', name: () => S.ways.beside, menu: () => S.panes.openToSide, fits: (r) => !r.onePane },
  { in: 'window', name: () => S.ways.window, menu: () => S.ways.openInWindow, fits: (r) => r.windows && !r.onePane },
  { in: 'side-peek', name: () => S.ways.sidePeek, menu: () => S.peek.inSide, fits: (r) => !r.phone },
  { in: 'center-peek', name: () => S.ways.centerPeek, menu: () => S.peek.inCenter, fits: (r) => !r.phone },
  { in: 'peek', name: () => S.ways.peek, menu: () => S.ways.openInPeek, fits: (r) => r.phone, standsFor: ['side-peek', 'center-peek'] },
];

/** The ways that differ in this room, in the order they are offered; `here` first. */
export function waysToOpen(room: Room): WayToOpen[] {
  const fit = KINDS.filter((k) => k.fits(room));
  const has = new Set(fit.map((k) => k.in));
  return fit.map((k) => ({ in: k.in, name: k.name(), menu: k.menu(), also: (k.standsFor ?? []).filter((w) => !has.has(w)) }));
}

/** How something asked to be opened one way is opened in this room: that way, or the one standing for it. */
export function wayIn(room: Room, how: OpenIn): OpenIn {
  // A peek shown as the last one was (0596) is a way of asking in any room, not one of its own but on a phone.
  if (how === 'peek') return how;
  return waysToOpen(room).find((w) => w.in === how || w.also.includes(how))?.in ?? how;
}

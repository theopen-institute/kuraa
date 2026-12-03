// The updates window's bridge (Check for Updates…: shell.rs's show_updates),
// as window.updates, what its page (the Electron app's static/updates.html) draws
// from: what to show, as it changes, and which button was pressed. Nothing else.
// The shell sends how updating stands (updates.rs, in the shape of the Electron
// app's UpdateStatus); what that shows is worked out here, by the same pure
// function the Electron app's window uses (update-view.ts), with its words.
import { updateView, type UpdateChoice, type UpdateStatus, type UpdateView } from './update-view.js';

declare global {
  interface Window {
    __kuraaUpdates?: (status: UpdateStatus) => void;
    /** The version of the code running: the shell's own, or code downloaded since (0145). Set by the shell before this runs. */
    __kuraaVersion?: string;
  }
}

// Not built in: the shell carries this bridge, and its fingerprint (0145) would change at every release.
const __KURAA_VERSION__ = String(window.__kuraaVersion ?? '');

const invoke = (cmd: string, args?: Record<string, unknown>) => window.__TAURI_INTERNALS__?.invoke(cmd, args).catch(() => undefined);

let show: ((v: UpdateView) => void) | null = null;
let last: UpdateStatus | null = null;
window.__kuraaUpdates = (status) => {
  last = status;
  show?.(updateView(status, __KURAA_VERSION__));
};

// The window's height, one call at a time: calls made together may arrive in any order, and
// Checking for updates… (no detail line) turning straight into Downloading… left the window at
// the shorter height, its buttons cut off. The latest height asked for is the last one sent.
let wanted: number | null = null;
let sizing = false;
/** The last height the window was given. */
let given: number | null = null;
const fit = async () => {
  sizing = true;
  let sent: number | null = null;
  while (wanted !== null && wanted !== sent) {
    sent = wanted;
    await invoke('updates_size', { height: sent });
    given = sent;
  }
  sizing = false;
};

// The page's height, and how much less of the window the page gets than the height asked for:
// on macOS 27 a window given the page's height showed it a title bar short, the buttons cut off
// (and scrolled up a little, to the focused one). What is short is seen once the window is
// sized, as the page's own height (innerHeight), and the window asked for again with it added.
let page: number | null = null;
let short = 0;
const want = () => {
  if (page === null) return;
  wanted = Math.ceil(page + short);
  if (!sizing) void fit();
};
window.addEventListener('resize', () => {
  if (given === null) return;
  const seen = given - window.innerHeight;
  // Only ever more (a page given more than asked for fits already), and within reason.
  if (seen >= 0 && seen < 200 && Math.abs(seen - short) >= 1) {
    short = seen;
    want();
  }
});

Object.defineProperty(window, 'updates', {
  value: Object.freeze({
    onView: (fn: (v: UpdateView) => void) => {
      show = fn;
      if (last) fn(updateView(last, __KURAA_VERSION__));
      void invoke('updates_ready');
    },
    choose: (choice: UpdateChoice) => void invoke('updates_choose', { choice }),
    /** A link in the notes shown (0262): in the browser. */
    open: (url: string) => void invoke('updates_open', { url }),
    size: (height: number) => {
      page = height;
      want();
    },
  }),
});

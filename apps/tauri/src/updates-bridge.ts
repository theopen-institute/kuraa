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
const fit = async () => {
  sizing = true;
  let sent: number | null = null;
  while (wanted !== null && wanted !== sent) {
    sent = wanted;
    await invoke('updates_size', { height: sent });
  }
  sizing = false;
};

Object.defineProperty(window, 'updates', {
  value: Object.freeze({
    onView: (fn: (v: UpdateView) => void) => {
      show = fn;
      if (last) fn(updateView(last, __KURAA_VERSION__));
      void invoke('updates_ready');
    },
    choose: (choice: UpdateChoice) => void invoke('updates_choose', { choice }),
    size: (height: number) => {
      wanted = height;
      if (!sizing) void fit();
    },
  }),
});

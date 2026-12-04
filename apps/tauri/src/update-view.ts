// What the updates window shows (update-window.ts), from how updating stands
// (updates.ts): a pure function, so the words and the bar are worked out in one
// place, tested without Electron, and the window's page only draws them.
import { releasesHtml } from './release-notes.js';
import { D } from './strings.js';

/** How far a download has come (electron-updater's ProgressInfo). */
export interface UpdateProgress {
  percent: number;
  transferred: number;
  total: number;
  bytesPerSecond: number;
}

/** An earlier release's notes (0296): its version, its page, and the notes, Markdown. */
export interface EarlierNotes {
  version: string;
  notes?: string | null;
  text: string;
}

/** How updating stands. */
export type UpdateStatus =
  | { kind: 'checking' }
  | { kind: 'none' }
  /**
   * notes: where the release's notes are (an https address), if it says (0143); text: the notes, Markdown, if it has
   * them (0262); earlier: the notes of the releases since the version running, newest first (0296).
   */
  | { kind: 'downloading'; version: string; progress: UpdateProgress | null; notes?: string | null; text?: string | null; earlier?: EarlierNotes[] }
  | { kind: 'ready'; version: string; notes?: string | null; text?: string | null; earlier?: EarlierNotes[] }
  /** Not downloaded on its own while the device saves data (0389): downloaded when asked, or once data may be spent. */
  | { kind: 'waiting'; version: string; notes?: string | null; text?: string | null; earlier?: EarlierNotes[] }
  /** Not downloaded, as it would no longer sync with these servers, which do not update themselves (0293). */
  | { kind: 'held'; version: string; servers: HeldServer[]; notes?: string | null; text?: string | null; earlier?: EarlierNotes[] }
  | { kind: 'failed'; message: string }
  /** This copy does not update itself, and why. */
  | { kind: 'off'; why: string };

/** A server a release would leave behind (0293): its name, its workspace's, the release it last said it runs. */
export interface HeldServer {
  server: string;
  workspace: string;
  release: string | null;
}

/** A button of the window, by what it does. */
export type UpdateChoice = 'restart' | 'later' | 'hide' | 'ok' | 'notes' | 'anyway' | 'download';

export interface UpdateView {
  message: string;
  detail: string;
  /** The bar: how far, 0 to 1; null: going, how far not known yet; absent: no bar. */
  progress?: number | null;
  tone: 'info' | 'warning';
  /** The first is the default (Return). */
  buttons: { choice: UpdateChoice; label: string }[];
  /** Release Notes (choice 'notes'), apart from the buttons: the release being downloaded, or downloaded, has notes. */
  notes?: string;
  /** The notes themselves, as HTML safe to show (release-notes.ts), where the release has them (0262); with those since the version running (0296). */
  whatsNew?: string;
}

/** A number of bytes as people read it: 840 KB, 12.4 MB. */
export function bytes(n: number): string {
  if (n < 1000) return `${Math.round(n)} B`;
  const units = ['KB', 'MB', 'GB'];
  let v = n / 1000;
  let i = 0;
  while (v >= 1000 && i < units.length - 1) {
    v /= 1000;
    i++;
  }
  return `${v < 10 ? v.toFixed(1) : Math.round(v)} ${units[i]}`;
}

export function updateView(s: UpdateStatus, current: string): UpdateView {
  const coming = s.kind === 'downloading' || s.kind === 'ready' || s.kind === 'held' || s.kind === 'waiting';
  // Its notes and those of each release since the version running (0296), newest first.
  const releases = coming ? [...(s.text ? [{ version: s.version, notes: s.notes, text: s.text }] : []), ...(s.earlier ?? []).filter((e) => e.text)] : [];
  // The notes shown in the window where the release has them, its page then a link beside them; else the page alone.
  const notes = {
    ...(coming && s.notes ? { notes: releases.length ? D.updates.notesPage : D.updates.notes } : {}),
    ...(releases.length ? { whatsNew: releasesHtml(releases, D.updates.version) } : {}),
  };
  const ok = [{ choice: 'ok' as const, label: D.updates.ok }];
  switch (s.kind) {
    case 'checking':
      return { message: D.updates.checking, detail: '', progress: null, tone: 'info', buttons: [{ choice: 'hide', label: D.updates.hide }] };
    case 'none':
      return { message: D.updates.latest(current), detail: '', tone: 'info', buttons: ok };
    case 'downloading': {
      const p = s.progress;
      return {
        message: D.updates.downloading(s.version),
        detail: p && p.total > 0 ? D.updates.progress(bytes(p.transferred), bytes(p.total), p.bytesPerSecond > 0 ? bytes(p.bytesPerSecond) : null) : D.updates.starting,
        progress: p && p.total > 0 ? Math.min(1, Math.max(0, p.percent / 100)) : null,
        tone: 'info',
        buttons: [{ choice: 'hide', label: D.updates.hide }],
        ...notes,
      };
    }
    case 'ready':
      return { message: D.updates.ready(s.version), detail: D.updates.readyDetail, progress: 1, tone: 'info', buttons: [{ choice: 'restart', label: D.updates.restart }, { choice: 'later', label: D.updates.later }], ...notes };
    case 'held': {
      const servers = s.servers.map((x) => D.updates.server(x.server, x.workspace, x.release)).join(', ');
      // Later first, the default: updating past a server is the person's choice, not Return's.
      return { message: D.updates.held(s.version), detail: D.updates.heldDetail(servers, s.servers.length > 1), tone: 'warning', buttons: [{ choice: 'later', label: D.updates.later }, { choice: 'anyway', label: D.updates.anyway }], ...notes };
    }
    case 'waiting':
      return { message: D.updates.held(s.version), detail: D.updates.waitingDetail, tone: 'info', buttons: [{ choice: 'download', label: D.updates.download }, { choice: 'later', label: D.updates.later }], ...notes };
    case 'failed':
      return { message: D.updates.failedTitle, detail: s.message, tone: 'warning', buttons: ok };
    case 'off':
      return { message: D.updates.off(s.why), detail: '', tone: 'info', buttons: ok };
  }
}

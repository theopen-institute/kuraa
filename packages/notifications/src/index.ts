// System notifications' host half (0391; 0628): what becomes of the hub's events (host-kit's `NOTICES`). The hub tells
// it every notice said (a comment on a document of yours, an update ready), every render and run of this device's that
// ended, and how the open workspaces' sync stood each time it looked; this decides what the person hears of while Kuraa
// is not in front: none of a kind they turned off (their settings of this component, kept with yours); a render or run
// only where it took long enough that they may have gone to something else; sync trouble only once it has lasted an
// hour, and once for each time it starts. It shows each through the device's app (`notify`) where there is one, else
// tells the workspace's pages, where this component's page part shows it through the page's own (client.ts). Said and
// forgotten.
//
// A device's feature (0417 §10): the hub reads its listener where this device has it on, never on a server.
//
// Sealed (0426): it imports only the host's kit and its own words.
import { contribute, defineHost, noticeKindOn, noticeOf, NOTICES, type Notice, type NoticeEvent, type NoticeListener, type NoticeWays, type ShownNotification, type SyncTrouble } from '@kuraa-writer/host-kit';
import { S } from './strings.js';

/** How long a render or a run must take for its end to be told (`done`): long enough to have gone to something else. */
export const LONG_DONE_MS = 30_000;

/** How long sync trouble lasts before it is told (`sync`). */
export const LASTING_MS = 3600_000;

/** What became of a notice: shown by the system, told to the pages, or neither (`off`: not wanted; `unshown`: Kuraa is in front, or not allowed, or no page open). */
export type NoticeOutcome = 'shown' | 'told' | 'off' | 'unshown';

/** A tag of its own for each notice said without one: told to several pages at once (a browser's tabs), it is shown once. */
const tagOf = (notice: Notice) => notice.tag ?? `${notice.kind}:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

/** A notice of a workspace's (a click opens its document), or of none (an update): shown, told to the pages, or not. */
export async function tell(workspace: string | null, given: Notice, ways: NoticeWays): Promise<NoticeOutcome> {
  const notice = noticeOf(given);
  if (!notice || !noticeKindOn(await ways.settings(), notice.kind)) return 'off';
  const person = ways.person;
  const n: ShownNotification = {
    title: notice.title,
    ...(notice.body ? { body: notice.body } : {}),
    tag: tagOf(notice),
    ...(workspace ? { open: { workspace, ...(notice.path ? { path: notice.path } : {}), ...(person ? { person } : {}) } } : {}),
    ...(person ? { person } : {}),
  };
  if (ways.notify) {
    const shown = await ways.notify.show(n).catch((e: Error) => {
      ways.log(`a notification could not be shown: ${e.message}`);
      return false;
    });
    return shown ? 'shown' : 'unshown';
  }
  // The page part's message (client.ts, `toldOf`).
  return workspace && ways.tellPages(workspace, { notification: n } as never) ? 'told' : 'unshown';
}

/** What a render or a run that ended says (`done`), a click opening its document; null where it was over soon. */
export function doneNotice(e: Extract<NoticeEvent, { kind: 'done' }>): Notice | null {
  if (!(e.ms >= LONG_DONE_MS)) return null;
  const name = e.path.slice(e.path.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '') || e.path;
  const format = e.format ?? '';
  const title = e.what === 'render' ? (e.ok ? S.rendered(name, format) : S.renderFailed(name, format)) : e.ok ? S.ran(name) : S.runFailed(name);
  return { kind: 'done', title, body: S.after(name, Math.round(e.ms / 1000)), path: e.path };
}

/** Each workspace's trouble as seen, and whether it has been told: told once it has lasted, again only once it ends and starts anew. */
export class SyncWatch {
  private readonly seen = new Map<string, { since: number; told: boolean }>();

  /** What is now, for a workspace: the trouble to tell (once), or null. */
  look(workspace: string, trouble: SyncTrouble | null, now = Date.now()): SyncTrouble | null {
    if (!trouble) {
      this.seen.delete(workspace);
      return null;
    }
    const was = this.seen.get(workspace);
    const since = Math.min(was?.since ?? now, trouble.since ?? now);
    const told = was?.told ?? false;
    if (!told && now - since >= LASTING_MS) {
      this.seen.set(workspace, { since, told: true });
      return trouble;
    }
    this.seen.set(workspace, { since, told });
    return null;
  }

  /** Every workspace but these forgotten: no longer open. */
  keepOnly(workspaces: ReadonlySet<string>): void {
    for (const id of [...this.seen.keys()]) if (!workspaces.has(id)) this.seen.delete(id);
  }
}

/** The listener: one watch of sync trouble for each person whose hub tells it (0479: several in one process). */
export function noticesListener(now: () => number = Date.now): NoticeListener {
  const watches = new Map<string, SyncWatch>();
  return {
    async heard(event: NoticeEvent, ways: NoticeWays) {
      if (event.kind === 'said') {
        await tell(event.workspace, event.notice, ways);
      } else if (event.kind === 'done') {
        const n = doneNotice(event);
        if (n) await tell(event.workspace, n, ways);
      } else if (event.kind === 'sync') {
        const key = ways.person ?? '';
        let watch = watches.get(key);
        if (!watch) watches.set(key, (watch = new SyncWatch()));
        const at = now();
        for (const w of event.workspaces) {
          const told = watch.look(w.id, w.trouble, at);
          if (told) await tell(w.id, { kind: 'sync', title: S.notSyncing(w.name), body: told.line, tag: `sync:${w.id}` }, ways);
        }
        watch.keepOnly(new Set(event.workspaces.map((w) => w.id)));
      }
    },
  };
}

export const notificationsFeature = defineHost({ id: 'notifications', contributes: [contribute(NOTICES, noticesListener())] });

export default notificationsFeature;

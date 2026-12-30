// System notifications' host half (0391; 0628): what becomes of the hub's events (host-kit's `NOTICES`). The hub tells
// it every notice said (a comment on a document of yours, an update ready), every render and run of this device's that
// ended, and how the open workspaces' sync stood each time it looked; this decides what the person hears of while Kuraa
// is not in front: none of a kind they turned off (their settings of this component, kept with yours: and none of
// that kind in the device's list either, as it tells the hub which are wanted, 1114 §7); a render or run
// only where it took long enough that they may have gone to something else; sync trouble only once it has lasted an
// hour, and once for each time it starts, and taken away again once it is over (0651: it syncs again, and a warning
// left in the system's list would say it does not). It shows each through the device's app (`notify`) where there is
// one, else tells the workspace's pages, where this component's page part shows it through the page's own
// (client.ts). Said and forgotten, but for sync trouble.
//
// A device's feature (0417 §10): the hub reads its listener where this device has it on, never on a server.
//
// Sealed (0426): it imports only the host's kit and its own words.
import { contribute, defineHost, noticeKindOn, noticeOf, NOTICES, type Notice, type NoticeEvent, type NoticeKindDeclared, type NoticeListener, type NoticeWays, type ShownNotification, type SyncTrouble } from '@kuraa-writer/host-kit';
import { S } from './strings.js';

/** How long a render or a run must take for its end to be told (`done`): long enough to have gone to something else. */
export const LONG_DONE_MS = 30_000;

/** How long sync trouble lasts before it is told (`sync`). */
export const LASTING_MS = 3600_000;

/** What became of a notice: shown by the system, told to the pages, or neither (`off`: not wanted; `unshown`: Kuraa is in front, or not allowed, or no page open). */
export type NoticeOutcome = 'shown' | 'told' | 'off' | 'unshown';

/** A tag of its own for each notice said without one: told to several pages at once (a browser's tabs), it is shown once. */
const tagOf = (notice: Notice) => notice.tag ?? `${notice.kind}:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

/**
 * A notice of a workspace's (a click opens its document), or of none (an update): shown, told to the pages, or not.
 * `declared`: its kind as declared (1113 §4), where it is off until the person turns it on.
 */
export async function tell(workspace: string | null, given: Notice, ways: NoticeWays, declared?: NoticeKindDeclared): Promise<NoticeOutcome> {
  const notice = noticeOf(given);
  if (!notice || !noticeKindOn(await ways.settings(), notice.kind, declared)) return 'off';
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

/**
 * Each workspace's trouble as seen, and whether it has been told: told once it has lasted, again only once it ends and
 * starts anew; taken away once it ends (0651).
 */
export class SyncWatch {
  private readonly seen = new Map<string, { since: number; told: boolean }>();
  /** The workspaces looked at since they were opened (keepOnly). */
  private readonly looked = new Set<string>();

  /** What is now, for a workspace: the trouble to tell (once), or null. */
  look(workspace: string, trouble: SyncTrouble | null, now = Date.now()): SyncTrouble | null {
    return this.step(workspace, trouble, now).tell;
  }

  /**
   * What is now, for a workspace: the trouble to tell (once), or none; and whether to take away what was told of it
   * (`withdraw`): its trouble over, and where nothing was seen of it before (`told: false`: told perhaps before the hub
   * last started, when it looked last, so taken away where it can be, the app's own list).
   */
  step(workspace: string, trouble: SyncTrouble | null, now = Date.now()): { tell: SyncTrouble | null; withdraw: { told: boolean } | null } {
    const first = !this.looked.has(workspace);
    this.looked.add(workspace);
    const was = this.seen.get(workspace);
    if (!trouble) {
      this.seen.delete(workspace);
      return { tell: null, withdraw: was?.told ? { told: true } : first ? { told: false } : null };
    }
    const since = Math.min(was?.since ?? now, trouble.since ?? now);
    const told = was?.told ?? false;
    if (!told && now - since >= LASTING_MS) {
      this.seen.set(workspace, { since, told: true });
      return { tell: trouble, withdraw: null };
    }
    this.seen.set(workspace, { since, told });
    return { tell: null, withdraw: null };
  }

  /** Every workspace but these forgotten: no longer open. */
  keepOnly(workspaces: ReadonlySet<string>): void {
    for (const id of [...this.seen.keys()]) if (!workspaces.has(id)) this.seen.delete(id);
    for (const id of [...this.looked]) if (!workspaces.has(id)) this.looked.delete(id);
  }
}

/**
 * A notice taken away (0651), by its tag: through the device's app where it has one (one from before does nothing),
 * else the workspace's pages told, where the page part takes away the page's own (client.ts, `withdrawnOf`), only
 * where it was told here (a page's own go with the page).
 */
export async function withdraw(workspace: string, tag: string, told: boolean, ways: NoticeWays): Promise<void> {
  if (ways.notify) {
    await ways.notify.withdraw?.(tag, ways.person).catch((e: Error) => ways.log(`a notification could not be taken away: ${e.message}`));
    return;
  }
  if (told) ways.tellPages(workspace, { withdraw: tag });
}

/** The listener: one watch of sync trouble for each person whose hub tells it (0479: several in one process). */
export function noticesListener(now: () => number = Date.now): NoticeListener {
  const watches = new Map<string, SyncWatch>();
  return {
    async heard(event: NoticeEvent, ways: NoticeWays) {
      if (event.kind === 'said') {
        await tell(event.workspace, event.notice, ways, event.declared);
      } else if (event.kind === 'done') {
        const n = doneNotice(event);
        if (n) await tell(event.workspace, n, ways);
      } else if (event.kind === 'sync') {
        const key = ways.person ?? '';
        let watch = watches.get(key);
        if (!watch) watches.set(key, (watch = new SyncWatch()));
        const at = now();
        for (const w of event.workspaces) {
          const { tell: told, withdraw: over } = watch.step(w.id, w.trouble, at);
          if (told) await tell(w.id, { kind: 'sync', title: S.notSyncing(w.name), body: told.line, tag: `sync:${w.id}` }, ways);
          if (over) await withdraw(w.id, `sync:${w.id}`, over.told, ways);
        }
        watch.keepOnly(new Set(event.workspaces.map((w) => w.id)));
      }
    },
    // A kind the person turned off (or never turned on, where it is off until then) is none at all (1114 §7).
    wanted: async (kind, ways) => noticeKindOn(await ways.settings(), kind.id, kind),
  };
}

export const notificationsFeature = defineHost({ id: 'notifications', contributes: [contribute(NOTICES, noticesListener())] });

export default notificationsFeature;

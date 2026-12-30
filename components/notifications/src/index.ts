// System notifications' host half (0391; 0628): what becomes of the hub's events (host-kit's `NOTICES`). The hub tells
// it every notice said (a comment on a document of yours, an update ready), every render and run of this device's that
// ended, and what is over; this decides what the person hears of while Kuraa is not in front (none of a kind they
// turned off: the hub tells it none, 1114 §7); a render or run only where it took long enough that they may have
// gone to something else. What is over (a workspace syncs again, 0651: a warning left in the system's list would say
// it does not) is taken away. It shows each through the device's app (`notify`) where there is one, else tells the
// workspace's pages, where this component's page part shows it through the page's own (client.ts).
//
// A device's feature (0417 §10): the hub reads its listener where this device has it on, never on a server.
//
// Sealed (0426): it imports only the host's kit and its own words.
import { contribute, defineHost, noticeOf, NOTICES, type Notice, type NoticeEvent, type NoticeListener, type NoticeWays, type ShownNotification } from '@kuraa-writer/host-kit';
import { S } from './strings.js';

/** How long a render or a run must take for its end to be told (`done`): long enough to have gone to something else. */
export const LONG_DONE_MS = 30_000;

/** What became of a notice: shown by the system, told to the pages, or neither (`off`: not wanted; `unshown`: Kuraa is in front, or not allowed, or no page open). */
export type NoticeOutcome = 'shown' | 'told' | 'off' | 'unshown';

/** A tag of its own for each notice said without one: told to several pages at once (a browser's tabs), it is shown once. */
const tagOf = (notice: Notice) => notice.tag ?? `${notice.kind}:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

/**
 * A notice of a workspace's (a click opens its document), or of none (an update): shown, told to the pages, or not.
 */
export async function tell(workspace: string | null, given: Notice, ways: NoticeWays): Promise<NoticeOutcome> {
  const notice = noticeOf(given);
  if (!notice) return 'off';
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
 * A notice taken away (0651), by its tag: through the device's app where it has one (one never shown does nothing),
 * else the workspace's pages told, where the page part takes away the page's own (client.ts, `withdrawnOf`).
 */
export async function withdraw(workspace: string | null, tag: string, ways: NoticeWays): Promise<void> {
  if (ways.notify) {
    await ways.notify.withdraw?.(tag, ways.person).catch((e: Error) => ways.log(`a notification could not be taken away: ${e.message}`));
    return;
  }
  if (workspace) ways.tellPages(workspace, { withdraw: tag });
}

/** The listener: each notice said shown or told, a long render's or run's end, and what is over taken away. */
export function noticesListener(): NoticeListener {
  return {
    async heard(event: NoticeEvent, ways: NoticeWays) {
      if (event.kind === 'said') {
        await tell(event.workspace, event.notice, ways);
      } else if (event.kind === 'done') {
        const n = doneNotice(event);
        if (n) await tell(event.workspace, n, ways);
      } else if (event.kind === 'over') {
        await withdraw(event.workspace, event.tag, ways);
      }
    },
  };
}

export const notificationsFeature = defineHost({ id: 'notifications', contributes: [contribute(NOTICES, noticesListener())] });

export default notificationsFeature;

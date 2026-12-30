// How a workspace syncs, as facts (0417 §6: `kuraa.sync-state`), and what keeps it from syncing as it should (0377), in
// words, a line each: what the light beside its name, and its row in the workspaces' menu, warn of. The facts are each
// other device's and online copy's standing (up to date, behind, or failing and why), read from how the host says its
// devices and online copies stand; the warning reads the facts alone, as any surface may. Syncing itself needs nothing
// from anyone (it goes on by itself), so only what is wrong is said, and only what is wrong for longer than a moment: a
// server a moment behind is work on its way, other devices that are all off are not, unless a server, which is always
// on, is among them.
import type { SyncStanding, SyncState } from '@kuraa-writer/page-kit';
import type { PeersInfo, SyncTargetInfo } from './api.js';
import { explain } from './errors.js';
import { time } from './labels.js';
import { label, LONG_BEHIND_MS, NO_CONTACT_MS, type Device, type Info } from './peopleView.js';
import { serversYouRun } from './serversYouRun.js';
import { S } from './strings.js';

/**
 * A sync's error as a line: in plain words where the host's own lead or its kind (0325) gives them, else git's first
 * line; not too long (git's own words can run on).
 */
const firstLine = (error: string, kind?: string) => {
  const said = explain(Object.assign(new Error(error), { body: { kind } }));
  const line = said.text !== S.errors.generic ? said.text : (error.split('\n').map((l) => l.trim()).find(Boolean) ?? error);
  return line.length > 160 ? `${line.slice(0, 159)}…` : line;
};

/** How another device of the workspace stands. */
function deviceStanding(d: Device): SyncStanding {
  const base = { kind: 'device' as const, id: d.key, name: d.name, person: d.person, connected: d.online, ...(d.server ? { server: true } : {}) };
  if (d.kuraa === 'newer' || d.kuraa === 'older') return { ...base, level: 'failing', why: { reason: d.kuraa === 'newer' ? 'newer-kuraa' : 'older-kuraa' } };
  if (d.server && d.online && d.health?.lowOnSpace) return { ...base, level: 'failing', why: { reason: 'full' } };
  // A server's alone (kuraa.sync-state 1.0): a member's device says whether it has yours in People (0551), not here.
  if (d.server && d.online && d.holdsMine === false) return { ...base, level: 'behind', why: { reason: 'lacks-yours' }, ...(d.behindSince ? { since: d.behindSince } : {}) };
  if (!d.online) return { ...base, level: 'behind', why: { reason: 'away' }, ...(d.lastSeen ? { since: d.lastSeen } : {}) };
  return { ...base, level: 'up-to-date' };
}

/**
 * The kinds of failure that pass by themselves (0782): the site not reached or too slow, the copy moved on while this
 * device synced, git busy here; and one of no kind known (a site's passing 502, say). The others (a sign-in refused,
 * the copy not found, no permission, the disk full) need someone to do something, and are said at once.
 */
const PASSING = new Set(['remote-unreachable', 'timeout', 'remote-ahead', 'git-busy']);
/** How long a failure that may pass is tried again before it is said to fail (0782): ten minutes, over two tries at least. */
export const RETRIED_MS = 10 * 60_000;
export const RETRIED_TRIES = 2;

/** Whether an online copy's failure is one being tried again, not yet one that lasts (0782). */
export function retrying(t: Pick<SyncTargetInfo, 'error' | 'errorKind' | 'failingSince' | 'failures'>, now = Date.now()): boolean {
  // Since when not said (a host from before): failing, as it was.
  if (!t.error || t.failingSince === undefined || (t.errorKind && !PASSING.has(t.errorKind))) return false;
  return now - t.failingSince < RETRIED_MS || (t.failures ?? 1) < RETRIED_TRIES;
}

/** How an online copy stands: failing, or behind while a failure that may pass is tried again (0782). */
function onlineStanding(t: SyncTargetInfo & { kind: string }, now: number): SyncStanding {
  const base = { kind: 'online' as const, id: `${t.kind}:${t.name}`, name: t.name, ...(t.pending ? { pending: t.pending } : {}) };
  if (t.error) return { ...base, level: retrying(t, now) ? 'behind' : 'failing', why: { reason: 'error', detail: firstLine(t.error, t.errorKind) }, ...(t.failingSince ? { since: t.failingSince } : {}) };
  if (t.busy || t.pending) return { ...base, level: 'behind', why: { reason: 'sending' } };
  return { ...base, level: 'up-to-date' };
}

/**
 * How a workspace syncs, as facts (0417 §6), from how its host says its devices and personal backups (each of its kind,
 * 0422) stand.
 */
export function syncStateOf(peers: PeersInfo | null, backups: (SyncTargetInfo & { kind: string })[], now = Date.now()): SyncState {
  const online = backups.map((t) => onlineStanding(t, now));
  if (!peers?.enabled) return { removed: false, offline: false, noContactSince: null, standings: online };
  const i: Info = peers;
  const devices = i.devices.map(deviceStanding);
  return { removed: !!i.removed, offline: i.network?.kind === 'unreachable', noContactSince: i.noContactSince ?? null, keyAwaitedSince: i.keyAwaitedSince ?? null, ...(i.ownKeyAwaited ? { ownKeyAwaited: true } : {}), ...(i.ownKeyOwed ? { ownKeyOwed: i.ownKeyOwed } : {}), ...(i.policyWaits?.length ? { policyWaits: i.policyWaits } : {}), standings: [...online, ...devices] };
}

/**
 * How a workspace's syncing stands, as its light shows it (0662): good (green), delayed or uneven
 * (yellow), failing (red), or this computer offline (grey). None where nothing syncs.
 */
export type SyncHealth = 'good' | 'delayed' | 'failing' | 'offline';

/** One thing that keeps it from syncing, and how badly: delayed lines are yellow, failing ones red. */
export interface TroubleLine {
  level: 'delayed' | 'failing';
  text: string;
  /** A server this person runs that it is about, by its key: seen to in its own view, in Your servers. */
  yourServer?: string;
}

/**
 * What keeps it from syncing, from the facts of how it syncs: none where nothing does. Being offline
 * is not trouble (the light is grey, and the work syncs once it is back), nor are the errors an
 * online copy gives while this computer is offline.
 */
export function troubleLinesOf(state: SyncState | null, now = Date.now(), yours: ReadonlySet<string> = serversYouRun.value): TroubleLine[] {
  if (!state) return [];
  const out: TroubleLine[] = [];
  const failing = (text: string) => out.push({ level: 'failing', text });
  // An online copy's failure: failing where it lasts or needs someone to act; tried again meanwhile, delayed (0782).
  if (!state.offline) {
    for (const s of state.standings) {
      if (s.kind !== 'online' || s.why?.reason !== 'error') continue;
      if (s.level === 'failing') failing(S.syncTrouble.online(s.why.detail ?? ''));
      else out.push({ level: 'delayed', text: S.syncTrouble.onlineRetrying(s.why.detail ?? '') });
    }
  }
  if (state.removed) {
    failing(S.syncTrouble.removed);
    return out;
  }
  const devices = state.standings.filter((s) => s.kind === 'device');
  const said = new Set<string>();
  const once = (level: TroubleLine['level'], text: string, server?: string) => {
    if (!said.has(text)) out.push({ level, text, ...(server && yours.has(server) ? { yourServer: server } : {}) });
    said.add(text);
  };
  // Kuraas apart (0995): the colour says what it does to this device's work, the words what to do or who does it. Cut
  // off, red: no device that carries the work syncs with this one (its servers, where it has any, else every other
  // device). This one to be updated: said, red where it is cut off, else yellow. Another device on an older Kuraa: not
  // said here (its own light says it, there), unless it is a server and no server syncs with this one: red, saying
  // to update it in Your servers where this person runs it (owner or admin, 0951), else that whoever runs it must.
  const apart = (d: SyncStanding) => d.why?.reason === 'newer-kuraa' || d.why?.reason === 'older-kuraa';
  const servers = devices.filter((d) => d.server);
  const carriers = servers.length ? servers : devices;
  const cutOff = carriers.length > 0 && carriers.every(apart);
  for (const d of devices) {
    const who = label({ name: d.name, person: d.person ?? null });
    if (d.why?.reason === 'newer-kuraa') once(cutOff ? 'failing' : 'delayed', S.syncTrouble.newer(who));
    else if (d.why?.reason === 'older-kuraa' && d.server && cutOff) once('failing', yours.has(d.id) ? S.syncTrouble.yourServerOlder(d.name) : S.syncTrouble.serverOlder(d.name), d.id);
    if (!d.server || !d.connected) continue;
    // A server's trouble (0995 steps 2, 3): to whoever runs it, what to do there; to others, whose it is to mend.
    const runs = yours.has(d.id);
    if (d.why?.reason === 'lacks-yours' && d.since && now - d.since >= LONG_BEHIND_MS) {
      const since = time(new Date(d.since).toISOString());
      once('delayed', runs ? S.syncTrouble.yourServerBehind(d.name, since) : S.syncTrouble.serverBehind(d.name, since), d.id);
    }
    if (d.why?.reason === 'full') once('failing', runs ? S.syncTrouble.yourServerFull(d.name) : S.syncTrouble.serverFull(d.name), d.id);
  }
  // A server is always on: none connected for long, while online, is something wrong (this device removed while it was away, say).
  if (!state.offline && devices.some((d) => d.server) && !devices.some((d) => d.connected) && state.noContactSince && now - state.noContactSince >= NO_CONTACT_MS)
    out.push({ level: 'delayed', text: S.syncTrouble.noServer(time(new Date(state.noContactSince).toISOString())) });
  // Work shared with you whose key only another reader's device passes on (0777): said once it has waited a while.
  if (state.keyAwaitedSince && now - state.keyAwaitedSince >= LONG_BEHIND_MS) out.push({ level: 'delayed', text: S.syncTrouble.keyAwaited });
  // This device has not its person's own key yet (1041): what the wait is for, said at once.
  if (state.ownKeyAwaited) out.push({ level: 'delayed', text: S.syncTrouble.ownKeyAwaited });
  // Their own key is still to be named (1041): what does it, here or on the device that keeps their identity.
  if (state.ownKeyOwed) out.push({ level: 'delayed', text: state.ownKeyOwed === 'here' ? S.syncTrouble.ownKeyOwedHere : state.ownKeyOwed === 'server' ? S.syncTrouble.ownKeyOwedServer : S.syncTrouble.ownKeyOwedElsewhere });
  // Work held back for part of the policy no device connected has brought (0899, R2): said once it has waited a while.
  for (const w of state.policyWaits ?? []) {
    if (w.since && now - w.since >= LONG_BEHIND_MS) once('delayed', S.syncTrouble.policyAwaited(w.from, w.what === 'space' ? null : w.what, time(new Date(w.since).toISOString())));
  }
  return out;
}

/** What keeps it from syncing, as lines to read. */
export function troubleOf(state: SyncState | null, now = Date.now(), yours: ReadonlySet<string> = serversYouRun.value): string[] {
  return troubleLinesOf(state, now, yours).map((t) => t.text);
}

/** How its syncing stands (0662): none where there is nothing to sync with. */
export function healthOf(state: SyncState | null, now = Date.now(), yours: ReadonlySet<string> = serversYouRun.value): SyncHealth | null {
  if (!state) return null;
  const lines = troubleLinesOf(state, now, yours);
  if (lines.some((t) => t.level === 'failing')) return 'failing';
  if (!state.standings.length) return null;
  if (state.offline) return 'offline';
  return lines.length ? 'delayed' : 'good';
}

/** What keeps it from syncing, from how its devices and online copies stand: none where nothing does. */
export function syncTrouble(peers: PeersInfo | null, backups: (SyncTargetInfo & { kind: string })[], now = Date.now()): string[] {
  return troubleOf(syncStateOf(peers, backups, now), now);
}

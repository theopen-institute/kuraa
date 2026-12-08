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

/** How an online copy stands. */
function onlineStanding(t: SyncTargetInfo & { kind: string }): SyncStanding {
  const base = { kind: 'online' as const, id: `${t.kind}:${t.name}`, name: t.name, ...(t.pending ? { pending: t.pending } : {}) };
  if (t.error) return { ...base, level: 'failing', why: { reason: 'error', detail: firstLine(t.error, t.errorKind) } };
  if (t.busy || t.pending) return { ...base, level: 'behind', why: { reason: 'sending' } };
  return { ...base, level: 'up-to-date' };
}

/**
 * How a workspace syncs, as facts (0417 §6), from how its host says its devices and personal backups (each of its kind,
 * 0422) stand.
 */
export function syncStateOf(peers: PeersInfo | null, backups: (SyncTargetInfo & { kind: string })[]): SyncState {
  const online = backups.map(onlineStanding);
  if (!peers?.enabled) return { removed: false, offline: false, noContactSince: null, standings: online };
  const i: Info = peers;
  const devices = i.devices.filter((d) => !d.related).map(deviceStanding);
  return { removed: !!i.removed, offline: i.network?.kind === 'unreachable', noContactSince: i.noContactSince ?? null, standings: [...online, ...devices] };
}

/** What keeps it from syncing, from the facts of how it syncs: none where nothing does. */
export function troubleOf(state: SyncState | null, now = Date.now()): string[] {
  if (!state) return [];
  const out: string[] = [];
  for (const s of state.standings) if (s.kind === 'online' && s.why?.reason === 'error') out.push(S.syncTrouble.online(s.why.detail ?? ''));
  if (state.removed) return [...out, S.syncTrouble.removed];
  const devices = state.standings.filter((s) => s.kind === 'device');
  const said = new Set<string>();
  const once = (line: string) => {
    if (!said.has(line)) out.push(line);
    said.add(line);
  };
  for (const d of devices) {
    const who = label({ name: d.name, person: d.person ?? null });
    if (d.why?.reason === 'newer-kuraa') once(S.syncTrouble.newer(who));
    else if (d.why?.reason === 'older-kuraa') once(S.syncTrouble.older(who));
    if (!d.server || !d.connected) continue;
    if (d.why?.reason === 'lacks-yours' && d.since && now - d.since >= LONG_BEHIND_MS) once(S.syncTrouble.serverBehind(d.name, time(new Date(d.since).toISOString())));
    if (d.why?.reason === 'full') once(S.syncTrouble.serverFull(d.name));
  }
  if (devices.length && !devices.some((d) => d.connected)) {
    // Offline: nothing reaches the others until it is back.
    if (state.offline) out.push(S.syncTrouble.offline);
    // A server is always on: none connected for long is something wrong (this device removed while it was away, say).
    else if (devices.some((d) => d.server) && state.noContactSince && now - state.noContactSince >= NO_CONTACT_MS) out.push(S.syncTrouble.noServer(time(new Date(state.noContactSince).toISOString())));
  }
  return out;
}

/** What keeps it from syncing, from how its devices and online copies stand: none where nothing does. */
export function syncTrouble(peers: PeersInfo | null, backups: (SyncTargetInfo & { kind: string })[], now = Date.now()): string[] {
  return troubleOf(syncStateOf(peers, backups), now);
}

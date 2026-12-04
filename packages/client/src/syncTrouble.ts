// What keeps a workspace from syncing as it should (0377), in words, a line each: what the light beside its name, and
// its row in the workspaces' menu, warn of. Syncing itself needs nothing from anyone (it goes on by itself), so only
// what is wrong is said, and only what is wrong for longer than a moment: a server a moment behind is work on its way,
// other devices that are all off are not, unless a server, which is always on, is among them.
import type { PeersInfo, SyncTargetInfo } from './api.js';
import { time } from './labels.js';
import { label, LONG_BEHIND_MS, NO_CONTACT_MS, type Info } from './peopleView.js';
import { S } from './strings.js';

/** A sync's error as a line: its first, and not too long (git's own words can run on). */
const firstLine = (error: string) => {
  const line = error.split('\n').map((l) => l.trim()).find(Boolean) ?? error;
  return line.length > 160 ? `${line.slice(0, 159)}…` : line;
};

/** What keeps it from syncing, from how its devices and online copies stand: none where nothing does. */
export function syncTrouble(peers: PeersInfo | null, targets: SyncTargetInfo[], now = Date.now()): string[] {
  const out: string[] = [];
  for (const t of targets) if (t.error) out.push(S.syncTrouble.online(firstLine(t.error)));
  if (!peers?.enabled) return out;
  const i: Info = peers;
  if (i.removed) return [...out, S.syncTrouble.removed];
  const devices = i.devices.filter((d) => !d.related);
  const said = new Set<string>();
  const once = (line: string) => {
    if (!said.has(line)) out.push(line);
    said.add(line);
  };
  for (const d of devices) {
    if (d.kuraa === 'newer') once(S.syncTrouble.newer(label(d)));
    else if (d.kuraa === 'older') once(S.syncTrouble.older(label(d)));
    if (!d.server || !d.online) continue;
    if (d.holdsMine === false && d.behindSince && now - d.behindSince >= LONG_BEHIND_MS) once(S.syncTrouble.serverBehind(d.name, time(new Date(d.behindSince).toISOString())));
    if (d.health?.lowOnSpace) once(S.syncTrouble.serverFull(d.name));
  }
  if (devices.length && !devices.some((d) => d.online)) {
    // Offline: nothing reaches the others until it is back.
    if (i.network?.kind === 'unreachable') out.push(S.syncTrouble.offline);
    // A server is always on: none connected for long is something wrong (this device removed while it was away, say).
    else if (devices.some((d) => d.server) && i.noContactSince && now - i.noContactSince >= NO_CONTACT_MS) out.push(S.syncTrouble.noServer(time(new Date(i.noContactSince).toISOString())));
  }
  return out;
}

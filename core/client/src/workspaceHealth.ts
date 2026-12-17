// A workspace's health (0744), for Settings › Workspace's Health and How it is kept, its owner's and admins': the facts
// read as the section opens (who is in it and how it syncs, its rules, its online copies, and what it is made of,
// counted by its host), and what among them is wrong, a line each. What keeps it from syncing is the sync light's
// (syncTrouble.ts, 0666), said here as there; the rest is what People says where it is, and what only the counts show:
// records growing unusually fast, or put in the order again; what could not carry it to this version (0754); and past
// versions of large files this device let go of that the devices keeping the whole history did not answer for, or that
// could not come back, and whole copies, which are the owner's to keep: none known, or one that other devices rely on
// (0756: said here alone); and a workspace your own devices alone keep, which losing them loses (0862). Nothing here is kept or watched: read again as asked.
import { shallowRef, type ShallowRef } from 'vue';
import type { HostApi, PeersInfo, RulesInfo, SyncTargetInfo, WorkspaceHealthInfo } from './api.js';
import { time } from './labels.js';
import { NO_CONTACT_MS } from './peopleView.js';
import { listOf, S } from './strings.js';
import { syncStateOf, troubleLinesOf } from './syncTrouble.js';

export interface HealthFacts {
  peers: PeersInfo | null;
  /** The online copies (personal backups, 0422), each of its kind. */
  backups: (SyncTargetInfo & { kind: string })[];
  rules: RulesInfo | null;
  /** What the host counted; null where it could not (a host from before 0744, or not yours to see). */
  counted: WorkspaceHealthInfo | null;
}

/** One thing wrong: delayed (yellow) or failing (red), as the sync light's lines; `where`: the part it is told in full. */
export interface HealthLine {
  level: 'delayed' | 'failing';
  text: string;
  where?: 'people';
}

/** How long changes to who is in it may go unsettled before it is said (0504), as People says it: an hour. */
export const UNSETTLED_MS = 60 * 60_000;
/**
 * More `base` records in a day than this, and something keeps beginning the order again: a workspace begins one when it
 * is made, and again only when its settling stops for good, by itself at most three an hour (0733).
 */
export const BASES_A_DAY = 3;
/**
 * Records in a day weighed against the week before: more than that week's, and at least this many (people joining a
 * new workspace make a few dozen in a day, with none the week before).
 */
export const FAST_FLOOR = 50;

const at = (ms: number) => time(new Date(ms).toISOString());

/** Whether this person sees a workspace's health (0744): its owner and admins; anyone where there is no policy yet. */
export function seesHealth(peers: PeersInfo | null): boolean {
  if (!peers) return false;
  if (!peers.enabled) return true;
  return !peers.removed && (!peers.people?.founded || !!peers.people.admin);
}

/** What is wrong, a line each, the failing first; none where all is well. */
export function healthLines(f: HealthFacts, now = Date.now()): HealthLine[] {
  const out: HealthLine[] = [];
  const p = f.peers?.enabled ? f.peers : null;
  if (p && !p.removed) {
    if (p.waiting) out.push({ level: 'failing', text: S.health.waiting, where: 'people' });
    const s = p.settling;
    if (s?.heldBack) out.push({ level: 'failing', text: S.health.heldBack, where: 'people' });
    else if (s?.stopped) out.push({ level: 'failing', text: S.health.stopped, where: 'people' });
    else if (s && s.unmovedSince !== null && now - s.unmovedSince >= UNSETTLED_MS) out.push({ level: 'delayed', text: S.health.unsettled(at(s.unmovedSince)), where: 'people' });
    if (p.tooLarge) out.push({ level: 'failing', text: S.health.tooLarge, where: 'people' });
    const proposed = p.people?.proposed;
    if (proposed && proposed.spaces + proposed.places > 0) out.push({ level: 'delayed', text: S.health.proposed, where: 'people' });
    // Kept by your own devices alone (0862): no one else in it, no server, no personal backup. A recovery finds copies of
    // it only where someone or something else keeps one (0806, 0828), so losing every device of yours loses it.
    const ppl = p.people;
    if (ppl?.founded && ppl.people.length && ppl.people.every((x) => x.you) && !ppl.servers?.length && !p.devices.some((d) => d.server) && !f.backups.length)
      out.push({ level: 'delayed', text: S.health.yoursAlone });
  }
  // What keeps it from syncing, as the sync light says it (a server behind or full, another Kuraa, an online copy failing).
  for (const t of troubleLinesOf(syncStateOf(f.peers, f.backups), now)) out.push(t);
  // No contact at all, where no server is among the devices (the sync light's own line says it where one is).
  if (p && !p.removed && p.noContactSince && now - p.noContactSince >= NO_CONTACT_MS && p.network?.kind !== 'unreachable' && !p.devices.some((d) => d.server))
    out.push({ level: 'delayed', text: S.devices.noContact(at(p.noContactSince)), where: 'people' });
  const r = f.counted?.records;
  if (r) {
    if (r.bases.lastDay > BASES_A_DAY) out.push({ level: 'failing', text: S.health.basesLoop(r.bases.lastDay) });
    if (r.lastDay >= FAST_FLOOR && r.lastDay > r.weekBefore) out.push({ level: 'delayed', text: S.health.recordsFast(r.lastDay, r.weekBefore) });
    if (r.order?.repeats) out.push({ level: 'delayed', text: S.health.repeats(r.order.repeats) });
  }
  // Past versions this device let go of (0756): a device keeping the whole history that answered wrongly for them, or
  // none that answered, and what could not be fetched back.
  // Each said experimental, as letting them go is (0803).
  const past = f.counted?.pastVersions;
  const experimental = (text: string) => `${text} ${S.health.pastExperimental}`;
  if (past?.checked?.wrong) out.push({ level: 'failing', text: experimental(S.health.pastWrong(at(past.checked.at))) });
  else if (past?.checked?.unanswered) out.push({ level: 'delayed', text: experimental(S.health.pastUnanswered(past.checked.unanswered, at(past.checked.at))) });
  if (past?.lacking) out.push({ level: 'failing', text: experimental(S.health.pastLacking(past.lacking.versions, at(past.lacking.at))) });
  const whole = f.counted?.wholeCopies;
  // None known is failing only where a device let past versions go (0771), relying on one; one whole copy is not warned
  // of, only said where it is, in the all-well line.
  if (whole && !whole.known.length && whole.relying > 0) out.push({ level: 'failing', text: experimental(S.health.noWholeCopy) });
  // Whole sealed packs that do not hold the whole history (0868, step 6): another's read no further, this device's own
  // not written, till the history it was made from is mended.
  for (const r of f.counted?.sealedRefused ?? []) out.push({ level: 'failing', text: r.here ? S.health.sealedNotWritten(at(r.at), r.why) : S.health.sealedRefused(r.name, at(r.at), r.why) });
  // What could not carry it to how this version has it (0754): tried again as it next opens.
  for (const c of f.counted?.carries ?? []) if (!c.carried) out.push({ level: 'delayed', text: S.health.notCarried(c.what, c.why ?? '') });
  return out.sort((a, b) => (a.level === b.level ? 0 : a.level === 'failing' ? -1 : 1));
}

/**
 * Changes to the workspace itself made from a server in the last 30 days (0870), a line each, newest first: a server
 * someone made their device, or keeps their identity on, acts as them, so its owner and admins see what it did. Not
 * wrong in itself (someone who only uses a browser makes them so): said quietly.
 */
export function fromServersLines(f: HealthFacts): string[] {
  return (f.counted?.fromServers ?? []).map((c) => S.health.fromServer(c.by, c.server, S.health.fromWhat[c.what] ?? c.what, at(c.at)));
}

/** What carried it to how this version has it since Kuraa started (0754), in a line; null where nothing did. Not wrong: said quietly. */
export function carriedLine(f: HealthFacts): string | null {
  const done = (f.counted?.carries ?? []).filter((c) => c.carried);
  return done.length ? S.health.carried(done.map((c) => c.what).join('; ')) : null;
}

/**
 * The line said when all is well: how many of its devices are connected, its changes settled, its versions, and where
 * its whole history is kept, where it has other devices (0771).
 */
export function allWell(f: HealthFacts): string {
  const parts: string[] = [];
  const p = f.peers?.enabled ? f.peers : null;
  const devices = p?.devices.filter((d) => !d.related) ?? [];
  if (devices.length) parts.push(S.health.connected(devices.filter((d) => d.online).length, devices.length));
  if (p?.settling && p.settling.unmovedSince === null) parts.push(S.health.settled);
  const h = f.counted?.history;
  if (h) parts.push(S.health.versions(h.versions));
  const whole = f.counted?.wholeCopies;
  if (whole && whole.devices > 1 && whole.known.length) parts.push(S.health.wholeKept(listOf(whole.known.map((k) => (k.here ? S.health.thisDevice : k.name)))));
  return [S.health.allWell, ...parts].join(' · ');
}

/** The facts read, as the section opens and again when asked: each part's own failing left out, not the whole. */
export function useHealthFacts(api: () => HostApi): { facts: ShallowRef<HealthFacts | null>; load: () => Promise<void> } {
  const facts = shallowRef<HealthFacts | null>(null);
  async function load() {
    const a = api();
    const [peers, backups, rules, counted] = await Promise.all([
      a.peers().catch(() => null),
      a.backups().then((b) => b.backups as (SyncTargetInfo & { kind: string })[], () => []),
      a.rules().catch(() => null),
      a.health().catch(() => null),
    ]);
    if (a === api()) facts.value = { peers, backups, rules, counted };
  }
  return { facts, load };
}

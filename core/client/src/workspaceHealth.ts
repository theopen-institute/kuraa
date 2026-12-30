// A workspace's health (0744), for Settings › Workspace's Health and Statistics, its owner's and admins': the facts
// read as the section opens (who is in it and how it syncs, its rules, its online copies, and what it is made of,
// counted by its host), and what among them is wrong, a line each. What keeps it from syncing is the sync light's
// (syncTrouble.ts, 0666), said here as there; the rest is what People says where it is, and what only the counts show:
// records growing unusually fast, or put in the order again; what could not carry it to this version (0754); and past
// versions of large files this device let go of that the devices keeping the whole history did not answer for, or that
// could not come back, and whole copies, which are the owner's to keep: none known, or one that other devices rely on
// (0756: said here alone); and a workspace your own devices alone keep, which losing them loses (0862); and a device
// not in step, its copy having begun a history of its own (0846, 0962). What did carry it
// is not said: nothing is wrong there (0923). Nothing here is kept or watched: read again as asked.
import { shallowRef, type ShallowRef } from 'vue';
import type { HostApi, PeersInfo, RulesInfo, SyncTargetInfo, WorkspaceHealthInfo } from './api.js';
import { otherCopyWords } from './claims.js';
import { time } from './labels.js';
import { label, managesServers, NO_CONTACT_MS, unsettledOf } from './peopleView.js';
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

/**
 * One thing wrong: delayed (yellow) or failing (red), as the sync light's lines; `where`: what to do about it, a button
 * (0924): the part it is told in full (People), or Add a server…, where a server is the answer and this person adds one;
 * `redo`: a change that did not count (0078, 0504), which whoever may makes again by it (0876); `dismiss`: the same, its line
 * taken away on this device (0937).
 */
export interface HealthLine {
  level: 'delayed' | 'failing';
  text: string;
  where?: 'people' | 'server';
  /** A server this person runs that it is about, by its key (0995): its own view, in Your servers. */
  yourServer?: string;
  redo?: string;
  /** What making it again does, where it is not the same change (0923: a join made again lets its person in). */
  redoWords?: string;
  /** Where a change that had no effect fell in the workspace's log, and the entry before it that made it so (1013): said under the line. */
  detail?: string;
  /** A change that had no effect, whose line may be dismissed on this device (0937): its ID. */
  dismiss?: string;
}

/**
 * Records in a day weighed against the week before: more than that week's, and at least this many (people joining a
 * new workspace make a few dozen in a day, with none the week before).
 */
export const FAST_FLOOR = 50;

const at = (ms: number) => time(new Date(ms).toISOString());
/** Why changes are not settled (unsettledOf), in Health's words. */
const unsettledWords: Record<NonNullable<ReturnType<typeof unsettledOf>>['why'], (since: string) => string> = {
  awaiting: (since) => S.health.unsettledAwaiting(since),
  choose: () => S.health.unsettledChoose,
  gone: () => S.health.unsettledGone,
  yours: (since) => S.health.unsettled(since),
  notBegun: () => S.health.unsettledNotBegun,
  waiting: (since) => S.health.unsettled(since),
};

/** Whether this person sees a workspace's health (0744): its owner and admins; anyone where there is no policy yet. */
export function seesHealth(peers: PeersInfo | null): boolean {
  if (!peers) return false;
  if (!peers.enabled) return true;
  return !peers.removed && (!peers.people?.founded || !!peers.people.admin);
}

/** Changes to the workspace itself that had no effect, a line each; `yours`: those this person made alone (1084). */
export function clashLines(f: HealthFacts, yours = false): HealthLine[] {
  return (f.rules?.clashes ?? []).filter((c) => !yours || c.yours).map((c) => ({ level: 'failing', text: c.words, ...(c.where ? { detail: c.where } : {}), dismiss: c.lost, ...(c.redo ? { redo: c.lost, ...(c.redoWords ? { redoWords: c.redoWords } : {}) } : {}) }));
}

/** What is wrong, a line each, the failing first; none where all is well. */
export function healthLines(f: HealthFacts, now = Date.now()): HealthLine[] {
  const out: HealthLine[] = [];
  const p = f.peers?.enabled ? f.peers : null;
  // Add a server…, where this person may (0924): the answer to a copy kept nowhere else, or every version kept nowhere.
  const addServer = p?.people?.founded && managesServers(p) ? { where: 'server' as const } : {};
  if (p && !p.removed) {
    // Not settled for long (0903): the owner's devices have not seen the changes, or one of them placed a change not here yet.
    const s = p.settling;
    const u = unsettledOf(s, now);
    if (u) out.push({ level: 'delayed', text: unsettledWords[u.why](at(u.since)), where: 'people' });
    // The owner's device says another state than this one works out from the same records (1013): said at once, as waiting mends nothing.
    // Two branches of checkpoints with as many writers that end with two owners (1013): the people's to settle.
    if (s?.dispute) out.push({ level: 'failing', text: S.health.dispute, where: 'people' });
    if (s?.disagrees) out.push({ level: 'failing', text: S.health.disagrees, where: 'people' });
    if (p.tooLarge) out.push({ level: 'failing', text: S.health.tooLarge, where: 'people' });
    // The log's last beginning (1020): changes of this device's not kept; one this device cannot follow.
    // On the primary device: one of the owner's since signed out restated the record beside this one, and changes were
    // confirmed under it (1048). The owner's to say, as tidying here undoes those: said in place of what follows, which
    // would send them elsewhere.
    // Or the workspace goes on as two (1050): handed on while a device went on by itself, or restated two ways. Each
    // side keeps all that was written; its people are told whose the other is, in place of "missed", which it is.
    const two = otherCopyWords(p);
    if (s?.besideBegun) out.push({ level: 'failing', text: S.health.besideBegun(s.besideBegun), where: 'people' });
    else if (two) out.push({ level: 'failing', text: two, where: 'people' });
    else if (s?.differs) out.push({ level: 'failing', text: S.health.beginningDiffers, where: 'people' });
    else if (s?.missed) out.push({ level: 'failing', text: S.health.missed, where: 'people' });
    if (s?.disagreed) out.push({ level: 'delayed', text: S.health.beginningDisagreed, where: 'people' });
    if (s?.begun?.mine) out.push({ level: 'delayed', text: S.health.notKept(s.begun.mine), where: 'people' });
    // People this device knew out, in again since the record began again (1047): by name, for whoever may take them out.
    if (s?.back?.length) out.push({ level: 'failing', text: S.health.backIn(s.back.map((id) => p.people?.people.find((x) => x.id === id)?.name ?? S.health.someone).join(', '), s.back.length), where: 'people' });
    const proposed = p.people?.proposed;
    if (proposed && proposed.spaces + proposed.places > 0) out.push({ level: 'delayed', text: S.health.proposed, where: 'people' });
    // Kept by your own devices alone (0862): no one else in it, no server, no personal backup. A recovery finds copies of
    // it only where someone or something else keeps one (0806, 0828), so losing every device of yours loses it.
    const ppl = p.people;
    if (ppl?.founded && ppl.people.length && ppl.people.every((x) => x.you) && !ppl.servers?.length && !p.devices.some((d) => d.server) && !f.backups.length)
      out.push({ level: 'delayed', text: S.health.yoursAlone, ...addServer });
  }
  // What keeps it from syncing, as the sync light says it (a server behind or full, another Kuraa, an online copy failing).
  for (const t of troubleLinesOf(syncStateOf(f.peers, f.backups), now)) out.push(t);
  // No contact at all, where no server is among the devices (the sync light's own line says it where one is).
  if (p && !p.removed && p.noContactSince && now - p.noContactSince >= NO_CONTACT_MS && p.network?.kind !== 'unreachable' && !p.devices.some((d) => d.server))
    out.push({ level: 'delayed', text: S.devices.noContact(at(p.noContactSince)), where: 'people' });
  const r = f.counted?.records;
  if (r) {
    if (r.lastDay >= FAST_FLOOR && r.lastDay > r.weekBefore) out.push({ level: 'delayed', text: S.health.recordsFast(r.lastDay, r.weekBefore), where: 'people' });
  }
  // Past versions this device let go of (0756): a device keeping the whole history that answered wrongly for them, or
  // none that answered, and what could not be fetched back.
  // Each said experimental, as letting them go is (0803).
  const past = f.counted?.pastVersions;
  const experimental = (text: string) => `${text} ${S.health.pastExperimental}`;
  // Fetched wrong, fetched again from another (0995 step 5): it mends itself, so delayed; failing only where lacking.
  if (past?.checked?.wrong) out.push({ level: 'delayed', text: experimental(S.health.pastWrong(at(past.checked.at))) });
  else if (past?.checked?.unanswered) out.push({ level: 'delayed', text: experimental(S.health.pastUnanswered(past.checked.unanswered, at(past.checked.at))) });
  if (past?.lacking) out.push({ level: 'failing', text: experimental(S.health.pastLacking(past.lacking.versions, at(past.lacking.at))) });
  const whole = f.counted?.wholeCopies;
  // None known is failing only where a device let past versions go (0771), relying on one; one whole copy is not warned
  // of, only said where it is, in the all-well line.
  if (whole && !whole.known.length && whole.relying > 0) out.push({ level: 'failing', text: experimental(S.health.noWholeCopy) });
  // Whole sealed packs that do not hold the whole history (0868, step 6): another's read no further, this device's own
  // not written, till the history it was made from is mended.
  // Another's (0995 step 6): only that device's work does not arrive, delayed, its person to have it repaired; this
  // device's own, failing, as its work reaches no one.
  for (const r of f.counted?.sealedRefused ?? []) out.push(r.here ? { level: 'failing', text: S.health.sealedNotWritten(at(r.at), r.why) } : { level: 'delayed', text: S.health.sealedRefused(r.name, at(r.at), r.why) });
  // Sealed copies damaged here, that no device has mended yet (0868).
  const damaged = f.counted?.sealedDamaged;
  if (damaged?.length) out.push({ level: 'delayed', text: S.health.sealedDamaged(damaged.map((d) => d.name).join(', '), at(Math.min(...damaged.map((d) => d.at)))) });
  // Older sealed copies not known to be in a newer one (0868, step 7): kept, not lost.
  const kept = f.counted?.logsKept;
  if (kept?.length) out.push({ level: 'delayed', text: S.health.logsKept(kept.map((k) => k.name).join(', '), kept[0]!.why) });
  // A device whose copy began a history of its own (0846), not yet carried onto the workspace's, which this device holds
  // (0962): not in step till it has, by itself; where it runs an older Kuraa, once that is updated: by this person where
  // it is theirs, else by its own (0995 step 7), not asked of this one.
  for (const d of f.counted?.apart ?? []) out.push({ level: 'delayed', text: (d.older ? (d.yours ? S.health.apartOlder : S.health.apartOlderOther) : S.health.apart)(label(d)) });
  // The same changes read differently since an update (0.34.2): who is in, or what counts, by how the rules are read now.
  const reread = f.counted?.reread;
  if (reread) {
    const change = [
      ...(reread.joined.length ? [S.health.rereadIn(listOf(reread.joined))] : []),
      ...(reread.left.length ? [S.health.rereadOut(listOf(reread.left))] : []),
      ...(reread.roles.length ? [S.health.rereadRole(listOf(reread.roles))] : []),
    ];
    out.push(change.length
      ? { level: 'delayed', text: S.health.rereadPeople(at(reread.at), change.join('; ')), where: 'people' }
      : { level: 'delayed', text: S.health.rereadOps(at(reread.at), reread.counts + reread.countsNoMore) });
  }
  // What could not carry it to how this version has it (0754): tried again as it next opens.
  for (const c of f.counted?.carries ?? []) if (!c.carried) out.push({ level: 'delayed', text: S.health.notCarried(c.what, c.why ?? '') });
  // Changes that did not count (0078, 0504): each with why, made again by whoever may (0876: here, from a tile of their own).
  // Each may be dismissed (0937): nothing changes but that it is no longer said here.
  out.push(...clashLines(f));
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

/**
 * Where the whole history is kept, where the workspace has other devices and a device keeping it is known (0771): said in
 * Statistics (0876: Health shows nothing when all is well). Null where there is nothing to say.
 */
export function wholeKeptLine(f: HealthFacts): string | null {
  const whole = f.counted?.wholeCopies;
  if (!whole || whole.devices <= 1 || !whole.known.length) return null;
  return S.health.wholeKept(listOf(whole.known.map((k) => (k.here ? S.health.thisDevice : k.name))));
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

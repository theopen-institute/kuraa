// Your workspaces on all your computers (decision 0376). Each workspace you are in is listed in your settings' store
// (0205), so that your other computers can offer it and copy it with no invite link (a computer of yours is in as you
// are: its key vouched for by your identity). Each entry holds what a copy is made by (the workspace's id, secret,
// genesis, branch and records) and its name, and beside it each computer of yours that holds it, by its device's key
// there and its name: whom a copy is made from.
//
// - Written by each computer for what it holds: as a workspace opens here, as the store opens or changes, and as what
//   the entry says may have changed (1088: a new secret, a new name, its servers, you taken out). Removed from this computer: this one taken off the entry,
//   which stays. You out of a workspace (left, or taken out): its entry marked out.
// - Deleted (0545): said apart from the entry, which no later writer of it undoes (1000 B10).
// - Sealed with your settings key (0454, sealing.ts), which each computer of yours holds and no server device or server does: a
//   copy of the store anywhere else (your personal backup, a server holding it) cannot read which workspaces you are
//   in, nor find their devices. Where the key your store says is another: what opens only with a key before it is sealed
//   again with it by each computer that holds the workspace.
// - Nothing is copied on its own: the workspace menu offers each workspace this computer does not hold, and copies
//   one when asked (Hub.copyFrom), from the computers of yours that hold it: one connected now first, else the one
//   heard from latest.
// - A holder says too which computer it is (its signing key, 0464), and says so again only as that changes (1088): when
//   it was last about is told by when this computer last met it. A computer of yours removed (its key revoked) is not
//   offered and is taken off; one long silent, as an app deleted and installed again leaves its old self, is asked
//   last; and one that was this computer, before the workspace was taken off it some other way, is not offered here.
// - A server device of yours on a server (0467) cannot open them: asked from your browser, signed by your present key there,
//   a computer of yours answers it with the names (forServerDevice), or one workspace's entry (entryForServerDevice), and nothing else.
import type { DeviceSource } from './hub-types.js';
import { isHexKey, portableOf, withoutKeyRecords, type KeysKnown, type Person, type PersonKeys, type PortableWorkspace } from './peers/index.js';
import { readSealKey, seal, sealKeys, unsealAny } from './sealing.js';
import { sameAddress, shownBackup } from './sites.js';
import { deletedSetting, holderSetting, workspaceSetting, type Kept, type StoredBackup, type StoredWorkspace, type WorkspacesChange } from './you.js';

/** The keys an entry may open with: the one sealed with now first, then those before it. One key: that alone. */
type Keys = Buffer | readonly Buffer[];
const ring = (k: Keys): readonly Buffer[] => (Buffer.isBuffer(k) ? [k] : k);

/** A workspace's entry, as sealed: what a copy is made by, and its name. */
export interface YourWorkspace {
  workspace: PortableWorkspace;
  name: string;
  /**
   * The servers that hold it, as its records say (0789): a copy comes from one where none of your computers answers.
   * Said here, as its records are written again only as this changes (sameEntry). None: none, or written before. With
   * where each takes TCP connections, as this computer knows it: a copy dials it there, not only by the DHT, which a phone
   * on a mobile network may not cross in time (the trial of 0868, 2026-12-18).
   */
  servers?: { key: string; name: string; tcp?: string[] }[];
  /** Sealed to its servers (0757): a copy from one starts empty (0789). */
  sealed?: boolean;
}

/** A workspace this computer holds, as the hub tells it: its entry, this device's key and name in it, and whether you are in it. */
export interface HeldHere extends YourWorkspace {
  key: string;
  device: string;
  /** This computer's signing key (0464): which computer of yours it is, the same in each workspace it holds. */
  signer?: string;
  /** Whether its policy has you in it; false only where it has a policy that does not. */
  inside: boolean;
  /** Your list has another secret for it, and nothing here says its own is the newer (1029): not written over the one listed. */
  behind?: boolean;
}

/**
 * What became of an entry of your list taken by this computer (1029: HubYours.take): its own is the one to list, the one
 * listed stays, or that one is your claim of the workspace, and this computer's the copy you left by claiming (1030).
 */
export type Taken = 'ours' | 'listed' | 'claimed';

/** A workspace offered here: listed in your store, held by a computer of yours or kept in a backup of yours, not by this one. */
export interface Offered {
  id: string;
  name: string;
  /** The computers of yours that hold it, by name, the latest to say so first. */
  on: string[];
  /** Where your personal backups of it are (0422), as shown (no password): what it is copied from where none of those answers (0445). */
  backups?: string[];
}

/**
 * What is offered here, with how far this computer has heard from your others (0461): a workspace made or added on one
 * of them shows here only once your settings have synced with it.
 */
export interface YoursNow {
  workspaces: Offered[];
  /** Your settings are still being brought from another computer of yours: none of your workspaces are known yet. */
  arriving: boolean;
  /** Your other computers, as your settings' syncing knows them: connected now, else when last (ms since 1970; null: never here). */
  computers: { name: string; online: boolean; lastSeen: number | null }[];
  /** Where else each workspace on this hub's list is (1025), by its id there: your other computers, then its servers, by name. */
  where?: Record<string, string[]>;
  /**
   * On a server device (0467), which cannot read your list: `ask`, your computers are to be asked, as you confirm with your
   * passkey (none listed yet); `asked`, the list is as they answered; `no-key`, this browser cannot confirm, so cannot ask.
   */
  ask?: 'ask' | 'asked' | 'no-key';
}

/** A workspace offered to a server device of yours that asked (0467): by name, and the computers of yours that hold it. */
export type ServerDeviceOffered = Pick<Offered, 'id' | 'name' | 'on'>;

/** What a server device of yours that asked for a workspace copies it by (0467): as a computer of yours would (copySource). */
export interface ServerDeviceEntry {
  src: DeviceSource;
  also: { key: string; name: string }[];
}

const isDevice = (v: unknown): v is { key: string; name: string } =>
  !!v && typeof v === 'object' && isHexKey(String((v as { key?: unknown }).key)) && typeof (v as { name?: unknown }).name === 'string';

/** A list answered to a server device (0467), as the server device reads it: bounded, of the right shape; null where it is not. */
export function readServerDeviceOffered(v: unknown): ServerDeviceOffered[] | null {
  if (!Array.isArray(v) || v.length > 2000) return null;
  const out: ServerDeviceOffered[] = [];
  for (const o of v as Record<string, unknown>[]) {
    if (!o || typeof o.id !== 'string' || !/^[0-9a-f]{16,128}$/.test(o.id) || typeof o.name !== 'string' || o.name.length > 500) return null;
    if (!Array.isArray(o.on) || o.on.length > 100 || !o.on.every((n) => typeof n === 'string' && n.length <= 500)) return null;
    out.push({ id: o.id, name: o.name, on: o.on as string[] });
  }
  return out;
}

/** An entry answered to a server device (0467), as the server device reads it, for the workspace it asked for; null where it is not one. */
export function readServerDeviceEntry(v: unknown, id: string): ServerDeviceEntry | null {
  if (!v || typeof v !== 'object') return null;
  const { src, also } = v as { src?: { workspace?: unknown; from?: unknown; name?: unknown }; also?: unknown };
  const workspace = portableOf(src?.workspace);
  if (!src || !workspace || workspace.id !== id || !isString(src.name)) return null;
  if (!isDevice(src.from) || !Array.isArray(also) || also.length > 100 || !also.every(isDevice)) return null;
  return {
    src: { workspace, from: { key: src.from.key, name: src.from.name }, name: src.name },
    also: also.map((d) => ({ key: d.key, name: d.name })),
  };
}

/** Your settings' store, as far as the workspaces go (the hub's YouKeeper): null where it is not open here. */
export interface WorkspaceStore {
  workspaces(): Promise<Record<string, StoredWorkspace> | null>;
  changeWorkspaces(change: WorkspacesChange): Promise<void>;
  /** Your personal backups, by workspace (0422): what a workspace no computer of yours answers for is copied from (0445). */
  backups?(): Promise<StoredBackup[] | null>;
  /** Only read here, as another process keeps it (0582): what this computer holds is noted by that one, not here. */
  readonly readOnly?: boolean;
}

/**
 * TRANSITION(1088, until 0.41): how long before a holder says again that it holds a workspace, nothing else having
 * changed. A Kuraa before 1088 passes over one that has not in a fortnight (0464), and marks a workspace out by that.
 */
export const HOLDER_REFRESH_MS = 7 * 24 * 60 * 60 * 1000;
/** How lately a workspace met a computer of yours, for it to be said to be there (1025). */
const MET_LATELY_MS = 14 * 24 * 60 * 60 * 1000;
/** How long before a list that could not be written is tried again: at first, and at most. */
const AGAIN_MS = 60_000;
const AGAIN_MOST_MS = 60 * 60_000;
/** Seen this lately: connected now (a connected computer is seen now as it is asked). */
const ONLINE_MS = 60 * 1000;

/**
 * What this computer knows of your computers (0464), by signing key: this one's, those your identity removed, and
 * when each was last seen by your workspaces here (now, while connected; null: not seen here).
 */
export interface ComputersKnown {
  now: number;
  self?: string | undefined;
  cut: ReadonlySet<string>;
  seen: ReadonlyMap<string, number | null>;
}

const isString = (v: unknown): v is string => typeof v === 'string';

/** An entry opened, and whether by the key sealed with now; null where it is marked out or opens with none of the keys. */
function openedBy(keys: Keys, id: string, s: StoredWorkspace | undefined): { entry: YourWorkspace; now: boolean } | null {
  if (!s?.sealed) return null;
  const o = unsealAny(ring(keys), s.sealed, workspaceSetting(id));
  const entry = o?.value as Partial<YourWorkspace> | null | undefined;
  const workspace = portableOf(entry?.workspace);
  return entry && isString(entry.name) && workspace?.id === id ? { entry: { ...entry, name: entry.name, workspace }, now: o!.by === 0 } : null;
}
/** The entry of a workspace of yours, opened; null too where it was deleted, whatever its entry says (1000 B10). */
const opened = (keys: Keys, id: string, s: StoredWorkspace | undefined): YourWorkspace | null => (isDeleted(keys, id, s) ? null : (openedBy(keys, id, s)?.entry ?? null));

/**
 * A workspace deleted (0545: Delete this workspace…, by you alone in it), as said under a key of its own (`deleted:<id>`,
 * 1000 B10) and sealed as its entry is, so that no server device says it: when (ms). It is offered nowhere, whatever
 * its entry says (a computer that was off may write that later), no computer writes its entry again, and each of yours
 * that holds it puts its copy away as it reads this (deletedHeld). Two computers deleting it at once say the same.
 */
interface Deleted {
  deleted: number;
}

/**
 * A workspace deleted, and opened again on purpose since (when, ms): said in the deletion's place, the later of the two
 * counting. Never by itself: only as you open its folder, or join by a link to it (YourWorkspaces.openedAgain).
 */
interface OpenedAgain {
  opened: number;
}

/** What is said of a workspace's deletion, and whether it opened by the key sealed with now; null where nothing is, or it does not open. */
function deletionSaid(keys: Keys, id: string, s: StoredWorkspace | undefined): { says: Partial<Deleted & OpenedAgain>; now: boolean } | null {
  const o = s?.deleted ? unsealAny(ring(keys), s.deleted, deletedSetting(id)) : null;
  return o && typeof o.value === 'object' ? { says: o.value as Partial<Deleted & OpenedAgain>, now: o.by === 0 } : null;
}

// TRANSITION(1000, until 0.39): a deletion said in the entry itself, as before 0.37, until a computer of yours has said it apart (carries/deletions-apart.ts)
/** When a workspace was deleted, where its entry is a deletion of the old form (`{ deleted }` in its place); null where it is not. */
function deletedBefore(keys: Keys, id: string, s: StoredWorkspace): number | null {
  const v = s.sealed ? (unsealAny(ring(keys), s.sealed, workspaceSetting(id))?.value as Partial<Deleted> | null | undefined) : null;
  return v && typeof v === 'object' && typeof v.deleted === 'number' ? v.deleted : null;
}

/** The deletions of the old form with nothing said apart yet, said so (`deleted:<id>`): sealed with the first of `keys`, dated as they were. */
export function deletionsBefore(keys: Keys, stored: Record<string, StoredWorkspace>): Record<string, Pick<Kept, 'value' | 'at'>> {
  const out: Record<string, Pick<Kept, 'value' | 'at'>> = {};
  for (const [id, s] of Object.entries(stored)) {
    const deleted = s.deleted ? null : deletedBefore(keys, id, s);
    if (deleted !== null) out[deletedSetting(id)] = { value: seal(ring(keys)[0]!, { deleted } satisfies Deleted, deletedSetting(id)), at: s.at };
  }
  return out;
}

/** Whether your store says a workspace was deleted. */
function isDeleted(keys: Keys, id: string, s: StoredWorkspace | undefined): boolean {
  if (!s) return false;
  const d = deletionSaid(keys, id, s);
  return d ? typeof d.says.deleted === 'number' : deletedBefore(keys, id, s) !== null;
}

/**
 * What to change in the store for it to say a workspace was deleted (0545), at `now`: sealed with the first of `keys`;
 * and its entry marked out, what a copy is made by kept no longer.
 */
export function deleting(keys: Keys, id: string, now: number): WorkspacesChange {
  return { deleted: { [id]: { sealed: seal(ring(keys)[0]!, { deleted: now } satisfies Deleted, deletedSetting(id)) } }, workspaces: { [id]: null } };
}

/** What to change in the store for it to say a workspace deleted was opened again on purpose, at `now`; null where it is not said deleted. */
export function openingAgain(keys: Keys, stored: Record<string, StoredWorkspace>, id: string, now: number): WorkspacesChange | null {
  if (!isDeleted(keys, id, stored[id])) return null;
  return { deleted: { [id]: { sealed: seal(ring(keys)[0]!, { opened: now } satisfies OpenedAgain, deletedSetting(id)) } } };
}

/** Of the workspaces this computer holds (by workspace id), those your store says were deleted. */
export function deletedHeld(keys: Keys, stored: Record<string, StoredWorkspace>, held: Iterable<string>): string[] {
  return [...held].filter((id) => isDeleted(keys, id, stored[id]));
}

/** What a holder says of itself: its name, and its computer's signing key (0464; none from an earlier release). */
interface HolderSays {
  name: string;
  signer?: string;
}

/** What a holder says, and whether it opened by the key sealed with now; null where it was taken off, or does not open. */
function holderBy(keys: Keys, id: string, h: StoredWorkspace['holders'][number]): (HolderSays & { now: boolean }) | null {
  if (!h.sealed) return null;
  const o = unsealAny(ring(keys), h.sealed, holderSetting(id, h.key));
  const v = o?.value as { name?: unknown; signer?: unknown } | null | undefined;
  return v && isString(v.name) ? { name: v.name, ...(isString(v.signer) ? { signer: v.signer } : {}), now: o!.by === 0 } : null;
}

/** Its servers, as compared (0789): by key, in order. */
const serversOf = (w: YourWorkspace) => (Array.isArray(w.servers) ? w.servers.map((s) => `${s.key}@${Array.isArray(s.tcp) ? s.tcp.join('+') : ''}`).sort().join(',') : '');

/** What differs between two entries of a workspace, as far as a copy goes, by field (none: the same). */
const entryDiffers = (a: YourWorkspace, b: YourWorkspace): string[] => [
  ...(a.name !== b.name ? ['name'] : []),
  ...(a.workspace.secret !== b.workspace.secret ? ['secret'] : []),
  ...(a.workspace.branch !== b.workspace.branch ? ['branch'] : []),
  ...(a.workspace.genesis !== b.workspace.genesis ? ['genesis'] : []),
  ...(a.workspace.forkedFrom !== b.workspace.forkedFrom ? ['forkedFrom'] : []),
  ...(serversOf(a) !== serversOf(b) ? ['servers'] : []),
  ...(!!a.sealed !== !!b.sealed ? ['sealed'] : []),
];

/** The same workspace, as far as a copy goes: its records are taken again only as the rest changes (its servers too: 0789). */
const sameEntry = (a: YourWorkspace, b: YourWorkspace) => !entryDiffers(a, b).length;

/**
 * Whether a holder is this computer: by its device key there, or by its signing key, which stays as it joins again under
 * another device key.
 */
const isSelf = (keys: Keys, id: string, h: StoredWorkspace['holders'][number], self: { key?: string | null; signer?: string | undefined }) =>
  h.key === self.key || (!!self.signer && holderBy(keys, id, h)?.signer === self.signer);

/**
 * Whether a computer of yours other than this one (`self`) holds a workspace still, by its entry: a holder that opens,
 * not a computer your identity removed (`cut`). However long ago it said so (1088): it says so once, and takes itself off
 * when it finds you out.
 */
function heldElsewhere(keys: Keys, id: string, s: StoredWorkspace, self: HeldHere, cut?: ReadonlySet<string>): boolean {
  return s.holders.some((x) => {
    const says = isSelf(keys, id, x, self) ? null : holderBy(keys, id, x);
    return !!says && !(says.signer && cut?.has(says.signer));
  });
}

/** This computer's holders of a workspace (by whichever device key), to be taken off its entry. */
function takenOff(keys: Keys, id: string, s: StoredWorkspace | undefined, self: { key?: string | null; signer?: string | undefined }): NonNullable<WorkspacesChange['holders']> {
  return (s?.holders ?? []).filter((h) => h.sealed && isSelf(keys, id, h, self)).map((h) => ({ id, key: h.key, sealed: null }));
}

/**
 * What to change in the store for it to say what this computer holds, and the holders that are computers your identity
 * removed (`cut`, by signing key) taken off; null where it says so already. Sealed with the first of `keys`: what opens
 * only with another is sealed again. Where something is to be written, and only then, two things go with it (1088): this
 * computer's holders are dated now, and entries still carrying key records are written without them.
 */
export function noting(keys: Keys, stored: Record<string, StoredWorkspace>, held: HeldHere[], o: { now?: number; cut?: ReadonlySet<string>; why?: (id: string, said: string) => void } = {}): WorkspacesChange | null {
  const at = o.now ?? Date.now();
  const workspaces: Record<string, string | null> = {};
  const holders: NonNullable<WorkspacesChange['holders']> = [];
  // Deletions sealed with a key before the one now, said again with it: no computer holds those workspaces to do so as
  // it does the entries (0454), and a computer with the key now alone could not read them.
  const deleted: NonNullable<WorkspacesChange['deleted']> = {};
  for (const [id, s] of Object.entries(stored)) {
    const d = deletionSaid(keys, id, s);
    if (d && !d.now) deleted[id] = { sealed: seal(ring(keys)[0]!, d.says, deletedSetting(id)), again: true };
  }
  if (o.cut?.size) {
    // This computer's own holders never by `cut`, but by whether it is in each workspace it holds (below): a workspace
    // here you are out of may count this computer's key cut, and the two took it off and put it back by turns, a write
    // each, each write noting again (a thousand commits a minute).
    const own = new Set(held.map((h) => `${h.workspace.id}\0${h.key}`));
    for (const [id, s] of Object.entries(stored)) {
      for (const h of s.holders) {
        if (own.has(`${id}\0${h.key}`)) continue;
        const says = holderBy(keys, id, h);
        if (says?.signer && o.cut.has(says.signer)) holders.push({ id, key: h.key, sealed: null });
      }
    }
  }
  // This computer's holders that say what they would now, sealed again only where something else is written.
  const same: typeof holders = [];
  for (const h of held) {
    const id = h.workspace.id;
    const s = stored[id];
    const mine = s?.holders.find((x) => x.key === h.key);
    // Deleted (0545): never listed again from here; its copy here is the hub's to put away (deletedHeld).
    if (isDeleted(keys, id, s)) continue;
    if (!h.inside) {
      // You are out: this one off the entry, and the entry marked out (your other computers are out too, and offer it no
      // more) only where no other computer of yours holds it still. One that does has you in by its policy, and writes
      // the entry back as it reads it marked out: where this computer's copy is behind (or forked), the two marked it
      // out and wrote it back by turns, a write each, each write noting again (400 commits in three hours, 2026-12-15).
      // The last of them to find you out marks it.
      if (s?.sealed && !heldElsewhere(keys, id, s, h, o.cut)) workspaces[id] = null;
      holders.push(...takenOff(keys, id, s, h));
      continue;
    }
    const key = ring(keys)[0]!;
    const now = openedBy(keys, id, s);
    // Nothing here says this computer's secret is newer than the one listed (1029): what the entry says stands, sealed
    // again with the key now where it is not, or the secret the others find each other by would be lost from your list.
    const entry: YourWorkspace = h.behind && now ? now.entry : h;
    // Why it is written again, by field, never what they say (0935): two computers of yours that see a workspace
    // differently write its entry by turns, each as it reads the other's.
    if (now && o.why) {
      const differs = now.now ? entryDiffers(now.entry, entry) : ['sealed with a key before the one now'];
      if (differs.length) o.why(id, differs.join(', '));
    }
    if (!now || !now.now || !sameEntry(now.entry, entry)) workspaces[id] = seal(key, { workspace: withoutKeyRecords(entry.workspace), name: entry.name, ...(entry.servers?.length ? { servers: entry.servers } : {}), ...(entry.sealed ? { sealed: true } : {}) } satisfies YourWorkspace, workspaceSetting(id));
    const says = mine ? holderBy(keys, id, mine) : null;
    const differs = !mine || !says || !says.now || says.name !== h.device || says.signer !== h.signer || at - mine.at >= HOLDER_REFRESH_MS;
    if (differs || at > mine.at) (differs ? holders : same).push({ id, key: h.key, sealed: seal(key, { name: h.device, ...(h.signer ? { signer: h.signer } : {}) } satisfies HolderSays, holderSetting(id, h.key)) });
  }
  const again = Object.keys(deleted).length > 0;
  if (!Object.keys(workspaces).length && !holders.length && !again) return null;
  const leaner = lean(keys, stored, workspaces);
  return { workspaces, holders: [...holders, ...same], ...(again ? { deleted } : {}), ...(Object.keys(leaner).length ? { leaner } : {}) };
}

/**
 * TRANSITION(1088, until 0.41): the entries written with key records in them (before 1088, or by a Kuraa from then), the
 * same without, whichever computer holds them; but those in `written`, written anyway. `leaner` (you.ts) goes with it.
 */
function lean(keys: Keys, stored: Record<string, StoredWorkspace>, written: Record<string, string | null>): NonNullable<WorkspacesChange['leaner']> {
  const out: NonNullable<WorkspacesChange['leaner']> = {};
  for (const [id, s] of Object.entries(stored)) {
    if (id in written || isDeleted(keys, id, s)) continue;
    const now = openedBy(keys, id, s);
    if (!now?.now) continue;
    const workspace = withoutKeyRecords(now.entry.workspace);
    if (workspace.records.length < now.entry.workspace.records.length) out[id] = { sealed: seal(ring(keys)[0]!, { ...now.entry, workspace }, workspaceSetting(id)), of: s.at };
  }
  return out;
}

/**
 * A workspace's holders that open, as worth copying from (0464): a computer your identity removed, or this computer
 * (it does not hold the workspace, or it would not be asked), left out; one connected now first, then the one heard from
 * latest (its own word in the store, or seen by your workspaces here), so one long silent last (1088). Without `known`, all that open, the latest to write itself there first. A computer
 * that joined again under another device key is one still (its signing key: 1085), as it last said itself.
 */
function holdersOf(keys: Keys, id: string, s: StoredWorkspace, known?: ComputersKnown): { key: string; name: string; signer?: string; online: boolean }[] {
  const said = s.holders
    .map((h) => ({ key: h.key, says: holderBy(keys, id, h), at: h.at }))
    .filter((h): h is { key: string; says: HolderSays & { now: boolean }; at: number } => h.says !== null);
  let all = said
    .filter((h) => !h.says.signer || !said.some((o) => o !== h && o.says.signer === h.says.signer && (o.at > h.at || (o.at === h.at && o.key < h.key))))
    .map((h) => {
      const signer = h.says.signer;
      const seen = signer ? (known?.seen.get(signer) ?? null) : null;
      return { key: h.key, name: h.says.name, signer, heard: Math.max(h.at, seen ?? 0), online: !!known && seen !== null && known.now - seen < ONLINE_MS };
    });
  if (known) all = all.filter((h) => !h.signer || (!known.cut.has(h.signer) && h.signer !== known.self));
  return all
    .sort((a, b) => Number(b.online) - Number(a.online) || b.heard - a.heard || (a.key < b.key ? -1 : 1))
    .map(({ key: k, name, signer, online }) => ({ key: k, name, ...(signer ? { signer } : {}), online }));
}

/**
 * The workspaces your store lists that this computer does not hold (by workspace id) and a computer of yours does, or
 * that a backup of yours keeps (`backups`, by workspace id: 0445).
 */
export function offered(key: Keys, stored: Record<string, StoredWorkspace>, heldHere: Set<string>, backups: ReadonlyMap<string, string[]> = new Map(), known?: ComputersKnown): Offered[] {
  const out: Offered[] = [];
  for (const [id, s] of Object.entries(stored)) {
    if (heldHere.has(id)) continue;
    const entry = opened(key, id, s);
    const on = entry ? holdersOf(key, id, s, known) : [];
    const kept = backups.get(id) ?? [];
    if (entry && (on.length || kept.length)) out.push({ id, name: entry.name, on: on.map((h) => h.name), ...(kept.length ? { backups: kept } : {}) });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1));
}

/** A computer of yours or a server, as where a workspace is says it (1025): by its signing key (1085; none: a holder of an earlier release), with its name now. */
export interface WhereAt {
  key?: string;
  name: string;
}

/** The names of what `lists` say, each computer once (1085): by its key, so that one renamed is said by the first name given alone; then by name, as one name said twice tells nothing. */
export function namedOnce(...lists: readonly WhereAt[][]): string[] {
  const keys = new Set<string>();
  const names = new Set<string>();
  for (const { key, name } of lists.flat()) {
    if (key && keys.has(key)) continue;
    if (key) keys.add(key);
    names.add(name);
  }
  return [...names];
}

/** Your other computers a workspace has met in the last fortnight (1025), as it knows your keys (keysOf); `self`: this one's. */
export function metIn(workspace: KeysKnown, self: string, now = Date.now()): WhereAt[] {
  return workspace.keys.filter((k) => k.key !== self && !workspace.cut.includes(k.key) && !k.within && k.seen !== null && now - k.seen < MET_LATELY_MS).flatMap((k) => k.names.slice(0, 1).map((name) => ({ key: k.key, name })));
}

/** Your other computers that hold a workspace held here, as your settings list it (1025); null: not listed. */
export function elsewhere(key: Keys, stored: Record<string, StoredWorkspace>, id: string, known: ComputersKnown): WhereAt[] | null {
  const s = stored[id];
  const entry = s && opened(key, id, s);
  if (!entry) return null;
  return holdersOf(key, id, s, known).map((h) => ({ ...(h.signer ? { key: h.signer } : {}), name: h.name }));
}

/** A workspace's entry in your store, where it opens, is not marked out and was not deleted. */
export function entryOf(key: Keys, stored: Record<string, StoredWorkspace>, id: string): YourWorkspace | null {
  return opened(key, id, stored[id]);
}

/**
 * What a workspace in your store is copied by: its entry, and the computers of yours to copy it from, the latest first;
 * and whether one of them is connected now, as far as this computer can tell (0782: false where none has been seen in
 * the last minute; true where it cannot tell, without `known`).
 */
export function copySource(key: Keys, stored: Record<string, StoredWorkspace>, id: string, known?: ComputersKnown): { src: DeviceSource; also: { key: string; name: string }[]; connected: boolean } | null {
  const s = stored[id];
  const entry = s && opened(key, id, s);
  const on = entry ? holdersOf(key, id, s, known) : [];
  if (!entry || !on.length) return null;
  const [first, ...also] = on.map(({ key: k, name }) => ({ key: k, name }));
  return { src: { workspace: entry.workspace, from: first!, name: entry.name }, also, connected: !known || on.some((h) => h.online) };
}

export interface YourWorkspacesOptions {
  /** Your settings' store, while it is open here. */
  store: () => WorkspaceStore | null;
  /** Your identity, as this computer keeps it. */
  person: () => Promise<Person | null>;
  /** Whose these are: their keys (PersonKeys, 0719; 0479: each hub's own), their settings keys beside them. */
  keys: PersonKeys;
  /**
   * The key to seal with now (0660: SettingsKeys.sealKeyNow): null while this computer waits for the one your store
   * says, when nothing is sealed here. Not given: the key this computer has, none made.
   */
  sealKey?: () => Promise<Buffer | null>;
  /** The workspaces this computer holds that sync (shared), each as the hub knows it. */
  held: () => Promise<HeldHere[]>;
  /** What your list says of a workspace this computer holds, by a secret other than its own, taken by it where it counts (1029). */
  take?: (w: YourWorkspace['workspace']) => Promise<Taken>;
  /** The ids of the workspaces this computer holds, shared or not. */
  heldIds: () => Promise<Set<string>>;
  /** Whether a kind of backup (`sync-git.git`) is on for you here: those a workspace may be copied from (0445). All, where not said. */
  backupOn?: () => Promise<(kind: string) => boolean>;
  /** Your computers as this one knows them (0464): which to offer a workspace from, and in what order. None: all, the latest first. */
  computers?: () => Promise<ComputersKnown | null>;
  /** A workspace this computer holds that your store says was deleted (0545), by its workspace id: put away here. */
  deleted?: (id: string) => Promise<void>;
  /** The list could not be written: `note` called again after this long, or sooner where something changes. */
  tryAgain?: (ms: number) => void;
  log: (m: string) => void;
}

/** The hub's side: the store kept saying what this computer holds, and what it does not offered. */
export class YourWorkspaces {
  private noting: Promise<void> = Promise.resolve();
  private again = false;
  private busy = false;
  /** How many times in a row the list could not be written. */
  private failed = 0;
  /** The workspaces taken off this computer that the list may still say it holds, by id: each with its device key there, where known. */
  private readonly gone = new Map<string, string | null>();

  constructor(private readonly o: YourWorkspacesOptions) {}

  /**
   * The keys entries open with: the key sealed with now first, where this computer has it, then the others it has.
   * Null without your identity.
   */
  private async key(): Promise<Buffer[] | null> {
    return (await this.keys())?.keys ?? null;
  }

  /**
   * The keys as `key` gives them, the first the one to seal with (0660): null where there is none to seal with now (this
   * computer waiting for the key your store says, or your settings only read here, 0582), when nothing is sealed here.
   */
  private async sealing(): Promise<Buffer[] | null> {
    const k = await this.keys();
    return k?.now ? k.keys : null;
  }

  private async keys(): Promise<{ keys: Buffer[]; now: Buffer | null } | null> {
    const person = await this.o.person();
    if (!person) return null;
    const now = this.o.store()?.readOnly ? null : this.o.sealKey ? await this.o.sealKey() : await readSealKey(this.o.keys.file);
    const kept = (await sealKeys(this.o.keys.file)).filter((k) => !now || !k.equals(now));
    return { keys: [...(now ? [now] : []), ...kept], now };
  }

  /** The store made to say what this computer holds: once at a time, one more after if asked meanwhile. */
  note(): Promise<void> {
    if (this.busy) {
      this.again = true;
      return this.noting;
    }
    this.busy = true;
    this.noting = (async () => {
      try {
        do {
          this.again = false;
          await this.noteNow().then(() => {
            this.failed = 0;
          }, (e: Error) => {
            this.o.log(`your workspaces: could not list them for your other computers: ${e.message}`);
            // Tried again (1088), as nothing else may change here for days: after a minute, then twice as long each time.
            this.o.tryAgain?.(Math.min(AGAIN_MS * 2 ** this.failed++, AGAIN_MOST_MS));
          });
        } while (this.again);
      } finally {
        this.busy = false;
      }
    })();
    return this.noting;
  }

  /**
   * What this computer holds, to be said in your store, once it has taken what your store says of those listed there
   * with another secret (1029): said first, this computer's own, of before a removal, would be written over the one
   * your others find each other by. Where it could not be taken, nor its own told to be the newer, the entry stays
   * (`behind`). One you claimed on another computer of yours, this one not told so: listed as one you are out of (1030).
   */
  private async heldTaken(keys: Keys, stored: Record<string, StoredWorkspace>): Promise<HeldHere[]> {
    const held = await this.o.held();
    const { take } = this.o;
    if (!take) return held;
    const apart = held.flatMap((h) => {
      const listed = h.inside ? entryOf(keys, stored, h.workspace.id)?.workspace : undefined;
      return listed && listed.secret !== h.workspace.secret ? [listed] : [];
    });
    if (!apart.length) return held;
    const taken = new Map<string, Taken>();
    for (const w of apart) {
      taken.set(w.id, await take(w).catch((e: Error) => (this.o.log(`your workspaces: ${w.id.slice(0, 8)}… not taken as your list has it: ${e.message}`), 'listed' as const)));
    }
    return (await this.o.held()).map((h) => {
      const t = taken.get(h.workspace.id);
      return t === 'claimed' ? { ...h, inside: false } : t === 'listed' ? { ...h, behind: true } : h;
    });
  }

  private async noteNow(): Promise<void> {
    const store = this.o.store();
    if (store?.readOnly) return;
    const keys = await this.keys();
    const stored = await store?.workspaces();
    if (!store || !keys || !stored) return;
    // Sealed only with the key your store says (0660): while this computer waits for it, it says nothing there.
    if (keys.now) {
      const known = await this.known();
      const why = (id: string, said: string) => this.o.log(`your workspaces: ${id.slice(0, 8)}… listed again for your other computers, as this one has it otherwise: ${said}`);
      const change = noting(keys.keys, stored, await this.heldTaken(keys.keys, stored), { ...(known ? { now: known.now, cut: known.cut } : {}), why });
      if (change) await store.changeWorkspaces(change);
    }
    await this.goneSaid(store, keys.keys);
    // Deleted on another computer of yours (0545): its copy here put away too. Started, not waited for: the hub puts it
    // away in its own turn, which may be waiting for this (Hub.deleteWorkspace's `deleted`).
    if (this.o.deleted) {
      for (const id of deletedHeld(keys.keys, stored, await this.o.heldIds())) {
        void this.o.deleted(id).catch((e: Error) => this.o.log(`your workspaces: ${id} was deleted, but could not be put away here: ${e.message}`));
      }
    }
  }

  /**
   * A workspace deleted (0545): said so in your store, for your other computers to put their copies away and
   * offer it no more. Thrown where your store is not kept here, as then they would never hear of it.
   */
  async deleted(id: string, now = Date.now()): Promise<void> {
    await this.noting;
    const store = this.o.store();
    const key = await this.sealing();
    if (!store) throw new Error('this computer does not keep your list of workspaces, so your other computers would not hear of it');
    if (!key) throw new Error('your settings key has not reached this computer yet, so your other computers would not hear of it; try again once it has');
    await store.changeWorkspaces(deleting(key, id, now));
  }

  /**
   * A workspace opened here on purpose, its folder (Open a folder…) or by a link to it, by its own id: where your store
   * says it was deleted, it says so no longer, so that it is not put away again here, and your other computers are
   * offered it. Not for a copy asked of your list, which offers none deleted. Thrown where that cannot be said yet.
   */
  async openedAgain(id: string, now = Date.now()): Promise<void> {
    await this.noting;
    const store = this.o.store();
    if (!store || store.readOnly) return;
    const keys = await this.keys();
    const stored = await store.workspaces();
    const change = keys && stored && openingAgain(keys.keys, stored, id, now);
    if (!change) return;
    if (!keys.now) throw new Error('You deleted this workspace, and your settings key has not reached this computer yet, so it cannot be opened again here. Try again once it has.');
    await store.changeWorkspaces(change);
    this.o.log(`your workspaces: ${id.slice(0, 8)}… was deleted, and is opened again`);
  }

  /**
   * This computer taken off a workspace (Remove this device from this workspace…), once it is off this hub's list: off
   * its entry, which stays; under a device key it had before too. `deviceKey`: its own there; null where the workspace was
   * not open to say it. Where your store is not open or cannot be written, said as the list next is (1088): nothing else
   * would ever take it off.
   */
  removed(id: string, deviceKey: string | null): Promise<void> {
    this.gone.set(id, deviceKey);
    return this.note();
  }

  /** The workspaces taken off this computer said so in your store; none here again since (copied back, or in another folder). */
  private async goneSaid(store: WorkspaceStore, keys: Keys): Promise<void> {
    if (!this.gone.size) return;
    const here = await this.o.heldIds();
    const signer = (await this.known())?.self;
    const stored = (await store.workspaces()) ?? {};
    const said = [...this.gone];
    const holders = said.flatMap(([id, key]) => (here.has(id) ? [] : takenOff(keys, id, stored[id], { key, signer })));
    if (holders.length) await store.changeWorkspaces({ holders });
    for (const [id, key] of said) if (this.gone.get(id) === key) this.gone.delete(id);
  }

  /** The workspaces offered here; null where your store is not kept here. */
  async offered(): Promise<Offered[] | null> {
    const store = this.o.store();
    const key = await this.key();
    const stored = await store?.workspaces();
    if (!store || !key || !stored) return null;
    const backups = new Map<string, string[]>();
    for (const b of await this.backups(store)) backups.set(b.workspace, [...(backups.get(b.workspace) ?? []), shownBackup(b.url)]);
    return offered(key, stored, await this.o.heldIds(), backups, await this.known());
  }

  /** Where else each of these workspaces is (elsewhere), by its own id, those your settings list; null where that cannot be told here. */
  async where(ids: Iterable<string>): Promise<Map<string, WhereAt[]> | null> {
    const key = await this.key();
    const stored = await this.o.store()?.workspaces();
    const known = await this.known();
    if (!key || !stored || !known) return null;
    return new Map([...ids].flatMap((id) => {
      const at = elsewhere(key, stored, id, known);
      return at ? [[id, at] as const] : [];
    }));
  }

  /** Those your store says were deleted (0545), by id: offered from nowhere else either (hub-yours.ts, foundOffered). */
  async deletedIds(): Promise<Set<string>> {
    const key = await this.key();
    const stored = (await this.o.store()?.workspaces()) ?? {};
    return new Set(key ? deletedHeld(key, stored, Object.keys(stored)) : []);
  }

  /**
   * Which of your workspaces a repository's address is a personal backup of (0788), told apart as an address is shown
   * (no sign-in, no `.git`, any case): its id, and whether it is here already. Null where it is none of them, or your
   * list is not kept here.
   */
  async byBackup(url: string): Promise<{ id: string; here: boolean } | null> {
    const store = this.o.store();
    if (!store) return null;
    const want = sameAddress(url);
    const found = (await this.backups(store)).find((b) => sameAddress(b.url) === want);
    return found ? { id: found.workspace, here: (await this.o.heldIds()).has(found.workspace) } : null;
  }

  /**
   * What one is copied by: from the computers of yours that hold it (`devices`, null where none does), else from its
   * backups (0445). Null where it is not offered (not listed, held by no computer of yours and in no backup, held here).
   */
  async source(id: string): Promise<{ entry: YourWorkspace; devices: ReturnType<typeof copySource>; backups: StoredBackup[] } | null> {
    const key = await this.key();
    const store = this.o.store();
    const stored = await store?.workspaces();
    if (!store || !key || !stored || (await this.o.heldIds()).has(id)) return null;
    const entry = entryOf(key, stored, id);
    if (!entry) return null;
    const devices = copySource(key, stored, id, await this.known());
    const backups = (await this.backups(store)).filter((b) => b.workspace === id);
    return devices || backups.length ? { entry, devices, backups } : null;
  }

  /**
   * For a server device of yours that asked (0467): the workspaces your list names that a computer of yours holds and the server device
   * does not (`held`, by their own ids), by name and where; never the backups' addresses, nor anything sealed.
   */
  async forServerDevice(held: string[]): Promise<ServerDeviceOffered[]> {
    const { key, stored } = await this.openedHere();
    return offered(key, stored, new Set(held), new Map(), await this.knownForServerDevice()).filter((o) => o.on.length).map(({ id, name, on }) => ({ id, name, on }));
  }

  /**
   * Your computers as `known` has them (0464), for a server device's ask (0467): this computer among them, heard from now, as
   * the server device copies from it too (offered here leaves it out, as here it holds what it holds).
   */
  private async knownForServerDevice(): Promise<ComputersKnown | undefined> {
    const k = await this.known();
    if (!k?.self) return k;
    return { ...k, self: undefined, seen: new Map(k.seen).set(k.self, k.now) };
  }

  /** For a server device of yours that asked for one (0467): what it is copied by, from the computers of yours that hold it. */
  async entryForServerDevice(id: string, held: string[]): Promise<ServerDeviceEntry> {
    if (held.includes(id)) throw new Error('that workspace is there already');
    const { key, stored } = await this.openedHere();
    const found = copySource(key, stored, id, await this.knownForServerDevice());
    if (!found) throw new Error('that workspace is on no computer of yours');
    return found;
  }

  /** The keys and your store's list, where both are here; why not (thrown) where not. */
  private async openedHere(): Promise<{ key: Keys; stored: Record<string, StoredWorkspace> }> {
    const key = await this.key();
    const stored = await this.o.store()?.workspaces();
    if (!key || !stored) throw new Error('this computer does not keep your list of workspaces');
    return { key, stored };
  }

  private async known(): Promise<ComputersKnown | undefined> {
    return (await this.o.computers?.().catch((e: Error) => {
      this.o.log(`your workspaces: could not tell which of your computers are about: ${e.message}`);
      return null;
    })) ?? undefined;
  }

  /** Your backups, of the kinds a backup may be copied from here (`gitSites`). */
  private async backups(store: WorkspaceStore): Promise<StoredBackup[]> {
    const all = (await store.backups?.().catch(() => null)) ?? [];
    const on = await this.o.backupOn?.();
    return on ? all.filter((b) => on(b.kind)) : all;
  }
}

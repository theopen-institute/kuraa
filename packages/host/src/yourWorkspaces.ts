// Your workspaces on all your computers (decision 0376). Each workspace you are in is listed in your settings' store
// (0205), so that your other computers can offer it and copy it with no invite link (a computer of yours is in as you
// are: its key vouched for by your identity). Each entry holds what a copy is made by (the workspace's id, secret,
// genesis, branch and records) and its name, and beside it each computer of yours that holds it, by its device's key
// there and its name: whom a copy is made from.
//
// - Written by each computer for what it holds: as a workspace opens here, as the store opens or changes, and every
//   few minutes (a new secret, a new name, you taken out). Removed from this computer: this one taken off the entry,
//   which stays. You out of a workspace (left, or taken out): its entry marked out.
// - Sealed with your settings key (0454, sealing.ts), which each computer of yours holds and no seat or server does: a
//   copy of the store anywhere else (your personal backup, a server holding it) cannot read which workspaces you are
//   in, nor find their devices. The key made anew: what opens only with a key before it (or, from before 0454, the key
//   made from your identity's) is sealed again with it by each computer that holds the workspace.
// - Nothing is copied on its own: the workspace menu offers each workspace this computer does not hold, and copies
//   one when asked (Hub.copyFrom), from the computers of yours that hold it: one connected now first, else the one
//   heard from latest.
// - A holder says too which computer it is (its signing key, 0464), and says so again each day it is on: a computer
//   of yours removed (its key revoked) is not offered and is taken off; one not heard from in a fortnight, as an app
//   deleted and installed again leaves its old self, is not offered while another holder of it has been; and one
//   that was this computer, before the workspace was taken off it some other way, is not offered here.
import { hkdf } from './crypto.js';
import type { DeviceSource } from './hub.js';
import type { Person } from './peers/person.js';
import { ensureSealKey, seal, sealKeys, unsealAny } from './sealing.js';
import { holderSetting, workspaceSetting, type StoredBackup, type StoredWorkspace } from './you.js';

/** The keys an entry may open with: the one sealed with now first, then those before it. One key: that alone. */
type Keys = Buffer | readonly Buffer[];
const ring = (k: Keys): readonly Buffer[] => (Buffer.isBuffer(k) ? [k] : k);

/** The key the entries were sealed with before 0454: made from your identity's secret key. Read, never sealed with. */
export function workspacesKey(person: { secretKey: Buffer }): Buffer {
  return hkdf('sha256', person.secretKey, 'kuraa-your-workspaces', 'seal/1', 32);
}

/** A workspace's entry, as sealed: what a copy is made by, and its name. */
export interface YourWorkspace {
  workspace: DeviceSource['workspace'];
  name: string;
}

/** A workspace this computer holds, as the hub tells it: its entry, this device's key and name in it, and whether you are in it. */
export interface HeldHere extends YourWorkspace {
  key: string;
  device: string;
  /** This computer's signing key (0464): which computer of yours it is, the same in each workspace it holds. */
  signer?: string;
  /** Whether its policy has you in it; false only where it has a policy that does not. */
  inside: boolean;
}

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
}

/** Your settings' store, as far as the workspaces go (the hub's YouKeeper): null where it is not open here. */
export interface WorkspaceStore {
  workspaces(): Promise<Record<string, StoredWorkspace> | null>;
  changeWorkspaces(change: WorkspacesChange): Promise<void>;
  /** Your personal backups, by workspace (0422): what a workspace no computer of yours answers for is copied from (0445). */
  backups?(): Promise<StoredBackup[] | null>;
}

export interface WorkspacesChange {
  workspaces?: Record<string, string | null>;
  holders?: { id: string; key: string; sealed: string | null }[];
}

/** How often a holder says again that it holds a workspace, while it is on (0464). */
export const HOLDER_REFRESH_MS = 24 * 60 * 60 * 1000;
/** How long since a holder was last heard from before it is passed over, where another holder has been heard from since (0464). */
export const HOLDER_STALE_MS = 14 * 24 * 60 * 60 * 1000;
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
function isYourWorkspace(v: unknown): v is YourWorkspace {
  if (!v || typeof v !== 'object') return false;
  const { workspace: w, name } = v as { workspace?: Record<string, unknown>; name?: unknown };
  return isString(name) && !!w && isString(w.id) && isString(w.secret) && isString(w.branch) && (w.forkedFrom === null || isString(w.forkedFrom)) && (w.genesis === null || isString(w.genesis)) && Array.isArray(w.records);
}

/** An entry opened, and whether by the key sealed with now; null where it is marked out or opens with none of the keys. */
function openedBy(keys: Keys, id: string, s: StoredWorkspace | undefined): { entry: YourWorkspace; now: boolean } | null {
  if (!s?.sealed) return null;
  const o = unsealAny(ring(keys), s.sealed, workspaceSetting(id));
  return o && isYourWorkspace(o.value) && o.value.workspace.id === id ? { entry: o.value, now: o.by === 0 } : null;
}
const opened = (keys: Keys, id: string, s: StoredWorkspace | undefined): YourWorkspace | null => openedBy(keys, id, s)?.entry ?? null;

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

/** The same workspace, as far as a copy goes: its records are taken again only as the rest changes. */
const sameEntry = (a: YourWorkspace, b: YourWorkspace) =>
  a.name === b.name && a.workspace.secret === b.workspace.secret && a.workspace.branch === b.workspace.branch && a.workspace.genesis === b.workspace.genesis && a.workspace.forkedFrom === b.workspace.forkedFrom;

/**
/**
 * What to change in the store for it to say what this computer holds (each holder said again once a day: 0464), and
 * the holders that are computers your identity removed (`cut`, by signing key) taken off; null where it says so
 * already. Sealed with the first of `keys`: what opens only with another is sealed again.
 */
export function noting(keys: Keys, stored: Record<string, StoredWorkspace>, held: HeldHere[], o: { now?: number; cut?: ReadonlySet<string> } = {}): WorkspacesChange | null {
  const at = o.now ?? Date.now();
  const workspaces: Record<string, string | null> = {};
  const holders: NonNullable<WorkspacesChange['holders']> = [];
  if (o.cut?.size) {
    for (const [id, s] of Object.entries(stored)) {
      for (const h of s.holders) {
        const says = holderBy(keys, id, h);
        if (says?.signer && o.cut.has(says.signer)) holders.push({ id, key: h.key, sealed: null });
      }
    }
  }
  for (const h of held) {
    const id = h.workspace.id;
    const s = stored[id];
    const mine = s?.holders.find((x) => x.key === h.key);
    if (!h.inside) {
      // You are out: the entry marked out (your other computers are out too, and offer it no more), and this one off it.
      if (s?.sealed) workspaces[id] = null;
      if (mine?.sealed) holders.push({ id, key: h.key, sealed: null });
      continue;
    }
    const key = ring(keys)[0]!;
    const now = openedBy(keys, id, s);
    if (!now || !now.now || !sameEntry(now.entry, h)) workspaces[id] = seal(key, { workspace: h.workspace, name: h.name } satisfies YourWorkspace, workspaceSetting(id));
    const says = mine ? holderBy(keys, id, mine) : null;
    if (!mine || !says || !says.now || says.name !== h.device || says.signer !== h.signer || at - mine.at >= HOLDER_REFRESH_MS) {
      holders.push({ id, key: h.key, sealed: seal(key, { name: h.device, ...(h.signer ? { signer: h.signer } : {}) } satisfies HolderSays, holderSetting(id, h.key)) });
    }
  }
  return Object.keys(workspaces).length || holders.length ? { workspaces, holders } : null;
}

/**
 * A workspace's holders that open, as worth copying from (0464): a computer your identity removed, or this computer
 * (it does not hold the workspace, or it would not be asked), left out; one not heard from in a fortnight left out
 * where another has been; one connected now first, then the one heard from latest (its own word in the store, or
 * seen by your workspaces here). Without `known`, all that open, the latest to write itself there first.
 */
function holdersOf(keys: Keys, id: string, s: StoredWorkspace, known?: ComputersKnown): { key: string; name: string }[] {
  let all = s.holders
    .map((h) => ({ key: h.key, says: holderBy(keys, id, h), at: h.at }))
    .filter((h): h is { key: string; says: HolderSays & { now: boolean }; at: number } => h.says !== null)
    .map((h) => {
      const signer = h.says.signer;
      const seen = signer ? (known?.seen.get(signer) ?? null) : null;
      return { key: h.key, name: h.says.name, signer, heard: Math.max(h.at, seen ?? 0), online: !!known && seen !== null && known.now - seen < ONLINE_MS };
    });
  if (known) {
    all = all.filter((h) => !h.signer || (!known.cut.has(h.signer) && h.signer !== known.self));
    const fresh = all.filter((h) => known.now - h.heard < HOLDER_STALE_MS);
    if (fresh.length) all = fresh;
  }
  return all
    .sort((a, b) => Number(b.online) - Number(a.online) || b.heard - a.heard || (a.key < b.key ? -1 : 1))
    .map(({ key: k, name }) => ({ key: k, name }));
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

/** A workspace's entry in your store, where it opens and is not marked out. */
export function entryOf(key: Keys, stored: Record<string, StoredWorkspace>, id: string): YourWorkspace | null {
  return opened(key, id, stored[id]);
}

/** What a workspace in your store is copied by: its entry, and the computers of yours to copy it from, the latest first. */
export function copySource(key: Keys, stored: Record<string, StoredWorkspace>, id: string, known?: ComputersKnown): { src: DeviceSource; also: { key: string; name: string }[] } | null {
  const s = stored[id];
  const entry = s && opened(key, id, s);
  const on = entry ? holdersOf(key, id, s, known) : [];
  if (!entry || !on.length) return null;
  const [first, ...also] = on;
  return { src: { workspace: entry.workspace, from: first!, name: entry.name }, also };
}

export interface YourWorkspacesOptions {
  /** Your settings' store, while it is open here. */
  store: () => WorkspaceStore | null;
  /** Your identity, as this computer keeps it. */
  person: () => Promise<Person | null>;
  /** The workspaces this computer holds that sync (shared), each as the hub knows it. */
  held: () => Promise<HeldHere[]>;
  /** The ids of the workspaces this computer holds, shared or not. */
  heldIds: () => Promise<Set<string>>;
  /** Whether a kind of backup (`sync-git.git`) is on for you here: those a workspace may be copied from (0445). All, where not said. */
  backupOn?: () => Promise<(kind: string) => boolean>;
  /** Your computers as this one knows them (0464): which to offer a workspace from, and in what order. None: all, the latest first. */
  computers?: () => Promise<ComputersKnown | null>;
  log: (m: string) => void;
}

/** A backup's address as the list shows it: the site and path, with no scheme, password or `.git`. */
export const shownBackup = (url: string): string => url.replace(/^[a-z+]+:\/\/(?:[^@/]*@)?/i, '').replace(/\.git$/, '');

/** The hub's side: the store kept saying what this computer holds, and what it does not offered. */
export class YourWorkspaces {
  private noting: Promise<void> = Promise.resolve();
  private again = false;
  private busy = false;

  constructor(private readonly o: YourWorkspacesOptions) {}

  /**
   * The keys entries open with: your settings key first (made where this computer has none: the first of yours to seal
   * anything), then those it replaced, then the one made from your identity's key before 0454. Null without your identity.
   */
  private async key(): Promise<Buffer[] | null> {
    const person = await this.o.person();
    if (!person) return null;
    const now = await ensureSealKey();
    return [now, ...(await sealKeys()).filter((k) => !k.equals(now)), ...(person.secretKey ? [workspacesKey({ secretKey: person.secretKey })] : [])];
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
          await this.noteNow().catch((e: Error) => this.o.log(`your workspaces: could not list them for your other computers: ${e.message}`));
        } while (this.again);
      } finally {
        this.busy = false;
      }
    })();
    return this.noting;
  }

  private async noteNow(): Promise<void> {
    const store = this.o.store();
    const key = await this.key();
    const stored = await store?.workspaces();
    if (!store || !key || !stored) return;
    const known = await this.known();
    const change = noting(key, stored, await this.o.held(), known ? { now: known.now, cut: known.cut } : {});
    if (change) await store.changeWorkspaces(change);
  }

  /** This computer taken off a workspace (Remove this device from this workspace…): off its entry, which stays. */
  async removed(id: string, deviceKey: string): Promise<void> {
    await this.noting;
    const store = this.o.store();
    if (!store) return;
    await store.changeWorkspaces({ holders: [{ id, key: deviceKey, sealed: null }] }).catch((e: Error) => this.o.log(`your workspaces: ${e.message}`));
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

  private async known(): Promise<ComputersKnown | undefined> {
    return (await this.o.computers?.().catch((e: Error) => {
      this.o.log(`your workspaces: could not tell which of your computers are about: ${e.message}`);
      return null;
    })) ?? undefined;
  }

  /** Your backups, of the kinds a backup may be copied from here (`backupKinds`). */
  private async backups(store: WorkspaceStore): Promise<StoredBackup[]> {
    const all = (await store.backups?.().catch(() => null)) ?? [];
    const on = await this.o.backupOn?.();
    return on ? all.filter((b) => on(b.kind)) : all;
  }
}

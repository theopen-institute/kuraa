// Your workspaces on all your computers (decision 0376). Each workspace you are in is listed in your settings' store
// (0205), so that your other computers can offer it and copy it with no invite link (a computer of yours is in as you
// are: its key vouched for by your identity). Each entry holds what a copy is made by (the workspace's id, secret,
// genesis, branch and records) and its name, and beside it each computer of yours that holds it, by its device's key
// there and its name: whom a copy is made from.
//
// - Written by each computer for what it holds: as a workspace opens here, as the store opens or changes, and every
//   few minutes (a new secret, a new name, you taken out). Removed from this computer: this one taken off the entry,
//   which stays. You out of a workspace (left, or taken out): its entry marked out.
// - Sealed, with a key made from your identity's secret key, which each computer of yours holds and no seat or server
//   does: a copy of the store anywhere else (your personal backup, a server holding it) cannot read which workspaces
//   you are in, nor find their devices. Your identity's key replaced (kel.ts): the entries sealed with the old one are
//   sealed again by each computer that holds them, as they no longer open.
// - Nothing is copied on its own: the workspace menu offers each workspace this computer does not hold, and copies
//   one when asked (Hub.copyFrom), from the computers of yours that hold it, the one that wrote itself there latest
//   first.
import { hkdf } from './crypto.js';
import type { DeviceSource } from './hub.js';
import type { Person } from './peers/person.js';
import { seal, unseal } from './sealing.js';
import { holderSetting, workspaceSetting, type StoredWorkspace } from './you.js';

/** The key the entries are sealed with: made from your identity's secret key, the same on each computer of yours. */
export function workspacesKey(person: Pick<Person, 'secretKey'>): Buffer {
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
  /** Whether its policy has you in it; false only where it has a policy that does not. */
  inside: boolean;
}

/** A workspace offered here: listed in your store, held by a computer of yours, not by this one. */
export interface Offered {
  id: string;
  name: string;
  /** The computers of yours that hold it, by name, the latest to say so first. */
  on: string[];
}

/** Your settings' store, as far as the workspaces go (the hub's YouKeeper): null where it is not open here. */
export interface WorkspaceStore {
  workspaces(): Promise<Record<string, StoredWorkspace> | null>;
  changeWorkspaces(change: WorkspacesChange): Promise<void>;
}

export interface WorkspacesChange {
  workspaces?: Record<string, string | null>;
  holders?: { id: string; key: string; sealed: string | null }[];
}

const isString = (v: unknown): v is string => typeof v === 'string';
function isYourWorkspace(v: unknown): v is YourWorkspace {
  if (!v || typeof v !== 'object') return false;
  const { workspace: w, name } = v as { workspace?: Record<string, unknown>; name?: unknown };
  return isString(name) && !!w && isString(w.id) && isString(w.secret) && isString(w.branch) && (w.forkedFrom === null || isString(w.forkedFrom)) && (w.genesis === null || isString(w.genesis)) && Array.isArray(w.records);
}

/** An entry opened, or null where it is marked out or does not open with this key (another identity's key, changed). */
function opened(key: Buffer, id: string, s: StoredWorkspace | undefined): YourWorkspace | null {
  if (!s?.sealed) return null;
  const v = unseal(key, s.sealed, workspaceSetting(id));
  return isYourWorkspace(v) && v.workspace.id === id ? v : null;
}

/** A holder's name, or null where it was taken off, or does not open. */
function holderName(key: Buffer, id: string, h: StoredWorkspace['holders'][number]): string | null {
  if (!h.sealed) return null;
  const v = unseal(key, h.sealed, holderSetting(id, h.key)) as { name?: unknown } | null;
  return v && isString(v.name) ? v.name : null;
}

/** The same workspace, as far as a copy goes: its records are taken again only as the rest changes. */
const sameEntry = (a: YourWorkspace, b: YourWorkspace) =>
  a.name === b.name && a.workspace.secret === b.workspace.secret && a.workspace.branch === b.workspace.branch && a.workspace.genesis === b.workspace.genesis && a.workspace.forkedFrom === b.workspace.forkedFrom;

/** What to change in the store for it to say what this computer holds; null where it says so already. */
export function noting(key: Buffer, stored: Record<string, StoredWorkspace>, held: HeldHere[]): WorkspacesChange | null {
  const workspaces: Record<string, string | null> = {};
  const holders: NonNullable<WorkspacesChange['holders']> = [];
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
    const now = opened(key, id, s);
    if (!now || !sameEntry(now, h)) workspaces[id] = seal(key, { workspace: h.workspace, name: h.name } satisfies YourWorkspace, workspaceSetting(id));
    if (!mine || holderName(key, id, mine) !== h.device) holders.push({ id, key: h.key, sealed: seal(key, { name: h.device }, holderSetting(id, h.key)) });
  }
  return Object.keys(workspaces).length || holders.length ? { workspaces, holders } : null;
}

/** A workspace's holders that open, the latest first. */
function holdersOf(key: Buffer, id: string, s: StoredWorkspace): { key: string; name: string }[] {
  return s.holders
    .map((h) => ({ key: h.key, name: holderName(key, id, h), at: h.at }))
    .filter((h): h is { key: string; name: string; at: number } => h.name !== null)
    .sort((a, b) => b.at - a.at || (a.key < b.key ? -1 : 1))
    .map(({ key: k, name }) => ({ key: k, name }));
}

/** The workspaces your store lists that this computer does not hold (by workspace id) and a computer of yours does. */
export function offered(key: Buffer, stored: Record<string, StoredWorkspace>, heldHere: Set<string>): Offered[] {
  const out: Offered[] = [];
  for (const [id, s] of Object.entries(stored)) {
    if (heldHere.has(id)) continue;
    const entry = opened(key, id, s);
    const on = entry ? holdersOf(key, id, s) : [];
    if (entry && on.length) out.push({ id, name: entry.name, on: on.map((h) => h.name) });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1));
}

/** What a workspace in your store is copied by: its entry, and the computers of yours to copy it from, the latest first. */
export function copySource(key: Buffer, stored: Record<string, StoredWorkspace>, id: string): { src: DeviceSource; also: { key: string; name: string }[] } | null {
  const s = stored[id];
  const entry = s && opened(key, id, s);
  const on = entry ? holdersOf(key, id, s) : [];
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
  log: (m: string) => void;
}

/** The hub's side: the store kept saying what this computer holds, and what it does not offered. */
export class YourWorkspaces {
  private noting: Promise<void> = Promise.resolve();
  private again = false;
  private busy = false;

  constructor(private readonly o: YourWorkspacesOptions) {}

  private async key(): Promise<Buffer | null> {
    const person = await this.o.person();
    return person ? workspacesKey(person) : null;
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
    const change = noting(key, stored, await this.o.held());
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
    if (!key || !stored) return null;
    return offered(key, stored, await this.o.heldIds());
  }

  /** What one is copied by, or null where it is not offered (not listed, not held by a computer of yours, held here). */
  async source(id: string): Promise<ReturnType<typeof copySource>> {
    const key = await this.key();
    const stored = await this.o.store()?.workspaces();
    if (!key || !stored || (await this.o.heldIds()).has(id)) return null;
    return copySource(key, stored, id);
  }
}

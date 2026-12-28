// What a workspace is, kept on this device (0028), never in the files people commit: in Kuraa's folder in the git
// folder, in its `device` folder (1066; base/stateFolder.ts for the whole of it, identity.ts for its records), for this
// computer's user alone (0136).
//
// - The workspace's id and secret, the one it was forked from, its genesis (its pin), this device's name, and the links
//   revoked or used: workspace.json (workspaceFile.ts).
// - This device's key pair: device.json. The link it joined by: joined-link.
// - The devices git fetches from: remotes in git's own config, whose URL is `kuraa://<device key>`. Identity makes
//   these, and the links revoked, what the records say.
import { randomBytes } from '../base/crypto.js';
import { readFile, stat } from 'node:fs/promises';
import { hostname } from 'node:os';
import { join } from 'node:path';
import type { Repository } from '../repository.js';
import { reservedName, writeAtomic } from '../base/files.js';
import { inState, makeStateFolders } from '../base/stateFolder.js';
import type { SecretPair } from '../base/keys.js';
import { deviceKeyBeforePair, deviceKeyPair } from '../storedKeys.js';
import { changeWorkspaceFile, readWorkspaceFile, workspaceFileIn, type WorkspaceFile } from '../base/workspaceFile.js';
import { personFile } from './person.js';
import { isHexKey } from './shapes.js';

export interface Member {
  /** The remote's name: `laptop`. */
  name: string;
  /** The device's public key, hex. */
  key: string;
}

export interface WorkspaceIdentity {
  /** The workspace's id, hex: names it to people and peers; not a secret. */
  id: string;
  /** The workspace's secret, hex: devices find each other by it. */
  secret: string;
  /** The workspace this one was forked from (`<id>@<commit>`), if any. */
  forkedFrom: string | null;
}

export const KURAA_SCHEME = 'kuraa://';

export const hex = /^[0-9a-f]+$/;

/** A name a git remote can have: letters, digits, dots, dashes; not empty. */
/** The longest name a device may be given (0332). The settings check a name by it (settings.ts). */
export const DEVICE_NAME_MAX = 60;

/** A device's name as its person wrote it, made safe to keep and show (0332): one line, trimmed, not too long. */
export function deviceLabel(name: string): string {
  return name.normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, DEVICE_NAME_MAX);
}

/**
 * What a device is called where its person has not named it (0464): the computer's own name as the system gives it
 * (KURAA_DEVICE_NAME, which pnpm dev and the iOS app set, else the host name), kept as written ("iPhone", not
 * "iphone"), as a name its person gives is (0332). A remote is made of it where one is needed (Identity.addRemote).
 */
export function unnamedDevice(): string {
  return deviceLabel(process.env.KURAA_DEVICE_NAME || hostname().replace(/\.local$/, '')) || 'device';
}

export function remoteName(name: string): string {
  const clean = name.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^[-.]+|[-.]+$/g, '');
  // None git refuses (0136): two dots together, an ending in `.lock`, more than a folder's name may be
  // long. A device says its own name to every other, each of which makes a remote of it.
  let ok = clean.replace(/\.{2,}/g, '.').slice(0, 64);
  for (let was = ''; was !== ok; ) {
    was = ok;
    ok = ok.replace(/^[-.]+|[-.]+$/g, '').replace(/\.lock$/, '');
  }
  // Remotes are folders under .git/refs/remotes: none Windows could not make (con, nul, …).
  return !ok ? 'device' : reservedName(ok) ? `${ok}-device` : ok;
}

/** When a file last changed, as its time and size; '' if there is none (a cache of what was read from it is kept to it). */
export async function fileStamp(file: string): Promise<string> {
  try {
    const st = await stat(file);
    return `${st.mtimeMs}:${st.size}`;
    // eslint-disable-next-line kuraa/read-not-absent -- a cache's stamp: read again
  } catch {
    return '';
  }
}

/** The files that say what this workspace is, and the remotes git fetches from (Identity). */
export class WorkspaceConfig {
  /** `person`: whose device this is, by their identity's file (0479), whose key store keeps its device key (0696). */
  constructor(private readonly git: Repository, private readonly stateDir: string, private readonly person?: string) {}

  /**
   * What the workspace's file says (workspaceFile.ts), read again only when it has changed: asked at every policy question
   * (0831 R3: one stat of its file).
   */
  private async file(): Promise<WorkspaceFile> {
    const stamp = await fileStamp(workspaceFileIn(this.stateDir));
    if (stamp && this.fileCache?.stamp === stamp) return this.fileCache.value;
    const value = (await readWorkspaceFile(this.stateDir)) ?? {};
    this.fileCache = stamp ? { stamp, value } : null;
    return value;
  }

  private fileCache: { stamp: string; value: WorkspaceFile } | null = null;

  /** Change what the workspace's file says: written whole, and read again after. */
  async set(change: (v: WorkspaceFile) => void): Promise<void> {
    try {
      await changeWorkspaceFile(this.stateDir, change);
    } finally {
      this.fileCache = null;
    }
  }

  /**
   * The repository's own git config (its remotes), read again only
   * when the file has changed (0072): asked for at every turn, as records are,
   * and each read a git process.
   */
  private async config(): Promise<Map<string, string[]>> {
    const file = join(this.stateDir, '..', 'config');
    const stamp = await fileStamp(file);
    if (stamp && this.configCache?.stamp === stamp) return this.configCache.values;
    const values = new Map<string, string[]>();
    for (const [key, value] of await this.git.ownSettings()) values.set(key, [...(values.get(key) ?? []), value]);
    this.configCache = stamp ? { stamp, values } : null;
    return values;
  }

  private configCache: { stamp: string; values: Map<string, string[]> } | null = null;

  /** A change to the repository's remotes: what is cached of them is read again after. */
  async write(change: (git: Repository) => Promise<unknown>): Promise<unknown> {
    try {
      return await change(this.git);
    } finally {
      this.configCache = null;
    }
  }

  /** The workspace's identity, or null if this repository is not yet a peer workspace. */
  async workspace(): Promise<WorkspaceIdentity | null> {
    const { workspace: id, secret, forkedFrom } = await this.file();
    return id && secret ? { id, secret, forkedFrom: forkedFrom ?? null } : null;
  }

  /** Make this repository a workspace of its own (the first device): a new id and secret. */
  async found(): Promise<WorkspaceIdentity> {
    const ws = { id: randomBytes(16).toString('hex'), secret: randomBytes(32).toString('hex'), forkedFrom: null };
    await this.adopt(ws);
    return ws;
  }

  /**
   * Make this copy a workspace of its own, forked from the one it was: a new id
   * and secret, the original's id and the commit it was forked at kept, and its
   * devices kept as remotes to fetch from (never merged from on their own).
   */
  async fork(commit: string): Promise<WorkspaceIdentity> {
    const old = await this.workspace();
    if (!old) throw new Error('This repository is not a workspace shared between devices, so there is nothing to fork from');
    const ws = { id: randomBytes(16).toString('hex'), secret: randomBytes(32).toString('hex'), forkedFrom: `${old.id}@${commit}` };
    await this.adopt(ws);
    await this.set((v) => (v.originSecret = old.secret));
    return ws;
  }

  /** The secret of the workspace this one was forked from, to meet its devices. */
  async originSecret(): Promise<string | null> {
    return (await this.file()).originSecret ?? null;
  }

  /** A secret of this copy's own, drawn now (0916: a workspace begun again here): in its file alone. */
  async secretAnew(): Promise<void> {
    await this.setSecret(randomBytes(32).toString('hex'));
  }

  /** Its secret from now on; null: none, until one comes. */
  async setSecret(secret: string | null): Promise<void> {
    await this.set((v) => (v.secret = secret ?? undefined));
  }

  /** Take on a workspace's identity (a device joining it). */
  async adopt(ws: WorkspaceIdentity): Promise<void> {
    if (!hex.test(ws.id) || !hex.test(ws.secret)) throw new Error('Not a workspace identity');
    await this.set((v) => {
      v.workspace = ws.id;
      v.secret = ws.secret;
      v.forkedFrom = ws.forkedFrom ?? undefined;
    });
  }

  /**
   * What this device is called to its peers: the name it was given, or else
   * KURAA_DEVICE_NAME (pnpm dev sets it, so a development copy on the same
   * computer as the app is told apart), or else the computer's name.
   */
  async deviceName(): Promise<string> {
    return (await this.file()).deviceName ?? unnamedDevice();
  }

  /**
   * Called so from now on: as its person wrote it ("Ada's iPhone", 0332), without control characters and at most
   * DEVICE_NAME_MAX long; where a device's name becomes a remote, it is made one there (Identity.addRemote).
   */
  async setDeviceName(name: string): Promise<void> {
    await this.set((v) => (v.deviceName = deviceLabel(name)));
  }

  /**
   * This device's key pair, made the first time it is asked for: never where the workspace is gone (0151). Under the
   * app, its secret half in its person's key store (0696 step 2, storedKeys.ts), refused where the store has it not (a
   * copy from another computer: KeyNotHere). Its person: the one given, else this computer's one person; none where it
   * keeps several and none was given (a file alone, moved to the store when its person's host reads it).
   */
  deviceKey(): Promise<SecretPair> {
    return deviceKeyPair(this.stateDir, this.person ?? onePerson());
  }

  /** The key this folder had before it took the device's one (1040), where it was set aside and is here still. */
  deviceKeyBefore(): Promise<SecretPair | null> {
    return deviceKeyBeforePair(this.stateDir, this.person ?? onePerson());
  }

  /** The kuraa:// remotes: the devices git fetches from. */
  async remotes(): Promise<Member[]> {
    const out: Member[] = [];
    for (const [k, values] of await this.config()) {
      const m = /^remote\.(.+)\.url$/.exec(k);
      const url = values.at(-1) ?? '';
      if (m && url.startsWith(KURAA_SCHEME)) {
        const key = url.slice(KURAA_SCHEME.length).replace(/\/$/, '');
        if (hex.test(key) && key.length === 64) out.push({ name: m[1]!, key });
      }
    }
    return out;
  }

  /** The genesis this workspace is pinned to (made since policies, or joined by a link that names it); null: one from before. */
  async pin(): Promise<string | null> {
    return (await this.file()).genesis ?? null;
  }

  /** Pinned to a genesis; null: to none. */
  async setPin(genesis: string | null): Promise<void> {
    if (genesis !== null && !isHexKey(genesis)) throw new Error('Not a genesis');
    await this.set((v) => (v.genesis = genesis ?? undefined));
  }

  /** Changes that had no effect whose lines Health no longer shows here (0937): dismissed on this device, by their IDs. */
  async dismissedClashes(): Promise<string[]> {
    return [...((await this.file()).dismissedClashes ?? [])];
  }

  async dismissClash(op: string): Promise<void> {
    if (!(await this.dismissedClashes()).includes(op)) await this.set((v) => (v.dismissedClashes = [...new Set([...(v.dismissedClashes ?? []), op])]));
  }

  /** Links that no longer let anyone in: revoked, or used (for one person). */
  async revokedLinks(): Promise<string[]> {
    return [...((await this.file()).revokedLinks ?? [])];
  }

  /** A link that lets no one in from now on. */
  async revokeLink(id: string): Promise<void> {
    await this.set((v) => (v.revokedLinks = [...new Set([...(v.revokedLinks ?? []), id])]));
  }

  /** The links revoked let go of (a log begun again, a workspace of one's own). */
  async forgetRevokedLinks(): Promise<void> {
    await this.set((v) => (v.revokedLinks = undefined));
  }

  /** The link this device joined by, shown to devices it meets that do not know it yet. */
  async joinedLink(): Promise<string | null> {
    try {
      return (await readFile(inState(this.stateDir, 'joined-link'), 'utf8')).trim() || null;
      // eslint-disable-next-line kuraa/read-not-absent -- only shown
    } catch {
      return null;
    }
  }

  async setJoinedLink(link: string): Promise<void> {
    await makeStateFolders(this.stateDir);
    await writeAtomic(inState(this.stateDir, 'joined-link'), link, { mode: 0o600 });
  }
}

/** This computer's one person's file; null where it keeps several (0479), each hub giving its own. */
function onePerson(): string | null {
  try {
    return personFile();
  } catch {
    return null;
  }
}

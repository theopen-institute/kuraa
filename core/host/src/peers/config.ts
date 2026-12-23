// What a workspace is, kept on this device as git keeps its remotes (0028), never in the files people commit:
// the repository's own git config, and beside it in .git/kuraa (see identity.ts for the whole of it).
//
// - The workspace's id and secret, the one it was forked from, its genesis (its pin), and this device's name: git
//   config (`kuraa.*`), for this computer's user alone (0136).
// - This device's key pair: .git/kuraa/device.json, readable only by its owner.
// - The devices git fetches from: remotes whose URL is `kuraa://<device key>`; links revoked or used,
//   `kuraa.revokedlinks`. Identity makes these what the records say.
// - The link this device joined by: .git/kuraa/joined-link.
import { randomBytes } from '../base/crypto.js';
import { chmod, readFile, rm, stat } from 'node:fs/promises';
import { hostname } from 'node:os';
import { join } from 'node:path';
import type { Repository } from '../repository.js';
import { makeFolderIn, readIfThere, reservedName, writeAtomic } from '../base/files.js';
import type { SecretPair } from '../base/keys.js';
import { deviceKeyPair } from '../storedKeys.js';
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

/** The repository's own git config, and the files beside it in .git/kuraa, that say what this workspace is (Identity). */
export class WorkspaceConfig {
  /** `person`: whose device this is, by their identity's file (0479), whose key store keeps its device key (0696). */
  constructor(private readonly git: Repository, private readonly stateDir: string, private readonly person?: string) {}

  async get(key: string): Promise<string | null> {
    return (await this.config()).get(key.toLowerCase())?.at(-1) ?? null;
  }

  async getAll(key: string): Promise<string[]> {
    return [...((await this.config()).get(key.toLowerCase()) ?? [])];
  }

  /**
   * The repository's own git config (`kuraa.*`, its remotes), read again only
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

  /** A change to the repository's settings (a setting, a remote): what is cached of them is read again after. */
  async write(change: (git: Repository) => Promise<unknown>): Promise<unknown> {
    try {
      return await change(this.git);
    } finally {
      this.configCache = null;
    }
  }

  /**
   * The repository's config, which holds the workspace's secret (`kuraa.secret`, and that of the one it was forked
   * from), for this computer's user alone (0136): git makes it readable by everyone on the computer, while the records
   * beside it never were (writePrivate). Git keeps a config's mode as it writes it again. Not on Windows, which has none.
   */
  async closeConfig(): Promise<void> {
    if (process.platform === 'win32') return;
    await chmod(join(this.stateDir, '..', 'config'), 0o600).catch(() => undefined);
  }

  /**
   * The workspace's identity, or null if this repository is not yet a peer workspace. From one look at the config (asked
   * at every policy question, 0831 R3: one stat of its file, not one for each setting).
   */
  async workspace(): Promise<WorkspaceIdentity | null> {
    const config = await this.config();
    const get = (key: string) => config.get(key)?.at(-1) ?? null;
    const id = get('kuraa.workspace');
    const secret = get('kuraa.secret');
    if (!id || !secret) return null;
    return { id, secret, forkedFrom: get('kuraa.forkedfrom') };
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
    await this.write((g) => g.setSetting('kuraa.originsecret', old.secret));
    await this.closeConfig();
    return ws;
  }

  /** The secret of the workspace this one was forked from, to meet its devices. */
  async originSecret(): Promise<string | null> {
    return this.get('kuraa.originsecret');
  }

  /** The workspace's secret before the one it has now (0916: kept as a removal's secret is taken), if any. */
  async secretBefore(): Promise<string | null> {
    return this.get('kuraa.secretbefore');
  }

  /** A secret of this copy's own, drawn now (0916: a workspace begun again here): in the config alone. */
  async secretAnew(): Promise<void> {
    await this.closeConfig();
    await this.write((g) => g.setSetting('kuraa.secret', randomBytes(32).toString('hex')));
    await this.write((g) => g.unsetSetting('kuraa.secretbefore'));
  }

  /** Take on a workspace's identity (a device joining it). */
  async adopt(ws: WorkspaceIdentity): Promise<void> {
    if (!hex.test(ws.id) || !hex.test(ws.secret)) throw new Error('Not a workspace identity');
    await this.write((g) => g.setSetting('kuraa.workspace', ws.id));
    // For this user alone before the secret is in it (0136).
    await this.closeConfig();
    await this.write((g) => g.setSetting('kuraa.secret', ws.secret));
    await this.write((g) => g.unsetSetting('kuraa.secretbefore'));
    const forkedFrom = ws.forkedFrom;
    if (forkedFrom) await this.write((g) => g.setSetting('kuraa.forkedfrom', forkedFrom));
    else await this.write((g) => g.unsetSetting('kuraa.forkedfrom'));
  }

  /**
   * What this device is called to its peers: the name it was given, or else
   * KURAA_DEVICE_NAME (pnpm dev sets it, so a development copy on the same
   * computer as the app is told apart), or else the computer's name.
   */
  async deviceName(): Promise<string> {
    return (await this.get('kuraa.devicename')) ?? unnamedDevice();
  }

  /**
   * Called so from now on: as its person wrote it ("Ada's iPhone", 0332), without control characters and at most
   * DEVICE_NAME_MAX long; where a device's name becomes a remote, it is made one there (Identity.addRemote).
   */
  async setDeviceName(name: string): Promise<void> {
    await this.write((g) => g.setSetting('kuraa.devicename', deviceLabel(name)));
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
    return this.get('kuraa.genesis');
  }

  async setPin(genesis: string): Promise<void> {
    if (!isHexKey(genesis)) throw new Error('Not a genesis');
    await this.write((g) => g.setSetting('kuraa.genesis', genesis));
  }

  /**
   * The latest handover of the workspace this device followed (0942), an `owner` operation's ID: kept as the genesis
   * is, named by the link it joined by or made final by the chain it read; null: none yet.
   */
  async handover(): Promise<string | null> {
    return this.get('kuraa.handover');
  }

  async setHandover(handover: string): Promise<void> {
    if (!isHexKey(handover)) throw new Error('Not a handover');
    await this.write((g) => g.setSetting('kuraa.handover', handover));
  }

  /**
   * The last checkpoint of the chain this device read and agreed with (1013): it and those before it are not worked
   * out again at the next start (identity.ts, orderOf). A device's own note, shared with no one; null: none yet.
   */
  async agreed(): Promise<string | null> {
    return this.get('kuraa.agreed');
  }

  async setAgreed(checkpoint: string | null): Promise<void> {
    await this.write((g) => (checkpoint && isHexKey(checkpoint) ? g.setSetting('kuraa.agreed', checkpoint) : g.unsetSetting('kuraa.agreed')));
  }

  /** Changes that had no effect whose lines Health no longer shows here (0937): dismissed on this device, by their IDs. */
  async dismissedClashes(): Promise<string[]> {
    return this.getAll('kuraa.dismissedclashes');
  }

  async dismissClash(op: string): Promise<void> {
    if (!(await this.dismissedClashes()).includes(op)) await this.write((g) => g.addSetting('kuraa.dismissedclashes', op));
  }

  /** Links that no longer let anyone in: revoked, or used (for one person). */
  async revokedLinks(): Promise<string[]> {
    return this.getAll('kuraa.revokedlinks');
  }

  /** The link this device joined by, shown to devices it meets that do not know it yet. */
  async joinedLink(): Promise<string | null> {
    try {
      return (await readFile(join(this.stateDir, 'joined-link'), 'utf8')).trim() || null;
      // eslint-disable-next-line kuraa/read-not-absent -- only shown
    } catch {
      return null;
    }
  }

  async setJoinedLink(link: string): Promise<void> {
    await makeFolderIn(this.stateDir);
    await writeAtomic(join(this.stateDir, 'joined-link'), link, { mode: 0o600 });
  }

  /**
   * The devices that let this one in and are not yet shown by another to be in still (0670): nothing of this device's
   * own is given them meanwhile. Kept across the join's node and the host's.
   */
  async heldBack(): Promise<string[]> {
    // None held back only where there is no list: one that cannot be read is thrown (0832), as taking it for none would
    // give this device's own, and a sealed space's keys, to devices not yet shown to be in.
    const file = join(this.stateDir, 'held-back.json');
    const text = await readIfThere(file);
    if (text === null) return [];
    let v: unknown;
    try {
      v = JSON.parse(text);
    } catch (e) {
      throw new Error(`The devices held back (${file}) could not be read (${(e as Error).message}): look at it, or move it aside`, { cause: e });
    }
    if (!Array.isArray(v)) throw new Error(`The devices held back (${file}) are not a list: look at it, or move it aside`);
    return v.filter((k): k is string => isHexKey(k));
  }

  async setHeldBack(keys: string[]): Promise<void> {
    const file = join(this.stateDir, 'held-back.json');
    if (!keys.length) return void (await rm(file, { force: true }));
    await makeFolderIn(this.stateDir);
    // Whole or not at all (0818): one cut short reads as none held back, and this device's own would be given them.
    await writeAtomic(file, JSON.stringify(keys), { mode: 0o600 });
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

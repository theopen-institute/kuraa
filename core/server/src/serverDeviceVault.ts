// A server device's keys sealed by its person's passkeys (decision 0709). A server made one of their devices (0702) keeps that
// device's keys in the server device's folder (signing, box, each workspace's device key, its credentials): before 0709 as they
// are, so that whoever reads the server's disk could act as them, there or wherever the server device's key signs. Now each
// secret is sealed by a key of the server device's own (its vault key), which the server keeps nowhere it can open by itself: it
// is wrapped by each passkey's PRF (`Passkey.vault`), by each session's token (`Session.vault`: the cookie in the
// browser), and by the vault key of the account that vouches for the server device, where one does (0611). So the server device's hub
// starts only with its person there, as one of their passkeys or sessions opens it; stopped, nothing of it is open.
//
//   server-devices/<id>/vault.json  { check, account? }: what tells the vault key, and the account's wrap of it
//   server-devices/<id>/keys.json   the server device's secrets, each sealed by the vault key, by its name in the
//                                   folder's key store
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { writePrivate } from '@kuraa-writer/host';
import { newVaultKey, openFromVault, sealInVault, unwrapVault, wrapVault } from './vault.js';

/** Said where a server device's keys are sealed and nothing given opens them: its person signs in with a passkey that does. */
export class ServerDeviceLocked extends Error {
  constructor(message = 'This passkey can’t open your keys on this server. Use another passkey, or make this server one of your devices again in the Kuraa app') {
    super(message);
  }
}

/**
 * Said where its person may no longer use the server as a device (0950): its owner lets only its owner and admins, or
 * no one. Their keys and copies stay, for when it does again, or for them to remove it.
 */
export class ServerDeviceNotOffered extends Error {
  constructor(message = 'This server’s owner has turned off using it from a browser for you. Your Kuraa app still syncs with it') {
    super(message);
  }
}

/** Said where as many server devices run as may at once (1000 B5): theirs is in line, and starts in its turn. */
export class ServerDeviceWaits extends Error {
  constructor(message = 'Other people are using this server now. Yours opens in its turn: try again in a moment') {
    super(message);
  }
}

/** What a server device's vault.json keeps. */
export interface ServerDeviceVaultFile {
  /** Opens only with the vault key: tells it right. */
  check: string;
  /** The vault key wrapped by the vouching account's vault key (0611), where an account vouches for the server device. */
  account?: string;
  /**
   * The vault key sealed to each box key its person's identity names for a device of theirs (0073, step 4b: an ask from a
   * device of yours), by box key: made again as the server device stops, from its workspaces' statements then.
   */
  devices?: Record<string, string>;
}

// The labels each secret is sealed under keep the word these devices had before 0713 (a seat): changed, no vault made
// before would open.
const about = (id: string, what: string) => `seat\0${id}\0${what}`;
const CHECK = 'kuraa-seat-vault';

/** A new vault key for server device `id`, and its file. */
export function newServerDeviceVault(id: string): { vault: Buffer; file: ServerDeviceVaultFile } {
  const vault = newVaultKey();
  return { vault, file: { check: sealInVault(vault, CHECK, about(id, 'check')) } };
}

/** Whether `vault` is server device `id`'s. */
export const isServerDeviceVault = (id: string, file: ServerDeviceVaultFile, vault: Buffer | null): vault is Buffer =>
  !!vault && openFromVault(vault, file.check, about(id, 'check')) === CHECK;

/** The vault key wrapped by a passkey's PRF, a session's token, or an account's vault key. */
export const wrapServerDevice = (id: string, vault: Buffer, secret: Buffer, what: string): string => wrapVault(vault, secret, about(id, what));

/** What `wrapServerDevice` wrapped, if `secret` opens it and it is the server device's. */
export function unwrapServerDevice(id: string, file: ServerDeviceVaultFile, wrapped: unknown, secret: Buffer | null, what: string): Buffer | null {
  if (!secret || typeof wrapped !== 'string') return null;
  const vault = unwrapVault(wrapped, secret, about(id, what));
  return isServerDeviceVault(id, file, vault) ? vault : null;
}

export const passkeyWrap = (credential: string) => `passkey\0${credential}`;
export const sessionWrap = (hash: string) => `session\0${hash}`;
export const ACCOUNT_WRAP = 'account';

/** A server device's vault.json; null where it has none (a server device from before 0709, its keys as they are). Thrown where damaged. */
export async function readServerDeviceVault(dir: string): Promise<ServerDeviceVaultFile | null> {
  let text: string;
  try {
    text = await readFile(join(dir, 'vault.json'), 'utf8');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw e;
  }
  const v = JSON.parse(text) as ServerDeviceVaultFile;
  if (!v || typeof v.check !== 'string') throw new Error('This server device’s vault.json cannot be read');
  return v;
}

export const writeServerDeviceVault = (dir: string, file: ServerDeviceVaultFile): Promise<void> => writePrivate(join(dir, 'vault.json'), JSON.stringify(file));

/**
 * The key store a server device's folder is given while it runs (host's useFolderKeyStore): its secrets in keys.json, each
 * sealed by the vault key. Read once, written through, one change at a time.
 */
export class ServerDeviceKeyStore {
  private kept: Promise<Record<string, string>> | null = null;
  private turn: Promise<unknown> = Promise.resolve();

  constructor(private readonly dir: string, private readonly id: string, private readonly vault: Buffer) {}

  private file(): string {
    return join(this.dir, 'keys.json');
  }

  private all(): Promise<Record<string, string>> {
    this.kept ??= readFile(this.file(), 'utf8').then((t) => {
      const v = JSON.parse(t) as unknown;
      return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, string>) : {};
    }, (e: NodeJS.ErrnoException) => {
      if (e.code === 'ENOENT') return {};
      this.kept = null;
      throw e;
    });
    return this.kept;
  }

  async get(name: string): Promise<string | null> {
    await this.turn;
    const sealed = (await this.all())[name];
    if (typeof sealed !== 'string') return null;
    const secret = openFromVault(this.vault, sealed, about(this.id, `key\0${name}`));
    if (secret === null) throw new Error(`${name} does not open with this server device’s vault key`);
    return secret;
  }

  private change(fn: (all: Record<string, string>) => void): Promise<void> {
    const p = this.turn.then(async () => {
      const all = { ...(await this.all()) };
      fn(all);
      await writePrivate(this.file(), JSON.stringify(all, null, 1));
      this.kept = Promise.resolve(all);
    });
    this.turn = p.catch(() => undefined);
    return p;
  }

  set(name: string, secret: string): Promise<void> {
    return this.change((all) => {
      all[name] = sealInVault(this.vault, secret, about(this.id, `key\0${name}`));
    });
  }

  remove(name: string): Promise<void> {
    return this.change((all) => {
      delete all[name];
    });
  }
}

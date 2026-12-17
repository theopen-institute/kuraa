// Starting a host on a git working tree, and joining or copying a workspace into a folder: what index.ts offers and the
// hub (hub.ts) and your settings' keeper (youStore.ts) use themselves, in a module apart (0792 R5), so neither imports
// index.ts, which exports them, and with them the hub.
import { randomBytes } from './base/crypto.js';
import { Host, type CloseOptions, type HostOptions } from './host.js';
import { withComponents } from './component-packages.js';
import { localUrl } from './http-core.js';
import { startLibgitThread } from './repositoryThreaded.js';
import { workspaceKindOf } from './workspaceFormat.js';

/** Whose device joins, where a caller names no one: the keys of the one person this process keeps (PersonKeys, 0719). */
type KeysOrOne<T extends { keys: import('./peers/personKeys.js').PersonKeys }> = Omit<T, 'keys'> & { keys?: T['keys'] };
const keysOrOne = async <T extends { keys?: import('./peers/personKeys.js').PersonKeys }>(o: T) => {
  const [{ personFile }, { PersonKeys }] = await Promise.all([import('./peers/person.js'), import('./peers/personKeys.js')]);
  return { ...o, keys: o.keys ?? new PersonKeys(personFile()) };
};

/** Join a workspace from an invite link (loads the peer layer, and Hyperswarm with it, only when called). */
export async function joinWorkspace(o: KeysOrOne<import('./peers/join.js').JoinOptions>) {
  return (await import('./peers/join.js')).joinWorkspace(await keysOrOne(o));
}

/** Copy a workspace for another computer of a person in it, from a device of it on this computer (0170: a server device). */
export async function copyFromDevice(o: KeysOrOne<import('./peers/join.js').CopyOptions>) {
  return (await import('./peers/join.js')).copyFromDevice(await keysOrOne(o));
}

/** A host a hub keeps (0497): in the hub's process, handed what is asked of it (`host.answer`, `host.take`), on no port. */
export interface KeptHost {
  host: Host;
  token: string;
  close(o?: CloseOptions): Promise<void>;
}

/** A host on a port of its own. */
export interface RunningHost extends KeptHost {
  url: string;
}

type StartOptions = Omit<HostOptions, 'token'> & { token?: string };

/** Start a host on a git working tree: listening, or (`listens: false`) kept by a hub, which hands it its requests. */
export async function startHost(given: StartOptions & { listens: false }): Promise<KeptHost>;
export async function startHost(given: StartOptions & { listens?: true }): Promise<RunningHost>;
export async function startHost(given: StartOptions): Promise<RunningHost | KeptHost> {
  startLibgitThread();
  // The components named by package (0196): their features, formats and data, before the host is made.
  const options = await withComponents(given);
  const token = options.token ?? randomBytes(18).toString('base64url');
  // A workspace of a kind (0878; a notes workspace, 0601 §2): opened as one, with what the kind names alone, whatever
  // this host was given.
  const kind = options.kind === undefined ? await workspaceKindOf(options.dir) : options.kind;
  const host = new Host({ ...options, token, kind });
  const address = await host.start();
  const close = (o?: CloseOptions) => host.close(o);
  return address ? { host, url: localUrl(address), token, close } : { host, token, close };
}

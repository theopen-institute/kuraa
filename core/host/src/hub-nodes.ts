// What the workspaces a hub holds say of themselves, asked across them (hub.ts; 0792 R5): which is a workspace's by its
// own id, those a person is in, their devices' sealing keys and identity's log as the workspaces know them (0702, 0453),
// a page published from one (0268), the servers a release would leave behind (0293), what you own for the server keeping
// your identity (0697), whether keys were dropped, revoked or left out (0072, 0433, 0709), a workspace as its device here
// knows it for another to copy (0170), and those with work no other device holds (0402).
import { isThereFollowing } from './base/files.js';
import { repositoryAt } from './repositoryAt.js';
import { publishedPage, type PublishedPage } from './publications.js';
import type { KeptHost } from './host-start.js';
import type { DeviceSource, Entry } from './hub-types.js';
import type { WorkspaceHeld } from './hub-accountServer.js';
import { type KeyEvent, loadBackupKey, portableFrom } from './peers/index.js';
import { workspaceIdAt } from './base/workspaceFile.js';

/** A page published from a sealed workspace, asked of its server (0757): made by a reader's server device, while one runs. */
const SEALED_PAGE = 'This page is shown while someone who reads it is signed in to this server. Try again later.';

/** What the workspaces' answers are given of the hub. */
export interface HubNodesPort {
  /** The workspaces on its list. */
  entries(): Entry[];
  /** Their hosts, while open. */
  readonly hosts: ReadonlyMap<string, KeptHost>;
  /** A server's workspace its owner took it out of (0121: ServerRole.removed), passed over as not held. */
  removed?(id: string): boolean;
  /** Once every workspace that was opening has opened (or could not). */
  opened(): Promise<void>;
  log(m: string): void;
}

/**
 * What a server asks of the workspaces its hub holds (0831 R10c; @kuraa-writer/server's sign-in, server devices, meeting
 * point and published pages): those a person is in, their devices' sealing keys, one for a server device to copy, whether
 * keys ended, a published page, and what a meeting point says. The hub's `nodes`.
 */
export type HubQueries = Pick<HubNodes, 'workspacesOf' | 'sealsOf' | 'source' | 'keysEnded' | 'keyRevoked' | 'publishedPage' | 'identityLog' | 'meetingPlaces' | 'meetingFor' | 'backupXwingOf'>;

export class HubNodes {
  constructor(private readonly p: HubNodesPort) {}

  /**
   * The own ID of the workspace of an entry, null where it does not sync: an open one's as its devices have it (0783: a
   * copy whose settings cannot be read just now is still the one held), else as its folder's settings say, where the
   * folder is there. The one place this is asked (1072); what is held here is below.
   */
  async ownId(e: Entry): Promise<string | null> {
    return this.p.hosts.get(e.id)?.host.peers?.node.ws.id ?? (isThereFollowing(e.dir) ? await workspaceIdAt(repositoryAt(e.dir)) : null);
  }

  /** The entries that hold a workspace, each with its own ID: none whose folder is gone (0151: listed, with why, but it holds nothing). */
  async held(): Promise<{ entry: Entry; workspace: string }[]> {
    const all = await Promise.all(this.p.entries().map(async (entry) => ({ entry, workspace: isThereFollowing(entry.dir) ? await this.ownId(entry) : null })));
    return all.filter((h): h is { entry: Entry; workspace: string } => !!h.workspace);
  }

  /** The entry whose folder is of a workspace (by its id), if this hub holds it. */
  async heldWorkspace(workspace: string): Promise<Entry | null> {
    return (await this.held()).find((h) => h.workspace === workspace)?.entry ?? null;
  }

  /**
   * The workspaces this hub holds whose policy has this person in (0170: what a
   * server offers someone signed in to it), each by the hub's id, the
   * workspace's own id and its name.
   */
  async workspacesOf(person: string): Promise<{ id: string; workspace: string; name: string }[]> {
    await this.p.opened();
    const out: { id: string; workspace: string; name: string }[] = [];
    for (const e of this.p.entries()) {
      const node = this.p.hosts.get(e.id)?.host.peers?.node;
      if (!node || this.p.removed?.(e.id)) continue;
      const { policy } = await node.policy();
      if (!policy.role(person)) continue;
      out.push({ id: e.id, workspace: node.ws.id, name: e.name });
    }
    return out;
  }

  /**
   * The box keys of a person's devices, as their identity named them in its statements (0702), in the workspaces here,
   * each with the key to seal to for it: the X-Wing key their identity named for that device (0755), else the box key.
   * Those a server device seals its vault key for, for an ask from a device of theirs (0073, step 4b).
   */
  async sealsOf(person: string): Promise<Map<string, string>> {
    await this.p.opened();
    const out = new Map<string, string>();
    for (const e of this.p.entries()) {
      const node = this.p.hosts.get(e.id)?.host.peers?.node;
      if (!node || this.p.removed?.(e.id)) continue;
      const s = await node.identity.sealing().catch(() => null);
      if (!s) continue;
      for (const [key, p] of s.personOfKey) {
        const box = s.boxOfKey.get(key);
        if (p !== person || !box) continue;
        const seal = s.sealOfKey.get(key) ?? box;
        // An X-Wing key named in any workspace here is taken over a box key alone (one that knows the naming, one not yet).
        if (!out.has(box) || seal.length > out.get(box)!.length) out.set(box, seal);
      }
    }
    return out;
  }

  /**
   * An identity's log as the workspaces here know it, the longest of them (0453, C1: what an approval's log may not
   * fall short of); null where none knows it.
   */
  async identityLog(person: string): Promise<KeyEvent[] | null> {
    await this.p.opened();
    let longest: KeyEvent[] | null = null;
    for (const e of this.p.entries()) {
      const node = this.p.hosts.get(e.id)?.host.peers?.node;
      if (!node || this.p.removed?.(e.id)) continue;
      const state = await node.identity.identityState(person).catch(() => null);
      if (state && !state.disputed && state.events.length > (longest?.length ?? 0)) longest = state.events;
    }
    return longest;
  }

  /**
   * The meeting places this hub's devices wait at (0828): in each workspace it syncs, one for each person in it whose log
   * names a backup key now, not in dispute, for that person with only their recovery key and a link to the workspace.
   * None for someone taken out or gone.
   */
  async meetingPlaces(): Promise<{ workspace: string; backup: string }[]> {
    await this.p.opened();
    const { backupNamed } = await loadBackupKey();
    const out = new Map<string, { workspace: string; backup: string }>();
    for (const e of this.p.entries()) {
      const node = this.p.hosts.get(e.id)?.host.peers?.node;
      if (!node || this.p.removed?.(e.id) || !node.ws.secret) continue;
      const { policy } = await node.policy();
      for (const p of await node.identity.people().catch(() => [])) {
        if (!policy.role(p.key)) continue;
        const state = await node.identity.identityState(p.key).catch(() => null);
        const backup = state && !state.disputed ? backupNamed(state.events) : null;
        if (backup) out.set(`${node.ws.id}\0${backup}`, { workspace: node.ws.id, backup });
      }
    }
    return [...out.values()];
  }

  /**
   * What a device here says at a workspace's meeting place (0828) to the holder of the backup key `backup`: whose it is,
   * as the workspaces here know them (someone in one, their log naming this backup key now and not in dispute), and each
   * workspace here they are in, as a device of theirs copies it from this one; and who answers, by this device's person's
   * name. Null where no one here has that key.
   */
  async meetingFor(backup: string): Promise<{ person: string; name: string; events: KeyEvent[]; workspaces: { workspace: DeviceSource['workspace']; from: { key: string; name: string }; name: string }[]; by: { key: string; name: string } } | null> {
    await this.p.opened();
    const { backupNamed } = await loadBackupKey();
    let found: { person: string; name: string } | null = null;
    for (const e of this.p.entries()) {
      const node = this.p.hosts.get(e.id)?.host.peers?.node;
      if (!node || this.p.removed?.(e.id) || found) continue;
      for (const p of await node.identity.people().catch(() => [])) {
        const state = await node.identity.identityState(p.key).catch(() => null);
        if (state && !state.disputed && backupNamed(state.events) === backup) {
          found = { person: p.key, name: p.name };
          break;
        }
      }
    }
    if (!found) return null;
    const events = await this.identityLog(found.person);
    if (!events || backupNamed(events) !== backup) return null;
    const workspaces: { workspace: DeviceSource['workspace']; from: { key: string; name: string }; name: string }[] = [];
    let by: { key: string; name: string } | null = null;
    // Only those they are in, as each one's policy has it now: someone taken out, or gone, is given none of it.
    for (const w of await this.workspacesOf(found.person)) {
      const e = this.p.entries().find((x) => x.id === w.id);
      const src = e ? await this.sourceOf(e).catch(() => null) : null;
      if (!src) continue;
      // Its own device in it, found as any device is (the DHT): never the address it takes connections on here.
      workspaces.push({ workspace: src.workspace, from: { key: src.from.key, name: src.from.name }, name: src.name });
      if (!by) {
        // Said by whose device it is, as that workspace names them (a server's: its own name).
        const node = this.p.hosts.get(w.id)?.host.peers?.node;
        const mine = node ? (await node.identity.people().catch(() => [])).find((p) => p.devices.includes(node.myKey)) : undefined;
        by = { key: src.from.key, name: mine?.name || src.from.name };
      }
    }
    return by ? { ...found, events, workspaces, by } : null;
  }

  /**
   * The X-Wing half of a person's backup key `backup` (0806), as a workspace here has it named by the backup key; null
   * where none does.
   */
  async backupXwingOf(person: string, backup: string): Promise<string | null> {
    await this.p.opened();
    for (const e of this.p.entries()) {
      const node = this.p.hosts.get(e.id)?.host.peers?.node;
      if (!node || this.p.removed?.(e.id)) continue;
      const s = await node.identity.backupXwingSaid(person, backup).catch(() => null);
      if (s) return s.xwing;
    }
    return null;
  }

  /**
   * A page published from a workspace this hub holds (0268), by its publication's ID: as its policy has it now, made
   * from this device's own copy; null where no workspace here has it published, or it is not to be served. Asked by
   * anyone with a link, signed in or not: answered from the workspaces open now (each policy's publications, kept to its
   * records' count, 0831 R3), and only where none of them has it are those still opening waited for (right after a
   * start, a page's workspace may not have opened yet).
   */
  async publishedPage(id: string): Promise<PublishedPage | null> {
    if (!/^[0-9a-f]{32}$/.test(id)) return null;
    const looked = new Set<KeptHost>();
    const sealed = { found: false };
    const now = await this.pageIn(id, looked, sealed);
    if (now !== undefined) return now;
    await this.p.opened();
    const then = await this.pageIn(id, looked, sealed);
    if (then !== undefined) return then;
    return sealed.found ? { waiting: SEALED_PAGE } : null;
  }

  /**
   * The page of a publication in the workspaces open, but those `looked` in already (each added to it); undefined where
   * none of them has it to make (`sealed.found`: one has it, sealed).
   */
  private async pageIn(id: string, looked: Set<KeptHost>, sealed: { found: boolean }): Promise<PublishedPage | null | undefined> {
    for (const e of this.p.entries()) {
      const kept = this.p.hosts.get(e.id);
      const host = kept?.host;
      const node = host?.peers?.node;
      if (!kept || !host || !node || this.p.removed?.(e.id) || looked.has(kept)) continue;
      looked.add(kept);
      const { policy } = await node.policy();
      const pub = policy.publications.get(id);
      if (!pub) continue;
      // A server of a sealed workspace holds nothing of it to make a page from (0757): a server device of someone who
      // reads it makes it, while it runs (the server's web side asks them: ServerDevices.publishedPage).
      if (node.withholdsBranches(node.myKey)) {
        sealed.found = true;
        continue;
      }
      return publishedPage(host, policy.origin, pub);
    }
    return undefined;
  }

  /**
   * The servers of this hub's workspaces that a release speaking `release` would no longer sync with, and that will not
   * follow it on their own (0293: the desktop app asks before it updates itself): by the workspace's name, the
   * server's, and the release it last said it runs; and by the server's own key (0953), as Your servers knows it.
   */
  async serversLeftBehind(release: { protocol: number; min: number }): Promise<{ workspace: string; server: string; key?: string; release: string | null }[]> {
    await this.p.opened();
    const out: { workspace: string; server: string; key?: string; release: string | null }[] = [];
    for (const e of this.p.entries()) {
      const node = this.p.hosts.get(e.id)?.host.peers?.node;
      if (!node || this.p.removed?.(e.id)) continue;
      for (const s of await node.serversLeftBehind(release).catch(() => [])) out.push({ workspace: e.name, server: s.name, ...(s.server ? { key: s.server } : {}), release: s.release });
    }
    return out;
  }

  /**
   * The workspaces here that sync, as `me` is in them (0697: handed to the server keeping your identity): whether you own
   * each (its policy founded, you its owner), and the servers in it.
   */
  async workspacesHeld(me: string): Promise<WorkspaceHeld[]> {
    await this.p.opened();
    const out: WorkspaceHeld[] = [];
    for (const e of this.p.entries()) {
      const node = this.p.hosts.get(e.id)?.host.peers?.node;
      if (!node || this.p.removed?.(e.id)) continue;
      try {
        const [{ policy }, ws] = await Promise.all([node.policy(), node.identity.workspace()]);
        if (!ws) continue;
        out.push({ entry: e.id, id: ws.id, name: e.name, owned: policy.founded && policy.isOwner(me), servers: policy.servers });
      } catch (err) {
        this.p.log(`[${e.id}] not read for the server keeping your identity: ${(err as Error).message}`);
      }
    }
    return out;
  }

  /**
   * Of signing keys, each with its person (a server's devices': ServerDevices' sweep), why each no longer signs for
   * them, if it does not: 'dropped', blocked in a workspace here (0072: a server device's, cut off, 0170); else
   * 'revoked', no longer its person's in one (keyRevoked); else 'left out', its person's identity no longer keeping it in
   * one (0709: moved off a server or recovered, a rotation or move that does not list it, kel.ts: vouchCounts, before any
   * device of theirs revoked it; never while their identity is in dispute, droppedKeys); null, none of these. Each
   * workspace asked once for them all (0831 R3), not once for each key, and what it says kept to its records' count. One
   * that cannot be asked is said in the log and passed over: the rest are asked all the same.
   */
  async keysEnded(asked: readonly { person: string; key: string }[]): Promise<('dropped' | 'revoked' | 'left out' | null)[]> {
    const dropped = new Set<string>();
    const revoked = new Set<string>();
    const leftOut = new Set<string>();
    const persons = [...new Set(asked.map((a) => a.person))];
    for (const e of this.p.entries()) {
      const node = this.p.hosts.get(e.id)?.host.peers?.node;
      if (!node || !asked.length) continue;
      try {
        const policy = await node.identity.policy();
        for (const a of asked) if (policy.out.keys.has(a.key)) dropped.add(a.key);
        const cut = await node.identity.cutKeys().catch(() => new Map());
        for (const a of asked) if (cut.has(a.key)) revoked.add(a.key);
        for (const person of persons) for (const key of await node.identity.droppedKeys(person).catch(() => [] as string[])) leftOut.add(`${person}\0${key}`);
      } catch (err) {
        this.p.log(`[${e.id}] not asked whether server devices' keys still sign for their persons: ${(err as Error).message}`);
      }
    }
    return asked.map((a) => (dropped.has(a.key) ? 'dropped' : revoked.has(a.key) ? 'revoked' : leftOut.has(`${a.person}\0${a.key}`) ? 'left out' : null));
  }

  /**
   * Whether a signing key is no longer its person's in a workspace here: revoked by them (Remove…, 0433), or left out
   * when their identity was recovered (0453, M1: a server device so removed is signed out, as one blocked is).
   */
  async keyRevoked(key: string): Promise<boolean> {
    for (const e of this.p.entries()) {
      const node = this.p.hosts.get(e.id)?.host.peers?.node;
      if (node && (await node.identity.cutKeys().catch(() => new Map())).has(key)) return true;
    }
    return false;
  }

  /**
   * A workspace this hub holds, by its own id, as its device here knows it (0170):
   * for a server device on this computer to copy (copyFrom). Null if not held, or not open.
   */
  async source(workspace: string): Promise<DeviceSource | null> {
    await this.p.opened();
    const e = await this.heldWorkspace(workspace);
    return e ? this.sourceOf(e) : null;
  }

  /** A workspace on the list as its device here knows it: null where it is not open, or does not sync. */
  async sourceOf(e: Entry): Promise<DeviceSource | null> {
    const h = this.p.hosts.get(e.id);
    const node = h?.host.peers?.node;
    const workspace = h && node ? await portableFrom(node.identity, (await h.host.branchName()) ?? 'HEAD') : null;
    if (!node || !workspace) return null;
    return {
      workspace,
      // Dialled over TCP on this computer where it takes connections so, else found as any device is (the DHT).
      from: { key: node.myKey, name: node.name, ...(node.tcpPort ? { tcp: `127.0.0.1:${node.tcpPort}` } : {}) },
      name: e.name,
    };
  }

  /**
   * The workspaces with work no other device is known to hold (0402: before their copies are removed from the device):
   * each by id and name. One that does not sync has nothing elsewhere.
   */
  async onlyHere(): Promise<{ id: string; name: string }[]> {
    await this.p.opened();
    const out: { id: string; name: string }[] = [];
    for (const e of this.p.entries()) {
      const peers = this.p.hosts.get(e.id)?.host.peers;
      const only = peers ? await peers.onlyHere().catch(() => ['?']) : ['?'];
      if (only.length) out.push({ id: e.id, name: e.name });
    }
    return out;
  }
}

// Joining a workspace on a device that does not have it yet (CLI: kuraa
// join <invite link>): make the folder a repository of the workspace, find a
// device of it, be let in, learn the other members, fetch, and check out the
// branch.
//
// Any device of the workspace that the link's maker vouches for may let this
// one in, so whichever answers first does, and the device that made the link
// need not be there. A link for one person is used up by the first device it
// lets in. The first copy comes from the first device to let it in; if that
// copy stops, from another device that let it in or is connected (0518).
//
// With `keep`, the node that joined is handed back still connected, for the
// workspace's host to go on with (PeerNode.becomeMember) rather than connect to
// every device anew. Steps are told to `progress` as they happen.
import { mkdir, readdir } from 'node:fs/promises';
import { takeDeviceKey, deviceKeyFile } from '../storedKeys.js';
import { writeAtomic } from '../base/files.js';
import { awaitHistory } from '../base/historyAwaited.js';
import { join, resolve } from 'node:path';
import type { Repository } from '../repository.js';
import { repositoryAt } from '../repositoryAt.js';
import { decodeLink, linkSigned } from './invite.js';
import { PeerNode } from './node.js';
import { deviceFor, type DeviceFor } from './personKeys.js';
import type { PeerOptions } from './peers.js';
import type { PastVersionsSetting } from './letGo.js';
import { createOnly, keyJson, type SecretPair } from '../base/keys.js';
import { gate, restsOnAbsent, type GateContext } from './gate.js';
import { Identity } from './identity.js';
import { REMOVED } from './inviting.js';
import type { RefusalCode } from './link.js';
import { syncGitOf, type TokensAt } from '../syncGit.js';
import { LinkRefused } from '../base/errors.js';
import type { Login } from '../repository.js';
import { parseAddress } from './tcp.js';
import type { PortableWorkspace } from './portable.js';
import { unreached } from './pair-diagnosis.js';
import { JoinReport, keepFailedJoin } from './joinReport.js';
import { inState, makeStateFolders, stateDirIn } from '../base/stateFolder.js';

/** Whom the device joining is for (DeviceFor): their keys, and what is given in place of reading them (a test's, a server device's). */
export interface JoinOptions extends Partial<Omit<DeviceFor, 'keys'>>, Pick<DeviceFor, 'keys'> {
  /** Where the workspace goes: a folder that is empty or does not exist. */
  dir: string;
  /** An invite link (kuraa-invite:…). */
  invitation: string;
  /** What this device is called (default: KURAA_DEVICE_NAME, else the computer's name). */
  name?: string;
  bootstrap?: PeerOptions['bootstrap'];
  /** Relays run by someone, by key (relay.ts): a way in when no device of the workspace can be reached directly. */
  relays?: string[];
  /** Look on the local network too (lan.ts). Default: yes. */
  lan?: boolean;
  /** The most the first copy may bring, in bytes (a server's is larger: 0099). Default 2 GiB. */
  maxFetchBytes?: number;
  /**
   * A server's ways in (0053, 0099): with `keep`, the node joining goes on as
   * the workspace's, and its TCP listener and DHT node are the process's, so they
   * take these ports now, or keep the ones they open with until a restart.
   */
  peerPort?: number;
  publicAddress?: string;
  dhtPort?: number;
  serveDht?: boolean;
  /** A server's web side (0268): where its pages published are, said to the members once it is in. */
  webOrigin?: string;
  /**
   * Dial this computer's own addresses where another device's word names them (NodeOptions.dialThisComputer, 0977):
   * tests, and a server and a device on one computer. Refused otherwise.
   */
  dialThisComputer?: boolean;
  /** How long to look for a device to let this one in. Default 2 minutes. */
  timeoutMs?: number;
  log?: (m: string) => void;
  /** Hand back the node that joined, still connected (the caller closes it), instead of closing it. */
  keep?: boolean;
  /** Each step, as it is reached (and again, while looking, when more is known about the network). */
  progress?: (p: JoinProgress) => void;
  /**
   * The device key to join as (a server's, kept apart from the folder: 0099), so a
   * join tried again is the same device; else one made for the new folder.
   */
  deviceKey?: SecretPair;
  /** Where the device's one key is kept (1040, NodeOptions.deviceKeyFrom): joined as that device, where no key is given. */
  deviceKeyFrom?: string;
  /** Given up on once this says so (its hub closing, 0613 M7): its node closed, and the join refused (STOPPED). */
  signal?: AbortSignal;
  /**
   * Let in by the link where `dir` is, its welcome's records and secret taken, and nothing copied or checked out: a copy
   * of the workspace already there (0883), or what a copy going on in a claim is let in with beside it (going-on.ts).
   */
  inPlace?: boolean;
  /**
   * Its git folder kept beside the new folder, not in it (0700): called once the repository is made, before anything
   * else is in it or holds it. Not for a join in place.
   */
  apart?: (dir: string) => Promise<void>;
  /** The device's setting for past versions (0756), as the hub keeps it: what the first fetch leaves out. Default: kept. */
  pastVersions?: PastVersionsSetting;
}

/** Why a join or copy given up on by its `signal` (a hub closing) ended. */
export const STOPPED = 'Stopped: Kuraa is closing';

/**
 * A join or copy given up on as `signal` says (0613 M7): its node closed, which ends its links and the fetches on them,
 * and `stop` told why. Gives what lets go of the signal once the join is over, however it ended.
 */
function stopOn(signal: AbortSignal | undefined, node: PeerNode, stop: (e: Error) => void): () => void {
  if (!signal) return () => undefined;
  const now = () => {
    void node.close().catch(() => undefined);
    stop(new Error(STOPPED));
  };
  if (signal.aborted) {
    now();
    return () => undefined;
  }
  signal.addEventListener('abort', now, { once: true });
  return () => signal.removeEventListener('abort', now);
}

/** Stopped by its signal: said so, rather than as a copy that failed. */
function stopIf(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw new Error(STOPPED);
}

/**
 * How a join is going: looking for a device of the workspace; connected to one,
 * being let in; copying the workspace from it. `slowNetwork`: this computer's
 * router makes direct connections take a few tries (PeerNode.slowNetwork).
 */
export interface JoinProgress {
  step: 'looking' | 'letting-in' | 'copying';
  slowNetwork: boolean;
  /** Looking by a link that names no server, which direct connections alone can reach (0876). */
  noServer?: true;
  /** The device copied from, once there is one. */
  from?: string;
  /** Looked for among its servers (0789), not your computers: their names, until one is copied from. */
  servers?: string;
  /** Copying: how far, as git says it (`Receiving objects:  45% (450/1000), 12.30 MiB | 1.20 MiB/s`). */
  copied?: string;
}

export interface Joined {
  dir: string;
  branch: string;
  inviter: string;
  /** With `keep`: the node that joined, still connected. */
  node?: PeerNode;
  /**
   * Copied from a server that carries the workspace sealed (0757, 0789): nothing of its history yet, which comes from
   * the sealed packs once a member's device has sealed its key for this one.
   */
  sealedWait?: boolean;
}

/** A copy that is there already: its repository, and Kuraa's folder in it. */
async function copyThere(dir: string): Promise<{ git: Repository; stateDir: string }> {
  const git = repositoryAt(dir);
  const stateDir = stateDirIn(await git.gitDir());
  await makeStateFolders(stateDir);
  return { git, stateDir };
}

/**
 * What every new copy of a workspace begins as, joined by a link, copied from a device or from a backup: an empty
 * repository in `dir`, a folder that is empty or not there, on `branch`; its git folder kept beside it where asked
 * (`apart`, 0700); and the key it is a device by, given, or this device's one key (1040).
 */
async function newCopyAt(dir: string, o: Pick<CopyOptions, 'apart' | 'deviceKey' | 'deviceKeyFrom'> & { keys?: { file: string | null }; doing: 'join' | 'copy'; branch?: string }): Promise<{ git: Repository; stateDir: string }> {
  await mkdir(dir, { recursive: true });
  if ((await readdir(dir)).length) throw new Error(`${dir} is not empty: ${o.doing} into a new folder`);
  const empty = repositoryAt(dir);
  await empty.init(o.branch);
  // A link in another device's commits is checked out as a file holding where it points, never as a link (gate.ts refuses them too).
  await empty.setSetting('core.symlinks', 'false');
  await o.apart?.(dir);
  // Had again from where its git folder is now.
  const { git, stateDir } = await copyThere(dir);
  if (o.deviceKey) await createOnly(deviceKeyFile(stateDir), keyJson(o.deviceKey));
  else if (o.deviceKeyFrom) await takeDeviceKey(stateDir, o.deviceKeyFrom, o.keys?.file ?? null);
  return { git, stateDir };
}

/** A new copy made one of the workspace `w`, as handed on (portable.ts), this device called `name`; its records are its caller's to take. */
async function isCopyOf(identity: Identity, w: PortableWorkspace, name?: string): Promise<void> {
  await identity.adopt({ id: w.id, secret: w.secret, forkedFrom: w.forkedFrom });
  if (w.genesis) await identity.setPin(w.genesis);
  if (name) await identity.setDeviceName(name);
}

/** `tell`, told each step once, however often it is said. */
function eachOnce(tell: (p: JoinProgress) => void): (p: JoinProgress) => void {
  let said = '';
  return (p) => {
    const now = JSON.stringify(p);
    if (now === said) return;
    said = now;
    tell(p);
  };
}

/** How far a copy from `from` is, as git says it: told to `tell`, and in the log at each tenth of each of its stages, so a long copy is not silent. */
function howFar(from: string, log: (m: string) => void, tell: (said: string) => void): (said: string) => void {
  let logged = '';
  return (said) => {
    tell(said);
    const m = /^([A-Za-z ]+):\s+(\d+)%/.exec(said);
    const mark = m ? `${m[1]} ${Math.floor(Number(m[2]) / 10) * 10}` : '';
    if (!mark || mark === logged) return;
    logged = mark;
    log(`copying from ${from}: ${said}`);
  };
}

export async function joinWorkspace(o: JoinOptions): Promise<Joined> {
  const link = o.invitation.trim();
  const l = decodeLink(link);
  if (l.expires !== 0 && l.expires < Date.now()) throw new LinkRefused('This invite link has expired', { lasting: true });
  // A link for a server (0099) is joined by a server, which has no person: kuraa-server join.
  if (l.grant?.role === 'server' && (o.person !== null || o.vouched)) throw new Error('This invite link is for a server. Use it with kuraa-server join, on the server.');
  const dir = resolve(o.dir);
  const log = o.log ?? (() => undefined);
  // Of a copy let in where it is, what is there already.
  const { git, stateDir } = o.inPlace ? await copyThere(dir) : await newCopyAt(dir, { ...o, doing: 'join' });
  // A link carries no secret (0050): the members are found by its own topic, and by dialling the
  // devices it names; the secret comes with the welcome.
  // Ways in besides the DHT the link names (0053): servers that take TCP, and relays.
  const joinAs = { id: l.workspace.id, forkedFrom: l.workspace.forkedFrom, topic: l.topic, dial: [l.issuer.key], tcp: l.hints?.tcp ?? [] };
  const relays = [...new Set([...(o.relays ?? []), ...(l.hints?.relays ?? [])])];
  // Each way it tries and how each ends (0996), said in the log as the join ends, where it failed or fell back.
  const report = new JoinReport();
  const node = new PeerNode({ dir, git, stateDir, bootstrap: o.bootstrap, relays, lan: o.lan, branch: async () => 'main', log, joining: true, report, ticket: link, joinAs, ...deviceFor(o, o.keys), ...(o.deviceKeyFrom ? { deviceKeyFrom: o.deviceKeyFrom } : {}), peerPort: o.peerPort, publicAddress: o.publicAddress, dhtPort: o.dhtPort, serveDht: o.serveDht, webOrigin: o.webOrigin, ...(o.dialThisComputer ? { dialThisComputer: true } : {}), ...(o.maxFetchBytes ? { maxFetchBytes: o.maxFetchBytes } : {}), ...(o.pastVersions ? { pastVersions: o.pastVersions } : {}) });
  // Joined by a way it fell back on (a try failed first, or in over a server's TCP address): its report in the log.
  const reportFellBack = () => {
    if (report.fellBack()) log(report.lines(`joined, let in by ${welcomes.first?.from ?? 'a device'}`, node.joinSeen().here).join('\n'));
  };
  const tell = eachOnce((p) => {
    o.progress?.(p);
    if (p.step === 'letting-in') log('found a device of the workspace; being let in…');
    if (p.step === 'looking' && p.slowNetwork) log('this network makes direct connections take a few tries: this may take a minute or two');
  });
  // The workspace's genesis, as the link's grant names it: no other policy counts here (0066).
  // A copy let in where it is (0883) keeps the one it has.
  if (l.grant?.genesis && !(await node.identity.pin())) await node.identity.setPin(l.grant.genesis);
  if (o.name) await node.identity.setDeviceName(o.name);
  // The device that made the link is the first to look for.
  await node.identity.addRemote(l.issuer.key, l.issuer.name);
  // Every device that lets this one in, as it does (0518): the first copied from, the others kept in case its copy stops.
  const welcomes = new Arrivals<Source>();
  const welcomedBy = new Set<string>();
  let letGo = () => undefined as void;
  const welcomed = new Promise<void>((resolveWelcome, reject) => {
    // Reached only devices that leave letting people in to someone who may invite them (0711): said so at the end.
    let onlyOthers = false;
    // Reached only the workspace's servers, which let no one in by a link for anyone (0112): said so at the end.
    let onlyServers = false;
    // Told by a device letting it in that it could not just now (1000 A7): said at the end, if no device let it in since.
    let askAgain = false;
    // No device reached: why, as far as this computer can tell (0921), not a guess that the link was used; under it, for
    // Details, each try and why it failed, and how this computer stands on the network.
    const unreachedError = () => {
      const seen = node.joinSeen();
      return new Error([unreached(seen.tries, node.network().kind, !!(l.hints?.tcp?.length || relays.length), l.issuer.key), ...(seen.lines.length ? ['', ...seen.lines] : [])].join('\n'));
    };
    const timer = setTimeout(() => reject(askAgain
      ? new LinkRefused('Could not join. The device letting you in could not finish just now. Try again in a moment.')
      : onlyOthers
      ? new LinkRefused('Could not join. No device that can let you in was online. Try again when the person who sent the link has Kuraa open.')
      : onlyServers
      ? new LinkRefused('Could not join. This workspace’s server needs a link made for you alone, and no one’s device was online. Ask for one, or try again when the sender has Kuraa open.')
      : unreachedError()), o.timeoutMs ?? 120_000);
    let done = false;
    // Turned away (a revoked, used or expired link): another device may still
    // let this one in, so wait a little for one before saying why.
    let refusal: NodeJS.Timeout | undefined;
    letGo = stopOn(o.signal, node, (e) => {
      done = true;
      clearTimeout(timer);
      clearTimeout(refusal);
      reject(e);
    });
    node.events.refused = (link, reason, code) => {
      report.saw(`${link.remote ?? `${link.key.slice(0, 8)}…`} turned it away: ${reason}`);
      if (done || refusal) return;
      // Not a refusal of the link (0711): a device of someone who may invite people may still come, so wait on.
      if (code === 'others') {
        onlyOthers = true;
        return;
      }
      // Nor a server's, turning away a link for anyone (0112): a device of a person in it may let this one in by it.
      if (code === 'server-one') {
        onlyServers = true;
        return;
      }
      // Nor one that could not let it in just now (1000 A7): nothing was used up, and it lets this one in as it connects
      // again (Hyperswarm connects again by itself), so wait on.
      if (code === 'again') {
        askAgain = true;
        return;
      }
      const why = reason.replace(/^not paired with this device, and /, '').replace(/^not paired with this device$/, 'the link was not accepted');
      // For good only on the word of the device that made the link: while joining anyone is answered, and this
      // device's key is the same in every workspace (1040), so someone taken out of this one who shares another with
      // it could say so too, and the join was given up for good on their word. Another device's refusal ends this try,
      // and the join is gone on with.
      const lasting = link.key === l.issuer.key && refusalLasts(code);
      refusal = setTimeout(() => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        reject(new LinkRefused(`Could not join: ${why}`, { lasting, removed: code === 'removed', byMaker: link.key === l.issuer.key }));
      }, 8000);
    };
    // Out even with its join (0099): said at once, as why.
    node.events.out = (why) => {
      report.saw(`out: ${why}`);
      if (done) return;
      done = true;
      clearTimeout(timer);
      clearTimeout(refusal);
      reject(new LinkRefused(`Could not join: ${why}`, { lasting: true, removed: why.includes(REMOVED) }));
    };
    node.events.welcome = (from, m, fromServer) => {
      if (welcomedBy.has(from.key) || !from.remote) return;
      welcomedBy.add(from.key);
      report.letIn(m.name, from.way);
      const first = !done;
      if (first) {
        done = true;
        clearTimeout(timer);
        clearTimeout(refusal);
      }
      void (async () => {
        for (const member of m.members) await node.identity.addRemote(member.key, member.name);
        if (first) await node.refresh();
        welcomes.push({ branch: m.branch, remote: from.remote!, from: m.name, fromServer: !!fromServer, device: from.key });
        if (first) resolveWelcome();
      })().catch((e: Error) => {
        if (first) reject(e);
      });
    };
  });
  // Stopped while the node starts: said when it is waited for.
  welcomed.catch(() => undefined);
  // While looking: whether a device has connected yet, and what is known of the network.
  const directAlone = l.hints?.tcp.length ? {} : { noServer: true as const };
  const watch = setInterval(() => tell({ step: node.links.size ? 'letting-in' : 'looking', slowNetwork: node.slowNetwork, ...directAlone }), 500);
  let kept = false;
  try {
    tell({ step: 'looking', slowNetwork: false, ...directAlone });
    await node.start(false);
    log('looking for a device of the workspace…');
    await welcomed;
    clearInterval(watch);
    // Going on in a copy already here (0688): let in; what it lacks comes as its host syncs.
    if (o.inPlace) {
      await node.identity.setJoinedLink(link);
      reportFellBack();
      log(`let in by ${welcomes.first!.from}`);
      return { dir, branch: welcomes.first!.branch, inviter: welcomes.first!.remote };
    }
    // Besides the devices that let it in, one of the workspace's connected to it now, as a member (0518): a server's
    // judged as one that let it in is (people: the devices of the workspace's people, as its records say).
    const offered = new Set<string>();
    const connected = async (): Promise<Source | null> => {
      const link = [...node.links.values()].find((x) => x.accepted && x.remote && !welcomedBy.has(x.key) && !offered.has(x.key));
      if (!link) return null;
      offered.add(link.key);
      const people = await node.identity.devicesIn(await node.identity.records(), l.workspace.id, { people: true });
      return { branch: welcomes.first!.branch, remote: link.remote!, from: link.remote!, fromServer: !people.has(link.key), device: link.key };
    };
    // The first to let it in first (at the queue's head), then any other that did, then one connected, then one yet to.
    // A server of a sealed workspace offers none of its history in the clear (0757): a device of someone in it may yet,
    // looked for a moment (EMPTY_MS) before the copy starts with none (0846).
    let emptyFrom: Source | null = null;
    const next = async (ms: number) => (await welcomes.next(0)) ?? (await connected()) ?? (await welcomes.next(emptyFrom ? Math.min(ms, EMPTY_MS) : ms));
    let copied: Source;
    try {
      copied = await copyFromAny(next, async (source) => {
        const { branch, remote, from, fromServer, device } = source;
        stopIf(o.signal);
        tell({ step: 'copying', slowNetwork: node.slowNetwork, from });
        const copying = howFar(from, log, (copied) => tell({ step: 'copying', slowNetwork: node.slowNetwork, from, copied }));
        if (!(await node.fetch(remote, { progress: copying }))) {
          stopIf(o.signal);
          return `Could not copy the workspace from ${from}. See the log for why.`;
        }
        if (!(await git.commitAt(`refs/remotes/${remote}/${branch}`))) {
          const { sealed } = await node.identity.policy();
          // This one a server joining a sealed workspace: none of it is ever given to it in the clear, by anyone, so
          // there is no other device to look for. It has what it is to hold, and the packs come as it syncs.
          if (sealed && l.grant?.role === 'server') return null;
          // A server of a sealed workspace holds none of its history in the clear (0757), and offers none: its history
          // comes from the sealed packs, unless a device of someone in it offers it first.
          if (fromServer && sealed) {
            emptyFrom ??= source;
            return `${from} (a server) carries the workspace sealed, and offers none of its history in the clear`;
          }
          // Anyone else's that brought none of it: no copy (0846), as one that stopped is not.
          return `Could not copy the workspace from ${from}. It sent no history.`;
        }
        // Let in by a server (0099): its copy, which nothing else here checks, judged as any work coming in is (no one
        // known signed it: the server's, refused); one whose files hold a change so refused is not taken.
        const why = await firstCopyRefused(git, node, `refs/remotes/${remote}/${branch}`, device, l, { server: fromServer });
        // A member's copy judged so too (0970), as theirs: one refused is not taken, and the join goes on, from another
        // device or with none (0846), its history then judged as it comes. One from before what the link's maker had
        // is judged whole (1060).
        if (!fromServer && why) {
          for (const { name } of await git.refs(`refs/remotes/${remote}/`)) await git.deleteRef(name, { mayFail: true });
          return `the copy ${from} offered ${why}: not taken`;
        }
        if (fromServer) {
          // A server of a sealed workspace still holding the plain history it had before the workspace was sealed
          // (0832) offers a copy from before what the link's maker had: none of it taken, and the copy starts with none
          // (0846), its history coming sealed, as from a server that offers none (the trial, 2026-12-18).
          if (why === STALE && (await node.identity.policy()).sealed) {
            for (const { name } of await git.refs(`refs/remotes/${remote}/`)) await git.deleteRef(name, { mayFail: true });
            emptyFrom ??= source;
            return `${from} (a server) carries the workspace sealed, and offered only the plain history it had before`;
          }
          if (why) return `${REFUSED}the copy ${from} (a server) offered ${why}`;
        }
        return null;
      }, { waitMs: ANOTHER_MS, log });
    } catch (e) {
      stopIf(o.signal);
      // Let in, and no copy came (0846): the copy starts with none of its history, and waits for it as its host syncs,
      // from whichever device of the workspace holds it, after a restart too; nothing is written in it meanwhile
      // (HISTORY_AWAITED). Not where a copy was refused: a join that would take what it refused fails, as ever.
      if ((e as Error).message.startsWith(REFUSED)) throw e;
      log(`no copy of the workspace's history came (${(e as Error).message}): this copy starts with none, and waits for it from the workspace's devices`);
      copied = emptyFrom ?? welcomes.first!;
    }
    const { branch, remote, from } = copied;
    stopIf(o.signal);
    // No branch fetched (0757, 0846): the copy starts empty on its branch, and its history comes as its host syncs, from
    // the devices that hold it, or from the everyone-space's sealed packs, which carriers keep, opened by the key in the
    // link (Members.historyKeyed) or by a member's device sealing it for this one.
    if (!(await git.commitAt(`refs/remotes/${remote}/${branch}`))) {
      await writeAtomic(join(await git.gitDir(), 'HEAD'), `ref: refs/heads/${branch}\n`);
      // Nothing written in it until some of the workspace's history is here (0846): what was would begin a history of its own.
      await awaitHistory(stateDir);
      log(`joined: ${dir} on ${branch}, let in by ${from}: its history comes from the workspace's devices${(await node.identity.policy()).sealed ? ' or its sealed packs' : ''}`);
    } else {
      await git.checkoutBranch(branch, `refs/remotes/${remote}/${branch}`);
      log(`joined: ${dir} on ${branch}, let in by ${from}`);
    }
    await node.identity.setJoinedLink(link);
    reportFellBack();
    kept = !!o.keep;
    // Its first copy made: each fetch after, the usual most (0121), not a first copy's (a server's: 64 GiB).
    if (kept) node.setMaxFetchBytes(2 * 1024 ** 3);
    return { dir, branch, inviter: remote, ...(kept ? { node } : {}) };
  } catch (e) {
    // Failed (not stopped by Kuraa closing): its report in the log, and kept for a report of what went wrong (0936).
    if ((e as Error).message !== STOPPED) {
      const said = report.lines(`failed: ${(e as Error).message.split('\n')[0]}`, node.joinSeen().here).join('\n');
      log(said);
      keepFailedJoin(said);
    }
    throw e;
  } finally {
    clearInterval(watch);
    letGo();
    if (!kept) await node.close();
  }
}

/** A device a first copy may come from: one that let this one in (its welcome), or one of the workspace's connected. */
interface Source { branch: string; remote: string; from: string; fromServer: boolean; device: string }

/** How long a join whose first copy stopped, with no other device to copy from, waits for one (0518). */
const ANOTHER_MS = 20_000;

/**
 * How long a join let in by a server of a sealed workspace, which offers none of its history in the clear, looks for a
 * device of someone in it that does, before it starts with none, to come from the sealed packs (0846).
 */
const EMPTY_MS = 5_000;

/** What a first copy refused says first (Could not join: …): a join with it fails, never left waiting (0846). */
const REFUSED = 'Could not join: ';
/** A server's first copy from before what the link's maker had (firstCopyRefused): stale, where the workspace is sealed. */
const STALE = 'a history that does not hold what the link’s maker had';

/** Things as they come, each taken once: waited for a while where none is here yet. */
export class Arrivals<T> {
  private readonly items: T[] = [];
  private waiting: ((x: T) => void) | null = null;
  /** The first that came. */
  first: T | undefined;

  push(x: T): void {
    this.first ??= x;
    const w = this.waiting;
    this.waiting = null;
    if (w) w(x);
    else this.items.push(x);
  }

  /** The next not yet taken; none here, waits up to `ms` for one (null if none comes). */
  next(ms: number): Promise<T | null> {
    const x = this.items.shift();
    if (x !== undefined || ms <= 0) return Promise.resolve(x ?? null);
    return new Promise((resolve) => {
      const t = setTimeout(() => {
        this.waiting = null;
        resolve(null);
      }, ms);
      this.waiting = (y) => {
        clearTimeout(t);
        resolve(y);
      };
    });
  }
}

/**
 * The first copy (0518), from the first source `next` gives; if `copy` says why it failed, from the next, each tried
 * once. With none left, it waits `waitMs` once for another; none coming, those that failed are tried once more (a
 * copy cut short by a moment's trouble), a second apart. Gives the source copied from, or throws the last failure.
 */
export async function copyFromAny<T extends { from: string }>(next: (ms: number) => Promise<T | null>, copy: (source: T) => Promise<string | null>, o: { waitMs: number; log: (m: string) => void; pauseMs?: number }): Promise<T> {
  const failed: T[] = [];
  let waited = false;
  let last = 'Could not copy the workspace: no device to copy it from';
  for (;;) {
    let source = await next(failed.length && !waited ? o.waitMs : 0);
    if (failed.length && !source) waited = true;
    const again = !source;
    if (!source) {
      source = failed.shift() ?? null;
      if (source) await new Promise((r) => setTimeout(r, o.pauseMs ?? 1000));
    }
    if (!source) throw new Error(last);
    const why = await copy(source);
    if (why === null) return source;
    last = why;
    if (!again) failed.push(source);
    o.log(`${why}; trying another device${again ? '' : `, or ${source.from} again`}`);
  }
}

/**
 * Why a first copy a device offered is not to be taken (0099; a member's since 0970), or null: judged as work coming in
 * from that device (what no one known signed is its person's; a server's, refused), from what the link's maker had
 * (a member's that does not hold that: whole, 1060), its files at the tip holding a
 * change refused (one kept out since, by a merge, holds nothing of it); or naming policy it did not send. A join waits
 * for no commit (1000, A1): work of someone taken out that only a commit the copy lacks could show to be from before
 * is not taken from this device either, as it may be from after, but said as such: the copy may be taken once it comes.
 */
export async function firstCopyRefused(git: Repository, node: Pick<PeerNode, 'identity' | 'ws'>, tip: string, device: string, link: ReturnType<typeof decodeLink>, o: { server: boolean }): Promise<string | null> {
  // What the link's maker had, signed in the link: taken as it is (what came before it is the workspace's own history,
  // signed or not); only what came after it is the device's to answer for. No such commit in the copy: not taken. A
  // link that says none (from before links said their tip): a server's copy not taken; a member's judged whole.
  const vouched = !!link.tip && linkSigned(link);
  if (!vouched && o.server) return 'no history its link’s maker vouched for (the link is from before servers let people in: ask for a new one)';
  // A copy that does not hold that commit: a server's is not taken; a member's device is only behind the link's
  // maker, as any device may be, and its copy is judged whole, as theirs (1060: refused outright, the joiner started
  // with nothing where one device was on).
  const behind = vouched && !(await git.isAncestor(link.tip!, tip));
  if (behind && o.server) return STALE;
  const id = node.identity;
  const records = await id.records();
  const policy = await id.policy(records);
  const people = await id.people();
  const byKey = new Map(people.flatMap((p) => p.keys.map((k) => [k, p.key] as const)));
  const names = new Map(people.map((p) => [p.key, p.name]));
  const known = new Set(records.filter((r) => r.kind === 'policy').map((r) => r.subject));
  const from = await id.whoIs(device);
  const head = await git.commitAt(tip);
  if (!head) return 'no history';
  // Each commit counted as its signer's only where it was made in this workspace (0975: the gate's madeHere), by the
  // operations here: every one is this workspace's (its records are), whole or not yet.
  const ws = node.ws;
  const base = vouched && !behind ? link.tip! : null;
  const ctx: GateContext = { policy, known, workspace: ws.id, servers: await id.everServers(records), cutKeys: await id.cutKeys(), from, personOf: (k) => byKey.get(k) ?? null, nameOf: (p) => names.get(p) ?? null };
  const g = await gate(git, base, head, ctx);
  if (g.waitFor.length) return 'commits naming policy it did not send';
  const blob = (commit: string, path: string) => git.objectAt(commit, path);
  for (const r of g.refused) {
    // As the refused change left it, made or taken away: still so at the tip.
    if ((await blob(head, r.path)) !== (await blob(r.commit, r.path))) continue;
    if (await restsOnAbsent(git, r.commit, base, ctx)) return `${r.path} as someone since taken out left it, and does not hold yet what says whether that still counts (try again in a while)`;
    return `${r.path} as a change no one who may made`;
  }
  return null;
}

/** Whom the copy is for (DeviceFor), as a join's (JoinOptions). */
/**
 * A copy from a workspace's servers (0789): `list`, else the devices its records say are its servers; the first to let
 * this one in copied from. One sealed to its servers (0757) only where `sealedToo` (nothing else to copy it from), its
 * history then to come from the sealed packs; else, as where there is no server, Unreached at once.
 */
export interface ServersToCopyFrom {
  sealedToo: boolean;
  /** Its servers, with where each takes TCP connections where known (your workspaces' entry): dialled there too. */
  list?: { key: string; name: string; tcp?: string[] }[];
}

export interface CopyOptions extends Partial<Omit<DeviceFor, 'keys'>>, Pick<DeviceFor, 'keys'> {
  /** The workspace's branches by sealed packs alone (0757, a test's: NodeOptions.branchesSealedOnly). */
  branchesSealedOnly?: boolean;
  /** Where the workspace goes: a folder that is empty or does not exist. */
  dir: string;
  /**
   * The workspace, as a device in it on this computer knows it (0170): its id,
   * secret, what it was forked from, its genesis, the branch it is on, and its
   * records (each signed in itself, every member's to hold).
   */
  workspace: PortableWorkspace;
  /** The device to copy from: its key, its name, and where it takes TCP connections (`host:port`), if it does. */
  from: { key: string; name: string; tcp?: string };
  /**
   * Other devices it may be copied from as well (0376: the other computers of yours that hold it): the first of `from`
   * and these to let this one in is the one copied from.
   */
  also?: { key: string; name: string }[];
  /** From its servers instead of `from` and `also` (0789). */
  servers?: ServersToCopyFrom;
  /** What this device is called. */
  name?: string;
  bootstrap?: PeerOptions['bootstrap'];
  relays?: string[];
  lan?: boolean;
  maxFetchBytes?: number;
  /**
   * Dial this computer's own addresses where another device's word names them (NodeOptions.dialThisComputer, 0977):
   * tests, and a server and a device on one computer. Refused otherwise.
   */
  dialThisComputer?: boolean;
  /**
   * `from` is a device on this computer, its `tcp` this computer's own word (0170: a server device's copy from the
   * server it is on): dialled even at this computer's own address (NodeOptions.ownHints, 0977).
   */
  fromHere?: boolean;
  /**
   * How long to wait for the device copied from to let this one in. Default 2 minutes. Only the wait: once let in,
   * the copy has its 2 minutes from the start to fetch (COPY_MS), however short this (0445: shortened where a backup
   * is there to fall back on).
   */
  timeoutMs?: number;
  log?: (m: string) => void;
  /** How it is going, as a join says it (JoinProgress): looking, being let in, then copying, with git's word on how far. */
  progress?: (p: JoinProgress) => void;
  keep?: boolean;
  deviceKey?: SecretPair;
  /** Where the device's one key is kept (1040, NodeOptions.deviceKeyFrom). */
  deviceKeyFrom?: string;
  /** Given up on once this says so (its hub closing, 0613 M7), as a join is (JoinOptions.signal). */
  signal?: AbortSignal;
  /**
   * Its git folder kept beside the new folder, not in it (0700): called once the repository is made, before anything
   * else is in it or holds it. Not for a join in place.
   */
  apart?: (dir: string) => Promise<void>;
  /** The device's setting for past versions (0756), as the hub keeps it: what the first fetch leaves out. Default: kept. */
  pastVersions?: PastVersionsSetting;
}

/**
 * A copy of a workspace for another computer of a person already in it (0170: a
 * server device, their computer on a server), from a device of the workspace on the same
 * computer, which tells it the workspace's id, secret and records. No invite
 * link: the device is in as its person is (0072), once its key is said to be
 * theirs. What it is sent is what any device of theirs is sent, as the device it
 * copies from decides (Policy.mayRead): the workspace's own branch and the spaces
 * its person reads. Its first copy is taken as it comes: the device copied from
 * is the server the server device is on, which could serve the server device anything in any case.
 */
export async function copyFromDevice(o: CopyOptions): Promise<Joined> {
  const dir = resolve(o.dir);
  const log = o.log ?? (() => undefined);
  // On the workspace's branch from the first: a sealed workspace's copy from a server may have none yet (below).
  const { git, stateDir } = await newCopyAt(dir, { ...o, doing: 'copy', branch: o.workspace.branch });
  const node = new PeerNode({
    dir, git, stateDir, bootstrap: o.bootstrap, relays: o.relays, lan: o.lan, branch: async () => o.workspace.branch, log, copying: true,
    ...(o.branchesSealedOnly ? { branchesSealedOnly: true } : {}),
    ...(o.dialThisComputer ? { dialThisComputer: true } : {}),
    ...(o.fromHere && o.from.tcp && !o.servers ? { ownHints: [`${o.from.key}@${o.from.tcp}`] } : {}),
    ...deviceFor(o, o.keys),
    ...(o.deviceKeyFrom ? { deviceKeyFrom: o.deviceKeyFrom } : {}),
    ...(o.maxFetchBytes ? { maxFetchBytes: o.maxFetchBytes } : {}),
    ...(o.pastVersions ? { pastVersions: o.pastVersions } : {}),
  });
  const { branch, records } = o.workspace;
  await isCopyOf(node.identity, o.workspace, o.name);
  // The devices it may be copied from: `from`, then the others (0376), each a remote of its own; or its servers, as its
  // records name them (0789).
  let candidates: { key: string; name: string; tcp?: string | string[] }[] = [o.from, ...(o.also ?? []).filter((d) => d.key !== o.from.key)];
  if (o.servers) {
    await node.identity.takeRecords(records);
    const policy = await node.identity.policy();
    const servers = o.servers.list ?? [...(await node.identity.devices()).in].filter(([, d]) => policy.isServer(d.person)).map(([key, d]) => ({ key, name: d.name || 'its server' }));
    const why = !servers.length ? 'No server holds it, as far as its records say' : policy.sealed && !o.servers.sealedToo ? 'Its servers carry it sealed' : null;
    if (why) {
      await node.close();
      throw new Unreached(why);
    }
    candidates = servers;
  }
  for (const d of candidates) await node.identity.addRemote(d.key, d.name);
  if (!o.servers) await node.identity.takeRecords(records);
  // Where the device copied from takes connections: dialled there, whatever the DHT says.
  // Its servers too, where the entry says (0789): a phone on a mobile network may not find them by the DHT in time.
  const tcp: Record<string, string[]> = {};
  for (const d of candidates) {
    const at = (Array.isArray(d.tcp) ? d.tcp : d.tcp ? [d.tcp] : []).filter((a) => parseAddress(a)).slice(0, 4);
    if (at.length) tcp[d.key] = at;
  }
  if (Object.keys(tcp).length) await writeAtomic(inState(stateDir, 'hints.json'), JSON.stringify({ tcp, relays: [], seen: {} }), { mode: 0o600 });
  const names = candidates.map((d) => d.name).join(' or ');
  const asking = o.servers ? { servers: names } : {};
  const tell = eachOnce((p) => o.progress?.(p));
  // While waiting to be let in: whether one of them has connected yet (one of them, not another of the workspace's
  // devices, a server say, which it is not copied from: 0782), and what is known of the network.
  const wanted = new Set(candidates.map((d) => d.key));
  const watch = setInterval(() => tell({ step: [...node.links.keys()].some((k) => wanted.has(k)) ? 'letting-in' : 'looking', slowNetwork: node.slowNetwork, ...asking }), 500);
  let kept = false;
  let letGo = () => undefined as void;
  try {
    tell({ step: 'looking', slowNetwork: false, ...asking });
    const waiting = new Set(candidates.map((d) => d.key));
    const accepted = new Promise<{ remote: string; name: string }>((resolveAccepted, reject) => {
      const timer = setTimeout(() => reject(new Unreached(`Could not reach ${names} to copy the workspace from`)), o.timeoutMs ?? COPY_MS);
      letGo = stopOn(o.signal, node, (e) => {
        clearTimeout(timer);
        reject(e);
      });
      node.events.accepted = (link) => {
        if (!waiting.has(link.key) || !link.remote) return;
        clearTimeout(timer);
        resolveAccepted({ remote: link.remote, name: candidates.find((d) => d.key === link.key)!.name });
      };
      node.events.refused = (link, reason) => {
        // Of several, one refusing leaves the others to try; with one, or the last, the copy stops.
        waiting.delete(link.key);
        if (candidates.length > 1 && waiting.size) return;
        clearTimeout(timer);
        reject(new Error(`Could not copy the workspace: ${reason}`));
      };
    });
    // The fetch's deadline is not the wait's: a device that let this one in just within a short wait (0445) may
    // still be weighing its vouch, and is given the copy's whole time to serve git.
    const until = Date.now() + Math.max(o.timeoutMs ?? COPY_MS, COPY_MS);
    // Stopped while the node starts: said when it is waited for.
    accepted.catch(() => undefined);
    await node.start(false);
    const { remote, name: fromName } = await accepted;
    clearInterval(watch);
    node.events = {};
    tell({ step: 'copying', slowNetwork: node.slowNetwork, from: fromName });
    // Given a progress to say, a fetch is stopped only once it has said nothing for a while, not after a set time: a large
    // workspace over a slow connection takes as long as it takes.
    const copying = howFar(fromName, log, (copied) => tell({ step: 'copying', slowNetwork: node.slowNetwork, from: fromName, copied }));
    // Its hello taken here is not this one's taken there: the other may still be weighing what shows this device is
    // its person's (its key, their vouch), and serves no git until then. Asked again, a while.
    for (let tries = 1; !(await node.fetch(remote, { progress: copying })); tries++) {
      stopIf(o.signal);
      if (Date.now() > until || tries >= 30) throw new Error(`Could not copy the workspace from ${fromName}. See the log for why.`);
      await new Promise((r) => setTimeout(r, 1000));
    }
    stopIf(o.signal);
    // From a server of a sealed workspace, which holds none of its history in the clear (0757): no branch fetched. The
    // copy starts empty, on its branch, and its node brings the history in from the everyone-space's sealed packs, the
    // server carrying them, once a member's device has sealed its key for this one (spaceKeyring.ts). Only kept.
    let sealedWait = false;
    if (o.keep && !(await git.commitAt(`refs/remotes/${remote}/${branch}`)) && (await node.identity.policy()).sealed) {
      log(`copied: ${dir} on ${branch}, from ${fromName}, which carries the workspace sealed: its history comes from the sealed packs`);
      // Nothing written in it until some of its history is here (0846), as a join's.
      await awaitHistory(stateDir);
      sealedWait = true;
    } else {
      await git.checkoutBranch(branch, `refs/remotes/${remote}/${branch}`);
      log(`copied: ${dir} on ${branch}, from ${fromName}`);
    }
    kept = !!o.keep;
    if (kept) node.setMaxFetchBytes(2 * 1024 ** 3);
    return { dir, branch, inviter: remote, ...(kept ? { node } : {}), ...(sealedWait ? { sealedWait: true } : {}) };
  } finally {
    clearInterval(watch);
    letGo();
    if (!kept) await node.close();
  }
}

/** How long a copy from a device has (copyFromDevice): to be let in, by default, and to fetch, from its start. */
const COPY_MS = 120_000;

/**
 * Whether a device's turning a join away will stand however often it is tried (LinkRefused.lasting): the link itself
 * refused (used, revoked, expired, its maker out). Not where the device could not say yet (its policy not here), nor
 * where the two run Kuraas that do not sync, which an update mends: a join cut short is gone on with through those.
 */
export const refusalLasts = (code: RefusalCode | undefined): boolean => code !== 'awaited' && code !== 'older';

/** None of the devices a copy could come from answered in time (copyFromDevice): not one that refused. */
export class Unreached extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'Unreached';
  }
}

export interface BackupCopyOptions {
  /** Where the workspace goes: a folder that is empty or does not exist. */
  dir: string;
  /** The workspace, as your settings list it (0376): its id, secret, genesis, branch and records. */
  workspace: CopyOptions['workspace'];
  /** Its personal backups, as your settings keep them (0422): each tried in turn until one has its branch. */
  backups: { name: string; url: string }[];
  /** The sign-in for an address's site (0285, 0440): the token you gave Kuraa for it, here or on another computer of yours. */
  login?: (url: string) => Promise<Login | null>;
  /** Where a token for a site is added, said where the site asks for one (syncGit.ts). */
  tokensAt?: TokensAt;
  /** Environment for git talking to the site: never a prompt (git.ts, NON_INTERACTIVE). */
  env?: Record<string, string>;
  /** What this device is called. */
  name?: string;
  deviceKey?: SecretPair;
  /** Where the device's one key is kept (1040, NodeOptions.deviceKeyFrom). */
  deviceKeyFrom?: string;
  /** Whose device it is: their identity's file, for where the key's secret is kept (storedKeys.ts). */
  personFile?: string;
  /** How long one fetch may take. Default 30 minutes: a first copy may be large. */
  timeoutMs?: number;
  log?: (m: string) => void;
  /** Given up on once this says so (its hub closing, 0613 M7): before each backup is fetched from, and after. */
  signal?: AbortSignal;
  /**
   * Its git folder kept beside the new folder, not in it (0700): called once the repository is made, before anything
   * else is in it or holds it. Not for a join in place.
   */
  apart?: (dir: string) => Promise<void>;
}

/**
 * A copy of a workspace from one of your personal backups (0445), where no computer of yours that holds it answers:
 * the workspace made from its entry in your settings (its id, secret, genesis and records, as copyFromDevice makes it),
 * its history fetched from the backup and its branch checked out. The backup's remote is kept, marked as the backup's,
 * so the workspace's host goes on syncing with it. What only some may read (its spaces, 0066) is in no backup: it comes
 * from the first device of the workspace met. Taken as it comes, as a backup's work is taken as your own device's (0115).
 */
export async function copyFromBackup(o: BackupCopyOptions): Promise<{ dir: string; branch: string; from: string }> {
  const dir = resolve(o.dir);
  const log = o.log ?? (() => undefined);
  if (!o.backups.length) throw new Error('This workspace has no backup to copy it from');
  const { git, stateDir } = await newCopyAt(dir, { ...o, keys: { file: o.personFile ?? null }, doing: 'copy' });
  const identity = new Identity(git, stateDir);
  const { branch, records } = o.workspace;
  await isCopyOf(identity, o.workspace, o.name);
  await identity.takeRecords(records);
  const sync = syncGitOf(git, o.login, false, o.tokensAt);
  const why: string[] = [];
  for (const b of o.backups) {
    stopIf(o.signal);
    const remote = b.name;
    await git.addRemote(remote, b.url);
    // The backup's (backups.ts): its host syncs with it, and takes the remote away with it.
    await git.setSetting(`remote.${remote}.kuraaonline`, 'true');
    const f = await sync.fetch(remote, [`+refs/heads/*:refs/remotes/${remote}/*`], { timeoutMs: o.timeoutMs ?? 30 * 60_000, ...(o.env ? { env: o.env } : {}) });
    stopIf(o.signal);
    const tip = f.ok ? (await git.refs(`refs/remotes/${remote}/`)).find((r) => r.name === `refs/remotes/${remote}/${branch}`) : undefined;
    if (tip) {
      await git.checkoutBranch(branch, `refs/remotes/${remote}/${branch}`);
      log(`copied: ${dir} on ${branch}, from the backup ${remote}`);
      return { dir, branch, from: b.url };
    }
    why.push(f.ok ? `${b.url} has no ${branch} branch` : `${b.url}: ${f.said.trim().split('\n').slice(-2).join(' ')}`);
    log(`not copied from the backup ${remote}: ${why.at(-1)}`);
  }
  throw new Error(`Could not copy the workspace from its backup: ${why.join('; ')}`);
}

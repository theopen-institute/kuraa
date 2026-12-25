// Joining by invite link and staying connected, and a shared room with a third device (peers-setup.ts, 0684).
import { describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type RunningHost } from './kuraa-host.js';
import type { PeerNode } from '../src/peers/node.js';
import { PeerLink } from '../src/peers/link.js';
import { digestOf } from '../src/peers/gossip.js';
import type { JoinProgress } from '../src/peers/join.js';
import { ADA, BO, NOTES, SLOW, api, connect, deviceOfSomeone, dirs, file, follow, git, head, hosts, insertAt, inviteFrom, joinWorkspace, pair, personFor, repo, start, testnet, until } from './peers-setup.js';
import { decodeLink } from '../src/peers/invite.js';

describe('joining, and staying connected', () => {
  it('go on with the connection the join made: the device that let it in sees it once, and it is online at once', async () => {
    const dirA = repo();
    const a = await start(dirA);
    const invitation = await inviteFrom(a);
    // Each time Ada's device lets a device in, it is a new connection.
    const events = a.host.peers!.node.events;
    const was = events.accepted!;
    const accepted: string[] = [];
    events.accepted = (link) => {
      accepted.push(link.key);
      was(link);
    };
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
    dirs.push(parent);
    const dirB = join(parent, 'notes');
    const steps: JoinProgress['step'][] = [];
    const joined = await joinWorkspace({ dir: dirB, invitation, name: 'bee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, keep: true, progress: (p) => steps.push(p.step) });
    expect(steps[0]).toBe('looking');
    expect(steps.at(-1)).toBe('copying');
    const node = joined.node!;
    // Still connected, as the join left it.
    expect([...node.links.values()].some((l) => l.accepted && !l.closed)).toBe(true);
    git(dirB, 'config', 'user.name', 'Bo');
    git(dirB, 'config', 'user.email', 'bo@example.org');
    const b = await start(dirB, { node });
    expect(b.host.peers!.node).toBe(node);
    // Online again in a moment, not a join's wait: going on as a member, it is under its key of the week on the DHT (0677),
    // so the connection the join made through it is made again as the two dial each other. Polled, not read at once: how
    // soon that is depends on the machine (a busy one had not let it in yet when asked).
    const online = async () => (await b.host.peers!.status()).devices.find((d) => d.key === a.host.peers!.node.myKey)?.online === true;
    await until(online, 5000, 'Ada’s device online to bee, once it goes on as a member');
    // It now says how it merges (the join's hello did not), so neither takes the other for another version.
    await until(() => !a.host.peers!.node.mergesDiffer(node.myKey), 5000, 'Ada’s device knows how bee merges');
    // A full device: its work reaches Ada's, and Ada's reaches it.
    await api(b, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'from-bee.md', content: '# Bee\n' }) });
    await until(() => existsSync(join(dirA, 'from-bee.md')), 15_000, 'bee’s work on Ada’s device');
    await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'from-ada.md', content: '# Ada\n' }) });
    await until(() => existsSync(join(dirB, 'from-ada.md')), 15_000, 'Ada’s work on bee');
    // Let in on the connection the join made; once more at most where that was a DHT one: a device that has joined goes
    // on under its key of the week (0677), its DHT connections made again (on the local network, never connected anew).
    expect(accepted.filter((k) => k === node.myKey).length).toBeLessThanOrEqual(2);
  });

  it('a copy that began a history of its own before the workspace’s came carries its work onto it, and the device that let it in takes none of it apart (0846)', async () => {
    const dirA = repo();
    const a = await start(dirA);
    const invitation = await inviteFrom(a);
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
    dirs.push(parent);
    const dirB = join(parent, 'notes');
    await joinWorkspace({ dir: dirB, invitation, name: 'bee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW });
    git(dirB, 'config', 'user.name', 'Bo');
    git(dirB, 'config', 'user.email', 'bo@example.org');
    // As an older Kuraa left a copy none of whose history came, written in: a history of its own.
    const workspace = head(dirA);
    git(dirB, 'checkout', '-q', '--orphan', 'apart');
    git(dirB, 'rm', '-rqf', '.');
    writeFileSync(join(dirB, 'visit.md'), '# Visit\n');
    writeFileSync(join(dirB, 'notes.md'), '# My notes\n');
    git(dirB, 'add', '-A');
    git(dirB, 'commit', '-q', '-m', 'Bo, apart');
    git(dirB, 'branch', '-M', 'apart', 'main');
    const own = head(dirB);
    await start(dirB);
    const has = (dir: string, c: string) => {
      try {
        git(dir, 'merge-base', '--is-ancestor', c, 'HEAD');
        return true;
      } catch {
        return false;
      }
    };
    // Bo's device: the workspace's history, his work carried onto it, his notes beside the workspace's.
    await until(() => has(dirB, workspace) && has(dirB, own), 30_000, 'Bo’s work carried onto the workspace’s history');
    expect(file(dirB)).toBe(NOTES);
    expect(readFileSync(join(dirB, 'visit.md'), 'utf8')).toBe('# Visit\n');
    // Named by the copy's tip as it was carried (its host may have committed on it as it started).
    const besides = readdirSync(dirB).filter((f) => /^notes\.conflict-[0-9a-f]{7}\.md$/.test(f));
    expect(besides).toHaveLength(1);
    expect(readFileSync(join(dirB, besides[0]!), 'utf8')).toBe('# My notes\n');
    // Ada's: none of it merged apart, then all of it, as Bo's device carried it: one merge, Bo's.
    await until(() => head(dirA) === head(dirB), 30_000, 'Ada’s device at Bo’s');
    expect(file(dirA)).toBe(NOTES);
    expect(existsSync(join(dirA, 'visit.md'))).toBe(true);
    expect(git(dirA, 'rev-list', '--count', '--merges', `${workspace}..HEAD`)).toBe('1');
  });

  it('Health says a device not in step, its history having none in common with the workspace’s, until it has carried its work onto it (0962)', async () => {
    const dirA = repo();
    const a = await start(dirA);
    const invitation = await inviteFrom(a);
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
    dirs.push(parent);
    const dirB = join(parent, 'notes');
    await joinWorkspace({ dir: dirB, invitation, name: 'bee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW });
    git(dirB, 'config', 'user.name', 'Bo');
    git(dirB, 'config', 'user.email', 'bo@example.org');
    const apart = async (h: RunningHost) => ((await (await api(h, '/api/health')).json()) as { apart?: { name: string; person: string | null; server: boolean; older: boolean }[] }).apart;
    // All in step: nothing to say.
    expect(await apart(a)).toEqual([]);
    // Bo's copy with a history of its own, as in the test above; Ada's device away while his starts.
    await a.close();
    git(dirB, 'checkout', '-q', '--orphan', 'apart');
    git(dirB, 'rm', '-rqf', '.');
    writeFileSync(join(dirB, 'visit.md'), '# Visit\n');
    git(dirB, 'add', '-A');
    git(dirB, 'commit', '-q', '-m', 'Bo, apart');
    git(dirB, 'branch', '-M', 'apart', 'main');
    const own = head(dirB);
    const b = await start(dirB);
    // His device does not carry its work yet (it would at once, here: held back, as one that has not the history to carry onto).
    const sync = (b.host.peers as unknown as { sync: { apart?: () => Promise<boolean> } }).sync;
    sync.apart = async () => false;
    // Ada's device, back: his history has none of the workspace's, so none of it is brought in, and Health says which device.
    const a2 = await start(dirA);
    await until(async () => ((await apart(a2)) ?? []).length > 0, 30_000, 'Ada’s Health says bee is not in step');
    const bee = [{ name: 'bee', person: 'Bo', server: false, older: false, yours: false }];
    expect(await apart(a2)).toEqual(bee);
    // His sealed packs, behind what his device itself says, bring a commit of his from before, held here: not in step by that.
    const bringing = (a2.host.peers as unknown as { sync: { bringBranch(branch: string, oid: string, from: { key: string; name: string; link: null; packs: true }, forwardOnly: boolean): Promise<boolean> } }).sync;
    await bringing.bringBranch('main', head(dirA), { key: b.host.peers!.node.myKey, name: 'bee’s sealed packs', link: null, packs: true }, false);
    expect(await apart(a2)).toEqual(bee);
    expect(existsSync(join(dirA, 'visit.md'))).toBe(false);
    // His device carries its work onto the workspace's once it may (its next sync, as Ada's work comes): in step again, and nothing said.
    delete sync.apart;
    await api(a2, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'from-ada.md', content: '# Ada\n' }) });
    // Waited for in Ada's history, not as a file there: the files are written before the branch moves to the commit.
    const held = () => {
      try {
        return git(dirA, 'merge-base', '--is-ancestor', own, 'HEAD') === '';
      } catch {
        return false;
      }
    };
    await until(held, 30_000, 'Bo’s work, carried, in Ada’s history');
    expect(existsSync(join(dirA, 'visit.md'))).toBe(true);
    expect(await apart(a2)).toEqual([]);
  });

  /** Ada's device, and bee's joined to it, both online. */
  async function joinedPair(o: { dialMs?: number; lookupsMs?: number[] } = {}) {
    const dirA = repo();
    const a = await start(dirA, o);
    const invitation = await inviteFrom(a);
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
    dirs.push(parent);
    const joined = await joinWorkspace({ dir: join(parent, 'notes'), invitation, name: 'bee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, keep: true });
    const b = await start(join(parent, 'notes'), { node: joined.node });
    await until(async () => (await a.host.peers!.status()).devices.some((d) => d.name === 'bee' && d.online), 10_000, 'bee online on Ada’s device');
    return { a, b };
  }

  /** Watch a node's swarm: whom it dials, and lets be. */
  function watchSwarm(node: PeerNode) {
    const swarm = (node as unknown as { transport: { swarm: { joinPeer(key: Buffer): void; leavePeer(key: Buffer): void } } }).transport.swarm;
    const dial = swarm.joinPeer.bind(swarm);
    const leave = swarm.leavePeer.bind(swarm);
    const seen = { dialled: [] as string[], left: [] as string[] };
    swarm.joinPeer = (key) => {
      seen.dialled.push(key.toString('hex'));
      dial(key);
    };
    swarm.leavePeer = (key) => {
      seen.left.push(key.toString('hex'));
      leave(key);
    };
    return seen;
  }

  it('tell each other whom they are connected to: a device reached through another is online through it, and of two, the lower key dials', async () => {
    const { a, b } = await joinedPair({ dialMs: 300 });
    const node = a.host.peers!.node;
    const bee = b.host.peers!.node.myKey;
    // Two devices of people in the workspace that Ada's device cannot reach: one with a key above its own, one below.
    // (Ada's host may be writing .git/config at the same moment: git.ts waits its turn.)
    const above = await deviceOfSomeone(a, 'above', { above: node.myKey });
    const below = await deviceOfSomeone(a, 'below', { below: node.myKey });
    const seen = watchSwarm(node);
    // Bee says it is connected to both.
    await new Promise((r) => setTimeout(r, 400));
    b.host.peers!.node.links.get(node.myKey)!.send({ type: 'present', keys: [above, below] });
    await until(async () => (await a.host.peers!.status()).devices.find((d) => d.name === 'above')?.through.length === 1, 5000, 'above online through bee');
    const devices = (await a.host.peers!.status()).devices;
    expect(devices.find((d) => d.name === 'above')).toMatchObject({ online: false, through: [bee] });
    expect(devices.find((d) => d.name === 'below')).toMatchObject({ online: false, through: [bee] });
    expect(devices.find((d) => d.name === 'bee')).toMatchObject({ online: true, through: [] });
    // Ada's device dials the one above it, for a while, then lets it be; the one below dials Ada's. Each under its keys
    // of the week (0677), as members are on the DHT.
    const dhtKeysOf = (k: string) => (node as unknown as { transport: { dhtKeysOf(device: string): string[] } }).transport.dhtKeysOf(k);
    expect(dhtKeysOf(above)).not.toContain(above);
    expect(seen.dialled).toEqual(expect.arrayContaining(dhtKeysOf(above)));
    expect(seen.dialled.filter((k) => dhtKeysOf(below).includes(k) || k === below)).toEqual([]);
    await until(() => dhtKeysOf(above).every((k) => seen.left.includes(k)), 3000, 'above let be');
    // Bee no longer connected to them: no longer online through it.
    b.host.peers!.node.links.get(node.myKey)!.send({ type: 'present', keys: [] });
    await until(async () => (await a.host.peers!.status()).devices.find((d) => d.name === 'above')?.through.length === 0, 5000, 'above offline');
  });

  it('look the workspace up again while a device is missing, less and less often, then at the last interval, and not while every device is here', async () => {
    const { a, b } = await joinedPair({ lookupsMs: [50, 100, 200, 1500] });
    const node = a.host.peers!.node;
    // Each lookup looks up every topic it is on as a client: this week's and last week's.
    const topics = [...(node as unknown as { transport: { discoveries: Map<string, { d: { refresh(): Promise<void> }; client: boolean }> } }).transport.discoveries.values()].filter((t) => t.client);
    expect(topics).toHaveLength(2);
    let refreshes = 0;
    for (const { d } of topics) {
      const refresh = d.refresh.bind(d);
      d.refresh = () => {
        refreshes++;
        return refresh();
      };
    }
    const lookups = () => refreshes / topics.length;
    // Everyone here: the schedule starts (as after a network change) and finds nothing to look for.
    (node as unknown as { lookAgain(): void }).lookAgain();
    await new Promise((r) => setTimeout(r, 600));
    expect(lookups()).toBe(0);
    // Bee goes: looked up in a moment (0985), then three times more, as the schedule says from its start; then at the last
    // interval, for as long as it is missing (0071).
    await b.close();
    hosts.splice(hosts.indexOf(b), 1);
    await until(() => lookups() === 4, 5000, 'four lookups');
    await new Promise((r) => setTimeout(r, 600));
    expect(lookups()).toBe(4);
    await until(() => lookups() === 5, 5000, 'a fifth lookup');
    await until(() => lookups() === 6, 5000, 'and a sixth, as long after');
  });

  it('let go of each other while one is in the background (a phone), and sync again once it is back (0291)', async () => {
    const { a, b, dirA, dirB } = await pair();
    const online = async (h: RunningHost) => (await h.host.peers!.status()).devices.some((d) => d.online);
    // Bee goes to the background: its links closed, its swarm and DHT node suspended; Ada's device sees it go.
    await b.host.peers!.node.suspend();
    await until(async () => !(await online(a)), 15_000, 'bee offline on Ada’s device');
    // Work done meanwhile on each stays where it was done.
    await api(b, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'while-away.md', content: '# Away\n' }) });
    await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'while-here.md', content: '# Here\n' }) });
    await new Promise((r) => setTimeout(r, 1000));
    expect(existsSync(join(dirA, 'while-away.md'))).toBe(false);
    expect(existsSync(join(dirB, 'while-here.md'))).toBe(false);
    // Back: both online again, and each has the other's work.
    await b.host.peers!.node.resume();
    await until(async () => (await online(a)) && (await online(b)), 20_000, 'both online again');
    await until(() => existsSync(join(dirA, 'while-away.md')) && existsSync(join(dirB, 'while-here.md')), 15_000, 'each one’s work on the other');
    await until(() => head(dirA) === head(dirB), 15_000, 'the same commit on both');
  });

  it('woken in the background for a round, is done only once each has the other’s work (0327)', async () => {
    const { a, b, dirA, dirB } = await pair();
    await b.host.peers!.node.suspend();
    await api(b, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'while-away.md', content: '# Away\n' }) });
    await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'while-here.md', content: '# Here\n' }) });
    await b.host.serial((turn) => b.host.commitAll(turn));
    await a.host.serial((turn) => a.host.commitAll(turn));
    // The round: Bee back, and waited on until it says it is done, with no waiting of the test's own after.
    await b.host.peers!.node.resume();
    const round = await b.host.peers!.node.settle(Date.now() + 30_000);
    expect(round).toMatchObject({ met: 1, settled: true });
    // Ada's device dialled again at once, not at the first lookup of the schedule (15 s on).
    expect(round.metMs).toBeLessThan(5000);
    expect(existsSync(join(dirA, 'while-away.md'))).toBe(true);
    expect(existsSync(join(dirB, 'while-here.md'))).toBe(true);
    expect(head(dirA)).toBe(head(dirB));
  });

  it('tells a device let in on a new connection of a commit made after its hello there went, before the device was let in', async () => {
    const { a, b, dirA, dirB } = await pair();
    const aNode = a.host.peers!.node as unknown as {
      hearing: { hello(link: PeerLink, h: unknown): Promise<void> };
      broadcastRefs(heads: Record<string, string>, data: Record<string, string>, refsSeq: number): Promise<void>;
    };
    const bNode = b.host.peers!.node;
    const dial = (key: string) => (bNode as unknown as { dial(key: string): void }).dial(key);
    const aKey = a.host.peers!.node.myKey;
    const bKey = bNode.myKey;
    // Connected once more first, so that each has all the other says on a new connection (records, the workspace's base):
    // what Ada's device would say again of itself as they come, its branches with it, is said by then, as between two
    // devices long in step (your settings' on two computers, 0376), where a commit's word lost was never said again.
    const was = a.host.peers!.node.links.get(bKey);
    bNode.links.get(aKey)!.close();
    dial(aKey);
    await until(() => { const l = a.host.peers!.node.links.get(bKey); return !!l && l !== was && l.accepted && !!bNode.links.get(aKey)?.accepted; }, 15_000, 'connected again');
    await until(async () => digestOf(await a.host.peers!.node.identity.records()) === digestOf(await bNode.identity.records()), 15_000, 'the same records on both');
    const first = a.host.peers!.node.links.get(bKey)!;
    // Ada's device takes Bee's hello on a new connection only when let: its own hello there has gone (heads and all).
    let letIn!: () => void;
    const held = new Promise<void>((r) => (letIn = r));
    let holding: PeerLink | null = null;
    const hello = aNode.hearing.hello.bind(aNode.hearing);
    aNode.hearing.hello = async (link, h) => {
      if (link !== first) {
        holding = link;
        await held;
      }
      return hello(link, h);
    };
    bNode.links.get(aKey)!.close();
    dial(aKey);
    await until(() => !!holding && a.host.peers!.node.links.get(bKey) === holding, 15_000, 'Bee’s hello on a new connection, held');
    // A commit meanwhile, its branches said to every device let in: not yet Bee, on this connection.
    let late: string | null = null;
    let said!: () => void;
    const broadcast = new Promise<void>((r) => (said = r));
    const broadcastRefs = aNode.broadcastRefs.bind(aNode);
    aNode.broadcastRefs = async (heads, data, refsSeq) => {
      await broadcastRefs(heads, data, refsSeq);
      if (late && Object.values(heads).includes(late)) said();
    };
    writeFileSync(join(dirA, 'late.md'), '# Late\n');
    late = await a.host.serial((turn) => a.host.commitPaths(turn, ['late.md'], 'Late'));
    await broadcast;
    expect(a.host.peers!.node.links.get(bKey)?.accepted).toBe(false);
    // Let in: told where Ada's branches are now, so it fetches the commit its hello there came before (before, it took
    // itself to be up to date with Ada's device, and waited for a next commit to hear of it).
    letIn();
    await until(() => head(dirB) === late, 15_000, 'the commit on Bee’s device');
  });
});

describe('a shared room and a third device', () => {
  it('takes a commit from a device not in the room into the room once', async () => {
    const { a, b, dirA, dirB } = await pair();
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-c-'));
    dirs.push(parent);
    const dirC = join(parent, 'notes');
    await joinWorkspace({ dir: dirC, invitation: await inviteFrom(a), name: 'cee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW });
    git(dirC, 'config', 'user.name', 'Cy');
    git(dirC, 'config', 'user.email', 'cy@example.org');
    // Cee edits apart (its host not running); Ada and Bo have the document open together.
    writeFileSync(join(dirC, 'notes.md'), NOTES.replace('We counted crabs.', 'We counted many crabs.'));
    git(dirC, 'commit', '-q', '-am', 'Cy, apart');
    let ada = await connect(a, ADA);
    let bo = await connect(b, BO);
    ada.write(insertAt(ada.read(), 'It rained', 'Ada: '));
    // Opened at once on both, the two may start a session each; one gives way to the other (0077): followed.
    await until(async () => {
      bo = await follow(bo, b, BO);
      return bo.read().textContent.includes('Ada: ');
    }, 15_000, 'the shared room');
    await start(dirC);
    const want = (t: string) => t.includes('We counted many crabs.') && t.includes('Ada: It rained');
    await until(async () => {
      ada = await follow(ada, a, ADA);
      bo = await follow(bo, b, BO);
      return want(ada.read().textContent) && want(bo.read().textContent);
    }, 25_000, 'Cy’s edit in the room');
    expect(ada.read().textContent.match(/many/g)).toHaveLength(1);
    expect(ada.read().eq(bo.read())).toBe(true);
    await until(() => want(file(dirA)) && file(dirA) === file(dirB) && file(dirB) === file(dirC) && head(dirA) === head(dirB) && head(dirB) === head(dirC), 25_000, 'all three the same');
    expect(file(dirA).match(/many/g)).toHaveLength(1);
  });
});

// 0970 (PA-2): a device's first history was taken from a member's device as it came. A join judged a server's copy
// only, and a copy waiting for its history (0846) took any member's unjudged: a person who may change little could so
// hand it files they may not change. Each judged now from the tip of the link it joined by.
describe('a first history from a member, judged from the link’s tip (0970)', () => {
  /**
   * Ada's device and Bo's: Bo an admin, who may let people in, but not change the notes (only Ada may); Ada's then
   * closed. Unsealed (0914): the history comes only as Bo's device has it plain, not from Ada's sealed log too, which
   * Bo's device carries.
   */
  const UNSEALED = { net: { unsealed: true } };
  async function boAlone(sealed = false): Promise<{ b: RunningHost; dirB: string }> {
    const { a, b, dirA, dirB } = sealed ? await pair() : await pair(UNSEALED, UNSEALED);
    await a.host.peers!.setRole((await personFor(dirB)).id, 'admin');
    await a.host.peers!.setRule('notes.md', [(await personFor(dirA)).id]);
    const ready = async () => (await b.host.peers!.people()).admin && ((await (await api(b, '/api/access?path=notes.md')).json()) as { canWrite: boolean }).canWrite === false;
    await until(ready, 20_000, 'Bo an admin who may not change the notes');
    await a.close();
    hosts.splice(hosts.indexOf(a), 1);
    return { b, dirB };
  }
  /** A commit on Bo's branch by plain git: unsigned, so his device's, so his. Its id. */
  const commitOnBo = (dirB: string, path: string, text: string, message: string) => {
    writeFileSync(join(dirB, path), text);
    git(dirB, 'add', '-A');
    git(dirB, 'commit', '-q', '-m', message);
    return head(dirB);
  };
  /** Joined by the link, into a new folder, with Bo's device the only one online. */
  async function joinBy(link: string): Promise<string> {
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-cee-'));
    dirs.push(parent);
    const dir = join(parent, 'notes');
    await joinWorkspace({ dir, invitation: link, name: 'cee', bootstrap: testnet.bootstrap as never, timeoutMs: 30_000 * SLOW });
    git(dir, 'config', 'user.name', 'Cy');
    git(dir, 'config', 'user.email', 'cy@example.org');
    return dir;
  }
  const hasHead = (dir: string) => {
    try {
      git(dir, 'rev-parse', '--verify', '-q', 'HEAD');
      return true;
    } catch {
      return false;
    }
  };
  const holds = (dir: string, c: string) => {
    try {
      git(dir, 'merge-base', '--is-ancestor', c, 'HEAD');
      return true;
    } catch {
      return false;
    }
  };
  /** Its host going on, synced with Bo's device until it has fetched what Bo's has (what it then brings in, or not). */
  async function goOn(dir: string, sealed = false): Promise<RunningHost> {
    const c = await start(dir, sealed ? {} : UNSEALED);
    await until(async () => {
      await c.host.syncNow();
      return git(dir, 'for-each-ref', 'refs/remotes/') !== '';
    }, 30_000 * SLOW, 'Bo’s branches fetched');
    await c.host.syncNow();
    return c;
  }

  it('a member’s copy after the tip holding a change its maker may not make is not taken at the join, nor brought in after', async () => {
    const { b, dirB } = await boAlone();
    const link = await b.host.peers!.inviteLink({ hours: 1, once: true });
    expect(decodeLink(link).tip).toBe(head(dirB));
    commitOnBo(dirB, 'notes.md', `${NOTES}\nBo’s, not his to write.\n`, 'Bo changes the notes');
    const dirC = await joinBy(link);
    // Not taken: nothing of it kept, and the copy waits for its history (0846).
    expect(git(dirC, 'for-each-ref', 'refs/remotes/')).toBe('');
    expect(hasHead(dirC)).toBe(false);
    // Its host goes on: what Bo's device offers, judged from the link's tip, is not brought in either.
    await goOn(dirC);
    expect(hasHead(dirC)).toBe(false);
    expect(existsSync(join(dirC, 'notes.md'))).toBe(false);
  }, 240_000 * SLOW);

  it('in a sealed workspace, the same copy is not taken at the join, and the history comes without Bo’s change', async () => {
    const { b, dirB } = await boAlone(true);
    const link = await b.host.peers!.inviteLink({ hours: 1, once: true });
    const tip = head(dirB);
    expect(decodeLink(link).tip).toBe(tip);
    commitOnBo(dirB, 'notes.md', `${NOTES}\nBo’s, not his to write.\n`, 'Bo changes the notes');
    const dirC = await joinBy(link);
    expect(git(dirC, 'for-each-ref', 'refs/remotes/')).toBe('');
    expect(hasHead(dirC)).toBe(false);
    // Its history comes, from Ada's sealed log that Bo's device carries, and Bo's: the notes as Ada's are.
    const c = await start(dirC);
    await until(async () => {
      await c.host.syncNow();
      return hasHead(dirC) && holds(dirC, tip) && git(dirC, 'for-each-ref', 'refs/remotes/') !== '';
    }, 30_000 * SLOW, 'the workspace’s history come');
    await c.host.syncNow();
    expect(file(dirC)).toBe(NOTES);
  }, 240_000 * SLOW);

  it('a member’s clean copy after the tip is taken at the join', async () => {
    const { b, dirB } = await boAlone();
    const link = await b.host.peers!.inviteLink({ hours: 1, once: true });
    const after = commitOnBo(dirB, 'bo.md', '# Bo\n', 'Bo adds his own');
    const dirC = await joinBy(link);
    expect(holds(dirC, after)).toBe(true);
    expect(readFileSync(join(dirC, 'bo.md'), 'utf8')).toBe('# Bo\n');
    expect(file(dirC)).toBe(NOTES);
  }, 240_000 * SLOW);

  it('a member’s history that does not hold the tip is not taken at the join, nor brought in after, until it holds it; then it comes in', async () => {
    const { b, dirB } = await boAlone();
    const before = head(dirB);
    const tip = commitOnBo(dirB, 'bo.md', '# Bo\n', 'Bo adds his own');
    const link = await b.host.peers!.inviteLink({ hours: 1, once: true });
    expect(decodeLink(link).tip).toBe(tip);
    // Bo's device back before it: its history no longer holds what the link's maker had.
    git(dirB, 'reset', '-q', '--hard', before);
    const dirC = await joinBy(link);
    expect(git(dirC, 'for-each-ref', 'refs/remotes/')).toBe('');
    expect(hasHead(dirC)).toBe(false);
    // Its host goes on: Bo's history, without the tip, not brought in.
    const c = await goOn(dirC);
    expect(hasHead(dirC)).toBe(false);
    // Bo's device at the tip again: its history holds it, and comes in.
    git(dirB, 'reset', '-q', '--hard', tip);
    await until(async () => {
      await b.host.syncNow();
      await c.host.syncNow();
      return hasHead(dirC) && holds(dirC, tip);
    }, 30_000 * SLOW, 'the history holding the tip brought in');
    expect(readFileSync(join(dirC, 'bo.md'), 'utf8')).toBe('# Bo\n');
    expect(file(dirC)).toBe(NOTES);
  }, 240_000 * SLOW);
});

// A room kept warm on one device while the other goes on (0075): sessions.test.ts (0077).

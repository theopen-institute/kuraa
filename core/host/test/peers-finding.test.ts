// Finding each other and what it costs (0050), weekly topics and keys (0677), another version of kuraa, reaching
// each other however the networks are (0053), the policy settled by the owner's checkpoints (0903; peers-setup.ts, 0684).
import { describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { createPerson, type Person } from '../src/peers/person.js';
import { type RunningHost } from './kuraa-host.js';
import { Identity } from '../src/peers/identity.js';
import { decodeLink, secretHashOf } from '../src/peers/invite.js';
import { topicsFor, weekOf, weeklyKeyPair } from '../src/peers/topics.js';
import { NOTES, SLOW, api, dirs, file, git, head, hosts, inviteFrom, joinWorkspace, pair, personFor, repo, signingKeys, start, swarmOf, testnet, until } from './peers-setup.js';

describe('finding each other, and what it costs (0050)', () => {
  /** DHT bootstrap servers that answer nothing: no internet, as far as the DHT goes. */
  const nowhere = [{ host: '127.0.0.1', port: 9 }];

  it('find each other on the local network with no DHT to reach: join, and sync', async () => {
    const dirA = repo();
    const a = await start(dirA, { bootstrap: nowhere });
    const invitation = await inviteFrom(a);
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-lan-'));
    dirs.push(parent);
    const dirB = join(parent, 'notes');
    await joinWorkspace({ dir: dirB, invitation, name: 'bee', bootstrap: nowhere as never, timeoutMs: 20_000 * SLOW });
    expect(file(dirB)).toBe(NOTES);
    const b = await start(dirB, { bootstrap: nowhere });
    await until(async () => (await a.host.peers!.status()).devices.some((d) => d.online) && (await b.host.peers!.status()).devices.some((d) => d.online), 15_000, 'both online');
    await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'from-ada.md', content: '# From Ada\n' }) });
    await until(() => { try { return readFileSync(join(dirB, 'from-ada.md'), 'utf8') === '# From Ada\n'; } catch { return false; } }, 15_000, 'Ada’s file on Bo’s device');
  });

  it('let go of the local network and the TCP listener in the background, and find each other there again once back (0360)', async () => {
    const dirA = repo();
    const a = await start(dirA, { bootstrap: nowhere });
    const invitation = await inviteFrom(a);
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-lan-'));
    dirs.push(parent);
    const dirB = join(parent, 'notes');
    await joinWorkspace({ dir: dirB, invitation, name: 'bee', bootstrap: nowhere as never, timeoutMs: 20_000 * SLOW });
    const b = await start(dirB, { bootstrap: nowhere });
    const online = async (h: RunningHost) => (await h.host.peers!.status()).devices.some((d) => d.online);
    await until(async () => (await online(a)) && (await online(b)), 15_000, 'both online');
    const local = () => (b.host.peers!.node as unknown as { transport: { local: { tcp: unknown; lan: unknown } } }).transport.local;
    expect(local().tcp).not.toBeNull();
    expect(local().lan).not.toBeNull();

    // Away: its listener's share and its socket on the local network let go of, as its links are.
    await b.host.peers!.node.suspend();
    expect(local().tcp).toBeNull();
    expect(local().lan).toBeNull();
    await until(async () => !(await online(a)), 15_000, 'bee offline on Ada’s device');
    await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'while-away.md', content: '# Away\n' }) });

    // Back: listening and said on the local network again, the only way the two can reach each other here; synced.
    await b.host.peers!.node.resume();
    expect(local().tcp).not.toBeNull();
    expect(local().lan).not.toBeNull();
    await until(async () => (await online(a)) && (await online(b)), 20_000, 'both online again');
    await until(() => existsSync(join(dirB, 'while-away.md')), 15_000, 'Ada’s work on Bo’s device');
  });

  it('carry no secret in a link: members announce its topic while it lets people in, and spent, a while to say so (0677), not once it has expired', async () => {
    const dirA = repo();
    const a = await start(dirA);
    const link = await a.host.peers!.inviteLink({ hours: 24, once: false });
    const l = decodeLink(link);
    const secret = git(dirA, 'config', 'kuraa.secret');
    expect(l.workspace).not.toHaveProperty('secret');
    expect(Buffer.from(link.slice('kuraa-invite:'.length), 'base64url').toString()).not.toContain(secret);
    const on = () => [...(a.host.peers!.node as unknown as { transport: { discoveries: Map<string, unknown> } }).transport.discoveries.keys()];
    expect(on()).toContain(l.topic);
    // The device joining gets the secret from the device that lets it in.
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
    dirs.push(parent);
    await joinWorkspace({ dir: join(parent, 'notes'), invitation: link, name: 'bee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW });
    expect(git(join(parent, 'notes'), 'config', 'kuraa.secret')).toBe(secret);
    // Revoked: still announced until it expires, so that whoever tries it is told it was revoked (0677).
    await a.host.peers!.revokeLink(l.id);
    await new Promise((r) => setTimeout(r, 500));
    expect(on()).toContain(l.topic);
    // Expired: not announced.
    const expired = decodeLink(await a.host.peers!.inviteLink({ hours: -1, once: false }));
    await new Promise((r) => setTimeout(r, 500));
    expect(on()).not.toContain(expired.topic);
  });

  it('make the secret anew when a device is removed: the members get it, the removed device does not', async () => {
    const { a, b, dirA, dirB } = await pair();
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-c-'));
    dirs.push(parent);
    const dirC = join(parent, 'notes');
    await joinWorkspace({ dir: dirC, invitation: await inviteFrom(a), name: 'cee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW });
    const c = await start(dirC);
    await until(async () => (await c.host.peers!.status()).devices.filter((d) => d.online).length === 2, 15_000, 'cee online with both');
    const old = git(dirA, 'config', 'kuraa.secret');
    await a.host.peers!.removeDevice(c.host.peers!.node.myKey);
    const now = git(dirA, 'config', 'kuraa.secret');
    expect(now).not.toBe(old);
    await until(() => git(dirB, 'config', 'kuraa.secret') === now, 15_000, 'Bo’s device has the new secret');
    // Cee learned it was removed, and nothing of the new secret.
    await until(() => !existsSync(join(dirC, '.git', 'kuraa', 'peer.json')), 15_000, 'cee told it was removed');
    expect(git(dirC, 'config', 'kuraa.secret')).toBe(old);
    expect(readFileSync(join(dirC, '.git', 'kuraa', 'records.json'), 'utf8')).not.toContain(now);
    // And Bo's device finds Ada's by the new secret's topics.
    const topics = (h: RunningHost) => [...(h.host.peers!.node as unknown as { transport: { discoveries: Map<string, { client: boolean }> } }).transport.discoveries].filter(([, t]) => t.client).map(([k]) => k).sort();
    await until(() => topics(b).join() === topics(a).join(), 5000, 'Bo’s device on the new topics');
    expect(topics(a)).toEqual(topicsFor(now).map((t) => t.toString('hex')).sort());
  });

  it('meet on the DHT under keys of the week only members work out, known by their device keys, and again under new ones with a new secret (0677)', async () => {
    const { a, b, dirA, dirB } = await pair({ net: { lan: false } }, { net: { lan: false } });
    const under = (h: RunningHost) => (swarmOf(h) as { keyPair: { publicKey: Buffer } }).keyPair.publicKey.toString('hex');
    const weekly = (h: RunningHost, secret: string) => weeklyKeyPair(secret, h.host.peers!.node.myKey, weekOf()).publicKey.toString('hex');
    const secret = git(dirA, 'config', 'kuraa.secret');
    expect(under(a)).toBe(weekly(a, secret));
    expect(under(b)).toBe(weekly(b, secret));
    expect(under(a)).not.toBe(a.host.peers!.node.myKey);
    await until(async () => (await a.host.peers!.status()).devices.some((d) => d.key === b.host.peers!.node.myKey && d.online), 20_000, 'Bo’s device online on Ada’s, by its device key');
    // Cy joins and is taken out: the removal carries a new secret (0916), sealed to Ada's device and Bo's.
    const cy = await createPerson('Cy', join(mkdtempSync(join(tmpdir(), 'kuraa-people-')), 'cy', 'person.json'));
    const dirC = join(mkdtempSync(join(tmpdir(), 'kuraa-peer-c-')), 'notes');
    await joinWorkspace({ dir: dirC, invitation: await inviteFrom(a), name: 'cee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, person: cy });
    await a.host.peers!.removePerson(cy.id);
    const now = git(dirA, 'config', 'kuraa.secret');
    expect(now).not.toBe(secret);
    await until(() => git(dirB, 'config', 'kuraa.secret') === now, 15_000, 'Bo’s device has the new secret');
    await until(() => under(a) === weekly(a, now) && under(b) === weekly(b, now), 15_000, 'both under the new secret’s keys of the week');
    await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'after.md', content: '# After\n' }) });
    await until(() => existsSync(join(dirB, 'after.md')), 30_000, 'Ada’s file on Bo’s device, met again under the new keys');
  }, 90_000);

  it('fetch from a device only for commits this one lacks', async () => {
    const { a, b, dirA, dirB } = await pair();
    const count = (h: RunningHost) => {
      const node = h.host.peers!.node;
      const fetch = node.fetch.bind(node);
      const seen = { n: 0 };
      node.fetch = (remote: string) => {
        seen.n++;
        return fetch(remote);
      };
      return seen;
    };
    const fromA = count(a);
    const fromB = count(b);
    // Ada commits: Bo's device fetches it once; its branch moves, and it says so, but Ada's device has
    // that commit already, and fetches nothing.
    await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'one.md', content: '# One\n' }) });
    await until(() => head(dirA) === head(dirB), 15_000, 'the same commit on both');
    await new Promise((r) => setTimeout(r, 1000));
    expect(fromB.n).toBe(1);
    expect(fromA.n).toBe(0);
    // And it knows where Bo's branch is, as a fetch would have told it.
    expect(git(dirA, 'rev-parse', `refs/remotes/bee/main`)).toBe(head(dirB));
  });

  it('say which records they hold as a hash, and offer the members a relay', async () => {
    const { a, b } = await pair();
    const link = b.host.peers!.node.links.get(a.host.peers!.node.myKey)!;
    expect(link.hello).not.toHaveProperty('records');
    expect(link.hello!.digest).toMatch(/^[0-9a-f]{64}$/);
    expect(link.hello!.relay).toBe(a.host.peers!.node.relayOffered);
    expect(link.hello!.relay).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('weekly topics', () => {
  it('change each week, and two devices a little apart in time share one', () => {
    const secret = 'ab'.repeat(32);
    const week = 7 * 24 * 3600_000;
    const t = 100 * week + 1000;
    const [now, last] = topicsFor(secret, t).map((b) => b.toString('hex'));
    expect(topicsFor(secret, t + week)[1]!.toString('hex')).toBe(now);
    expect(last).not.toBe(now);
    // A device whose clock is a day behind, across a week's start, still shares one.
    const behind = topicsFor(secret, t - 2000).map((b) => b.toString('hex'));
    expect(behind.some((x) => x === now || x === last)).toBe(true);
  });
});

describe('another version of kuraa', () => {
  it('say when a device runs a newer or older kuraa, and do not sync with it until one is updated', async () => {
    const { a, b } = await pair();
    const { versionNews } = await import('../src/peers/versions.js');
    const newer: string[] = [];
    const heard = () => newer.push('newer');
    versionNews.on('newer', heard);
    try {
      // Bo's device as a later kuraa: what it says is of a protocol Ada's does not know, and it no longer speaks hers
      // (one that still did, said by minProtocol, would sync with it: 0121).
      const bNode = b.host.peers!.node as unknown as { helloFor(l: unknown): Promise<object>; links: Map<string, { close(): void }>; dial(key: string): void };
      const helloFor = bNode.helloFor.bind(bNode);
      bNode.helloFor = async (l) => ({ ...(await helloFor(l)), protocol: 99, minProtocol: 99 });
      const ada = a.host.peers!.node.myKey;
      bNode.links.get(ada)!.close();
      bNode.dial(ada);
      await until(async () => (await a.host.peers!.status()).devices.some((d) => d.name === 'bee' && d.kuraa === 'newer'), 15_000, 'Ada’s device: bee runs a newer kuraa');
      expect(newer.length).toBeGreaterThan(0);
      const bee = (await a.host.peers!.status()).devices.find((d) => d.name === 'bee')!;
      expect(bee.online).toBe(false);
    } finally {
      versionNews.off('newer', heard);
    }
  });
});

describe('reaching each other however the networks are (0053)', () => {
  /** Join a workspace from an invite link, into a new folder. */
  async function joinInto(invitation: string, name: string, o: { bootstrap?: unknown[]; lan?: boolean; dialThisComputer?: boolean } = {}): Promise<string> {
    const parent = mkdtempSync(join(tmpdir(), `kuraa-peer-${name}-`));
    dirs.push(parent);
    const dir = join(parent, 'notes');
    await joinWorkspace({ dir, invitation, name, bootstrap: (o.bootstrap ?? testnet.bootstrap) as never, timeoutMs: 20_000 * SLOW, lan: o.lan, ...(o.dialThisComputer ? { dialThisComputer: true } : {}) });
    git(dir, 'config', 'user.name', name);
    git(dir, 'config', 'user.email', `${name}@example.org`);
    return dir;
  }
  const deviceKey = (dir: string) => (JSON.parse(readFileSync(join(dir, '.git', 'kuraa', 'device.json'), 'utf8')) as { publicKey: string }).publicKey;
  const close = async (h: RunningHost) => {
    await h.close();
    hosts.splice(hosts.indexOf(h), 1);
  };

  it('say when this computer cannot reach the DHT at all (UDP blocked, or no network)', async () => {
    const a = await start(repo(), { bootstrap: [{ host: '127.0.0.1', port: 9 }], net: { lan: false } });
    await until(async () => (await a.host.peers!.status()).network.kind === 'unreachable', 30_000, 'unreachable');
  });

  it('go through a device both reach, when they cannot reach each other: end to end, and git and rooms over it', async () => {
    const blocked = new Set<string>();
    const dirA = repo();
    const a = await start(dirA, { net: { computer: 'a', direct: (k) => !blocked.has(k), tunnelAfterMs: 300 } });
    const dirB = await joinInto(await inviteFrom(a), 'bee');
    const b = await start(dirB, { net: { computer: 'b' } });
    await until(async () => (await b.host.peers!.status()).devices.some((d) => d.online), 15_000, 'bee online');
    await a.host.peers!.setRole((await personFor(dirB)).id, 'admin');
    await until(async () => (await b.host.peers!.people()).admin, 15_000, 'Bo an admin on his device');
    const dirC = await joinInto(await b.host.peers!.inviteLink({ hours: 1, once: true }), 'cee');
    // Ada's and Cee's computers cannot reach each other (two hard networks, say): only Bee's reaches both.
    blocked.add(deviceKey(dirC));
    const c = await start(dirC, { net: { computer: 'c', direct: (k) => k !== a.host.peers!.node.myKey, tunnelAfterMs: 300 } });
    await until(async () => (await a.host.peers!.status()).devices.some((d) => d.name === 'cee' && d.via === 'tunnel'), 20_000, 'Cee reached through Bee');
    expect((await c.host.peers!.status()).devices.find((d) => d.name === 'disruptive-practice' || d.key === a.host.peers!.node.myKey)?.via).toBe('tunnel');
    // Work done on Cee's device comes straight to Ada's, over the tunnel.
    await api(c, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'from-cee.md', content: '# From Cee\n' }) });
    await until(() => existsSync(join(dirA, 'from-cee.md')), 15_000, 'Cee’s file on Ada’s device');
    // Bee passed on only what it could not read: it has no link to either end of the tunnel's own.
    expect(b.host.peers!.node.links.get(c.host.peers!.node.myKey)?.accepted).toBe(true);
  });

  it('connect a second shared workspace over the link of the first, between the same two computers', async () => {
    const blocked = new Set<string>();
    const dirA1 = repo();
    const dirA2 = repo();
    const a1 = await start(dirA1, { net: { computer: 'x' } });
    const a2 = await start(dirA2, { net: { computer: 'x', direct: (k) => !blocked.has(k) } });
    const dirB1 = await joinInto(await inviteFrom(a1), 'one');
    const dirB2 = await joinInto(await inviteFrom(a2), 'two');
    const b1 = await start(dirB1, { net: { computer: 'y' } });
    await until(async () => (await b1.host.peers!.status()).devices.some((d) => d.online), 15_000, 'the first workspace connected');
    // The second workspace's devices cannot find each other by themselves: through the first's link, they do.
    blocked.add(deviceKey(dirB2));
    const b2 = await start(dirB2, { net: { computer: 'y', direct: (k) => k !== a2.host.peers!.node.myKey } });
    await until(async () => (await b2.host.peers!.status()).devices.some((d) => d.online && d.via === 'tunnel'), 20_000, 'the second workspace connected over the first');
    await api(b2, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'two.md', content: '# Two\n' }) });
    await until(() => existsSync(join(dirA2, 'two.md')), 15_000, 'the second workspace syncs');
  });

  it('join and sync with a server over TCP, by the invite link’s hints, with no DHT and no local network', async () => {
    const nowhere = [{ host: '127.0.0.1', port: 9 }];
    const free = await new Promise<number>((resolve) => {
      const srv = createServer().listen(0, () => {
        const { port } = srv.address() as { port: number };
        srv.close(() => resolve(port));
      });
    });
    const dirS = repo();
    const s = await start(dirS, { net: { peerPort: free, publicAddress: '127.0.0.1', dhtPort: 49999 } });
    const link = await s.host.peers!.inviteLink({ hours: 1, once: false });
    expect(decodeLink(link).hints?.tcp).toEqual([`${s.host.peers!.node.myKey}@127.0.0.1:${free}`]);
    // A device on a network the DHT cannot cross (UDP blocked), and alone on its local network; the server on this
    // computer, which a member's word may name only where the device may dial it (0977).
    const dirD = await joinInto(link, 'desk', { bootstrap: nowhere, lan: false, dialThisComputer: true });
    expect(file(dirD)).toBe(NOTES);
    // Its host goes on by the server's address, which the server told it.
    const d = await start(dirD, { bootstrap: nowhere, net: { lan: false, dialThisComputer: true } });
    await until(async () => (await d.host.peers!.status()).devices.some((x) => x.online && x.via === 'tcp'), 20_000, 'the server reached over TCP');
    // What the server tells its members: where it takes TCP, and its DHT node to start from.
    const hello = d.host.peers!.node.links.get(s.host.peers!.node.myKey)!.hello!;
    expect(hello.tcp).toEqual([`127.0.0.1:${free}`]);
    expect(hello.dht).toBe('127.0.0.1:49999');
    await api(s, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'from-server.md', content: '# Hi\n' }) });
    await until(() => existsSync(join(dirD, 'from-server.md')), 15_000, 'the server’s file on the desk');
    // When it last saw the server is kept.
    await close(s);
    await until(async () => (await d.host.peers!.status()).devices.every((x) => !x.online && x.lastSeen !== null), 20_000, 'the server gone, and when it was last seen');
  });
});

describe('the policy settled by checkpoints (0903)', () => {
  /** How the order stands on a device: the chain's IDs, nothing in the tail, nothing waited for. */
  const settledOn = async (id: Identity) => {
    const r = await id.settled();
    return { chain: r.chain.map((c) => c.id), done: r.tail.length === 0 && r.waitingFor === null };
  };
  const sameChain = async (x: Identity, y: Identity) => {
    const [a, b] = [await settledOn(x), await settledOn(y)];
    return a.done && b.done && a.chain.length > 0 && a.chain.join() === b.chain.join();
  };
  const makers = async (id: Identity) => [...new Set((await id.records()).filter((r) => r.kind === 'checkpoint').map((r) => r.by))];
  const role = async (h: RunningHost, id: string) => (await h.host.peers!.people()).people.find((p) => p.id === id)?.role ?? null;

  it('written by the owner’s device; a device let in reads the same chain and writes none, both work the policy out from one order, and a change settles', async () => {
    const people = mkdtempSync(join(tmpdir(), 'kuraa-people-'));
    dirs.push(people);
    const ada = await createPerson('Ada', join(people, 'ada', 'person.json'));
    const bo = await createPerson('Bo', join(people, 'bo', 'person.json'));
    const a = await start(repo(), { person: ada });
    const idA = a.host.peers!.node.identity;
    const aKey = a.host.peers!.node.myKey;
    await until(async () => (await settledOn(idA)).chain.length > 0, 15_000, 'the first checkpoint written on Ada’s device');
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
    dirs.push(parent);
    const dirB = join(parent, 'notes');
    signingKeys.set(dirB, crypto.keyPair());
    await joinWorkspace({ dir: dirB, invitation: await inviteFrom(a), name: 'bee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, person: bo, signing: signingKeys.get(dirB) });
    const b = await start(dirB, { person: bo });
    const idB = b.host.peers!.node.identity;
    // Bo's join placed by Ada's device, and read on his.
    await until(async () => (await sameChain(idA, idB)) && (await idB.settled()).placed.some((r) => r.kind === 'policy' && r.op?.t === 'join'), 20_000, 'Bo’s join placed, the same chain on both');
    // Ada's change reaches Bo's device, and settles there: one order on both, every checkpoint Ada's device's.
    await a.host.peers!.setRole(bo.id, 'admin');
    await until(async () => (await role(b, bo.id)) === 'admin', 15_000, 'Bo an admin on his device');
    await until(async () => {
      if (!(await sameChain(idA, idB))) return false;
      // (Who is who comes first in the order as it came to each device; what is placed, and the tail, are the one order.)
      const [x, y] = [await idA.settled(), await idB.settled()];
      return [...x.placed, ...x.tail].map((r) => r.sig).join() === [...y.placed, ...y.tail].map((r) => r.sig).join();
    }, 20_000, 'one order on both, all of it settled');
    expect(await makers(idA)).toEqual([aKey]);
    expect(await makers(idB)).toEqual([aKey]);
    expect((await a.host.peers!.status()).settling).toMatchObject({ unmovedSince: null, waitingFor: null });
    expect((await b.host.peers!.status()).settling).toMatchObject({ unmovedSince: null, waitingFor: null });
  });

  it('the owner on two devices: one chain, each reading the other’s checkpoints, nothing written while nothing waits', async () => {
    const people = mkdtempSync(join(tmpdir(), 'kuraa-people-'));
    dirs.push(people);
    const ada = await createPerson('Ada', join(people, 'ada', 'person.json'));
    const a = await start(repo(), { person: ada });
    const idA = a.host.peers!.node.identity;
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
    dirs.push(parent);
    const dirB = join(parent, 'notes');
    signingKeys.set(dirB, crypto.keyPair());
    // Ada's second device (her phone, say): the same person, so the owner's too.
    await joinWorkspace({ dir: dirB, invitation: await inviteFrom(a), name: 'bee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, person: ada, signing: signingKeys.get(dirB) });
    const b = await start(dirB, { person: ada });
    const idB = b.host.peers!.node.identity;
    await until(() => sameChain(idA, idB), 20_000, 'both devices settled on one chain');
    const checkpoints = async (id: Identity) => (await id.records()).filter((r) => r.kind === 'checkpoint').length;
    const before = await checkpoints(idA);
    const chain = (await settledOn(idA)).chain;
    // A while on: nothing more written (two devices of the owner's do not write over each other while nothing waits).
    await new Promise((r) => setTimeout(r, 6000));
    expect(await checkpoints(idA)).toBe(before);
    expect((await settledOn(idA)).chain).toEqual(chain);
    expect((await settledOn(idB)).chain).toEqual(chain);
    expect((await a.host.peers!.status()).settling).toMatchObject({ unmovedSince: null, waitingFor: null });
    expect((await b.host.peers!.status()).settling).toMatchObject({ unmovedSince: null, waitingFor: null });
  });

  // 0899, R3 (B2) found the base's chain read by who owns the workspace now; the checkpoints' is read by who owned it
  // at each, so a handover passes the pen without a step back.
  it('after the owner hands the workspace over, the new owner’s device writes on from where the chain stands', async () => {
    const people = mkdtempSync(join(tmpdir(), 'kuraa-people-'));
    dirs.push(people);
    const ada = await createPerson('Ada', join(people, 'ada', 'person.json'));
    const bo = await createPerson('Bo', join(people, 'bo', 'person.json'));
    const a = await start(repo(), { person: ada });
    const idA = a.host.peers!.node.identity;
    const aKey = a.host.peers!.node.myKey;
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
    dirs.push(parent);
    const dirB = join(parent, 'notes');
    signingKeys.set(dirB, crypto.keyPair());
    await joinWorkspace({ dir: dirB, invitation: await inviteFrom(a), name: 'bee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, person: bo, signing: signingKeys.get(dirB) });
    const b = await start(dirB, { person: bo });
    const idB = b.host.peers!.node.identity;
    const bKey = b.host.peers!.node.myKey;
    await until(() => sameChain(idA, idB), 20_000, 'both devices settled on one chain');
    const byAda = (await settledOn(idA)).chain;
    // Ada gives Bo the owner's role: her device places the handover, its last; Bo's places what comes after.
    await a.host.peers!.makeOwner(bo.id);
    const owner = async (h: RunningHost) => (await h.host.peers!.people()).owner ?? null;
    await until(async () => (await owner(a)) === bo.id && (await owner(b)) === bo.id, 15_000, 'Bo the owner on both devices');
    // The handover placed (by Ada's device, the last it writes) before Bo's change, so his device's is the next.
    await until(async () => (await sameChain(idA, idB)) && (await idB.settled()).placed.some((x) => x.kind === 'policy' && x.op?.t === 'owner'), 20_000, 'the handover placed on both');
    await b.host.peers!.setRole(ada.id, 'member');
    await until(async () => (await role(a, ada.id)) === 'member', 15_000, 'Ada a member on her device');
    await until(async () => {
      if (!(await sameChain(idA, idB))) return false;
      const r = await idB.settled();
      return r.placed.some((x) => x.kind === 'policy' && x.op?.t === 'owner') && r.placed.some((x) => x.kind === 'policy' && x.op?.t === 'grant' && x.op.who === ada.id);
    }, 20_000, 'the handover and Bo’s change placed, the same chain on both');
    const chain = (await settledOn(idA)).chain;
    expect(chain.slice(0, byAda.length)).toEqual(byAda);
    const last = (await idA.records()).filter((r) => r.kind === 'checkpoint' && r.subject === chain[chain.length - 1]);
    expect(last.map((r) => r.by)).toEqual([bKey]);
    // The handover itself: placed by Ada's device, the last it wrote.
    const records = await idA.records();
    const handover = records.find((r) => r.kind === 'policy' && r.op?.t === 'owner')!;
    const placedIt = records.filter((r) => r.kind === 'checkpoint' && chain.includes(r.subject) && r.placed!.includes(`p:${handover.subject}`));
    expect(placedIt.map((r) => r.by)).toEqual([aKey]);
    expect(records.filter((r) => r.kind === 'checkpoint' && r.by === aKey && chain.includes(r.subject)).every((r) => chain.indexOf(r.subject) <= chain.indexOf(placedIt[0]!.subject))).toBe(true);
    expect((await a.host.peers!.status()).settling).toMatchObject({ unmovedSince: null, waitingFor: null });
    expect((await b.host.peers!.status()).settling).toMatchObject({ unmovedSince: null, waitingFor: null });
    // The handover is final (0942): both devices keep it as followed, and a link made since names it.
    await until(async () => (await idA.handover()) === handover.subject && (await idB.handover()) === handover.subject, 10_000, 'the handover kept as followed on both');
    const invitation = await inviteFrom(b);
    expect(decodeLink(invitation).handover).toBe(handover.subject);
    // And the last state said in full its maker read (1013): a device joining by it reads the log from there, and reads the same.
    const saidInFull = (await idB.records()).filter((r) => r.kind === 'checkpoint' && r.full !== undefined).map((r) => r.subject);
    expect(saidInFull.length).toBeGreaterThan(0);
    expect(saidInFull).toContain(decodeLink(invitation).from);
    expect((await settledOn(idB)).chain).toContain(decodeLink(invitation).from);
    const cy = await createPerson('Cy', join(people, 'cy', 'person.json'));
    const dirC = join(mkdtempSync(join(tmpdir(), 'kuraa-peer-c-')), 'notes');
    dirs.push(join(dirC, '..'));
    signingKeys.set(dirC, crypto.keyPair());
    await joinWorkspace({ dir: dirC, invitation, name: 'sea', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, person: cy, signing: signingKeys.get(dirC) });
    const c = await start(dirC, { person: cy });
    const idC = c.host.peers!.node.identity;
    await until(async () => (await sameChain(idB, idC)) && (await owner(c)) === bo.id && (await role(c, ada.id)) === 'member', 20_000, 'the device that joined reads the chain, the owner and Ada’s role as the others do');
  });

  it('which secret counts is which removal counts (0916): the removal carries it, sealed to the devices still in, which open it, and a device out never has it', async () => {
    const people = mkdtempSync(join(tmpdir(), 'kuraa-people-'));
    dirs.push(people);
    const ada = await createPerson('Ada', join(people, 'ada', 'person.json'));
    const bo = await createPerson('Bo', join(people, 'bo', 'person.json'));
    const cy = await createPerson('Cy', join(people, 'cy', 'person.json'));
    const a = await start(repo(), { person: ada });
    const idA = a.host.peers!.node.identity;
    const joined = async (name: string, person: Person) => {
      const parent = mkdtempSync(join(tmpdir(), `kuraa-peer-${name}-`));
      dirs.push(parent);
      const dir = join(parent, 'notes');
      signingKeys.set(dir, crypto.keyPair());
      await joinWorkspace({ dir, invitation: await inviteFrom(a), name, bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, person, signing: signingKeys.get(dir) });
      return { h: await start(dir, { person }), dir };
    };
    const { h: b } = await joined('bee', bo);
    const { dir: dirC } = await joined('cee', cy);
    const idB = b.host.peers!.node.identity;
    // Both joins placed by Ada's device, and read on Bo's.
    const joins = async (id: Identity) => (await id.settled()).placed.filter((r) => r.kind === 'policy' && r.op?.t === 'join').length;
    await until(async () => (await joins(idA)) === 2 && (await joins(idB)) === 2, 20_000, 'Bo’s and Cy’s joins placed, on Ada’s device and Bo’s');
    const secretOf = async (id: Identity) => (await id.workspace())!.secret;
    const before = await secretOf(idA);
    expect(await secretOf(idB)).toBe(before);
    // Ada takes Cy out: the removal carries the secret anew, sealed to the X-Wing keys of Ada's device and Bo's; the
    // record holds its hash, never the secret.
    await a.host.peers!.removePerson(cy.id);
    const made = await secretOf(idA);
    expect(made).not.toBe(before);
    const removal = (await idA.records()).find((r) => r.kind === 'policy' && r.op?.t === 'revoke')!;
    expect(removal.op!.t === 'revoke' && removal.op.secret?.hash).toBe(secretHashOf(made));
    expect(JSON.stringify(await idA.records())).not.toContain(made);
    await until(async () => (await secretOf(idB)) === made, 15_000, 'Bo’s device on the secret the removal carries');
    expect(await idB.secretBefore()).toBe(before);
    // Cy's device, out, never had it.
    expect(readFileSync(join(dirC, '.git', 'kuraa', 'records.json'), 'utf8')).not.toContain(made);
  }, 120_000);
});

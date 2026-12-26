// Server devices (0170): a person's computer on a server, as a hub of its own, in the server's process. One
// joins by an invite link, as any new computer does; one is copied from the server's own copy, its
// key vouched for from its person's own computer. Each holds what its person reads, and no more:
// the server's device sends it what it would send any device of theirs.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { newBoxKeys, personKeys, startHost, startHub, type RunningHost, type RunningHub } from '../../host/test/kuraa-host.js';
import { joinServer, startServer, type RunningServer } from '../src/index.js';

const SLOW = Number(process.env.KURAA_TEST_SLOW ?? 1) || 1;
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
let testnet: Testnet;
const dirs: string[] = [];
const running: { close(): Promise<void> }[] = [];

beforeAll(async () => {
  testnet = await createTestnet(3);
});
afterAll(async () => {
  await testnet.destroy();
});
afterEach(async () => {
  for (const r of running.splice(0).reverse()) await r.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const tmp = (name: string) => {
  const d = mkdtempSync(join(tmpdir(), `kuraa-server-device-${name}-`));
  dirs.push(d);
  return d;
};

async function until(cond: () => boolean | Promise<boolean>, ms = 20_000, what = 'condition'): Promise<void> {
  const end = Date.now() + ms * SLOW;
  while (Date.now() < end) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

const api = (h: { url: string; token: string }, path: string, init: RequestInit = {}) =>
  fetch(h.url + path, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
const timings = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000 };

async function desktop(name: string, o: { dir?: string; invitation?: string } = {}): Promise<{ h: RunningHost; person: Awaited<ReturnType<Awaited<ReturnType<typeof personKeys>>['createPerson']>> }> {
  const keys = await personKeys();
  const file = join(tmp('person'), 'person.json');
  const person = await keys.createPerson(name, file);
  // Its keys beside its person's file, its box key among them (its statement as a device, 0702, 0712).
  const own = new keys.PersonKeys(file);
  const signing = crypto.keyPair();
  let dir = o.dir;
  if (!dir) {
    dir = tmp(name.toLowerCase());
    git(dir, 'init', '-q', '-b', 'main');
    writeFileSync(join(dir, 'notes.md'), '# Notes\n');
    git(dir, 'add', '-A');
    git(dir, '-c', `user.name=${name}`, '-c', 'user.email=x@example.org', 'commit', '-q', '-m', 'Initial');
  }
  if (o.invitation) {
    const { joinWorkspace } = await import('@kuraa-writer/host');
    dir = join(tmp(name.toLowerCase()), 'w');
    await joinWorkspace({ dir, invitation: o.invitation, bootstrap: testnet.bootstrap as never, timeoutMs: 20_000, person, signing, keys: own });
  }
  const h = await startHost({ dir, keys: own, invites: {}, timings, peers: { bootstrap: testnet.bootstrap as never, signing, person, unsealed: true } });
  running.push(h);
  await h.host.peersForInvites();
  return { h, person };
}

async function server(): Promise<RunningServer> {
  const s = await startServer({ data: tmp('data'), port: 0, peerPort: 0, dhtPort: 0, bootstrap: testnet.bootstrap as never, ...(process.env.PEER_LOG ? { log: (m: string) => console.log(`[server] ${m}`) } : {}) });
  running.push(s);
  return s;
}

/**
 * A server device: a hub of its own, for one person, no owner's features, making no workspace (0170). Sealing nothing
 * by the carry (0778), as the desktops here: the owner's device as it is, it would seal the workspaces tested unsealed.
 */
/** What each server device said, by name: told with a wait that timed out, as CI keeps no more of a run (one stalled). */
const said = new Map<string, string[]>();
const lastSaid = (name: string, about: RegExp) => (said.get(name) ?? []).filter((m) => about.test(m)).slice(-40).join('\n');

async function serverDevice(name: string, peers: Record<string, unknown>, o: { deviceKey?: ReturnType<typeof crypto.keyPair> } = {}): Promise<RunningHub> {
  const lines: string[] = [];
  said.set(name, lines);
  const log = (m: string) => {
    lines.push(m);
    if (process.env.PEER_LOG) console.log(`[server-device-${name}] ${m}`);
  };
  const h = await startHub({ root: tmp(`server-device-${name}`), owner: false, create: false, deviceName: `${name}'s server device`, hosts: { timings }, ...(o.deviceKey ? { deviceKeyFor: async () => o.deviceKey! } : {}), log, peers: { bootstrap: testnet.bootstrap as never, lan: false, computer: `server-device-${name}`, unsealed: true, ...peers } as never });
  running.push(h);
  return h;
}

const spacesIn = (dir: string) => git(dir, 'for-each-ref', '--format=%(refname)', 'refs/spaces/', 'refs/kuraa/peer-spaces/');

describe('a server device (0170)', () => {
  it('holds what its person reads: joined by a link, or copied from the server with its key vouched for from their computer', async () => {
    const { h: a, person: ada } = await desktop('Ada');
    const s = await server();
    const w = await joinServer(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), s.data);
    const { h: c, person: cy } = await desktop('Cy', { invitation: await a.host.peers!.inviteLink({ hours: 24, once: true }) });
    await until(async () => (await a.host.peers!.people()).people.length === 2, 20_000, 'Cy in');

    // A plan for Ada and Cy alone: in a space, which the server holds (0110).
    expect((await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'plan.md', content: '# Plan\n\nThe surprise party is on Friday.\n' }) })).status).toBe(201);
    expect((await api(a, '/api/audience', { method: 'POST', body: JSON.stringify({ path: 'plan.md', audience: [ada.id, cy.id] }) })).status).toBe(200);
    // Its first version was everyone's for a moment, and is in everyone's history (as on any computer): what is
    // written now, in the space, is Ada's and Cy's alone.
    writeFileSync(join(a.host.dir, 'plan.md'), '# Plan\n\nThe surprise party is on Friday, at Cy’s.\n');
    await a.host.serial((turn) => a.host.commitPaths(turn, ['plan.md'], 'Where'));
    const space = spacesIn(a.host.dir).split('\n').find((r) => r.startsWith('refs/spaces/'))!;
    const planBlob = git(a.host.dir, 'rev-parse', `${space}:plan.md`);
    expect(git(a.host.dir, 'cat-file', '-p', planBlob)).toContain('at Cy’s');
    await until(() => existsSync(join(w.path, 'plan.md')), 30_000, 'the plan on the server');
    await until(() => existsSync(join(c.host.dir, 'plan.md')), 30_000, 'the plan on Cy’s computer');

    // Bo, who only uses a browser: his server device keeps his identity, and joins by Ada's link, as a new computer does.
    const bo = await (await personKeys()).createPerson('Bo', join(tmp('person'), 'person.json'));
    const boServerDevice = await serverDevice('bo', { person: bo, signing: crypto.keyPair(), revokedFile: join(tmp('bo-keys'), 'revoked.json') });
    const boW = await boServerDevice.hub.joining.join(await a.host.peers!.inviteLink({ hours: 24, once: true }));
    await until(async () => (await a.host.peers!.people()).people.some((p) => p.id === bo.id), 20_000, 'Bo in');
    expect(readFileSync(join(boW.path, 'notes.md'), 'utf8')).toBe('# Notes\n');
    await new Promise((r) => setTimeout(r, 2000 * SLOW));
    expect(spacesIn(boW.path)).toBe('');
    expect(() => git(boW.path, 'cat-file', '-e', planBlob)).toThrow();
    expect(existsSync(join(boW.path, 'plan.md'))).toBe(false);

    // Cy's server device: its key vouched for by her identity on her own computer, which never leaves it; copied from the
    // server's copy, on this computer. It is sent the plan, as her laptop is.
    const cySigning = crypto.keyPair();
    // Stated as a device, with its box key, as a server device is (0702): counted after the fresh start (0712).
    const vouched = (await personKeys()).vouchFor(cy, cySigning.publicKey.toString('hex'), cy.name, { box: newBoxKeys().publicKey.toString('hex') });
    const cyServerDevice = await serverDevice('cy', { vouched, signing: cySigning });
    expect(await s.hub.hub.nodes.workspacesOf(cy.id)).toMatchObject([{ id: w.id, name: w.name }]);
    const src = await s.hub.hub.nodes.source((await s.hub.hub.nodes.workspacesOf(cy.id))[0]!.workspace);
    expect(src).not.toBeNull();
    const cyW = await cyServerDevice.hub.joining.copyFrom(src!);
    expect(readFileSync(join(cyW.path, 'notes.md'), 'utf8')).toBe('# Notes\n');
    await until(() => existsSync(join(cyW.path, 'plan.md')), 30_000, 'the plan on Cy’s server device');
    expect(readFileSync(join(cyW.path, 'plan.md'), 'utf8')).toContain('Friday');

    // What Cy changes on her server device is hers, everywhere: it reaches Ada, in the space.
    writeFileSync(join(cyW.path, 'plan.md'), '# Plan\n\nThe surprise party is on Friday. Cy brings cake.\n');
    const serverDeviceHost = (cyServerDevice.hub as unknown as { hosts: Map<string, RunningHost> }).hosts.get(cyW.id)!;
    await serverDeviceHost.host.serial((turn) => serverDeviceHost.host.commitPaths(turn, ['plan.md'], 'Cake'));
    await until(() => readFileSync(join(a.host.dir, 'plan.md'), 'utf8').includes('cake'), 30_000, 'Cy’s change from her server device on Ada’s computer');
    // Her server device is one of her computers, to Ada.
    await until(async () => (await a.host.peers!.status()).devices.some((d) => d.person === 'Cy' && d.key !== c.host.peers!.node.myKey), 20_000, 'Cy’s server device, as Cy’s');
    // And Bo's server device still has nothing of it.
    expect(spacesIn(boW.path)).toBe('');
  }, 180_000);

  it('in a sealed workspace, is copied from the server’s sealed packs, the server holding none of its history (0757, step 3)', async () => {
    const { h: a } = await desktop('Ada');
    const s = await server();
    const w = await joinServer(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), s.data);
    const { h: c, person: cy } = await desktop('Cy', { invitation: await a.host.peers!.inviteLink({ hours: 24, once: true }) });
    await until(async () => (await a.host.peers!.people()).people.length === 2, 20_000, 'Cy in');
    await until(() => existsSync(join(w.path, 'notes.md')), 30_000, 'the notes on the server');

    // The owner seals the workspace: the server lets go of its copy, and carries the members' sealed packs of it.
    await a.host.peers!.seal();
    await until(() => !existsSync(join(w.path, 'notes.md')) && git(w.path, 'for-each-ref', 'refs/heads/') === '', 30_000, 'the server’s copy let go of');

    // Cy's server device, copied from the server: nothing fetched in the clear, its history brought in from the sealed
    // packs the server carries, once a member's computer has sealed the workspace's key for it. (Fetching no branch by
    // plain git from the members' computers either, online here to seal it the key: from the packs alone.)
    const cySigning = crypto.keyPair();
    // Its own box key named (its hub's, from the person file it keeps): the workspace's key is sealed to it.
    const { boxKeys, keepXwingNamed, nameXwing, personFile, xwingKeys, xwingWord } = await import('@kuraa-writer/host');
    const box = (await boxKeys(personFile())).publicKey.toString('hex');
    // Said to run on a server, as one a server makes is (serverDevice.ts): sealed to by its own keys, never Cy's own (1039).
    const vouched = (await personKeys()).vouchFor(cy, cySigning.publicKey.toString('hex'), cy.name, { box, keyName: 'Server', server: crypto.keyPair().publicKey.toString('hex') });
    // And its X-Wing key, named by Cy's identity, as a server device's is as it is made (0779): what is sealed to it (0871).
    const xwing = (await xwingKeys(personFile())).publicKey.toString('hex');
    await keepXwingNamed(nameXwing(cy, cySigning.publicKey.toString('hex'), xwing, xwingWord(cySigning, xwing)), personFile());
    const cyServerDevice = await serverDevice('cy', { vouched, signing: cySigning, branchesSealedOnly: true });
    expect(cyServerDevice.hub.personFile).toBe(personFile());
    const src = await s.hub.hub.nodes.source((await s.hub.hub.nodes.workspacesOf(cy.id))[0]!.workspace);
    expect(src).not.toBeNull();
    const cyW = await cyServerDevice.hub.joining.copyFrom(src!);
    await until(() => existsSync(join(cyW.path, 'notes.md')), 60_000, 'the notes on Cy’s server device, from the sealed packs').catch((e: Error) => {
      throw new Error(`${e.message}; Cy's server device said:\n${lastSaid('cy', /seal|pack|key|lockbox|fetch|stream|refus|history|wait/i)}`);
    });
    expect(readFileSync(join(cyW.path, 'notes.md'), 'utf8')).toBe('# Notes\n');
    // The workspace's one history, Ada's, with no root of the copy's own.
    // Its files are checked out a moment before its branch is set: no commit there yet reads as not there yet.
    const headOf = (dir: string) => {
      try {
        return git(dir, 'rev-parse', 'HEAD');
      } catch {
        return null;
      }
    };
    await until(() => headOf(cyW.path) === git(a.host.dir, 'rev-parse', 'HEAD'), 20_000, 'Ada’s history on Cy’s server device');
    expect(git(cyW.path, 'rev-list', '--max-parents=0', 'HEAD')).toBe(git(a.host.dir, 'rev-list', '--max-parents=0', 'HEAD'));

    // What Cy changes there reaches Ada, and the server still holds none of it.
    writeFileSync(join(cyW.path, 'notes.md'), '# Notes\n\nThe heron came back at dusk.\n');
    const serverDeviceHost = (cyServerDevice.hub as unknown as { hosts: Map<string, RunningHost> }).hosts.get(cyW.id)!;
    await serverDeviceHost.host.serial((turn) => serverDeviceHost.host.commitPaths(turn, ['notes.md'], 'Heron'));
    await until(() => (existsSync(join(a.host.dir, 'notes.md')) ? readFileSync(join(a.host.dir, 'notes.md'), 'utf8') : '').includes('heron'), 30_000, 'Cy’s change from her server device on Ada’s computer');
    expect(git(w.path, 'for-each-ref', 'refs/heads/')).toBe('');
    expect(existsSync(join(w.path, 'notes.md'))).toBe(false);
    void c;
  }, 180_000);

  it('is copied from a server whose public address is a name: its DHT node, named so, looked up, not thrown on', async () => {
    // A name, as a server's --public-address is; with a DHT node of its own on a fixed port, which members are told of
    // by that name. The DHT takes an IPv4 address alone: taken as it was, the name stopped each member's first hello
    // with the server (`value must be between 0 and 255`), so the server device never heard from it and could not copy.
    const dhtPort = 40_000 + Math.floor(Math.random() * 20_000);
    const { h: a, person: ada } = await desktop('Ada');
    const s = await startServer({ data: tmp('data'), port: 0, peerPort: 0, dhtPort, publicAddress: 'localhost', bootstrap: testnet.bootstrap as never, ...(process.env.PEER_LOG ? { log: (m: string) => console.log(`[server] ${m}`) } : {}) });
    running.push(s);
    const w = await joinServer(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), s.data);
    writeFileSync(join(a.host.dir, 'later.md'), '# Later\n');
    await a.host.serial((turn) => a.host.commitPaths(turn, ['later.md'], 'Later'));
    await until(() => existsSync(join(w.path, 'later.md')), 30_000, 'Ada’s later file on the server');

    // Ada's server device, its device key kept (as serverDevices.ts keeps it): a device the server knows, once copied, so its hello
    // to it names the DHT node from the first (to a device it does not yet know, only later).
    const signing = crypto.keyPair();
    const vouched = (await personKeys()).vouchFor(ada, signing.publicKey.toString('hex'), ada.name, { box: newBoxKeys().publicKey.toString('hex') });
    // The server on this computer: its DHT node, at `localhost`, started from only where the device may dial it (0977).
    const adaServerDevice = await serverDevice('ada', { vouched, signing, dialThisComputer: true }, { deviceKey: crypto.keyPair() });
    const src = await s.hub.hub.nodes.source((await s.hub.hub.nodes.workspacesOf(ada.id))[0]!.workspace);
    const first = await adaServerDevice.hub.joining.copyFrom(src!);
    expect(readFileSync(join(first.path, 'later.md'), 'utf8')).toBe('# Later\n');
    // Its copy gone (a copy that failed, say), and copied again: as the same device.
    await adaServerDevice.hub.remove(first.id);
    rmSync(first.path, { recursive: true, force: true });
    const again = await adaServerDevice.hub.joining.copyFrom(src!);
    expect(readFileSync(join(again.path, 'later.md'), 'utf8')).toBe('# Later\n');
  }, 120_000);
});

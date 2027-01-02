// A server in a workspace, on a local DHT (decision 0099): it joins by the owner's invite link for a
// server, as no person; holds the members' work, every space too (0110), and passes it on while they
// are never online at once;
// changes nothing (what it signs is kept out everywhere); and is taken out by the owner.
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Identity } from '../src/peers/identity.js';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { pandocMarkdown } from '@kuraa-writer/format-pandoc';
import { connectHeadless, type HeadlessClient } from '@kuraa-writer/session-prosemirror/testing';
import { createPerson, type Person } from '../src/peers/person.js';
import { PersonKeys } from '../src/peers/personKeys.js';
import { backupXwingHere } from '../src/peers/backupXwing.js';
import { backupNamed } from '../src/peers/backupKey.js';
import { joinWorkspace, startHost, type RunningHost } from './kuraa-host.js';
import { MIN_PROTOCOL, PROTOCOL } from '../src/peers/link.js';
import { decodeLink, withoutSecret } from '../src/peers/invite.js';
import { carriable, lockboxFor, spaceKeyRecordKey } from '../src/peers/spaceKeys.js';
import { xwingPublicOf } from '../src/signerCore.js';
import { CopyProgress, type CopyCount } from '../src/peers/copyProgress.js';
import { setKuraaVersion } from '../src/peers/versions.js';
import type { SealedRefsContext } from '../src/peers/sealedRefs.js';

const NOTES = '# Notes\n\nThe tide was out.\n';
const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 };
const SLOW = Number(process.env.KURAA_TEST_SLOW ?? 1) || 1;
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();

/**
 * The server's plain history as it stands, kept aside: since 0868's fourth gap a server that lets go of its branches lets
 * go of their objects too, so a test that gives it that history back after a restart (as App Testing's kept it) puts the
 * objects back first, from this.
 */
const keepAside = (dir: string): { old: string; putBack: () => void } => {
  const old = git(dir, 'rev-parse', 'refs/heads/main');
  const bundle = join(mkdtempSync(join(tmpdir(), 'kuraa-plain-')), 'main.bundle');
  git(dir, 'bundle', 'create', bundle, 'refs/heads/main');
  return {
    old,
    putBack: () => {
      git(dir, 'bundle', 'unbundle', bundle);
      git(dir, 'update-ref', 'refs/heads/main', old);
    },
  };
};
let testnet: Testnet;
const dirs: string[] = [];
const hosts: RunningHost[] = [];
const roomClients: HeadlessClient[] = [];

beforeAll(async () => {
  testnet = await createTestnet(3);
});
afterAll(async () => {
  await testnet.destroy();
});
afterEach(async () => {
  for (const c of roomClients.splice(0)) c.destroy();
  for (const h of hosts.splice(0)) await h.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

async function until(cond: () => boolean | Promise<boolean>, ms = 15_000, what = 'condition'): Promise<void> {
  const end = Date.now() + ms * SLOW;
  while (Date.now() < end) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

/**
 * The writer of a space has the reader's X-Wing key as its identity named it (0755). From then on what the writer seals
 * to the reader, and what it sealed before to the reader's box key (0777), carriers keep: a key made while the reader
 * is away (two first epochs, made at once, joined in a new one at the next sealing) reaches it from the server. Before
 * then, only from another reader's device.
 */
/**
 * Whether a carrier holds what a writer holds of a space's keys that carriers keep (0755: epochs, lockboxes sealed to X-Wing keys):
 * they reach it in messages of their own, beside the packs, and a reader takes its key from it only once they have.
 */
async function keysCarried(space: string, writer: RunningHost, carrier: RunningHost): Promise<boolean> {
  const held = new Set((await carrier.host.peers!.node.spaceKeys.records(space)).map(spaceKeyRecordKey));
  return (await writer.host.peers!.node.spaceKeys.records(space)).filter(carriable).every((r) => held.has(spaceKeyRecordKey(r)));
}

async function xwingHeard(writer: RunningHost, reader: RunningHost): Promise<void> {
  // Its signing key, by which its identity's statements name its keys.
  const k = (await reader.host.peers!.node.signingKeyNow()).publicKey.toString('hex');
  await until(async () => {
    const s = await writer.host.peers!.node.identity.sealing();
    const seal = s.sealOfKey.get(k);
    return !!seal && seal !== s.boxOfKey.get(k);
  }, 20_000, 'the reader’s X-Wing key, as the writer has it');
}

const tmp = (name: string) => {
  const d = mkdtempSync(join(tmpdir(), `kuraa-srv-${name}-`));
  dirs.push(d);
  return d;
};

function repo(): string {
  const dir = tmp('ada');
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.name', 'Ada');
  git(dir, 'config', 'user.email', 'ada@example.org');
  writeFileSync(join(dir, 'notes.md'), NOTES);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'Initial');
  return dir;
}

const person = async (name: string) => createPerson(name, join(tmp('person'), 'person.json'));
const log = (who: string) => (process.env.PEER_LOG ? (m: string) => console.log(`[${who}] ${m}`) : undefined);

/** A device's host: a person's (`person`), or a server's (null: no person). Each with its computer's signing key. */
async function start(dir: string, who: Person | null, signing: { publicKey: Buffer; secretKey: Buffer }, said?: string[], net?: { computer?: string; direct?: (key: string) => boolean; tunnelAfterMs?: number; currentContent?: boolean; packLogs?: boolean }): Promise<RunningHost> {
  const shown = log(dir.slice(-6));
  const h = await startHost({ dir, timings: FAST, invites: {}, peers: { bootstrap: testnet.bootstrap as never, signing, person: who, unsealed: true, ...(net ?? {}) }, log: (m) => { said?.push(m); shown?.(m); } });
  hosts.push(h);
  return h;
}

async function stop(h: RunningHost): Promise<void> {
  await h.close();
  hosts.splice(hosts.indexOf(h), 1);
}

/** Join into a new folder: as a person, or as a server (null). */
async function join_(invitation: string, who: Person | null, signing: { publicKey: Buffer; secretKey: Buffer }, name: string, deviceKey?: { publicKey: Buffer; secretKey: Buffer }): Promise<string> {
  const dir = join(tmp(name), 'notes');
  await joinWorkspace({ dir, invitation, name, person: who, signing, bootstrap: testnet.bootstrap as never, timeoutMs: 20_000, log: log(`join ${name}`), ...(deviceKey ? { deviceKey } : {}) });
  return dir;
}

/** A device key whose hex starts with `prefix`: to say which of two keys is the lower. */
function keyStarting(prefix: string): { publicKey: Buffer; secretKey: Buffer } {
  for (;;) {
    const k = crypto.keyPair();
    if (k.publicKey.toString('hex').startsWith(prefix)) return k;
  }
}

const api = (h: RunningHost, path: string, init: RequestInit = {}) =>
  fetch(h.url + path, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });

const read = (dir: string, path: string) => {
  try {
    return readFileSync(join(dir, path), 'utf8');
  } catch {
    return null;
  }
};

/** The spaces a copy holds (refs/spaces/), one ref a line. */
const spacesIn = (dir: string) => git(dir, 'for-each-ref', '--format=%(refname)', 'refs/spaces/');

/** The chains a copy's sealed repository holds (0868), `<space>/<device> <commit>`, one a line. */
const chainsIn = (dir: string) => {
  const sealed = join(git(dir, 'rev-parse', '--absolute-git-dir'), 'kuraa', 'history', 'sealed.git');
  return existsSync(sealed) ? git(sealed, 'for-each-ref', '--format=%(refname:lstrip=2) %(objectname)', 'refs/sealed/') : '';
};

/** A device's chain of a space in a copy's sealed repository, as chainsIn has it; '' where there is none. */
const chainOf = (dir: string, device: string, space: string) => chainsIn(dir).split('\n').find((l) => l.startsWith(`${space}/${device} `)) ?? '';

/** Whether a device's chain of a space was read into a copy's own history (sealed-read.json). */
const readHere = (dir: string, space: string, device: string) => {
  const file = join(git(dir, 'rev-parse', '--absolute-git-dir'), 'kuraa', 'history', 'sealed-read.json');
  return existsSync(file) && !!(JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>)[`${space}/${device}`];
};

/** Ada's workspace, with a server in it (its host started), and the keys of each. */
async function withServer() {
  const ada = await person('Ada');
  const adaKey = crypto.keyPair();
  const serverKey = crypto.keyPair();
  const dirA = repo();
  const a = await start(dirA, ada, adaKey);
  const link = await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' });
  const dirS = await join_(link, null, serverKey, 'srv');
  const s = await start(dirS, null, serverKey);
  const sk = serverKey.publicKey.toString('hex');
  await until(async () => (await a.host.peers!.people()).servers.some((x) => x.key === sk), 20_000, 'the server in Ada’s policy');
  return { ada, adaKey, dirA, a, serverKey, sk, dirS, s };
}

describe('a server in a workspace (0099)', () => {
  it('joins by the owner’s link for a server, as no person; is listed as a server, and reads all but changes nothing', async () => {
    const { a, s, sk, dirS } = await withServer();
    expect(read(dirS, 'notes.md')).toBe(NOTES);
    const people = await a.host.peers!.people();
    expect(people.servers).toMatchObject([{ key: sk, name: 'srv', you: false }]);
    expect(people.managesServers).toBe(true);
    expect(people.people.map((p) => p.name)).toEqual(['Ada']);
    await until(async () => (await a.host.peers!.status()).devices.some((d) => d.server && d.online), 15_000, 'the server online, as a server');
    // On the server: it is the server, and reads only.
    const own = await s.host.peers!.people();
    expect(own.servers).toMatchObject([{ key: sk, you: true }]);
    expect((await s.host.peers!.access('notes.md')).canWrite).toBe(false);
    // Its device never leads a room, nor are its edits taken in one: it may change no document.
    expect(a.host.peers!.node.mayWrite(s.host.peers!.node.myKey, 'notes.md', null)).toBe(false);
    expect(a.host.peers!.node.mayWrite(a.host.peers!.node.myKey, 'notes.md', null)).toBe(true);
    // No identity was made for it.
    expect((await s.host.peers!.status()).device.person).toBeNull();
  });

  it('is remembered by what it runs: listed where a release would no longer sync with it (0293)', async () => {
    setKuraaVersion('0.99.1');
    try {
      const { a, s, dirA, dirS, serverKey, sk } = await withServer();
      const node = a.host.peers!.node;
      // Its device's key, by which a device remembers it (not the key it signs with).
      const device = s.host.peers!.node.myKey;
      const beyond = { protocol: PROTOCOL + 1, min: PROTOCOL + 1 };
      await until(async () => (await node.serversLeftBehind(beyond)).length > 0, 15_000, 'the server heard from');
      expect(await node.serversLeftBehind(beyond)).toEqual([{ key: device, server: sk, name: 'srv', release: '0.99.1' }]);
      // A release that still speaks its protocol leaves it behind no more than this one does.
      expect(await node.serversLeftBehind({ protocol: PROTOCOL + 1, min: PROTOCOL })).toEqual([]);
      expect(await node.serversLeftBehind({ protocol: PROTOCOL, min: MIN_PROTOCOL })).toEqual([]);
      // Kept between runs, in this device's hints.
      // Read as it may be being written: a part written is read again at the next poll.
      const hints = (): { servers?: Record<string, { protocol: number; updatesItself: boolean }> } => {
        try {
          return JSON.parse(read(join(dirA, '.git', 'kuraa', 'shared'), 'hints.json') ?? '{}') as { servers?: Record<string, { protocol: number; updatesItself: boolean }> };
        } catch {
          return {};
        }
      };
      await until(() => hints().servers?.[device]?.protocol === PROTOCOL, 5_000, 'the server kept in the hints');
      // Named anew (0856: as the server is called), said by its newest name, not by the one it had when first met,
      // which its remote here keeps (0937).
      await stop(s);
      const renamed = await start(dirS, null, serverKey, undefined, { deviceName: 'kuraa.example.org' } as never);
      await until(async () => (await node.serversLeftBehind(beyond))[0]?.name === 'kuraa.example.org', 20_000, 'the server said by its new name');
      expect((await node.identity.members()).find((m) => m.key === device)?.name).toBe('srv');
      await stop(renamed);
      // One started updating itself (--auto-update) is listed no more: core/server's server.test.ts, as a server starts.
    } finally {
      setKuraaVersion(null);
    }
  });

  it('holds the members’ work and passes it on while they are never online at once', async () => {
    const { a, dirA, s, dirS } = await withServer();
    const bo = await person('Bo');
    const boKey = crypto.keyPair();
    const dirB = await join_(await a.host.peers!.inviteLink({ hours: 24, once: true }), bo, boKey, 'bee');
    let b = await start(dirB, bo, boKey);
    await until(async () => (await s.host.peers!.status()).devices.filter((d) => d.online).length === 2, 20_000, 'both members online to the server');
    // Bo goes away; Ada writes; it reaches the server.
    await stop(b);
    await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'from-ada.md', content: '# From Ada\n' }) });
    await until(() => read(dirS, 'from-ada.md') === '# From Ada\n', 20_000, 'Ada’s file on the server');
    // Ada's device sees the server holds her latest work (0112).
    await until(async () => (await a.host.peers!.status()).devices.some((d) => d.server && d.holdsMine === true && d.behindSince === null), 20_000, 'the server holding Ada’s latest work, as her device sees it');
    // Ada goes away; Bo comes back, and has it from the server alone.
    await stop(a);
    b = await start(dirB, bo, boKey);
    await until(() => read(dirB, 'from-ada.md') === '# From Ada\n', 20_000, 'Ada’s file on Bo’s device, from the server');
    // Bo writes; it waits on the server for Ada.
    await api(b, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'from-bo.md', content: '# From Bo\n' }) });
    await until(() => read(dirS, 'from-bo.md') === '# From Bo\n', 20_000, 'Bo’s file on the server');
    expect(read(dirA, 'from-bo.md')).toBeNull();
  });

  it('holds every space, as the owner does, and passes one on while its readers are never online at once (0110)', async () => {
    const { a, dirA, dirS } = await withServer();
    const bo = await person('Bo');
    const boKey = crypto.keyPair();
    const cy = await person('Cy');
    const cyKey = crypto.keyPair();
    const dirB = await join_(await a.host.peers!.inviteLink({ hours: 24, once: true }), bo, boKey, 'bee');
    const dirC = await join_(await a.host.peers!.inviteLink({ hours: 24, once: true }), cy, cyKey, 'cee');
    const b = await start(dirB, bo, boKey);
    const c = await start(dirC, cy, cyKey);
    await until(async () => (await b.host.peers!.people()).people.length === 3, 20_000, 'all three in, on Bo’s device');
    // Bo writes a plan, for himself and Cy: the owner reads it too, and Bo is told so; the server, working for the owner, is not named.
    expect((await api(b, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'plan.md', content: '# Plan\n\nOn Friday.\n' }) })).status).toBe(201);
    const res = await api(b, '/api/audience', { method: 'POST', body: JSON.stringify({ path: 'plan.md', audience: [bo.id, cy.id] }) });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { readers: { words: string } }).readers.words).toBe('You, Cy and the owner');
    await until(() => !!read(dirC, 'plan.md')?.includes('Friday'), 20_000, 'the plan on Cy’s device');
    await until(() => !!read(dirS, 'plan.md')?.includes('Friday') && spacesIn(dirS) !== '', 20_000, 'the plan, in its space, on the server');
    await until(() => !!read(dirA, 'plan.md')?.includes('Friday') && spacesIn(dirA) !== '', 20_000, 'the plan, in its space, on the owner’s device');
    // Cy and the owner go away; Bo changes it; it waits on the server.
    await stop(c);
    await stop(a);
    writeFileSync(join(dirB, 'plan.md'), '# Plan\n\nOn Friday. Bo brings cake.\n');
    await b.host.serial((turn) => b.host.commitPaths(turn, ['plan.md'], 'Cake'));
    await until(() => !!read(dirS, 'plan.md')?.includes('cake'), 20_000, 'Bo’s change on the server');
    // Bo goes away; Cy comes back, and has it from the server alone.
    await stop(b);
    await start(dirC, cy, cyKey);
    await until(() => !!read(dirC, 'plan.md')?.includes('cake'), 30_000, 'Bo’s change on Cy’s device, from the server');
  });

  it('in a sealed workspace, reads no space: lets go of those it held, and carries their readers’ sealed packs between readers never online at once (0073, step 4)', async () => {
    const { a, dirS, s } = await withServer();
    const boFile = join(tmp('person'), 'person.json');
    const bo = await createPerson('Bo', boFile);
    const boKey = crypto.keyPair();
    const cy = await person('Cy');
    const cyKey = crypto.keyPair();
    const dirB = await join_(await a.host.peers!.inviteLink({ hours: 24, once: true }), bo, boKey, 'bee');
    const dirC = await join_(await a.host.peers!.inviteLink({ hours: 24, once: true }), cy, cyKey, 'cee');
    const b = await start(dirB, bo, boKey);
    const c = await start(dirC, cy, cyKey);
    // Bo's backup key's X-Wing half, named as his identity was made (0806, step 4), said by his device. (A test's hosts
    // keep their keys apart from the identity's file it made, where the app keeps them beside it and says it itself.)
    await b.host.peers!.node.identity.backupXwingNamed((await backupXwingHere(bo.id, backupNamed(bo.events), boFile))!);
    await until(async () => (await b.host.peers!.people()).people.length === 3, 20_000, 'all three in, on Bo’s device');
    // Bo's plan, for himself and Cy: before the workspace is sealed, the server holds it, as every space (0110).
    expect((await api(b, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'plan.md', content: '# Plan\n\nOn Friday.\n' }) })).status).toBe(201);
    expect((await api(b, '/api/audience', { method: 'POST', body: JSON.stringify({ path: 'plan.md', audience: [bo.id, cy.id] }) })).status).toBe(200);
    await until(() => !!read(dirC, 'plan.md')?.includes('Friday'), 20_000, 'the plan on Cy’s device');
    await until(() => !!read(dirS, 'plan.md')?.includes('Friday') && spacesIn(dirS) !== '', 20_000, 'the plan, in its space, on the server');
    const space = /^refs\/spaces\/([0-9a-f]{32})\//.exec(spacesIn(dirS))![1]!;

    // The owner seals the workspace: the server lets go of the space, its refs and its file.
    await a.host.peers!.seal();
    // What a fetch under way as it was sealed brought of the space let go of too, once it lands.
    await until(() => spacesIn(dirS) === '' && read(dirS, 'plan.md') === null && git(dirS, 'for-each-ref', 'refs/kuraa/peer-spaces/') === '', 30_000, 'the space let go of on the server');
    /** Bo's chain of the space (0868), as a copy holds it. */
    const boDevice = b.host.peers!.node.myKey;
    const bosChain = (dir: string) => chainOf(dir, boDevice, space);
    await until(() => bosChain(dirB) !== '', 20_000, 'Bo’s chain of the space, sealed');
    // Cy has read Bo's chain, and so holds the space's key as sealing made it anew: what this test asks is the server
    // carrying the packs, not a lockbox given back to a reader away when the key changed (space-keys.test, 0755).
    await until(() => bosChain(dirC) === bosChain(dirB) && readHere(dirC, space, boDevice), 20_000, 'Bo’s chain read on Cy’s device');
    await xwingHeard(b, c);

    // Cy and the owner go away; Bo changes it: his chain of the space, kept whole on the server, unread.
    await stop(c);
    await stop(a);
    const last = bosChain(dirB);
    writeFileSync(join(dirB, 'plan.md'), '# Plan\n\nOn Friday. Bo brings cake.\n');
    await b.host.serial((turn) => b.host.commitPaths(turn, ['plan.md'], 'Cake'));
    await until(() => bosChain(dirB) !== last, 20_000, 'Bo’s change on his chain');
    await until(async () => bosChain(dirS) === bosChain(dirB) && (await keysCarried(space, b, s)), 30_000, 'Bo’s chain carried by the server, and its keys');
    // The space's key is sealed to Bo's own key (1041), and that key to his backup key's X-Wing half (0806), both carried
    // by the server, so a recovery with nothing else opens the space from there.
    await until(async () => {
      const own = (await b.host.peers!.node.identity.sealing()).people.get(bo.id)?.seals[0];
      return !!own && (await s.host.peers!.node.spaceKeys.records(space)).some((r) => r.kind === 'lockbox' && r.for === lockboxFor(own))
        && (await s.host.peers!.node.identity.records()).some((r) => r.kind === 'person-key-for' && r.person === bo.id && r.subject === bo.id);
    }, 20_000, 'Bo’s own key sealed to his backup key’s X-Wing half, and the space’s key to his own, carried by the server (0806, 1041)');
    expect(spacesIn(dirS)).toBe('');
    expect(read(dirS, 'plan.md')).toBeNull();
    // Nothing of it in the clear where the server keeps it.
    const holds = (dir: string, needle: string): boolean => readdirSync(dir).some((n) => (statSync(join(dir, n)).isDirectory() ? holds(join(dir, n), needle) : readFileSync(join(dir, n)).includes(needle)));
    expect(holds(join(git(dirS, 'rev-parse', '--absolute-git-dir'), 'kuraa', 'history', 'sealed.git'), 'Bo brings cake')).toBe(false);

    // Bo goes away; Cy comes back, and has it from the server alone, which still holds no space.
    await stop(b);
    await start(dirC, cy, cyKey);
    await until(() => !!read(dirC, 'plan.md')?.includes('cake'), 45_000, 'Bo’s change on Cy’s device, from the server’s sealed packs');
    expect(spacesIn(dirS)).toBe('');
  }, 150_000);

  it('lets go of the pack logs it carries once a member’s chain it holds has their work, a device’s gone for good among them (0868, step 7, part 5)', async () => {
    // As devices were until step 7: pack logs written, no chain.
    const logs = { packLogs: true };
    const made = await withServer();
    const { ada, adaKey, dirA, dirS, serverKey } = made;
    await stop(made.a);
    await stop(made.s);
    const [a, s] = [await start(dirA, ada, adaKey, undefined, logs), await start(dirS, null, serverKey, undefined, logs)];
    const bo = await person('Bo');
    const boKey = crypto.keyPair();
    const dirB = await join_(await a.host.peers!.inviteLink({ hours: 24, once: true }), bo, boKey, 'bee');
    const b = await start(dirB, bo, boKey, undefined, logs);
    await until(async () => (await b.host.peers!.people()).people.length === 2, 20_000, 'both in, on Bo’s device');
    await a.host.peers!.seal();
    await until(async () => !!(await b.host.peers!.node.identity.policy()).sealed, 20_000, 'the seal on Bo’s device');
    writeFileSync(join(dirB, 'notes.md'), `${NOTES}\nBo was here.\n`);
    await b.host.serial((turn) => b.host.commitPaths(turn, ['notes.md'], 'Bo'));
    await until(() => !!read(dirA, 'notes.md')?.includes('Bo was here'), 30_000, 'Bo’s change on Ada’s device');
    type Logs = Record<'mine' | 'theirs' | 'carried', Record<string, { binding: { by: string }; refs?: Record<string, string> }> | undefined>;
    const state = (dir: string) => join(git(dir, 'rev-parse', '--absolute-git-dir'), 'kuraa', 'history');
    const here = (dir: string) => JSON.parse(readFileSync(join(state(dir), 'pack-logs.json'), 'utf8')) as Logs;
    const bys = (l: Record<string, { binding: { by: string } }> | undefined) => Object.values(l ?? {}).map((x) => x.binding.by);
    const [adas, bos] = [adaKey, boKey].map((k) => k.publicKey.toString('hex')) as [string, string];
    const packed = async () => {
      const core = Object.keys(here(dirS).carried ?? {}).find((k) => here(dirS).carried![k]!.binding.by === bos);
      const [at, all] = [core ? await s.host.peers!.node.sealedPacks.carriedHeld(core) : null, Object.values(here(dirB).mine ?? {})[0]];
      return !!at?.length && at.held.length === at.length && Object.values(all?.refs ?? {}).includes(git(dirB, 'rev-parse', 'HEAD'));
    };
    await until(async () => bys(here(dirS).carried).includes(adas) && bys(here(dirA).theirs).includes(bos) && (await packed()), 30_000, 'both logs on the server, and Bo’s on Ada’s device');
    // Bo's device gone for good before any chain; the server and Ada's started as they are now.
    await stop(b);
    await stop(a);
    await stop(s);
    const s2 = await start(dirS, null, serverKey);
    await until(() => bys(here(dirS).carried).length === 2, 10_000, 'the logs on the server still');
    await new Promise((r) => setTimeout(r, 3000));
    // No one has said a chain holds them.
    expect(bys(here(dirS).carried).sort()).toEqual([adas, bos].sort());
    const a2 = await start(dirA, ada, adaKey);
    await until(() => !Object.keys(here(dirA).mine ?? {}).length && !bys(here(dirA).theirs).length, 45_000, 'Ada’s device’s logs let go of');
    await until(() => !bys(here(dirS).carried).length, 45_000, 'the server’s let go of, on her word');
    expect(read(dirA, 'notes.md')).toContain('Bo was here');
    // What Bo wrote is on the chain the server holds: a new device has it from the server alone.
    const cy = await person('Cy');
    const cyKey = crypto.keyPair();
    const link = await a2.host.peers!.inviteLink({ hours: 24, once: true });
    const node = a2.host.peers!.node;
    const everyone = (await node.identity.policy()).everyone!;
    await until(() => chainOf(dirS, node.myKey, everyone) !== '' && chainOf(dirS, node.myKey, everyone) === chainOf(dirA, node.myKey, everyone), 20_000, 'Ada’s chain on the server');
    await stop(a2);
    const dirC = await join_(link, cy, cyKey, 'cee');
    await start(dirC, cy, cyKey);
    await until(() => !!read(dirC, 'notes.md')?.includes('Bo was here'), 45_000, 'Bo’s work on Cy’s device, from the server');
    expect(s2.host.peers).toBeTruthy();
  }, 200_000);

  it('in a sealed workspace, says a chain no more once its signer reads the space no more, lets go of it once a base holds it, and has it again where they read it again (0868, step 7, part 4)', async () => {
    const { ada, a, dirA, dirS, s } = await withServer();
    const bo = await person('Bo');
    const boKey = crypto.keyPair();
    const dirB = await join_(await a.host.peers!.inviteLink({ hours: 24, once: true }), bo, boKey, 'bee');
    const b = await start(dirB, bo, boKey);
    await until(async () => (await b.host.peers!.people()).people.length === 2, 20_000, 'both in, on Bo’s device');
    await a.host.peers!.seal();
    // Read by a group: who is in it changes who reads the space (a file given other readers goes to another space).
    const inField = (who: string, role: 'member' | null) => a.host.peers!.setGroupRole('field', who, role);
    await inField(ada.id, 'member');
    await inField(bo.id, 'member');
    expect((await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'plan.md', content: '# Plan\n\nOn Friday.\n' }) })).status).toBe(201);
    expect((await api(a, '/api/audience', { method: 'POST', body: JSON.stringify({ path: 'plan.md', audience: ['group:field'] }) })).status).toBe(200);
    // In the group's space there, not still everyone's file, which a change of Bo's would keep on the workspace's own branch.
    const space = /^refs\/spaces\/([0-9a-f]{32})\//.exec(spacesIn(dirA))![1]!;
    await until(() => spacesIn(dirB).includes(space) && !!read(dirB, 'plan.md')?.includes('Friday') && git(dirB, 'ls-tree', '--name-only', 'refs/heads/main', 'plan.md') === '', 30_000, 'the plan on Bo’s device, in the group’s space');
    writeFileSync(join(dirB, 'plan.md'), '# Plan\n\nOn Friday. Bo brings cake.\n');
    await b.host.serial((turn) => b.host.commitPaths(turn, ['plan.md'], 'Cake'));
    await until(() => !!read(dirA, 'plan.md')?.includes('cake'), 30_000, 'Bo’s change on Ada’s device');
    const [adas, bos] = [a.host.peers!.node.myKey, b.host.peers!.node.myKey];
    await until(() => chainOf(dirB, bos, space) !== '' && [dirA, dirS].every((d) => chainOf(d, bos, space) === chainOf(dirB, bos, space)), 30_000, 'Bo’s chain of the plan on Ada’s device and the server');
    // Ada writes on it, so her chain names his.
    writeFileSync(join(dirA, 'plan.md'), '# The plan\n\nOn Friday. Bo brings cake.\n');
    await a.host.serial((turn) => a.host.commitPaths(turn, ['plan.md'], 'Title'));
    await until(() => !!read(dirB, 'plan.md')?.includes('The plan'), 30_000, 'Ada’s change on Bo’s device');

    // Bo taken out of the group: his chain of it said no more by either, and here still.
    const saidBy = async (h: RunningHost) => Object.keys(await h.host.peers!.node.sealedRefs.offered());
    await inField(bo.id, null);
    await until(async () => !(await saidBy(a)).includes(`${space}/${bos}`) && !(await saidBy(s)).includes(`${space}/${bos}`), 30_000, 'Bo’s chain said no more');
    for (const d of [dirA, dirS]) expect(chainOf(d, bos, space)).not.toBe('');
    // His chain of the workspace's own history, which he reads still, is said as ever.
    expect((await saidBy(s)).filter((n) => n.endsWith(`/${bos}`)).length).toBe(1);

    // Never by the clock: let go of by both once a base of Ada's, made since, says it holds it.
    const roots = (dir: string) => git(join(git(dir, 'rev-parse', '--absolute-git-dir'), 'kuraa', 'history', 'sealed.git'), 'rev-list', '--first-parent', `refs/sealed/${space}/${adas}`).split('\n').at(-1);
    const root = roots(dirA);
    const { ctx, baseAt } = a.host.peers!.node.sealedRefs as unknown as { ctx: SealedRefsContext; baseAt: Map<string, number> };
    ctx.wholeLeast = () => 0;
    ctx.baseWait = () => 0;
    // Due since Bo's chain is taken no more (1162), at a moment within five minutes chosen then: now, here.
    baseAt.clear();
    for (const n of [1, 2, 3]) {
      const was = chainOf(dirA, adas, space);
      writeFileSync(join(dirA, 'plan.md'), `# The plan\n\nOn Friday. Bo brings cake.\n\n${crypto.randomBytes(2000).toString('hex')} ${n}\n`);
      await a.host.serial((turn) => a.host.commitPaths(turn, ['plan.md'], 'More'));
      await until(() => chainOf(dirA, adas, space) !== was, 20_000, 'Ada’s change on her chain');
    }
    await until(() => roots(dirA) !== root && chainOf(dirS, adas, space) === chainOf(dirA, adas, space), 30_000, 'the next base, on the server');
    await until(() => [dirA, dirS].every((d) => chainOf(d, bos, space) === ''), 30_000, 'Bo’s chain let go of by both');
    expect(read(dirA, 'plan.md')).toContain('Bo brings cake');

    // Bo in the group again: his chain is had from his device again, by both, and his changes go on it.
    await inField(bo.id, 'member');
    await until(() => !!read(dirB, 'plan.md')?.includes('The plan'), 45_000, 'the plan on Bo’s device again');
    writeFileSync(join(dirB, 'plan.md'), '# The plan\n\nOn Friday. Bo brings cake, and candles.\n');
    await b.host.serial((turn) => b.host.commitPaths(turn, ['plan.md'], 'Candles'));
    await until(() => !!read(dirA, 'plan.md')?.includes('candles'), 45_000, 'Bo’s next change on Ada’s device');
    await until(() => chainOf(dirB, bos, space) !== '' && [dirA, dirS].every((d) => chainOf(d, bos, space) === chainOf(dirB, bos, space)), 30_000, 'Bo’s chain on both again');
  }, 240_000);

  it('in a workspace not sealed whose private files are, lets go of a private space it held and carries its sealed packs between readers never online at once, reading the rest as ever (0938, step 3)', async () => {
    const { a, dirA, dirS, s } = await withServer();
    const bo = await person('Bo');
    const boKey = crypto.keyPair();
    const cy = await person('Cy');
    const cyKey = crypto.keyPair();
    const dirB = await join_(await a.host.peers!.inviteLink({ hours: 24, once: true }), bo, boKey, 'bee');
    const dirC = await join_(await a.host.peers!.inviteLink({ hours: 24, once: true }), cy, cyKey, 'cee');
    const b = await start(dirB, bo, boKey);
    const c = await start(dirC, cy, cyKey);
    await until(async () => (await b.host.peers!.people()).people.length === 3, 20_000, 'all three in, on Bo’s device');
    // Bo's plan, for himself and Cy: before the setting, the server holds it plain, as every space (0110).
    expect((await api(b, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'plan.md', content: '# Plan\n\nOn Friday.\n' }) })).status).toBe(201);
    expect((await api(b, '/api/audience', { method: 'POST', body: JSON.stringify({ path: 'plan.md', audience: [bo.id, cy.id] }) })).status).toBe(200);
    await until(() => !!read(dirC, 'plan.md')?.includes('Friday'), 20_000, 'the plan on Cy’s device');
    await until(() => !!read(dirS, 'plan.md')?.includes('Friday') && spacesIn(dirS) !== '', 20_000, 'the plan, in its space, on the server');
    const space = /^refs\/spaces\/([0-9a-f]{32})\//.exec(spacesIn(dirS))![1]!;

    // The owner seals private files: the server lets go of the space, its refs and its file, and keeps the rest plain.
    // Hers alone to say (step 4); said of the file and counted once it is.
    const seal = (h: RunningHost) => api(h, '/api/workspace/private-sealed', { method: 'POST', body: JSON.stringify({ on: true }) });
    expect((await seal(b)).status).toBe(403);
    expect((await a.host.peers!.people()).privateSealed).toBeUndefined();
    expect((await a.host.peers!.permissions('plan.md')).sealed).toBeUndefined();
    expect((await seal(a)).status).toBe(200);
    // (Bo's file counted once her device has it said that it is private, which may be after Cy's and the server's.)
    await until(async () => (await a.host.peers!.people()).privateSealed?.files === 1, 20_000, 'the plan known as private on the owner’s device');
    expect((await a.host.peers!.people()).privateSealed).toEqual({ on: true, files: 1 });
    expect((await a.host.peers!.permissions('plan.md')).sealed).toBe(true);
    expect((await a.host.peers!.permissions('notes.md')).sealed).toBeUndefined();
    await until(async () => (await s.host.peers!.node.identity.policy()).spaceSealed(space), 20_000, 'the space sealed, as the server has the policy');
    expect((await s.host.peers!.node.identity.policy()).sealed).toBe(false);
    await until(() => spacesIn(dirS) === '' && read(dirS, 'plan.md') === null && git(dirS, 'for-each-ref', 'refs/kuraa/peer-spaces/') === '', 45_000, 'the space let go of on the server');
    expect(read(dirS, 'notes.md')).toBe(NOTES);
    // The workspace's own files still the server's to read: Ada's change reaches it plain.
    writeFileSync(join(dirA, 'notes.md'), `${NOTES}\nThe server reads this.\n`);
    await a.host.serial((turn) => a.host.commitPaths(turn, ['notes.md'], 'For everyone'));
    await until(() => !!read(dirS, 'notes.md')?.includes('The server reads this'), 20_000, 'the workspace’s own change on the server, plain');

    // Bo's chain of the space (0868, step 7), begun as it was sealed: read by Cy's device, carried by the server.
    const chain = (dir: string, h: RunningHost, id = space) => chainOf(dir, h.host.peers!.node.myKey, id);
    await until(() => chain(dirB, b) !== '' && chain(dirC, b) === chain(dirB, b) && chain(dirS, b) === chain(dirB, b), 30_000, 'Bo’s chain of the space on Cy’s device and the server');
    // Cy's own diary: its chain on his device and the owner's, who reads it, and the server; never said to Bo's.
    expect((await api(c, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'diary.md', content: '# Diary\n' }) })).status).toBe(201);
    expect((await api(c, '/api/audience', { method: 'POST', body: JSON.stringify({ path: 'diary.md', audience: [cy.id] }) })).status).toBe(200);
    const diary = () => /refs\/spaces\/([0-9a-f]{32})\//.exec(spacesIn(dirC).split('\n').find((l) => !l.includes(space)) ?? '')?.[1];
    await until(() => !!diary() && [dirC, dirS, dirA].every((d) => chain(d, c, diary()) !== ''), 45_000, 'the chain of Cy’s diary on the server and the owner’s device');
    expect(chainsIn(dirB)).not.toContain(diary()!);
    await xwingHeard(b, c);

    // Cy and the owner go away; Bo changes it: his chain, carried by the server, unread there.
    await stop(c);
    await stop(a);
    const last = chain(dirB, b);
    writeFileSync(join(dirB, 'plan.md'), '# Plan\n\nOn Friday. Bo brings cake.\n');
    await b.host.serial((turn) => b.host.commitPaths(turn, ['plan.md'], 'Cake'));
    await until(() => chain(dirB, b) !== last, 20_000, 'Bo’s change on his chain');
    await until(async () => chain(dirS, b) === chain(dirB, b) && (await keysCarried(space, b, s)), 30_000, 'Bo’s chain carried by the server, and its keys');
    // It carries the sealed spaces' chains alone: none of what it reads.
    expect(chainsIn(dirS).split('\n').every((l) => l.startsWith(`${space}/`) || l.startsWith(`${diary()}/`))).toBe(true);
    expect(spacesIn(dirS)).toBe('');
    const holds = (dir: string, needle: string): boolean => readdirSync(dir).some((n) => (statSync(join(dir, n)).isDirectory() ? holds(join(dir, n), needle) : readFileSync(join(dir, n)).includes(needle)));
    expect(holds(join(git(dirS, 'rev-parse', '--absolute-git-dir'), 'kuraa', 'history', 'sealed.git'), 'Bo brings cake')).toBe(false);

    // Bo goes away; Cy comes back, and has it from the server's sealed packs alone.
    await stop(b);
    await start(dirC, cy, cyKey);
    await until(() => !!read(dirC, 'plan.md')?.includes('cake'), 45_000, 'Bo’s change on Cy’s device, from the server’s sealed packs');
    expect(spacesIn(dirS)).toBe('');
  }, 180_000);

  it('in a sealed workspace, a server let in looks for no copy of its history: no one gives it one in the clear (1128)', async () => {
    const { a, dirA } = await withServer();
    await a.host.peers!.seal();
    const logged: string[] = [];
    const second = crypto.keyPair();
    const dir = join(tmp('second'), 'notes');
    await joinWorkspace({ dir, invitation: await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), name: 'srv-2', person: null, signing: second, bootstrap: testnet.bootstrap as never, timeoutMs: 20_000, log: (m) => void logged.push(m) });
    expect(logged.filter((m) => /trying another device|no copy of the workspace/.test(m))).toEqual([]);
    // The join's report may be said after it.
    expect(logged.join('\n')).toMatch(/let in by .*: its history comes from the workspace's devices or its sealed packs/);
    expect(git(dir, 'for-each-ref', '--format=%(refname)', 'refs/heads/', 'refs/remotes/')).toBe('');
    expect(git(dirA, 'log', '--format=%s')).toContain('Initial');
  });

  it('in a sealed workspace, holds none of its history: lets go of its branches, carries the members’ sealed packs of it between members never online at once, and merges nothing (0757, step 2)', async () => {
    const { ada, adaKey, a, dirA, s, dirS } = await withServer();
    const bo = await person('Bo');
    const boKey = crypto.keyPair();
    // Bo's device key the lower: of the two members, his device makes the merges.
    const dirB = await join_(await a.host.peers!.inviteLink({ hours: 24, once: true }), bo, boKey, 'bee', keyStarting('00'));
    let b = await start(dirB, bo, boKey);
    await until(async () => (await s.host.peers!.status()).devices.filter((d) => d.online).length === 2, 20_000, 'both members online to the server');
    expect(read(dirS, 'notes.md')).toBe(NOTES);

    // The owner seals the workspace: the server lets go of its branches and their files, and of their objects (0868).
    const first = git(dirA, 'rev-list', '--max-parents=0', 'HEAD');
    await a.host.peers!.seal();
    const branchesOn = (dir: string) => git(dir, 'for-each-ref', '--format=%(refname)', 'refs/heads/', 'refs/remotes/');
    await until(() => branchesOn(dirS) === '' && read(dirS, 'notes.md') === null, 30_000, 'the branches let go of on the server');
    const holdsObject = (dir: string, id: string) => {
      try {
        git(dir, 'cat-file', '-e', id);
        return true;
      } catch {
        return false;
      }
    };
    await until(() => !holdsObject(dirS, first), 30_000, 'the server’s plain objects let go of');
    const everyone = (await a.host.peers!.node.identity.policy()).everyone;
    // Each member's device has read the other's chain of the workspace's history, and so holds its key as sealing made it.
    const [adaDevice, boDevice] = [a.host.peers!.node.myKey, b.host.peers!.node.myKey];
    const adasChain = (dir: string) => chainOf(dir, adaDevice, everyone);
    const bosChain = (dir: string) => chainOf(dir, boDevice, everyone);
    await until(() => readHere(dirB, everyone, adaDevice) && readHere(dirA, everyone, boDevice), 30_000, 'each member’s chain read by the other');

    await xwingHeard(a, b);

    // Bo goes away; Ada writes: her chain, kept whole on the server, which holds no branch.
    await stop(b);
    expect((await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'a.md', content: '# A\n\nThe heron came back at dusk.\n' }) })).status).toBe(201);
    // This very commit: her chain may move first for one made before it, and she would be gone with this one unsaid.
    const adas = git(dirA, 'log', '-1', '--format=%H', '--', 'a.md');
    await until(async () => (await a.host.peers!.node.sealedRefs.holds(everyone, 'main', adas, adasChain(dirS).split(' ')[1])) && (await keysCarried(everyone, a, s)), 45_000, 'Ada’s work on her chain, carried by the server');
    expect(branchesOn(dirS)).toBe('');
    expect(read(dirS, 'a.md')).toBeNull();
    const holds = (dir: string, needle: string): boolean => readdirSync(dir).some((n) => (statSync(join(dir, n)).isDirectory() ? holds(join(dir, n), needle) : readFileSync(join(dir, n)).includes(needle)));
    expect(holds(join(git(dirS, 'rev-parse', '--absolute-git-dir'), 'kuraa', 'history', 'sealed.git'), 'heron came back')).toBe(false);

    // Ada goes away; Bo has worked apart meanwhile. He comes back, takes her work from the server's packs, and merges.
    await stop(a);
    writeFileSync(join(dirB, 'b.md'), '# B\n\nThe otters were out on the bank.\n');
    git(dirB, 'add', '-A');
    git(dirB, '-c', 'user.name=Bo', '-c', 'user.email=bo@example.org', 'commit', '-q', '-m', 'B, apart');
    const onBo: string[] = [];
    b = await start(dirB, bo, boKey, onBo);
    await until(() => read(dirB, 'a.md') !== null, 45_000, 'Ada’s work on Bo’s device, from the server’s sealed packs');
    // The merge said once made: waited for, as it is said just after the commit.
    await until(() => git(dirB, 'log', '-1', '--merges', '--format=%H') !== '' && onBo.some((m) => /^merged /.test(m)), 20_000, 'Bo’s merge of the two, said');
    await until(async () => (await b.host.peers!.node.sealedRefs.holds(everyone, 'main', git(dirB, 'rev-parse', 'refs/heads/main'), bosChain(dirS).split(' ')[1])) && (await keysCarried(everyone, b, s)), 45_000, 'Bo’s merge on his chain, carried by the server');

    // Bo goes away; Ada comes back, and moves to his merge: one history, made by no server.
    await stop(b);
    const merge = git(dirB, 'rev-parse', 'refs/heads/main');
    const onAda: string[] = [];
    await start(dirA, ada, adaKey, onAda);
    await until(() => read(dirA, 'b.md') !== null && git(dirA, 'rev-parse', 'refs/heads/main') === merge, 45_000, 'Bo’s merge on Ada’s device, from the server’s sealed packs');
    expect(onAda.some((m) => /^merged /.test(m))).toBe(false);
    // The server held none of it throughout, and merged nothing.
    expect(branchesOn(dirS)).toBe('');
    expect(read(dirS, 'b.md')).toBeNull();
  }, 180_000);

  it('in a sealed workspace, lets go of what a fetch begun before it was sealed left after: its refs, and their objects (0868)', async () => {
    const { a, dirA, s, dirS } = await withServer();
    const first = git(dirA, 'rev-list', '--max-parents=0', 'HEAD');
    const stored = () => git(dirS, 'cat-file', '--batch-all-objects', '--batch-check=%(objectname)').split('\n').includes(first);
    const refs = () => git(dirS, 'for-each-ref', '--format=%(refname)');
    await a.host.peers!.seal();
    await until(() => refs() === '' && !stored(), 30_000, 'the server’s plain history let go of');
    // As a fetch under way meanwhile leaves it: the ref of Ada's branch, and its objects.
    git(dirS, 'fetch', '-q', '--no-tags', dirA, '+refs/heads/main:refs/remotes/ada/main');
    expect(stored()).toBe(true);
    await s.host.peers!.syncFrom([...s.host.peers!.node.links.values()][0]!);
    await until(() => refs() === '', 20_000, 'the ref it left let go of');
    await until(() => !stored(), 20_000, 'the objects it left let go of');
  }, 120_000);

  it('in a sealed workspace with no server, a member’s computer that reads no space carries its readers’ sealed packs between them, and a device of current content carries them too (0073, step 6; 0829)', async () => {
    const ada = await person('Ada');
    const adaKey = crypto.keyPair();
    const dirA = repo();
    const a = await start(dirA, ada, adaKey);
    const bo = await person('Bo');
    const boKey = crypto.keyPair();
    const cy = await person('Cy');
    const cyKey = crypto.keyPair();
    const di = await person('Di');
    const diKey = crypto.keyPair();
    const dirB = await join_(await a.host.peers!.inviteLink({ hours: 24, once: true }), bo, boKey, 'bee');
    const dirC = await join_(await a.host.peers!.inviteLink({ hours: 24, once: true }), cy, cyKey, 'cee');
    const dirD = await join_(await a.host.peers!.inviteLink({ hours: 24, once: true }), di, diKey, 'dee');
    const b = await start(dirB, bo, boKey);
    const c = await start(dirC, cy, cyKey);
    // Di's device keeps current content only (past versions fetched when opened): it carries for others all the same (0829).
    const d = await start(dirD, di, diKey, undefined, { currentContent: true });
    await until(async () => (await b.host.peers!.people()).people.length === 4, 20_000, 'all four in, on Bo’s device');
    // The owner seals the workspace, reading only what names her; Bo's plan, private, then for himself and Cy.
    await a.host.peers!.seal();
    await until(async () => !!(await b.host.peers!.people()).sealed, 20_000, 'the workspace sealed, on Bo’s device');
    expect((await api(b, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'plan.md', content: '# Plan\n\nOn Friday.\n', private: true }) })).status).toBe(201);
    expect((await api(b, '/api/audience', { method: 'POST', body: JSON.stringify({ path: 'plan.md', audience: [bo.id, cy.id] }) })).status).toBe(200);
    await until(() => !!read(dirC, 'plan.md')?.includes('Friday'), 30_000, 'the plan on Cy’s device');
    const space = /^refs\/spaces\/([0-9a-f]{32})\//.exec(spacesIn(dirB))![1]!;
    const boDevice = b.host.peers!.node.myKey;
    const bosChain = (dir: string) => chainOf(dir, boDevice, space);
    // Cy has read Bo's chain, and so holds the space's key: lockboxes pass among readers' devices alone, never by a carrier.
    await until(() => bosChain(dirB) !== '' && readHere(dirC, space, boDevice), 20_000, 'Bo’s chain of the space read on Cy’s device');
    await xwingHeard(b, c);

    // Cy goes away; Bo changes it: his chain of the space, carried whole by Ada's computer, unread there.
    await stop(c);
    /** Whether the others see a device of theirs offline: one back at once may otherwise find its old link still held. */
    const gone = (name: string) => async () => (await Promise.all([a, d].map((h) => h.host.peers!.status()))).every((st) => !st.devices.find((x) => x.name === name)?.online);
    await until(gone('cee'), 15_000, 'Cy’s device offline to Ada’s and Di’s');
    const last = bosChain(dirB);
    writeFileSync(join(dirB, 'plan.md'), '# Plan\n\nOn Friday. Bo brings cake.\n');
    await b.host.serial((turn) => b.host.commitPaths(turn, ['plan.md'], 'Cake'));
    await until(() => bosChain(dirB) !== last, 20_000, 'Bo’s change on his chain');
    await until(async () => bosChain(dirA) === bosChain(dirB) && (await keysCarried(space, b, a)), 30_000, 'Bo’s chain carried whole by Ada’s computer, and its keys');
    expect(read(dirA, 'plan.md')).toBeNull();
    await until(() => bosChain(dirD) === bosChain(dirB), 30_000, 'Bo’s chain carried whole by Di’s device too, of current content');

    // Bo goes away; Cy comes back, and has it from Ada's computer, which reads none of it.
    await stop(b);
    await until(gone('bee'), 15_000, 'Bo’s device offline to Ada’s and Di’s');
    await start(dirC, cy, cyKey);
    await until(() => !!read(dirC, 'plan.md')?.includes('cake'), 45_000, 'Bo’s change on Cy’s device, from Ada’s computer');
    expect(read(dirD, 'plan.md')).toBeNull();
  }, 150_000);

  it('in a sealed workspace, readers who reach each other only through a member’s computer that reads no space edit live together through it, and it is told nothing of their room (0073, step 7)', async () => {
    const ada = await person('Ada');
    const adaKey = crypto.keyPair();
    const dirA = repo();
    const a = await start(dirA, ada, adaKey, undefined, { computer: 'a' });
    const bo = await person('Bo');
    const boKey = crypto.keyPair();
    const boDevice = crypto.keyPair();
    const cy = await person('Cy');
    const cyKey = crypto.keyPair();
    const cyDevice = crypto.keyPair();
    const [bk, ck] = [boDevice.publicKey.toString('hex'), cyDevice.publicKey.toString('hex')];
    const dirB = await join_(await a.host.peers!.inviteLink({ hours: 24, once: true }), bo, boKey, 'bee', boDevice);
    const dirC = await join_(await a.host.peers!.inviteLink({ hours: 24, once: true }), cy, cyKey, 'cee', cyDevice);
    // Bo's and Cy's devices never reach each other directly; each reaches Ada's computer.
    const b = await start(dirB, bo, boKey, undefined, { computer: 'b', direct: (k) => k !== ck, tunnelAfterMs: 300 });
    const c = await start(dirC, cy, cyKey, undefined, { computer: 'c', direct: (k) => k !== bk, tunnelAfterMs: 300 });
    await until(async () => (await b.host.peers!.people()).people.length === 3, 20_000, 'all three in, on Bo’s device');
    // Sealed, the owner reading only what names her; Bo's plan, private, then for himself and Cy.
    await a.host.peers!.seal();
    await until(async () => !!(await b.host.peers!.people()).sealed && !!(await c.host.peers!.people()).sealed, 20_000, 'the workspace sealed, on Bo’s and Cy’s devices');
    expect((await api(b, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'plan.md', content: '# Plan\n\nOn Friday.\n', private: true }) })).status).toBe(201);
    expect((await api(b, '/api/audience', { method: 'POST', body: JSON.stringify({ path: 'plan.md', audience: [bo.id, cy.id] }) })).status).toBe(200);
    await until(async () => (await b.host.peers!.status()).devices.some((d) => d.name === 'cee' && d.via === 'tunnel'), 30_000, 'Cy reached through Ada’s computer');
    await until(() => !!read(dirC, 'plan.md')?.includes('Friday'), 30_000, 'the plan on Cy’s device');

    // Every room message Ada's computer is sent, about any document.
    const toAda: string[] = [];
    const rooms = (a.host.peers as unknown as { rooms: { message(link: unknown, m: { key?: unknown }): void } }).rooms;
    const real = rooms.message.bind(rooms);
    rooms.message = (link, m) => {
      toAda.push(String(m.key));
      real(link, m);
    };

    // Both in the plan: one session, through the tunnel, each seeing the other's words as they are written.
    const user = (name: string) => ({ name, email: `${name.toLowerCase()}@example.org`, color: '#d33' });
    const inRoom = async (h: RunningHost, name: string) => {
      const res = await api(h, `/api/rooms?path=${encodeURIComponent('plan.md')}`);
      expect(res.status).toBe(200);
      const { room } = (await res.json()) as { room: string };
      const client = connectHeadless({ url: h.url.replace(/^http/, 'ws') + '/collab', room, token: h.token, user: user(name), schema: pandocMarkdown.schema });
      roomClients.push(client);
      await client.ready;
      return client;
    };
    let onBo = await inRoom(b, 'Bo');
    let onCy = await inRoom(c, 'Cy');
    // A device that opens the plan before it hears of the other's session starts one of its own; when the two meet,
    // one gives way (0077), its room renamed, and its clients are told to follow (reseeded), as the app does.
    const follow = async (client: typeof onBo, h: RunningHost, name: string) => {
      if (!client.messages.some((m) => m.type === 'reseeded')) return client;
      client.destroy();
      return inRoom(h, name);
    };
    const sessionOf = (h: RunningHost) => h.host.liveRooms().find((r) => r.path === 'plan.md')?.session ?? null;
    await until(async () => {
      onBo = await follow(onBo, b, 'Bo');
      onCy = await follow(onCy, c, 'Cy');
      return !!sessionOf(b) && sessionOf(b) === sessionOf(c);
    }, 20_000, 'Bo’s and Cy’s devices in one session of the plan');
    onBo.write(pandocMarkdown.parse('# Plan\n\nOn Friday. Bo brings cake.\n').doc);
    await until(() => onCy.read().textContent.includes('cake'), 15_000, 'Bo’s words in Cy’s room');
    onCy.write(pandocMarkdown.parse('# Plan\n\nOn Friday. Bo brings cake. Cy brings balloons.\n').doc);
    await until(() => onBo.read().textContent.includes('balloons'), 15_000, 'Cy’s words in Bo’s room');

    // Ada's computer passed it all on, and was told nothing of the plan's room: no message about it, no room of it.
    expect(toAda.filter((k) => k.includes('plan.md'))).toEqual([]);
    expect(a.host.liveRooms().some((r) => r.path === 'plan.md')).toBe(false);
    expect((await api(a, `/api/rooms?path=${encodeURIComponent('plan.md')}`)).status).not.toBe(200);
    expect(read(dirA, 'plan.md')).toBeNull();
  }, 150_000);

  it('with two servers, makes one history: between them only the lower key merges, so they never merge each other’s merges for ever (0112)', async () => {
    const { a, dirA, dirS } = await withServer();
    const key2 = crypto.keyPair();
    const dirS2 = await join_(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), null, key2, 'srv2');
    await start(dirS2, null, key2);
    const bo = await person('Bo');
    const boKey = crypto.keyPair();
    const dirB = await join_(await a.host.peers!.inviteLink({ hours: 24, once: true }), bo, boKey, 'bee');
    const b = await start(dirB, bo, boKey);
    await until(async () => (await a.host.peers!.people()).servers.length === 2, 20_000, 'both servers in');
    // Ada and Bo each write at once: work made apart, which the servers bring together.
    await Promise.all([
      api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'from-ada.md', content: '# From Ada\n' }) }),
      api(b, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'from-bo.md', content: '# From Bo\n' }) }),
    ]);
    const dirs4 = [dirA, dirB, dirS, dirS2];
    const head = (d: string) => git(d, 'rev-parse', 'HEAD');
    await until(() => dirs4.every((d) => read(d, 'from-ada.md') && read(d, 'from-bo.md')) && new Set(dirs4.map(head)).size === 1, 40_000, 'one history everywhere');
    // And it stays so: no merge of merges going on.
    const settled = head(dirA);
    await new Promise((r) => setTimeout(r, 4000 * SLOW));
    expect(dirs4.map(head)).toEqual(dirs4.map(() => settled));
  });

  it('merges work done apart, so each member takes one history from it', async () => {
    const { a, dirA, s, dirS } = await withServer();
    const bo = await person('Bo');
    const boKey = crypto.keyPair();
    const dirB = await join_(await a.host.peers!.inviteLink({ hours: 24, once: true }), bo, boKey, 'bee');
    const b = await start(dirB, bo, boKey);
    await until(async () => (await s.host.peers!.status()).devices.filter((d) => d.online).length === 2, 20_000, 'both members online to the server');
    // Each works apart, the other away.
    await stop(b);
    await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'a.md', content: '# A\n' }) });
    await until(() => read(dirS, 'a.md') !== null, 20_000, 'Ada’s work on the server');
    await stop(a);
    writeFileSync(join(dirB, 'b.md'), '# B\n');
    git(dirB, 'add', '-A');
    git(dirB, '-c', 'user.name=Bo', '-c', 'user.email=bo@example.org', 'commit', '-q', '-m', 'B, apart');
    await start(dirB, bo, boKey);
    // Bo's copy and the server's come to one history with both.
    await until(() => read(dirB, 'a.md') !== null && read(dirS, 'b.md') !== null, 20_000, 'both works on both');
    await until(() => git(dirB, 'rev-parse', 'HEAD') === git(dirS, 'rev-parse', 'HEAD'), 20_000, 'one history');
    expect(read(dirA, 'b.md')).toBeNull();
  });

  it('makes the merge itself, though a member’s key is the lower: it brings work made apart together (0099)', async () => {
    const ada = await person('Ada');
    const adaKey = crypto.keyPair();
    const dirA = repo();
    const a = await start(dirA, ada, adaKey);
    const serverKey = crypto.keyPair();
    const dirS = await join_(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), null, serverKey, 'srv', keyStarting('f'));
    const onServer: string[] = [];
    const s = await start(dirS, null, serverKey, onServer);
    const bo = await person('Bo');
    const boKey = crypto.keyPair();
    const dirB = await join_(await a.host.peers!.inviteLink({ hours: 24, once: true }), bo, boKey, 'bee', keyStarting('0'));
    let b = await start(dirB, bo, boKey);
    await until(async () => (await s.host.peers!.status()).devices.filter((d) => d.online).length === 2, 20_000, 'both members online to the server');
    // Work made apart: Ada's reaches the server while Bo is away; Bo's is made while he is away.
    await stop(b);
    await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'a.md', content: '# A\n' }) });
    await until(() => read(dirS, 'a.md') !== null, 20_000, 'Ada’s work on the server');
    await stop(a);
    writeFileSync(join(dirB, 'b.md'), '# B\n');
    git(dirB, 'add', '-A');
    git(dirB, '-c', 'user.name=Bo', '-c', 'user.email=bo@example.org', 'commit', '-q', '-m', 'B, apart');
    const onBo: string[] = [];
    b = await start(dirB, bo, boKey, onBo);
    await until(() => read(dirS, 'b.md') !== null && read(dirB, 'a.md') !== null, 20_000, 'both works on both');
    // The merge is the server's, though Bo's key is the lower (he would have made it, by the rule between two devices):
    // the server merged; Bo's device only moved to it.
    expect(git(dirS, 'log', '-1', '--merges', '--format=%H')).not.toBe('');
    expect(onServer.some((m) => /^merged /.test(m))).toBe(true);
    expect(onBo.some((m) => /^merged /.test(m))).toBe(false);
    void b;
  });

  it('has members who reach each other only through it sync through it, the tunnel for their live rooms (0099)', async () => {
    const ada = await person('Ada');
    const adaKey = crypto.keyPair();
    const dirA = repo();
    const blocked = new Set<string>();
    const onAda: string[] = [];
    const a = await start(dirA, ada, adaKey, onAda, { computer: 'a', direct: (k) => !blocked.has(k), tunnelAfterMs: 300 });
    const serverKey = crypto.keyPair();
    const dirS = await join_(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), null, serverKey, 'srv');
    const s = await start(dirS, null, serverKey, undefined, { computer: 's' });
    const bo = await person('Bo');
    const boKey = crypto.keyPair();
    const boDevice = crypto.keyPair();
    blocked.add(boDevice.publicKey.toString('hex'));
    const dirB = await join_(await a.host.peers!.inviteLink({ hours: 24, once: true }), bo, boKey, 'bee', boDevice);
    const b = await start(dirB, bo, boKey, undefined, { computer: 'b', direct: (k) => k !== a.host.peers!.node.myKey, tunnelAfterMs: 300 });
    await until(async () => (await a.host.peers!.status()).devices.some((d) => d.name === 'bee' && d.via === 'tunnel'), 20_000, 'Bo reached through the server');
    // Bo's work reaches Ada, through the server's copy: Ada never fetches from Bo through the tunnel.
    onAda.length = 0;
    await api(b, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'from-bo.md', content: '# From Bo\n' }) });
    await until(() => read(dirA, 'from-bo.md') === '# From Bo\n', 20_000, 'Bo’s file on Ada’s device');
    expect(onAda.some((m) => /brought in main from bee/.test(m))).toBe(false);
    void s;
  });

  it('changes nothing: what the server’s key signs is kept out on the members’ devices', async () => {
    const { a, dirA, s, dirS } = await withServer();
    await until(async () => (await a.host.peers!.status()).devices.some((d) => d.server && d.online), 15_000, 'the server online');
    // Whoever runs the server is refused by its host as they ask (1000 R1).
    expect((await api(s, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'planted.md', content: '# Planted\n' }) })).status).toBe(403);
    expect(existsSync(join(dirS, 'planted.md'))).toBe(false);
    // So they put a file in its folder, past that: committed there, signed by the server's key.
    writeFileSync(join(dirS, 'planted.md'), '# Planted\n');
    await s.host.serial((turn) => s.host.commitPaths(turn, ['planted.md'], 'Create planted.md'));
    expect(git(dirS, 'log', '--format=%s', '--', 'planted.md')).toBe('Create planted.md');
    // It reaches Ada's device and is kept out, the merge saying so.
    await until(() => /Kept planted\.md as it was/.test(git(dirA, 'log', '-1', '--merges', '--format=%B')), 20_000, 'the server’s change kept out');
    expect(existsSync(join(dirA, 'planted.md'))).toBe(false);
    // Ada's own work still flows to the server.
    await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'mine.md', content: '# Mine\n' }) });
    await until(() => read(dirS, 'mine.md') === '# Mine\n', 20_000, 'Ada’s file on the server');
  });

  it('is taken out by the owner; an admin may not, nor invite a server', async () => {
    const { a, s, sk } = await withServer();
    const bo = await person('Bo');
    const boKey = crypto.keyPair();
    const dirB = await join_(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'admin' }), bo, boKey, 'bee');
    const b = await start(dirB, bo, boKey);
    await until(async () => (await b.host.peers!.people()).servers.some((x) => x.key === sk) && (await b.host.peers!.people()).admin, 20_000, 'Bo an admin, seeing the server');
    expect((await b.host.peers!.people()).managesServers).toBe(false);
    await expect(b.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' })).rejects.toThrow('Only the workspace’s owner invites a server');
    await expect(b.host.peers!.removeServer(sk)).rejects.toThrow('Only the workspace’s owner removes a server');
    // Ada removes it: gone from the list everywhere, and the server's device is out.
    expect((await api(a, `/api/peers/servers/${sk}`, { method: 'DELETE' })).status).toBe(200);
    expect((await a.host.peers!.people()).servers).toEqual([]);
    await until(async () => !(await b.host.peers!.people()).servers.length, 20_000, 'the server gone on Bo’s device');
    await until(async () => (await s.host.peers!.status()).removed, 20_000, 'the server told it is out');
    expect((await a.host.peers!.people()).removals[0]).toMatchObject({ kind: 'server-out', who: 'srv', by: 'Ada' });
  });

  it('comes back when the owner invites it again, the same key in a new folder; not once its key is removed for good', async () => {
    const { a, s, sk, serverKey } = await withServer();
    await until(async () => (await a.host.peers!.status()).devices.some((d) => d.server && d.online), 15_000, 'the server online');
    expect((await api(a, `/api/peers/servers/${sk}`, { method: 'DELETE' })).status).toBe(200);
    await until(async () => (await s.host.peers!.status()).removed, 20_000, 'the server told it is out');
    await stop(s);
    // Invited back: the same server (its key), joining anew, as kuraa-server join does after a failed or removed one.
    const back = await join_(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), null, serverKey, 'srv');
    expect(read(back, 'notes.md')).toBe(NOTES);
    await until(async () => (await a.host.peers!.people()).servers.some((x) => x.key === sk), 20_000, 'the server in again');
    // Its key removed for good: no link lets it in again, and the join says why.
    expect((await api(a, `/api/peers/servers/${sk}?for-good=1`, { method: 'DELETE' })).status).toBe(200);
    expect((await a.host.peers!.people()).removals[0]).toMatchObject({ kind: 'server', who: 'srv', by: 'Ada' });
    await expect(join_(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), null, serverKey, 'srv')).rejects.toThrow('removed from the workspace for good');
  });

  it('lets people in while every member is away: by their links, their joins counting (0099)', async () => {
    const { a, s, sk } = await withServer();
    await until(async () => (await a.host.peers!.status()).devices.some((d) => d.server && d.online), 15_000, 'the server online');
    const link = await a.host.peers!.inviteLink({ hours: 24, once: true });
    // The link on record at the server, then Ada away.
    await until(async () => (await s.host.peers!.status()).devices.some((d) => d.online), 15_000, 'Ada online to the server');
    await new Promise((r) => setTimeout(r, 1000));
    await stop(a);
    const bo = await person('Bo');
    const boKey = crypto.keyPair();
    const dirB = await join_(link, bo, boKey, 'bee');
    expect(read(dirB, 'notes.md')).toBe(NOTES);
    // Bo is in: his join counts, on the server's word that it let him in.
    await until(async () => (await s.host.peers!.people()).people.some((p) => p.name === 'Bo'), 20_000, 'Bo in, as the server sees it');
    void sk;
  });

  // As the app joins, the device going on from the join (1135), and as a host started on a copy joined before.
  it.each(['going on from the join', 'started after it'])('in a sealed workspace, lets someone in by a link while every member is away, who reads its history at once by the key in the link (0757, step 4): %s', async (how) => {
    const { a, dirA, s } = await withServer();
    await until(async () => (await a.host.peers!.status()).devices.some((d) => d.server && d.online), 15_000, 'the server online');
    await a.host.peers!.seal();
    await until(async () => (await s.host.peers!.node.identity.policy()).sealed, 20_000, 'the workspace sealed on the server');
    const everyone = (await a.host.peers!.node.identity.policy()).everyone;
    const adasChain = (dir: string) => chainOf(dir, a.host.peers!.node.myKey, everyone);
    await until(() => adasChain(dirA) !== '', 20_000, 'Ada’s chain of the workspace’s history');
    expect(existsSync(join(git(dirA, 'rev-parse', '--absolute-git-dir'), 'kuraa', 'history', 'pack-logs.json'))).toBe(false);

    // Her link carries a key to the workspace's own history, sealed for which the server keeps a lockbox it cannot open.
    const link = await a.host.peers!.inviteLink({ hours: 24, once: true });
    const seed = decodeLink(link).historyKey;
    expect(seed).toMatch(/^[0-9a-f]{64}$/);
    expect(decodeLink(withoutSecret(link)).historyKey).toBeUndefined();
    const forLink = lockboxFor(xwingPublicOf(Buffer.from(seed!, 'hex')).toString('hex'));
    await until(async () => (await s.host.peers!.node.spaceKeys.records(everyone)).some((r) => r.kind === 'lockbox' && r.for === forLink), 20_000, 'the link’s lockbox on the server');
    await until(() => adasChain(s.host.dir) === adasChain(dirA), 30_000, 'Ada’s chain carried by the server');
    await new Promise((r) => setTimeout(r, 1000));
    await stop(a);

    // Bo joins by it, only the server online, which holds none of the history in the clear: he reads it at once. His
    // device's keys its own, beside his person (the other hosts here share this process's): with Ada's, it would open
    // her lockboxes, and never need the link's key.
    const boFile = join(tmp('bo-person'), 'person.json');
    const bo = await createPerson('Bo', boFile);
    const boKeys = new PersonKeys(boFile);
    const boKey = crypto.keyPair();
    const dirB = join(tmp('bee'), 'notes');
    const joined = await joinWorkspace({ dir: dirB, invitation: link, name: 'bee', person: bo, keys: boKeys, signing: boKey, bootstrap: testnet.bootstrap as never, timeoutMs: 20_000, log: log('join bee'), keep: how === 'going on from the join' });
    const onBo: string[] = [];
    const shown = log('bee');
    hosts.push(await startHost({ dir: dirB, timings: FAST, invites: {}, keys: boKeys, peers: { bootstrap: testnet.bootstrap as never, signing: boKey, person: bo, unsealed: true, ...(joined.node ? { node: joined.node } : {}) }, log: (m) => { onBo.push(m); shown?.(m); } }));
    await until(() => read(dirB, 'notes.md') === NOTES, 45_000, 'the workspace’s history on Bo’s device, by the key in the link');
    // By the key in the link: no member was online to seal it for him (said as it opens, the packs read meanwhile).
    await until(() => onBo.some((m) => m.includes('opened by the key in the link')), 10_000, 'Bo’s device saying the link’s key opened it').catch((e: Error) => {
      throw new Error(`${e.message}; Bo's device said:\n${onBo.filter((m) => /key|lockbox|sealed|history|space/i.test(m)).slice(-40).join('\n')}`);
    });
  }, 180_000);

  it('has what was done last on a device that is closed at once, sealed or not: the last words typed, and the key in a link made a moment before (1132)', async () => {
    const { ada, adaKey, a, dirA, s, dirS } = await withServer();
    const device = a.host.peers!.node.myKey;
    await until(async () => (await a.host.peers!.status()).devices.some((d) => d.server && d.online), 15_000, 'the server online');
    await until(() => read(dirS, 'notes.md') === NOTES, 20_000, 'the server’s copy');

    // Not sealed: written, and closed at once.
    expect((await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'last.md', content: '# Last\n\nWritten as Kuraa closed.\n' }) })).status).toBe(201);
    await stop(a);
    expect(git(dirA, 'log', '-1', '--format=%s', '--', 'last.md')).not.toBe('');
    await until(() => read(dirS, 'last.md') !== null, 2_000, 'what was written last, on the server');

    // Sealed: the same, with a link made a moment before.
    const again = await start(dirA, ada, adaKey);
    await until(async () => (await again.host.peers!.status()).devices.some((d) => d.server && d.online), 15_000, 'the server online again');
    await again.host.peers!.seal();
    await until(async () => (await s.host.peers!.node.identity.policy()).sealed, 20_000, 'the workspace sealed on the server');
    const everyone = (await again.host.peers!.node.identity.policy()).everyone;
    await until(() => chainOf(dirA, device, everyone) !== '' && chainOf(dirS, device, everyone) === chainOf(dirA, device, everyone), 30_000, 'Ada’s chain on the server');
    const before = git(dirA, 'rev-parse', 'HEAD');
    const chain = chainOf(dirA, device, everyone);
    expect((await api(again, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'later.md', content: '# Later\n\nWritten once sealed.\n' }) })).status).toBe(201);
    const link = await again.host.peers!.inviteLink({ hours: 24, once: true });
    const forLink = lockboxFor(xwingPublicOf(Buffer.from(decodeLink(link).historyKey!, 'hex')).toString('hex'));
    const began = Date.now();
    await stop(again);
    // Gone as soon as the server has it, not at the end of the wait.
    expect(Date.now() - began).toBeLessThan(4_500 * SLOW);
    expect(git(dirA, 'rev-parse', 'HEAD')).not.toBe(before);
    expect(chainOf(dirA, device, everyone)).not.toBe(chain);
    expect(chainOf(dirS, device, everyone)).toBe(chainOf(dirA, device, everyone));
    expect((await s.host.peers!.node.spaceKeys.records(everyone)).some((r) => r.kind === 'lockbox' && r.for === forLink)).toBe(true);
  }, 120_000);

  it('in a sealed workspace, by its chains, lets go of the plain history it held before, once a member’s chain it carries holds it (0868; the trial, 2026-12-18)', async () => {
    const { a, dirA, s, dirS } = await withServer();
    await until(async () => (await a.host.peers!.status()).devices.some((d) => d.server && d.online), 15_000, 'the server online');
    // Ada's work, said in the clear to the server before the workspace is sealed (0832: what a member's packs must hold).
    expect((await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'before.md', content: '# Before\n\nWritten before sealing.\n' }) })).status).toBe(201);
    await until(() => read(dirS, 'before.md') !== null, 20_000, 'the server’s plain copy, before the workspace is sealed');
    await a.host.peers!.seal();
    await until(async () => (await s.host.peers!.node.identity.policy()).sealed, 20_000, 'the workspace sealed on the server');
    // Ada's chain, carried by the server: the sealed packs that hold what it would let go of (0832), as pack logs were.
    await until(() => chainsIn(dirS) !== '' && chainsIn(dirS) === chainsIn(dirA), 30_000, 'Ada’s chain carried by the server');
    const branchesOn = (dir: string) => git(dir, 'for-each-ref', '--format=%(refname)', 'refs/heads/', 'refs/remotes/');
    await until(() => branchesOn(dirS) === '' && read(dirS, 'notes.md') === null, 30_000, 'the branches let go of on the server, held by Ada’s chain');
  }, 120_000);

  it('in a sealed workspace, by its chains, lets go of plain history from before after a restart too: a member whose chain it carries says which of its heads that chain holds (0832; the trial of 0868)', async () => {
    const { a, dirA, s, dirS, serverKey } = await withServer();
    await until(async () => (await a.host.peers!.status()).devices.some((d) => d.server && d.online), 15_000, 'the server online');
    await until(() => read(dirS, 'notes.md') === NOTES, 20_000, 'the server’s plain copy, before the workspace is sealed');
    const { old, putBack } = keepAside(dirS);
    await a.host.peers!.seal();
    await until(async () => (await s.host.peers!.node.identity.policy()).sealed, 20_000, 'the workspace sealed on the server');
    await until(() => chainsIn(dirS) !== '' && chainsIn(dirS) === chainsIn(dirA), 30_000, 'Ada’s chain carried by the server');
    // Restarted, still holding the plain history it had before (as App Testing's server did): what Ada said in the clear
    // before sealing is forgotten, and she says the server no branch since (0757).
    await stop(s);
    putBack();
    const logged: string[] = [];
    await start(dirS, null, serverKey, logged);
    expect(git(dirS, 'rev-parse', 'refs/heads/main')).toBe(old);
    // Ada's device, which the server holds the latest work of, says back the server's own head as held by her chain: let go.
    const branchesOn = (dir: string) => git(dir, 'for-each-ref', '--format=%(refname)', 'refs/heads/', 'refs/remotes/');
    await until(() => branchesOn(dirS) === '', 40_000, 'the plain history let go of on the restarted server').catch((e: Error) => {
      throw new Error(`${e.message}; the server said:\n${logged.filter((m) => /let go|plain|sealed|chain|keep/i.test(m)).slice(-20).join('\n')}`);
    });
  }, 150_000);

  it('in a sealed workspace, by its chains, one still holding plain history from before lets someone in by a link while every member is away, who starts with none of that history and reads it by the chains (0868; the trial, 2026-12-18)', async () => {
    const { a, dirA, s, dirS, serverKey } = await withServer();
    await until(async () => (await a.host.peers!.status()).devices.some((d) => d.server && d.online), 15_000, 'the server online');
    await until(() => read(dirS, 'notes.md') === NOTES, 20_000, 'the server’s plain copy, before the workspace is sealed');
    // What the server held in the clear before the workspace was sealed: Ada's first commit.
    const { old, putBack } = keepAside(dirS);
    await a.host.peers!.seal();
    await until(async () => (await s.host.peers!.node.identity.policy()).sealed, 20_000, 'the workspace sealed on the server');
    const before = git(dirA, 'rev-parse', 'HEAD');
    expect((await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'later.md', content: '# Later\n\nWritten once sealed.\n' }) })).status).toBe(201);
    await until(() => git(dirA, 'rev-parse', 'HEAD') !== before, 20_000, 'Ada’s commit after sealing');
    // Her link carries a key to the workspace's own history (0757), sealed for which the server keeps a lockbox.
    const link = await a.host.peers!.inviteLink({ hours: 24, once: true });
    const seed = decodeLink(link).historyKey;
    expect(seed).toMatch(/^[0-9a-f]{64}$/);
    const everyone = (await a.host.peers!.node.identity.policy()).everyone;
    const forLink = lockboxFor(xwingPublicOf(Buffer.from(seed!, 'hex')).toString('hex'));
    await until(async () => (await s.host.peers!.node.spaceKeys.records(everyone)).some((r) => r.kind === 'lockbox' && r.for === forLink), 20_000, 'the link’s lockbox on the server');
    await until(() => chainsIn(dirS) !== '' && chainsIn(dirS) === chainsIn(dirA), 30_000, 'Ada’s chain carried whole by the server');
    // The server keeps plain history from before, behind what her link vouches for, across a restart, as the owner's did
    // (what its members said in the clear, which would let it go, is not kept across one: 0832). Ada away first: a member
    // online as it starts says back which of its heads her chain holds, and it lets them go at once (0868's first gap).
    await new Promise((r) => setTimeout(r, 1000));
    await stop(a);
    await stop(s);
    putBack();
    await start(dirS, null, serverKey);
    expect(git(dirS, 'rev-parse', 'refs/heads/main')).toBe(old);

    // Bo joins by it, only the server online: its plain copy, from before what the link's maker had, is not taken, and
    // his copy starts with none, then reads the history from Ada's chain, opened by the key in the link.
    const boFile = join(tmp('bo-person'), 'person.json');
    const bo = await createPerson('Bo', boFile);
    const boKeys = new PersonKeys(boFile);
    const boKey = crypto.keyPair();
    const dirB = join(tmp('bee'), 'notes');
    await joinWorkspace({ dir: dirB, invitation: link, name: 'bee', person: bo, keys: boKeys, signing: boKey, bootstrap: testnet.bootstrap as never, timeoutMs: 20_000, log: log('join bee') });
    expect(read(dirB, 'notes.md')).toBeNull();
    // How far his copy has come (0927), each time more of it came: only his device counts, as only his copy waits.
    const counts: CopyCount[] = [];
    const original = CopyProgress.prototype.got;
    const got = vi.spyOn(CopyProgress.prototype, 'got').mockImplementation(function (this: CopyProgress, id: string, bytes: number) {
      const was = this.count();
      original.call(this, id, bytes);
      const now = this.count();
      if (now && now.came !== was?.came) counts.push(now);
    });
    const onBo: string[] = [];
    const shown = log('bee');
    const boHost = await startHost({ dir: dirB, timings: FAST, invites: {}, keys: boKeys, peers: { bootstrap: testnet.bootstrap as never, signing: boKey, person: bo, unsealed: true }, log: (m) => { onBo.push(m); shown?.(m); } });
    hosts.push(boHost);
    // Said while it waits, as the hub's list asks: how far, with why.
    const said: (CopyCount | undefined)[] = [];
    const asking = setInterval(() => void (boHost.host.awaitingHistory && said.push(boHost.host.historyWait?.came)), 5);
    await until(() => read(dirB, 'notes.md') === NOTES && read(dirB, 'later.md') !== null, 45_000, 'the workspace’s history on Bo’s device, by the chains and the key in the link').catch((e: Error) => {
      // Nothing of its keys or history said (v0.34.1's candidate, once): all it said, as whether it reached the
      // restarted server at all is then the question.
      const about = onBo.filter((m) => /key|lockbox|sealed|history|space|chain/i.test(m));
      throw new Error(`${e.message}; Bo's device said${about.length ? '' : ' (nothing of keys or history, so all of it)'}:\n${(about.length ? about : onBo).slice(-40).join('\n')}`);
    }).finally(() => {
      clearInterval(asking);
      got.mockRestore();
    });
    // From some of it to all of it, never back, of the same whole; and said so while it waited.
    expect(counts.length).toBeGreaterThan(1);
    expect(counts[0]!.came).toBeLessThan(counts[0]!.of);
    expect(counts.at(-1)!.came).toBe(counts.at(-1)!.of);
    for (const [i, c] of counts.entries()) if (i) expect(c.came).toBeGreaterThanOrEqual(counts[i - 1]!.came);
    expect(said.some((c) => c && c.of === counts.at(-1)!.of)).toBe(true);
    // Its history come: nothing said to be counted.
    await until(() => !boHost.host.awaitingHistory, 10_000, 'Bo’s copy no longer waiting');
    expect(boHost.host.historyWait?.came).toBeUndefined();
  }, 180_000);

  it('is not joined through where the copy it offers holds a change no one who may made', async () => {
    const { a, s, dirS } = await withServer();
    await until(async () => (await a.host.peers!.status()).devices.some((d) => d.server && d.online), 15_000, 'the server online');
    const link = await a.host.peers!.inviteLink({ hours: 24, once: true });
    await new Promise((r) => setTimeout(r, 1000));
    await stop(a);
    // Whoever runs the server plants a change, unsigned, in its copy.
    writeFileSync(join(dirS, 'notes.md'), '# Notes\n\nPlanted.\n');
    git(dirS, 'add', '-A');
    git(dirS, '-c', 'user.name=x', '-c', 'user.email=x@example.org', 'commit', '-q', '-m', 'Planted');
    const bo = await person('Bo');
    await expect(join_(link, bo, crypto.keyPair(), 'bee')).rejects.toThrow(/a change no one who may made/);
    void s;
  });

  it('refuses a link for a server to anyone with an identity', async () => {
    const { a } = await withServer();
    const link = await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' });
    const cy = await person('Cy');
    await expect(join_(link, cy, crypto.keyPair(), 'cee')).rejects.toThrow('This invite link is for a server');
  });
});

describe('the policy settled with a server (0903)', () => {
  it('settled by the owner’s device alone, never by the server; the only server stopped and taken out, its removal is placed too', async () => {
    const { a, s, sk } = await withServer();
    const idA = a.host.peers!.node.identity;
    const idS = s.host.peers!.node.identity;
    const adaDevice = a.host.peers!.node.myKey;
    // Everything placed, on both, in a chain written by Ada's device alone.
    const allPlaced = async (id: Identity) => {
      const r = await id.settled();
      return r.chain.length > 0 && r.tail.length === 0 && r.waitingFor === null;
    };
    await until(async () => (await allPlaced(idA)) && (await allPlaced(idS)), 20_000, 'the order settled on both');
    const makers = async (id: Identity) => [...new Set((await id.records()).filter((r) => r.kind === 'checkpoint').map((r) => r.by))];
    expect(await makers(idA)).toEqual([adaDevice]);
    expect(await makers(idS)).toEqual([adaDevice]);
    expect((await idA.settled()).chain.map((c) => c.id)).toEqual((await idS.settled()).chain.map((c) => c.id));
    // Gone for good, then taken out: the removal placed by Ada's device, nothing waiting on the server.
    await stop(s);
    expect((await api(a, `/api/peers/servers/${sk}`, { method: 'DELETE' })).status).toBe(200);
    await until(async () => {
      const r = await idA.settled();
      return r.tail.length === 0 && r.placed.some((x) => x.kind === 'policy' && x.op?.t === 'revoke' && x.op.who === sk);
    }, 20_000, 'the server’s removal placed');
    expect(await makers(idA)).toEqual([adaDevice]);
    expect(await a.host.peers!.node.settling()).toMatchObject({ unmovedSince: null, waitingFor: null });
  });
});

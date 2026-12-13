// Your devices stated afresh (decision 0702, step 3d, fourth part): a device vouched for before statements is no device
// of its person's from rules 17, and keeps a workspace it is in at 16. Its identity's holder lists it in Settings › You;
// confirmed there, a statement naming the box key it said in your settings is put there for it, which it takes and says
// in each workspace as its own, and the workspace is raised to 17. One left unticked is removed.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { DEVICE_RULES, KNOWN_RULES } from '../src/peers/policy.js';
import { createPerson, readPerson, signingKey, signingFile, vouchFor } from '../src/peers/person.js';
import { keepVouched, requestKey } from '../src/peers/holder.js';
import { boxKeys } from '../src/boxKey.js';
import { readStatements, changeStatements } from '../src/you.js';
import { startHub, type RunningHub } from './kuraa-host.js';
import type { YouKeeper } from '../src/youStore.js';

const SLOW = Number(process.env.KURAA_TEST_SLOW ?? 1);
const dirs: string[] = [];
const hubs: RunningHub[] = [];
let testnet: Testnet;

beforeAll(async () => {
  testnet = await createTestnet(3);
});
afterAll(async () => {
  await testnet.destroy();
});
afterEach(async () => {
  for (const h of hubs.splice(0)) await h.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function temp(prefix: string): string {
  const d = mkdtempSync(join(tmpdir(), prefix));
  dirs.push(d);
  return d;
}

async function until(cond: () => boolean | Promise<boolean>, ms: number, what: string, state?: () => Promise<string>): Promise<void> {
  const end = Date.now() + ms * SLOW;
  while (Date.now() < end) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Timed out waiting for ${what}${state ? `\n${await state().catch((e: Error) => `(state not read: ${e.message})`)}` : ''}`);
}

const hex = (b: Buffer) => b.toString('hex');

describe('your settings’ statements (0702)', () => {
  it('keep a statement by the signing key it names, an object, taken back by null; the rest passed over', () => {
    const key = 'ab'.repeat(32);
    let t = changeStatements('', { [key]: { id: 'x', proof: 'p' }, nothex: { id: 'y' }, ['cd'.repeat(32)]: 'not a vouch' }, 1000);
    expect(readStatements(t)).toEqual({ [key]: { id: 'x', proof: 'p' } });
    t = changeStatements(t, { [key]: null }, 900);
    expect(readStatements(t)).toEqual({});
    // A null for one it never had: nothing written.
    expect(changeStatements('', { [key]: null }, 1000)).toBe(changeStatements('', {}, 1000));
  });
});

describe('your devices stated afresh (0702)', () => {
  /** A computer of Ada's: a hub of its own, keeping her settings, its identity's file `file`. */
  async function computer(name: string, file: string) {
    const home = temp(`kuraa-stated-${name}-`);
    // Its log's last lines, said where a wait fails (state).
    const lines: string[] = [];
    const h = await startHub({
      defaultRoot: join(home, 'workspaces'), registry: join(home, 'workspaces.json'), you: { dir: join(home, 'you') }, deviceName: name, personFile: file,
      hosts: { timings: { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300, onlineMs: 300 } },
      peers: { bootstrap: testnet.bootstrap as never, lan: false, computer: name },
      log: (m) => {
        if (process.env.PEER_LOG) console.log(`[${name}] ${m}`);
        lines.push(`${new Date().toISOString().slice(11, 23)} ${m}`);
        if (lines.length > 80) lines.shift();
      },
    });
    hubs.push(h);
    const call = async <T>(path: string, init: RequestInit = {}): Promise<{ status: number; body: T }> => {
      const r = await fetch(h.url + path, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
      return { status: r.status, body: (await r.json()) as T };
    };
    const you = (h.hub as unknown as { you: YouKeeper }).you;
    await until(() => !!you.host, 30_000, `${name} to keep Ada's settings`);
    /** For a failure: its settings' workspace, whether one is still being taken, their rules, who they say is whose, its links, and its log's last lines. */
    const state = async () => {
      const node = you.host?.host.peers?.node;
      return `${name}: ${JSON.stringify({
        workspace: (await node?.identity.workspace())?.id.slice(0, 8) ?? null, arriving: you.arriving,
        rules: node ? (await node.policy()).policy.rulesVersion : null,
        people: node ? (await node.identity.people()).map((p) => ({ person: p.key.slice(0, 8), keys: p.keys.map((k) => k.slice(0, 8)) })) : null,
        links: node ? [...node.links.values()].map((l) => ({ key: l.key.slice(0, 8), accepted: !!l.accepted })) : null,
      })}\n  ${lines.join('\n  ')}`;
    };
    return { h, call, you, state };
  }

  type Me = { person: { identity: { id: string } | null; keys: { key: string; thisComputer: boolean; stated: boolean }[] } };

  it('states a device vouched for the old way once its holder confirms it; then your settings start afresh (0712)', async () => {
    // Ada's identity, held on the laptop.
    const laptopFile = join(temp('kuraa-stated-ada-'), 'person.json');
    const ada = await createPerson('Ada', laptopFile);
    // The desktop, vouched for before statements: its vouch names no box key.
    const desktopFile = join(temp('kuraa-stated-desk-'), 'person.json');
    const asked = await requestKey(desktopFile);
    const desk = hex(asked.key.publicKey);
    await keepVouched(vouchFor(ada, desk, ada.name), { key: asked.key, pending: asked.pending }, desktopFile);
    expect((await readPerson(desktopFile))?.secretKey).toBeNull();

    // The desktop's settings, founded there, which the laptop takes: at 16, as the desktop is no device of Ada's from 17,
    // and not started afresh (0712) while a device of their owner's has no statement, which it would shut out.
    const desktop = await computer('Desktop', desktopFile);
    const laptop = await computer('Laptop', laptopFile);
    await laptop.you.join((await desktop.you.source())!);
    const rules = async () => (await laptop.you.host!.host.peers!.node.policy()).policy.rulesVersion;
    const listed = async () => (await laptop.call<Me>('/api/person')).body.person.keys.find((k) => k.key === desk);
    const both = async () => `${await laptop.state()}\n${await desktop.state()}`;
    await until(async () => (await listed()) !== undefined, 60_000, 'the laptop to list the desktop among Ada’s devices', both);
    expect(await listed()).toMatchObject({ thisComputer: false, stated: false });
    expect(await rules()).toBeLessThan(DEVICE_RULES);

    // The desktop's box key, said in Ada's settings by the desktop itself; the laptop confirms it is hers.
    const box = hex((await boxKeys(desktopFile)).publicKey);
    await until(async () => (await laptop.you.keys())?.boxes[desk]?.box === box, 60_000, 'the desktop’s box key in Ada’s settings');
    const confirmed = await laptop.call<{ waiting: string[] }>('/api/person/devices/confirm', { method: 'POST', body: JSON.stringify({ keep: [desk], remove: [] }) });
    expect(confirmed).toMatchObject({ status: 200, body: { waiting: [] } });
    // Its statement, in Ada's settings by its key, naming its box.
    expect((await laptop.you.statements())?.[desk]).toMatchObject({ id: ada.id, box });

    // Taken by the desktop as its vouch, said in the workspace: every device of Ada's stated, and her settings started
    // afresh, judged by the latest rules, the desktop a device of hers there.
    await until(() => (JSON.parse(readFileSync(join(desktopFile, '..', 'vouched.json'), 'utf8')) as { box?: string }).box === box, 60_000, 'the desktop to take its statement');
    await until(async () => (await listed())?.stated === true, 60_000, 'the desktop stated in Ada’s settings');
    await until(async () => (await rules()) === KNOWN_RULES, 60_000, 'Ada’s settings started afresh');
    expect((await laptop.you.host!.host.peers!.node.identity.personOf(desk))?.key).toBe(ada.id);
    // Still the desktop's own key, the same identity.
    expect(hex((await signingKey(signingFile(desktopFile))).publicKey)).toBe(desk);
    expect((await readPerson(desktopFile))?.id).toBe(ada.id);
  }, 240_000);
});

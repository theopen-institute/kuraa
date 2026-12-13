// Pairing words in the app (0171): an invite link made here shown as a code
// (POST /api/pair), typed in another hub's Add workspace (its join) to join by;
// a new device's words, typed on the device holding the identity (0454).
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { startHost, startHub, type RunningHost, type RunningHub } from './kuraa-host.js';

const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 };
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const dirs: string[] = [];
const running: (RunningHub | RunningHost)[] = [];
let testnet: Testnet;
const personBefore = process.env.KURAA_PERSON;

beforeAll(async () => {
  testnet = await createTestnet(3);
});
afterAll(async () => {
  await testnet.destroy();
  if (personBefore === undefined) delete process.env.KURAA_PERSON;
  else process.env.KURAA_PERSON = personBefore;
});
afterEach(async () => {
  for (const r of running.splice(0)) await r.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function temp(prefix: string): string {
  const d = mkdtempSync(join(tmpdir(), prefix));
  dirs.push(d);
  return d;
}

const api = (r: { url: string; token: string }, path: string, init: RequestInit = {}) =>
  fetch(r.url + path, { ...init, headers: { authorization: `Bearer ${r.token}`, 'content-type': 'application/json' } });
const post = (r: { url: string; token: string }, path: string, b: unknown) => api(r, path, { method: 'POST', body: JSON.stringify(b) });

async function stateOf(r: RunningHost, id: string): Promise<string> {
  return ((await (await api(r, `/api/pair/${id}`)).json()) as { state: string }).state;
}

describe('pairing words in the app', () => {
  it('joins a workspace by the words of its invite link, shown on the computer that made it', async () => {
    const source = temp('kuraa-pair-src-');
    git(source, 'init', '-q', '-b', 'main');
    git(source, 'config', 'user.name', 'Ada');
    git(source, 'config', 'user.email', 'ada@example.org');
    writeFileSync(join(source, 'notes.md'), '---\ntitle: Notes\n---\n\nHello.\n');
    mkdirSync(join(source, '.kuraa'));
    writeFileSync(join(source, '.kuraa', 'workspace.json'), '{"name":"Ada’s notes"}\n');
    git(source, 'add', '-A');
    git(source, 'commit', '-q', '-m', 'Initial');
    const peers = { bootstrap: testnet.bootstrap as never };
    const a = await startHost({ dir: source, timings: FAST, peers, invites: { peers } });
    running.push(a);
    const made = (await (await post(a, '/api/peers/links', { hours: 1, once: true })).json()) as { link: string };

    // Only a link: nothing else is shown as a code for an invite.
    expect((await post(a, '/api/pair', { kind: 'invite', line: 'kuraa-device:abc' })).status).toBe(400);
    const offered = await post(a, '/api/pair', { kind: 'invite', line: made.link });
    expect(offered.status).toBe(201);
    const { id, code } = (await offered.json()) as { id: string; code: string };
    expect(code).toMatch(/^[a-z]+ [a-z]+ [a-z]+ [a-z]+$/);
    expect(await stateOf(a, id)).toBe('waiting');

    const h = await startHub({ root: temp('kuraa-pair-hub-'), hosts: { timings: FAST }, peers });
    running.push(h);
    // A word misspelt: said to be no code, before anything is looked for.
    const typo = await post(h, '/hub/api/workspaces', { kind: 'join', invitation: 'zzzz guitar sunset' });
    expect(typo.status).toBe(400);
    expect(((await typo.json()) as { error: string }).error).toContain('Not a pairing code');

    // Typed loosely, while the hub says it is fetching the link first.
    const steps = new Set<string>();
    let done = false;
    const joined = post(h, '/hub/api/workspaces', { kind: 'join', invitation: code.toUpperCase().replace(/ /g, '-'), progress: 'pairing-join-1' }).finally(() => {
      done = true;
    });
    while (!done) {
      const s = await api(h, '/hub/api/joins/pairing-join-1');
      if (s.status === 200) steps.add(((await s.json()) as { step: string }).step);
      await new Promise((r) => setTimeout(r, 20));
    }
    const res = await joined;
    expect(res.status).toBe(201);
    expect(steps).toContain('pairing');
    const { workspace } = (await res.json()) as { workspace: { name: string } };
    expect(workspace.name).toBe('Ada’s notes');
    expect(await stateOf(a, id)).toBe('paired');
  }, 120_000);

  it('adds a device by the words it shows, typed on the device holding the identity (0454)', async () => {
    const peers = { bootstrap: testnet.bootstrap as never };
    const homeA = temp('kuraa-pair-a-');
    const homeB = temp('kuraa-pair-b-');
    process.env.KURAA_PERSON = join(homeA, 'person.json');
    const a = await startHost({ dir: temp('kuraa-pair-me-'), init: true, managePerson: true, peers });
    running.push(a);
    // Its identity, made as it started (managePerson).
    await post(a, '/api/person', { name: 'Ada' });
    const me = (await (await api(a, '/api/person')).json()) as { person: { identity: { id: string; key: string; name: string } } };
    // The holder shows no words for its identity: the other way round is gone.
    expect((await post(a, '/api/pair', { kind: 'identity' })).status).toBe(400);

    // The new device: a person file of its own; it shows the words, asking to be vouched for.
    process.env.KURAA_PERSON = join(homeB, 'person.json');
    const b = await startHost({ dir: temp('kuraa-pair-other-'), init: true, managePerson: true, peers });
    running.push(b);
    const before = ((await (await api(b, '/api/person')).json()) as { person: { identity: { id: string } | null } }).person.identity;
    const offered = await post(b, '/api/pair', { kind: 'device' });
    expect(offered.status).toBe(201);
    const { id, code } = (await offered.json()) as { id: string; code: string };

    // The holder types them: what asks is said first, and nothing is signed for it until its person says it is theirs
    // (0473 W4). Not theirs: nothing given, and the device's words still stand, to be typed again.
    process.env.KURAA_PERSON = join(homeA, 'person.json');
    const asks = async () => {
      const r = await post(a, '/api/person/devices/add', { line: code });
      expect(r.status).toBe(202);
      return (await r.json()) as { asking: string; name: string; key: string };
    };
    const first = await asks();
    expect(first.key).toMatch(/^[0-9a-f]{64}$/);
    expect(typeof first.name).toBe('string');
    const no = await post(a, '/api/person/asking', { asking: first.asking, yes: false });
    expect(await no.json()).toEqual({ declined: true });
    expect((await post(a, '/api/person/asking', { asking: first.asking, yes: true })).status).toBe(404);
    process.env.KURAA_PERSON = join(homeB, 'person.json');
    expect(await stateOf(b, id)).toBe('waiting');
    expect(((await (await api(b, '/api/person')).json()) as { person: { identity: { id: string } | null } }).person.identity?.id).not.toBe(me.person.identity.id);
    process.env.KURAA_PERSON = join(homeA, 'person.json');
    const ask = await asks();
    const added = await post(a, '/api/person/asking', { asking: ask.asking, yes: true });
    expect(added.status).toBe(200);
    const got = (await added.json()) as { key: string; name: string };
    expect(got).toEqual({ key: ask.key, name: ask.name });

    process.env.KURAA_PERSON = join(homeB, 'person.json');
    await expect.poll(() => stateOf(b, id)).toBe('paired');
    const there = ((await (await api(b, '/api/person')).json()) as { person: { signing: string; identity: { id: string; name: string; key: string; keyHere: string | null } } }).person;
    // Ada's identity, its public half only: vouched for, never held here.
    expect(there.identity).toMatchObject({ id: me.person.identity.id, name: me.person.identity.name, key: me.person.identity.key, keyHere: null });
    expect(there.signing).toBe(got.key);
    const kept = JSON.parse(readFileSync(join(homeB, 'person.json'), 'utf8')) as Record<string, unknown>;
    expect(kept.secretKey).toBeUndefined();
    expect(JSON.parse(readFileSync(join(homeB, 'vouched.json'), 'utf8'))).toMatchObject({ id: me.person.identity.id, personKey: me.person.identity.key });
    // An identity this host made for itself before was put aside, its signing key with it.
    if (before && before.id !== me.person.identity.id) expect(readdirSync(homeB).some((f) => f.startsWith('person.json.replaced-'))).toBe(true);
    // Acts needing the identity's key are not done here: asked for (428).
    const asked = await post(b, '/api/person/revoke', { key: 'ab'.repeat(32) });
    expect(asked.status).toBe(428);
    expect(await asked.json()).toMatchObject({ needIdentity: true });

    // Move… (0454): this device shows words to keep the identity; the holder types them, and lets its key go.
    const moveOffered = await post(b, '/api/pair', { kind: 'move' });
    expect(moveOffered.status).toBe(201);
    const move = (await moveOffered.json()) as { id: string; code: string };
    process.env.KURAA_PERSON = join(homeA, 'person.json');
    const moving = await post(a, '/api/person/move', { line: move.code });
    expect(moving.status).toBe(202);
    const moveAsk = (await moving.json()) as { asking: string; key: string };
    expect(moveAsk.key).toBe(got.key);
    const moved = await post(a, '/api/person/asking', { asking: moveAsk.asking, yes: true });
    expect(moved.status).toBe(200);
    expect(await moved.json()).toMatchObject({ key: got.key, person: { identity: { id: me.person.identity.id, keyHere: null } } });
    expect(JSON.parse(readFileSync(join(homeA, 'person.json'), 'utf8')).secretKey).toBeUndefined();
    process.env.KURAA_PERSON = join(homeB, 'person.json');
    await expect.poll(() => stateOf(b, move.id)).toBe('paired');
    const holder = ((await (await api(b, '/api/person')).json()) as { person: { identity: { key: string; keyHere: string | null; only: boolean } } }).person.identity;
    expect(holder).toMatchObject({ keyHere: 'file', only: true });
    expect(holder.key).not.toBe(me.person.identity.key);

    // Words of a device typed where an invite is wanted: said where they go.
    const again = (await (await post(b, '/api/pair', { kind: 'device' })).json()) as { code: string };
    process.env.KURAA_PERSON = join(homeA, 'person.json');
    const h = await startHub({ root: temp('kuraa-pair-hub-'), hosts: { timings: FAST }, peers });
    running.push(h);
    const wrong = await post(h, '/hub/api/workspaces', { kind: 'join', invitation: again.code });
    expect(wrong.status).toBe(400);
    expect(((await wrong.json()) as { error: string }).error).toContain('Add a device');
  }, 120_000);
});

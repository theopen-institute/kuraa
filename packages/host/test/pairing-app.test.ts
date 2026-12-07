// Pairing words in the app (0171): an invite link made here shown as a code
// (POST /api/pair), typed in another hub's Add workspace (its join) to join by;
// an identity shown as a code, typed in Sign in here (/api/person/import).
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { startHost, startHub, type RunningHost, type RunningHub } from '../src/index.js';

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
    expect((await post(a, '/api/pair', { kind: 'invite', line: 'kuraa-id:abc' })).status).toBe(400);
    const offered = await post(a, '/api/pair', { kind: 'invite', line: made.link });
    expect(offered.status).toBe(201);
    const { id, code } = (await offered.json()) as { id: string; code: string };
    expect(code).toMatch(/^[a-z]+ [a-z]+ [a-z]+$/);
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

  it('signs in on another computer by the words of an identity', async () => {
    const peers = { bootstrap: testnet.bootstrap as never };
    const a = await startHost({ dir: temp('kuraa-pair-me-'), init: true, managePerson: true, peers });
    running.push(a);
    const homeA = temp('kuraa-pair-a-');
    const homeB = temp('kuraa-pair-b-');
    process.env.KURAA_PERSON = join(homeA, 'person.json');
    // No identity yet: nothing to show.
    expect((await post(a, '/api/pair', { kind: 'identity' })).status).toBe(404);
    const me = (await (await post(a, '/api/person', { name: 'Ada' })).json()) as { person: { identity: { id: string } } };
    const offered = await post(a, '/api/pair', { kind: 'identity' });
    expect(offered.status).toBe(201);
    const { id, code } = (await offered.json()) as { id: string; code: string };

    // The other computer: a person file of its own, the words typed where the line would be pasted.
    process.env.KURAA_PERSON = join(homeB, 'person.json');
    const b = await startHost({ dir: temp('kuraa-pair-other-'), init: true, managePerson: true, peers });
    running.push(b);
    // Words are not kept unseen (0453, L2): read first, whose identity they carried said, then its line kept.
    expect((await post(b, '/api/person/import', { line: code })).status).toBe(400);
    const before = ((await (await api(b, '/api/person')).json()) as { person: { identity: { name: string } | null } }).person.identity;
    const arrived = await post(b, '/api/person/arrived', { line: code });
    expect(arrived.status).toBe(200);
    const got = (await arrived.json()) as { line: string; id: string; name: string; replaces: string | null };
    // Whom it replaces here: the identity this host made for its computer as it started, if it did.
    expect(got).toMatchObject({ id: me.person.identity.id, name: 'Ada', replaces: before?.name ?? null });
    expect(got.line).toMatch(/^kuraa-id:/);
    const imported = await post(b, '/api/person/import', { line: got.line });
    expect(imported.status).toBe(200);
    expect(((await imported.json()) as { person: { identity: { id: string; name: string } } }).person.identity).toMatchObject({ id: me.person.identity.id, name: 'Ada' });
    await expect.poll(() => stateOf(a, id)).toBe('paired');

    process.env.KURAA_PERSON = join(homeA, 'person.json');
  }, 120_000);
});

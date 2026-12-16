// The server keeping your identity, where it keeps your workspaces too (0697), as your app hands them: kept among your
// servers as it says so (`/auth/api/info`), unmarked when it no longer does or keeps your identity no longer; each
// workspace you own handed once, none you do not own, none it is in already; the rest left for the next run where it is
// not reached; none with New workspaces unticked.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createServer, type Server } from 'node:http';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { serverInfoMessage } from '../src/peers/records.js';
import { AccountServer, atOf, keepsAt, type GivenToYou, type WorkspaceHeld } from '../src/hub-accountServer.js';
import { HttpError } from '../src/base/errors.js';
import type { YourServer, YourServers } from '../src/yourServers.js';
import type { ServerLine } from '../src/peers/serverLine.js';

/** The server's key: what its page says of itself signed by it (0709). */
const serverPair = crypto.keyPair();
const SERVER = serverPair.publicKey.toString('hex');
const AT = 'b'.repeat(64);
const ME = 'c'.repeat(64);
const dirs: string[] = [];
/** The keepers made, stopped after each test: each keeps a question open to its server. */
const keepers: AccountServer[] = [];
const servers: Server[] = [];

afterEach(async () => {
  for (const s of servers.splice(0)) await new Promise((r) => s.close(r));
  for (const k of keepers.splice(0)) k.stop();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** A server's web side saying what it keeps, at a port on this computer: signed by its key, as a server signs it (0709). */
async function web(info: () => Record<string, unknown>): Promise<string> {
  let origin = '';
  const signed = () => {
    const v = info();
    return { ...v, proof: crypto.sign(serverInfoMessage(origin, String(v.key), typeof v.at === 'string' ? v.at : ''), serverPair.secretKey).toString('hex') };
  };
  const s = createServer((req, res) => {
    res.writeHead(req.url === '/auth/api/info' ? 200 : 404, { 'content-type': 'application/json' });
    res.end(JSON.stringify(req.url === '/auth/api/info' ? signed() : {}));
  });
  servers.push(s);
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
  origin = `http://localhost:${(s.address() as { port: number }).port}`;
  return origin;
}

/** Your servers, as kept: the entries alone, changed as YourServers changes them. */
function yours(start: YourServer[] = []) {
  const kept = new Map(start.map((s) => [s.key, s]));
  const fake = {
    accountServer: async () => [...kept.values()].find((s) => s.account) ?? null,
    keepAccount: async (line: ServerLine, keeps = true) => {
      const before = kept.get(line.key);
      const s: YourServer = before ? { ...before, at: line.at, account: true, keeps: keeps || undefined } : { ...line, newWorkspaces: keeps, paired: 1, account: true, keeps: keeps || undefined };
      kept.set(s.key, s);
      return s;
    },
    markJoined: async (key: string, w: string) => {
      const s = kept.get(key)!;
      kept.set(key, { ...s, joined: [...(s.joined ?? []), w] });
    },
    setKept: async (key: string, ids: string[]) => {
      const s = kept.get(key)!;
      kept.set(key, { ...s, kept: ids });
    },
    setSets: async (key: string, sets: YourServer['sets'] | null) => {
      const s = kept.get(key)!;
      if (JSON.stringify(s.sets ?? null) === JSON.stringify(sets)) return false;
      kept.set(key, { ...s, sets: sets ?? undefined });
      return true;
    },
    notAccount: async (key: string) => {
      const s = kept.get(key);
      if (s) kept.set(key, { ...s, account: undefined });
    },
    markHanded: async (key: string, w: string) => {
      const s = kept.get(key)!;
      kept.set(key, { ...s, handed: [...(s.handed ?? []), w] });
    },
  };
  return { kept, servers: fake as unknown as YourServers };
}

function keeper(o: { origin: string | null; servers: YourServers; workspaces: WorkspaceHeld[]; give?: (key: string, entry: string) => Promise<void>; given?: () => GivenToYou[] | null; sets?: () => YourServer['sets'] | null; held?: string[] }) {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-account-server-'));
  dirs.push(dir);
  const personFile = join(dir, 'person.json');
  if (o.origin) writeFileSync(join(dir, 'account.json'), JSON.stringify({ server: o.origin, email: 'ada@example.org' }));
  const given: string[] = [];
  const joined: string[] = [];
  const log: string[] = [];
  // A question held as the server holds it: answered when the test says something changed (`change`), or let go of.
  const held = new Set<() => void>();
  const setsTold: number[] = [];
  const asked: { wait?: number; since?: string }[] = [];
  const k = new AccountServer({
    personFile,
    servers: () => o.servers,
    personId: async () => ME,
    workspaces: async () => o.workspaces,
    give: async (key, entry) => {
      await o.give?.(key, entry);
      given.push(entry);
    },
    given: async (_account, _key, w) => {
      asked.push({ ...(w?.wait ? { wait: w.wait } : {}), ...(w?.since ? { since: w.since } : {}) });
      if (w?.wait) {
        await new Promise<void>((resolve) => {
          held.add(resolve);
          w.signal?.addEventListener('abort', () => resolve(), { once: true });
        });
      }
      const g = o.given?.() ?? null;
      const sets = o.sets?.() ?? null;
      return g && { given: g, sets, digest: JSON.stringify([g, sets]) };
    },
    held: async (ws) => !!o.held?.includes(ws),
    join: async (link) => void joined.push(link),
    setsChanged: () => void setsTold.push(1),
    log: (m) => log.push(m),
  });
  keepers.push(k);
  const change = () => {
    for (const f of held) f();
    held.clear();
  };
  return { k, given, joined, log, asked, change, waiting: () => held.size, setsTold };
}

const w = (entry: string, o: Partial<WorkspaceHeld> = {}): WorkspaceHeld => ({ entry, id: `id-${entry}`, name: entry, owned: true, servers: new Set(), ...o });

describe('the server keeping your identity, as your app hands it your workspaces (0697)', () => {
  it('kept among your servers and handed each workspace you own once; none you do not own, none it is in', async () => {
    const origin = await web(() => ({ key: SERVER, name: 'Ours', accounts: { domains: null, byInvitation: false, passkeys: true, keeps: { at: AT } } }));
    const { kept, servers } = yours();
    const workspaces = [w('mine'), w('theirs', { owned: false }), w('in', { servers: new Set([SERVER]) })];
    const { k, given } = keeper({ origin, servers, workspaces });
    await k.run();
    expect(kept.get(SERVER)).toMatchObject({ name: 'Ours', at: AT, account: true, newWorkspaces: true });
    expect(given).toEqual(['mine']);
    expect(kept.get(SERVER)!.handed).toEqual(['id-mine', 'id-in']);
    // Again: nothing handed twice, though the owner took it out of `mine` meanwhile.
    workspaces[0] = w('mine', { servers: new Set() });
    await k.run();
    expect(given).toEqual(['mine']);
  });

  it('none with New workspaces unticked; where it is not reached, the rest wait for the next run', async () => {
    const origin = await web(() => ({ key: SERVER, name: 'Ours', accounts: { keeps: { at: AT } } }));
    const off = yours([{ key: SERVER, name: 'Ours', at: AT, newWorkspaces: false, paired: 1, account: true }]);
    const quiet = keeper({ origin, servers: off.servers, workspaces: [w('one')] });
    await quiet.k.run();
    expect(quiet.given).toEqual([]);

    const on = yours();
    let reached = false;
    const tries: string[] = [];
    const later = keeper({ origin, servers: on.servers, workspaces: [w('one'), w('two')], give: async (_, entry) => {
      tries.push(entry);
      if (!reached) throw new HttpError(502, 'not reached');
    } });
    await later.k.run();
    expect(tries).toEqual(['one']);
    expect(on.kept.get(SERVER)!.handed).toBeUndefined();
    reached = true;
    await later.k.run();
    expect(later.given).toEqual(['one', 'two']);
  });

  it('unmarked where it keeps no workspaces of its accounts’ now, or no longer keeps your identity', async () => {
    let keeps = true;
    const origin = await web(() => ({ key: SERVER, name: 'Ours', accounts: keeps ? { keeps: { at: AT } } : { domains: null } }));
    const { kept, servers } = yours();
    await keeper({ origin, servers, workspaces: [] }).k.run();
    expect(kept.get(SERVER)?.account).toBe(true);
    keeps = false;
    await keeper({ origin, servers, workspaces: [w('one')] }).k.run();
    expect(kept.get(SERVER)?.account).toBeUndefined();
    keeps = true;
    await keeper({ origin, servers, workspaces: [] }).k.run();
    expect(kept.get(SERVER)?.account).toBe(true);
    // Moved back to your own control: no account file.
    await keeper({ origin: null, servers, workspaces: [] }).k.run();
    expect(kept.get(SERVER)?.account).toBeUndefined();
  });

  it('joins each workspace it gives you once, by the link bound to this device; none you are in, hold, or joined before; remembers those to keep (0698)', async () => {
    // A server keeping only your identity: kept as yours, no new workspaces handed it; what it gives, taken.
    const origin = await web(() => ({ key: SERVER, name: 'Ours', accounts: { domains: null, at: AT } }));
    const { kept, servers } = yours();
    let given: GivenToYou[] = [
      { workspace: 'w-new', name: 'New', kept: true, link: 'kuraa-invite:new' },
      { workspace: 'w-in', name: 'In', kept: false, member: true },
      { workspace: 'w-here', name: 'Here', kept: false, link: 'kuraa-invite:here' },
      { workspace: 'w-wait', name: 'Wait', kept: false, waiting: true },
    ];
    const one = keeper({ origin, servers, workspaces: [w('mine')], given: () => given, held: ['w-here'] });
    await one.k.run();
    expect(kept.get(SERVER)).toMatchObject({ account: true, newWorkspaces: false, kept: ['w-new'] });
    expect(kept.get(SERVER)!.keeps).toBeFalsy();
    expect(one.given).toEqual([]);
    expect(one.joined).toEqual(['kuraa-invite:new']);
    expect(kept.get(SERVER)!.joined!.sort()).toEqual(['w-here', 'w-in', 'w-new']);
    // Again, the one left by its person since: not joined again; the one waiting, once its link comes.
    given = [{ workspace: 'w-new', name: 'New', kept: true, link: 'kuraa-invite:new' }, { workspace: 'w-wait', name: 'Wait', kept: false, link: 'kuraa-invite:wait' }];
    await one.k.run();
    expect(one.joined).toEqual(['kuraa-invite:new', 'kuraa-invite:wait']);
    // Meanwhile a question is kept open, with what it last said: a workspace given now is joined as it answers.
    await vi.waitFor(() => expect(one.waiting()).toBe(1));
    expect(one.asked.some((a) => a.wait && a.since)).toBe(true);
    given = [...given, { workspace: 'w-now', name: 'Now', kept: false, link: 'kuraa-invite:now' }];
    one.change();
    await vi.waitFor(() => expect(one.joined).toEqual(['kuraa-invite:new', 'kuraa-invite:wait', 'kuraa-invite:now']));
    one.k.stop();
    // A server keeping no accounts says nothing: nothing joined, nothing changed.
    const before = keeper({ origin, servers, workspaces: [], given: () => null });
    await before.k.run();
    expect(before.joined).toEqual([]);
  });

  it('keeps what it sets for you with it, your pages told as it changes; forgotten as your identity is moved back (0699)', async () => {
    const origin = await web(() => ({ key: SERVER, name: 'Ours', accounts: { domains: null, at: AT } }));
    const { kept, servers } = yours();
    let sets: YourServer['sets'] | null = { components: { library: { on: false, fixed: true } } };
    const one = keeper({ origin, servers, workspaces: [], given: () => [], sets: () => sets });
    await one.k.run();
    expect(kept.get(SERVER)!.sets).toEqual({ components: { library: { on: false, fixed: true } } });
    expect(one.setsTold).toHaveLength(1);
    // The same again: nothing told.
    await one.k.run();
    expect(one.setsTold).toHaveLength(1);
    // Changed, as the question kept open is answered: told.
    await vi.waitFor(() => expect(one.waiting()).toBe(1));
    sets = { components: { library: { on: true, fixed: false } } };
    one.change();
    await vi.waitFor(() => expect(one.setsTold).toHaveLength(2));
    expect(kept.get(SERVER)!.sets).toEqual({ components: { library: { on: true, fixed: false } } });
    one.k.stop();
  });

  it('reads only a key as where to hand them', () => {
    expect(atOf({ at: AT })).toBe(AT);
    expect(atOf({ domains: null })).toBeNull();
    expect(keepsAt({ keeps: { at: AT } })).toBe(AT);
    expect(keepsAt({ keeps: { at: 'nope' } })).toBeNull();
    expect(keepsAt(null)).toBeNull();
  });
});

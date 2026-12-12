// The server keeping your identity, where it keeps your workspaces too (0697), as your app hands them: kept among your
// servers as it says so (`/auth/api/info`), unmarked when it no longer does or keeps your identity no longer; each
// workspace you own handed once, none you do not own, none it is in already; the rest left for the next run where it is
// not reached; none with New workspaces unticked.
import { afterEach, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AccountServer, keepsAt, type WorkspaceHeld } from '../src/hub-accountServer.js';
import { HttpError } from '../src/errors.js';
import type { YourServer, YourServers } from '../src/yourServers.js';
import type { ServerLine } from '../src/peers/serverLine.js';

const SERVER = 'a'.repeat(64);
const AT = 'b'.repeat(64);
const ME = 'c'.repeat(64);
const dirs: string[] = [];
const servers: Server[] = [];

afterEach(async () => {
  for (const s of servers.splice(0)) await new Promise((r) => s.close(r));
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** A server's web side saying what it keeps, at a port on this computer. */
async function web(info: () => Record<string, unknown>): Promise<string> {
  const s = createServer((req, res) => {
    res.writeHead(req.url === '/auth/api/info' ? 200 : 404, { 'content-type': 'application/json' });
    res.end(JSON.stringify(req.url === '/auth/api/info' ? info() : {}));
  });
  servers.push(s);
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
  return `http://localhost:${(s.address() as { port: number }).port}`;
}

/** Your servers, as kept: the entries alone, changed as YourServers changes them. */
function yours(start: YourServer[] = []) {
  const kept = new Map(start.map((s) => [s.key, s]));
  const fake = {
    accountServer: async () => [...kept.values()].find((s) => s.account) ?? null,
    keepAccount: async (line: ServerLine) => {
      const before = kept.get(line.key);
      const s: YourServer = before ? { ...before, at: line.at, account: true } : { ...line, newWorkspaces: true, paired: 1, account: true };
      kept.set(s.key, s);
      return s;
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

function keeper(o: { origin: string | null; servers: YourServers; workspaces: WorkspaceHeld[]; give?: (key: string, entry: string) => Promise<void> }) {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-account-server-'));
  dirs.push(dir);
  const personFile = join(dir, 'person.json');
  if (o.origin) writeFileSync(join(dir, 'account.json'), JSON.stringify({ server: o.origin, email: 'ada@example.org' }));
  const given: string[] = [];
  const log: string[] = [];
  const k = new AccountServer({
    personFile,
    servers: () => o.servers,
    personId: async () => ME,
    workspaces: async () => o.workspaces,
    give: async (key, entry) => {
      await o.give?.(key, entry);
      given.push(entry);
    },
    log: (m) => log.push(m),
  });
  return { k, given, log };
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

  it('reads only a key as where to hand them', () => {
    expect(keepsAt({ keeps: { at: AT } })).toBe(AT);
    expect(keepsAt({ keeps: { at: 'nope' } })).toBeNull();
    expect(keepsAt(null)).toBeNull();
  });
});

// Your identity's routes behind their gate in their table (0831 R4): where the host does not manage its person, each is
// refused before it runs, the person not read; on a hub with no workspace open (personRequest) as in a host's table.
import { afterEach, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { localUrl } from '../src/http-core.js';
import { accountRoutes } from '../src/account-routes.js';
import { personRequest, personRoutes } from '../src/person-routes.js';
import type { PersonHere } from '../src/person-scope.js';

/** Asked of any host: whether there is a person here to show (none: null). */
const UNGATED = new Set(['GET /api/person']);
/** Your account's passkeys, behind the gate as the rest of your account (0831): a link that adds one asked of no other host. */
const PASSKEYS = ['GET /api/person/account/passkeys', 'POST /api/person/account/passkeys/link', 'POST /api/person/account/passkeys/remove', 'POST /api/person/account/email-passkeys'];

let server: Server | null = null;
afterEach(() => server?.close());

/** A host that manages no person, and says what else of it was read. */
function notManaging(touched: string[]): PersonHere {
  return new Proxy({ options: { managePerson: false }, log: () => undefined } as object, {
    get(target, key) {
      if (key === 'options' || key === 'log' || key === 'then') return (target as Record<PropertyKey, unknown>)[key];
      touched.push(String(key));
      throw new Error(`read ${String(key)}`);
    },
  }) as PersonHere;
}

describe('your identity’s routes', () => {
  it('are each behind the person’s gate, but those any host answers', () => {
    for (const r of [...personRoutes, ...accountRoutes]) {
      const name = `${r.method} ${String(r.path)}`;
      expect(r.gate, name).toBe(UNGATED.has(name) ? undefined : 'person');
    }
  });

  it('refuse where the host does not manage its person, before anything is read', async () => {
    const touched: string[] = [];
    const host = notManaging(touched);
    server = createServer((req, res) => void personRequest(host, req, res, new URL(req.url ?? '/', 'http://localhost')));
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', r));
    const url = localUrl(server.address() as AddressInfo);
    const gated = [...personRoutes, ...accountRoutes].filter((r) => r.gate === 'person');
    expect(gated.length).toBeGreaterThan(20);
    for (const p of PASSKEYS) expect(gated.map((r) => `${r.method} ${String(r.path)}`)).toContain(p);
    for (const r of gated) {
      const asked = await fetch(`${url}${String(r.path)}`, { method: r.method, headers: { 'content-type': 'application/json' }, body: r.method === 'GET' ? undefined : '{}' });
      expect(asked.status, `${r.method} ${String(r.path)}`).toBe(404);
      expect(((await asked.json()) as { error: string }).error).toMatch(/managed only on the computer running this host/);
    }
    expect(touched).toEqual([]);
    // The page's first question is answered, not refused: no person here.
    expect(await (await fetch(`${url}/api/person`)).json()).toEqual({ person: null });
  });
});

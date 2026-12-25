// A workspace's host's routes gated by what they declare (1000 R2), as the hub's are (hub-routes.test.ts): every route
// behind a gate listed here with it, each gate refusing before its route reads anything; what a route is sent held to
// its definition by the typechecker; a body that is no object refused (400), never a 500; a path's params decoded once.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { z } from 'zod';
import { coreRoute, HUB_SETTINGS, wire } from '@kuraa-writer/core-routes';
import { HttpError } from '../src/base/errors.js';
import { dispatch, findRoute, SENT, serve, type Asked, type RouteIn, type ServedIn } from '../src/http-core.js';
import { HOST_ROUTES } from '../src/http.js';
import { hostGate, INVITES_OFF, NOT_ADMIN, NOT_SHARED, RUNNING_OFF, type GatedHost, type HostGate } from '../src/host-gates.js';
import { startHost, type RunningHost } from './kuraa-host.js';

const OP = 'a'.repeat(64);
const KEY = 'b'.repeat(64);

/** Every route behind a gate but your identity's (`person`: all of /api/person but what is said of it, GET), by a request it answers. */
const GATED: [method: string, path: string, gate: HostGate][] = [
  ['GET', '/api/packages', 'running'],
  ['POST', '/api/packages/install', 'running'],
  ['POST', '/api/packages/remove', 'running'],
  ['POST', '/api/runs/restart', 'running'],
  ['GET', '/api/peers/links', 'invites'],
  ['POST', '/api/peers/links', 'invites'],
  ['DELETE', '/api/peers/links/0123456789abcdef', 'invites'],
  ['DELETE', `/api/peers/devices/${KEY}`, 'invites'],
  ['DELETE', `/api/peers/servers/${KEY}`, 'invites'],
  ['POST', `/api/peers/people/${KEY}`, 'invites'],
  ['POST', '/api/peers/changers', 'invites'],
  ['POST', '/api/peers/order', 'invites'],
  ['POST', `/api/peers/people/${KEY}/changes`, 'invites'],
  ['POST', `/api/peers/owner/${KEY}`, 'invites'],
  ['POST', `/api/peers/people/${KEY}/continues`, 'invites'],
  ['POST', '/api/peers/proposals', 'invites'],
  ['DELETE', `/api/peers/people/${KEY}`, 'invites'],
  ['POST', `/api/clashes/${OP}/redo`, 'invites'],
  ['POST', `/api/clashes/${OP}/dismiss`, 'invites'],
  ['POST', '/api/rules', 'invites'],
  ['POST', '/api/groups/editors', 'invites'],
  ['POST', '/api/peers/name', 'invites'],
  ['POST', '/api/peers/begin-again', 'invites'],
  ['GET', '/api/permissions', 'shared'],
  ['POST', '/api/permissions', 'shared'],
  ['POST', '/api/audience', 'shared'],
  ['POST', '/api/audience/agree', 'shared'],
  ['POST', '/api/audience/decline', 'shared'],
  ['POST', '/api/workspace/owner-reads', 'shared'],
  ['POST', '/api/workspace/seal', 'shared'],
  ['POST', '/api/workspace/private-sealed', 'shared'],
  ['POST', '/api/workspace/sealed-refs', 'shared'],
  ['GET', '/api/publications', 'shared'],
  ['POST', '/api/publications', 'shared'],
  ['DELETE', '/api/publications', 'shared'],
  ['GET', '/api/health', 'admin'],
  ['POST', '/api/credentials/share', 'person'],
];

/** Whether a route is your identity's: under /api/person. */
const isPersons = (r: RouteIn<never, unknown>) => (typeof r.path === 'string' ? r.path : r.path.source.replaceAll('\\/', '/').replace(/^\^/, '')).startsWith('/api/person');

describe('the host’s routes', () => {
  it('are behind the gates their declarations name: each listed here with its own', () => {
    const reached = new Set<RouteIn<never, unknown>>();
    for (const [method, path, gate] of GATED) {
      const found = findRoute(method, path, HOST_ROUTES);
      expect(found, `${method} ${path}`).not.toBeNull();
      expect(found!.route.gate, `${method} ${path}`).toBe(gate);
      reached.add(found!.route as RouteIn<never, unknown>);
    }
    const others = HOST_ROUTES.filter((r) => !reached.has(r as RouteIn<never, unknown>));
    // Your identity's own, every one behind `person` but what is said of it (none, where the host manages no person);
    // and no other route behind a gate not listed here.
    const said = findRoute('GET', '/api/person', HOST_ROUTES)!.route;
    expect(said.gate).toBeUndefined();
    for (const r of others.filter((r) => r !== said && isPersons(r as RouteIn<never, unknown>))) expect(r.gate, `${r.method} ${String(r.path)}`).toBe('person');
    expect(others.filter((r) => r.gate !== undefined && !isPersons(r as RouteIn<never, unknown>)).map((r) => `${r.method} ${String(r.path)}`)).toEqual([]);
  });

  it('refuse a writer where a route is the owner’s and admins’, before its handler runs', async () => {
    const host = (people: { founded: boolean; admin: boolean } | null): GatedHost => ({ options: {}, runner: { enabled: true }, peers: people && { people: async () => people } }) as unknown as GatedHost;
    // A workspace with a policy, asked by someone in it who is no admin: refused. Its owner or an admin, or a workspace
    // with no policy yet, or one that does not sync: let through.
    await expect(hostGate('admin', { host: host({ founded: true, admin: false }) })).rejects.toEqual(new HttpError(403, NOT_ADMIN));
    await expect(hostGate('admin', { host: host({ founded: true, admin: true }) })).resolves.toBeUndefined();
    await expect(hostGate('admin', { host: host({ founded: false, admin: false }) })).resolves.toBeUndefined();
    await expect(hostGate('admin', { host: host(null) })).resolves.toBeUndefined();

    // By the table, before the route: its handler never runs.
    let ran = false;
    const sent: { status?: number; body?: string } = {};
    const res = { headersSent: false, writeHead: (status: number) => (sent.status = status), setHeader: () => undefined, end: (b?: string) => (sent.body = b) } as unknown as ServerResponse;
    const routes: RouteIn<Asked & { host: GatedHost }, HostGate>[] = [{ method: 'GET', path: '/api/health', gate: 'admin', handle: () => void (ran = true) }];
    const url = new URL('http://host/api/health');
    await dispatch(routes, { host: host({ founded: true, admin: false }), req: { method: 'GET', headers: {} } as IncomingMessage, res, url, q: url.searchParams }, { log: () => undefined, check: hostGate });
    expect(ran).toBe(false);
    expect(sent.status).toBe(403);
    expect(JSON.parse(sent.body!)).toMatchObject({ error: NOT_ADMIN });
  });
});

describe('a host of one workspace, not shared, managing no person, making no invitations', () => {
  let dir: string;
  let running: RunningHost;
  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-routes-declared-'));
    const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, stdio: 'pipe' });
    git('init', '-q', '-b', 'main');
    git('config', 'user.name', 'Test Host');
    git('config', 'user.email', 'host@example.org');
    writeFileSync(join(dir, 'notes.md'), '# Notes\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'Initial');
    running = await startHost({ dir, timings: { flushMs: 150, idleCommitMs: 600, gitPollMs: 100 } });
  });
  afterAll(async () => {
    await running?.close();
    rmSync(dir, { recursive: true, force: true });
  });

  /** A request whose body is JSON's null: a gate refuses before it is read; a route reading it, 400. */
  const ask = async (method: string, path: string) => {
    const res = await fetch(running.url + path, { method, headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json' }, ...(method === 'GET' ? {} : { body: 'null' }) });
    return { status: res.status, error: ((await res.json().catch(() => null)) as { error?: string } | null)?.error };
  };

  it('refuses each gated route as its gate says, before reading what it is sent', async () => {
    const refusal: Record<Exclude<HostGate, 'admin'>, { status: number; error?: string }> = {
      running: { status: 403, error: RUNNING_OFF },
      invites: { status: 403, error: INVITES_OFF },
      shared: { status: 400, error: NOT_SHARED },
      person: { status: 404, error: 'Your identity key can be managed only on the computer running this host' },
    };
    for (const [method, path, gate] of GATED) {
      if (gate === 'admin') continue;
      expect(await ask(method, path), `${method} ${path}`).toEqual(refusal[gate]);
    }
    // Health, on a workspace that does not sync: anyone's, as everyone has the same say there.
    expect((await ask('GET', '/api/health')).status).toBe(200);
  });

  it('answers a body that is no object with 400, where a route reads one', async () => {
    expect(await ask('POST', '/api/peers/fork')).toEqual({ status: 400, error: 'The request’s body is a JSON object' });
  });
});

describe('a core route served from its definition', () => {
  it('has its path’s params decoded once, an escape that is no UTF-8 refused (400)', async () => {
    let id: string | undefined;
    const r = serve<Asked, never, typeof HUB_SETTINGS.removeComponent>(HUB_SETTINGS.removeComponent, {}, async ({ params }) => {
      id = params.id;
      return SENT;
    });
    const asked = (raw: string) => ({ params: [raw], q: new URLSearchParams() }) as unknown as Asked;
    await r.handle(asked('acme.words%2Fpart%20one'));
    expect(id).toBe('acme.words/part one');
    await expect(r.handle(asked('%E0'))).rejects.toMatchObject({ status: 400 });
  });

  it('takes what its definition says is sent, and no schema asking more (typechecked)', () => {
    const SAID = coreRoute({ method: 'POST', path: '/api/said', body: wire<{ a: string; b?: boolean }>() });
    // Never called: the typechecker reads it.
    const typed = (c: ServedIn<Asked, typeof SAID>) => [
      c.body(z.object({ a: z.string(), b: z.boolean().catch(false) })),
      c.body(z.object({ a: z.string(), b: z.boolean().optional() })),
      // @ts-expect-error b may be left out, as the definition says: a schema refusing a body without it asks more
      c.body(z.object({ a: z.string(), b: z.boolean() })),
      // @ts-expect-error c is not said by the definition at all
      c.body(z.object({ a: z.string(), c: z.string() })),
      // @ts-expect-error a is a string, as the definition says
      c.body(z.object({ a: z.number() })),
    ];
    expect(typed).toBeTypeOf('function');
    expect(SAID.path).toBe('/api/said');
  });
});

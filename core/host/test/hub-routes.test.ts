// The hub's routes in a table, each behind its gate (0613 §2E): every route listed here with the gate it has, and each
// gate refusing whoever it is for, before the route is answered.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SERVER_DEVICE_OWNER_OFF, startHub, type RunningHub } from './kuraa-host.js';
import { findRoute } from '../src/http-core.js';
import { gatesOf, HUB_ROUTES, SERVER_ROUTES, type Gate, type HubRoute } from '../src/hub-routes.js';

const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 };
const KEY = 'ab'.repeat(32);

/** Every route of the app's hub, by a request it answers, and the gates it is behind, in order. */
const HUB: [method: string, path: string, gates: Gate | Gate[]][] = [
  ['GET', '/hub/api/workspaces', 'token'],
  ['POST', '/hub/api/workspaces', 'add'],
  ['GET', '/hub/api/joins/abcdefgh12', 'token'],
  ['POST', '/hub/api/move', 'token'],
  ['POST', '/hub/api/import', 'token'],
  ['GET', '/hub/api/import', 'token'],
  ['POST', '/hub/api/import/update', 'token'],
  ['POST', '/hub/api/workspaces/notes/move', ['owner', 'add']],
  ['POST', '/hub/api/workspaces/notes/found', ['owner', 'add']],
  ['POST', '/hub/api/workspaces/notes/take-back', ['owner', 'add']],
  ['POST', '/hub/api/workspaces/notes/duplicate', ['owner', 'add']],
  ['POST', '/hub/api/workspaces/notes/fork', ['owner', 'add']],
  ['GET', '/hub/api/workspaces/notes/forks', 'owner'],
  ['GET', '/hub/api/workspaces/notes/delete', ['owner', 'add']],
  ['POST', '/hub/api/workspaces/notes/delete', ['owner', 'add']],
  ['GET', '/hub/api/workspaces/notes/only-here', 'token'],
  ['DELETE', '/hub/api/workspaces/notes', 'add'],
  ['DELETE', '/hub/api/workspaces/notes?folder=away', ['owner', 'add']],
  ['GET', '/hub/api/people', 'token'],
  ['GET', '/hub/api/people/page', 'owner'],
  ['GET', '/hub/api/people/whose', 'owner'],
  ['GET', '/hub/api/people/keys', 'owner'],
  ['GET', '/hub/api/people/recovery', 'owner'],
  ['POST', '/hub/api/people/recovery/saved', 'owner'],
  ['POST', '/hub/api/people/sign-in/preview', 'owner'],
  ['POST', '/hub/api/people/sign-in', 'owner'],
  ['POST', '/hub/api/recover/find', 'owner'],
  ['POST', '/hub/api/recover', 'owner'],
  ['POST', '/hub/api/people/forget', 'owner'],
  ['POST', '/hub/api/people/switch', 'owner'],
  ['GET', '/hub/api/people/nothing', 'owner'],
  ['POST', '/hub/api/people/nothing', 'owner'],
  ['GET', '/hub/api/device', 'token'],
  ['PUT', '/hub/api/device', 'owner'],
  ['GET', '/hub/api/saving', 'token'],
  ['PUT', '/hub/api/saving', 'owner'],
  ['GET', '/hub/api/features', 'token'],
  ['GET', '/hub/api/device-features', 'token'],
  ['PUT', '/hub/api/device-features', 'owner'],
  ['GET', '/hub/api/person-here', 'owner'],
  ['PUT', '/hub/api/person-here', 'owner'],
  ['GET', '/hub/api/device-slots', 'token'],
  ['PUT', '/hub/api/device-slots', 'owner'],
  ['GET', '/hub/api/component-options', 'owner'],
  ['PUT', '/hub/api/component-options', 'owner'],
  ['POST', '/hub/api/report', 'owner'],
  ['POST', '/hub/api/report/file', 'owner'],
  ['GET', '/hub/api/report/places', 'owner'],
  ['POST', '/hub/api/workspaces/open', ['owner', 'add']],
  ['POST', '/hub/api/workspaces/repository', ['owner', 'add']],
  ['GET', '/hub/api/folders', 'owner'],
  ['GET', '/hub/api/disk', 'owner'],
  ['POST', '/hub/api/disk/remove-history', 'owner'],
  ['POST', '/hub/api/disk/put-back-history', ['owner', 'add']],
  ['POST', '/hub/api/disk/put-back-deleted', ['owner', 'add']],
  ['GET', '/hub/api/settings', 'owner'],
  ['GET', '/hub/api/acknowledgments', 'token'],
  ['PUT', '/hub/api/settings', 'owner'],
  ['GET', '/hub/api/backup-offers', 'owner'],
  ['GET', '/hub/api/past-versions', 'owner'],
  ['PUT', '/hub/api/past-versions', 'owner'],
  ['GET', '/hub/api/update-looks', 'owner'],
  ['PUT', '/hub/api/update-looks', 'owner'],
  ['POST', '/hub/api/past-versions/let-go-opened', 'owner'],
  ['POST', '/hub/api/components', 'owner'],
  ['POST', '/hub/api/components/check', 'owner'],
  ['POST', '/hub/api/components/a-component/update', 'owner'],
  ['DELETE', '/hub/api/components/a-component', 'owner'],
  ['GET', '/hub/api/you', 'yours'],
  ['PATCH', '/hub/api/you', 'yours'],
  ['POST', '/hub/api/yours/start-here', 'yours'],
  ['GET', '/hub/api/you/themes', 'yours'],
  ['GET', '/hub/api/you/themes/dusk/font', 'yours'],
  ['PUT', '/hub/api/you/themes/dusk', 'yours'],
  ['DELETE', '/hub/api/you/themes/dusk', 'yours'],
  ['POST', '/hub/api/you/themes', 'yours'],
  ['GET', '/hub/api/yours', 'yours'],
  ['POST', '/hub/api/yours/ask', 'yours'],
  ['POST', '/hub/api/yours/0123456789abcdef', ['yours', 'add']],
  ['GET', '/hub/api/notifications', 'yours'],
  ['GET', '/hub/api/notifications/here', 'owner'],
  ['PUT', '/hub/api/notifications/here', 'owner'],
  ['GET', '/hub/api/notifications/kinds', 'yours'],
  ['POST', '/hub/api/notifications/seen', 'yours'],
  ['POST', '/hub/api/notifications/dismiss', 'yours'],
  ['POST', '/hub/api/notifications/act', 'yours'],
  ['GET', '/hub/api/servers', 'yours'],
  ['POST', '/hub/api/servers/pair', 'owner'],
  ['POST', `/hub/api/servers/${KEY}/add/notes`, 'owner'],
  ['GET', `/hub/api/servers/${KEY}/workspaces`, 'owner'],
  ['PATCH', `/hub/api/servers/${KEY}`, 'owner'],
  ['DELETE', `/hub/api/servers/${KEY}`, 'owner'],
  ['GET', `/hub/api/servers/${KEY}/people`, 'owner'],
  ['POST', `/hub/api/servers/${KEY}/device`, 'owner'],
  ['GET', `/hub/api/servers/${KEY}/status`, 'owner'],
  ['POST', `/hub/api/servers/${KEY}/admin-words`, 'owner'],
  ['DELETE', `/hub/api/servers/${KEY}/people/${KEY}`, 'owner'],
  ['POST', `/hub/api/servers/${KEY}/people/${KEY}/owner`, 'owner'],
  ['GET', `/hub/api/servers/${KEY}/settings`, 'owner'],
  ['PATCH', `/hub/api/servers/${KEY}/settings`, 'owner'],
  ['POST', `/hub/api/servers/${KEY}/test-mail`, 'owner'],
  ['POST', `/hub/api/servers/${KEY}/restart`, 'owner'],
  ['POST', `/hub/api/servers/${KEY}/update`, 'owner'],
  ['DELETE', `/hub/api/servers/${KEY}/carries`, 'owner'],
  ['GET', `/hub/api/servers/${KEY}/about`, 'owner'],
  ['POST', `/hub/api/servers/${KEY}/leave/0123456789abcdef`, 'owner'],
  ['GET', `/hub/api/servers/${KEY}/accounts`, 'owner'],
  ['POST', `/hub/api/servers/${KEY}/invitations`, 'owner'],
  ['POST', `/hub/api/servers/${KEY}/invitations/resend`, 'owner'],
  ['POST', `/hub/api/servers/${KEY}/invitations/cancel`, 'owner'],
  ['GET', `/hub/api/servers/${KEY}/given`, 'owner'],
  ['POST', `/hub/api/servers/${KEY}/given`, 'owner'],
  ['DELETE', `/hub/api/servers/${KEY}/given/link-1`, 'owner'],
  ['GET', `/hub/api/servers/${KEY}/for-people`, 'owner'],
  ['PUT', `/hub/api/servers/${KEY}/for-people`, 'owner'],
  ['PUT', '/hub/api/servers/nothing', 'owner'],
];

/** A server's (0099), beside its part's own. */
const SERVER: typeof HUB = [
  ['POST', '/hub/api/workspaces', 'add'],
  ['GET', '/hub/api/joins/abcdefgh12', 'token'],
  ['DELETE', '/hub/api/workspaces/notes', 'add'],
];

const gates = (g: Gate | Gate[]) => (typeof g === 'string' ? [g] : g);
const has = (g: Gate | Gate[], gate: Gate) => gates(g).includes(gate);

const dirs: string[] = [];
const running: RunningHub[] = [];
afterEach(async () => {
  for (const r of running.splice(0)) await r.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function temp(prefix: string): string {
  const d = mkdtempSync(join(tmpdir(), prefix));
  dirs.push(d);
  return d;
}

async function started(o: Parameters<typeof startHub>[0]): Promise<RunningHub> {
  const h = await startHub({ ...o, hosts: { timings: FAST } });
  running.push(h);
  return h;
}

/** A request with nothing sent: a gate refuses before anything would be read. */
async function ask(h: RunningHub, method: string, path: string, token = h.token): Promise<{ status: number; error?: string }> {
  const r = await fetch(h.url + path, { method, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' } });
  const text = await r.text();
  return { status: r.status, ...(text.startsWith('{') ? { error: (JSON.parse(text) as { error?: string }).error } : {}) };
}

describe('the hub’s routes', () => {
  it('are each listed here with their gates, and every one is reached by a request listed', () => {
    for (const [table, listed] of [[HUB_ROUTES, HUB], [SERVER_ROUTES, SERVER]] as const) {
      const reached = new Set<HubRoute>();
      for (const [method, path, g] of listed) {
        const url = new URL(path, 'http://hub');
        const found = findRoute(method, url.pathname, table);
        expect(found, `${method} ${path}`).not.toBeNull();
        expect(gatesOf(found!.route, url), `${method} ${path}`).toEqual(gates(g));
        reached.add(found!.route);
      }
      // A route added to the table is added here too, with the gate it is meant to have.
      expect(table.filter((r) => !reached.has(r)).map((r) => `${r.method} ${String(r.path)}`)).toEqual([]);
    }
  });

  it('refuse without the access code, someone not the owner on every owner’s route, adding on a hub of one folder, and a server device’s own anywhere else', async () => {
    const serverDevice = await started({ root: temp('kuraa-routes-server-device-'), owner: false });
    for (const [method, path] of HUB) expect((await ask(serverDevice, method, path, 'not-the-code')).status, `${method} ${path}`).toBe(401);
    // Not the owner (and not a server device, whose person's pages reach theirs: 'yours'): refused, saying why.
    for (const [method, path] of HUB.filter(([, , g]) => has(g, 'owner') || has(g, 'yours'))) {
      expect(await ask(serverDevice, method, path), `${method} ${path}`).toEqual({ status: 403, error: SERVER_DEVICE_OWNER_OFF });
    }
    // What a server device alone answers: no such thing here.
    for (const [method, path] of HUB.filter(([, , g]) => has(g, 'serverDevice'))) expect((await ask(serverDevice, method, path)).status, `${method} ${path}`).toBe(404);

    // A hub of one folder (the owner's: listening on this computer alone) adds and takes off nothing.
    const dir = temp('kuraa-routes-folder-');
    const git = (...args: string[]) => execFileSync('git', args, { cwd: dir });
    git('init', '-q', '-b', 'main');
    git('config', 'user.name', 'Ada');
    git('config', 'user.email', 'ada@example.org');
    writeFileSync(join(dir, 'notes.md'), '# Notes\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'Initial');
    const one = await started({ folder: { dir } });
    for (const [method, path] of HUB.filter(([, , g]) => has(g, 'add'))) {
      expect(await ask(one, method, path), `${method} ${path}`).toEqual({ status: 403, error: 'This host holds one workspace: others cannot be added to it' });
    }
  }, 60_000);

  it('answer a body that is no object with 400, where a route reads one (1000 R2), never a 500', async () => {
    const h = await started({ root: temp('kuraa-routes-null-') });
    for (const [method, path] of [['POST', '/hub/api/workspaces/open'], ['PUT', '/hub/api/settings'], ['POST', '/hub/api/components'], ['POST', '/hub/api/components/check']] as const) {
      const r = await fetch(h.url + path, { method, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' }, body: 'null' });
      expect({ status: r.status, error: ((await r.json()) as { error?: string }).error }, `${method} ${path}`).toEqual({ status: 400, error: 'The request’s body is a JSON object' });
    }
  }, 60_000);
});

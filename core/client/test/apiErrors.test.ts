// One error shape for the client's calls (0831 L8): a core route's (a workspace's host's, a hub's) and a feature's own
// fail with the one class, ApiError, a feature-kit RouteError: its status and code as the host said them, the one shape
// or a host's own words read alike, and the whole answer kept where it says more.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineRoute, RouteError } from '@kuraa-writer/feature-kit';
import { explain } from '../src/errors.js';
import { ApiError, HostApi } from '../src/hostApi.js';
import { ACCOUNT_GRANT_HEADER, askIdentityLineWith } from '../src/identityLine.js';
import { S } from '../src/strings.js';
import { HubApi } from '../src/hubApi.js';

afterEach(() => {
  vi.unstubAllGlobals();
  askIdentityLineWith(null);
});

/** The host answering every request with this status and body. */
function answering(status: number, body: unknown): void {
  vi.stubGlobal('fetch', async () => new Response(body === undefined ? 'not json' : JSON.stringify(body), { status, statusText: status === 409 ? 'Conflict' : '', headers: { 'content-type': 'application/json' } }));
}

async function failure(p: Promise<unknown>): Promise<ApiError> {
  const e = await p.then(() => null, (err: unknown) => err);
  expect(e).toBeInstanceOf(ApiError);
  expect(e).toBeInstanceOf(RouteError);
  return e as ApiError;
}

describe('the client’s calls', () => {
  const hub = new HubApi('http://hub.test', 'code');

  it('fail as one class: a hub’s refusal in its own words, its status, code and whole answer', async () => {
    answering(409, { error: 'Some of your workspaces have work no other device has yet', onlyHere: [{ id: 'a', name: 'A' }] });
    const e = await failure(hub.peopleHere.recoverySavedHere());
    expect(e.status).toBe(409);
    expect(e.code).toBe('conflict');
    expect(e.message).toBe('Some of your workspaces have work no other device has yet');
    expect((e.body as { onlyHere: unknown[] }).onlyHere).toHaveLength(1);
  });

  it('read a feature’s route’s failure in the core’s shape, its code and its kind (1000 K7)', async () => {
    answering(500, { error: 'ENOSPC: no space left on device', code: 'failed', kind: 'disk-full' });
    const def = defineRoute({ method: 'POST', path: 'x' });
    const e = await failure(hub.workspaceApi('w').featureRoute('f', def, {}, { name: 'A', email: '', color: '' }));
    expect([e.status, e.code, e.message]).toEqual([500, 'failed', 'ENOSPC: no space left on device']);
    // Said in the kind's plain words, as a core route's.
    expect(explain(e).text).toBe(S.errors.diskFull);
    answering(409, { error: 'Not now', code: 'conflict' });
    expect((await failure(hub.workspaceApi('w').featureRoute('f', def, {}, { name: 'A', email: '', color: '' }))).code).toBe('conflict');
  });

  it('read the one shape as a feature’s route does, and say a status alone where nothing came', async () => {
    // TRANSITION(1000, until 0.39): as hosts before 1000 K7 sent a feature's route's failure, and the server's web side still does.
    answering(422, { error: { code: 'unprocessable', message: 'Not a theme' } });
    const core = await failure(hub.yourSettings.yourThemes());
    const def = defineRoute({ method: 'GET', path: 'x' });
    const feature = await failure(hub.workspaceApi('w').featureRoute('f', def, {}, { name: 'A', email: '', color: '' }));
    for (const e of [core, feature]) expect([e.status, e.code, e.message]).toEqual([422, 'unprocessable', 'Not a theme']);

    answering(409, undefined);
    expect((await failure(hub.thisDevice.setPastVersions(true))).message).toBe('Conflict');
    answering(500, undefined);
    const bare = await failure(hub.thisDevice.setPastVersions(true));
    expect([bare.status, bare.code, bare.message, bare.body]).toEqual([500, 'failed', 'The host answered 500', undefined]);
  });

  it('say the host not reached as status 0, unavailable, whichever was asked', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('Failed to fetch');
    });
    const core = await failure(hub.workspaces());
    const feature = await failure(hub.workspaceApi('w').featureRoute('f', defineRoute({ method: 'GET', path: 'x' }), {}, { name: 'A', email: '', color: '' }));
    for (const e of [core, feature]) expect([e.status, e.code]).toEqual([0, 'unavailable']);
    expect(core.message).toBe('Cannot reach the host at http://hub.test: Failed to fetch');
    expect(feature.message).toBe('Cannot reach the host at http://hub.test/w/w: Failed to fetch');
  });
});

describe('a feature’s route and a shown type’s service’s, asked as a core route is (1000 K7)', () => {
  const def = defineRoute({ method: 'POST', path: 'sign' });
  const ME = { name: 'A', email: '', color: '' };
  /** A host whose acts need your identity's key, kept by a server: 428 until asked with a grant; the grants it was given. */
  function needingIdentity(): string[] {
    const granted: string[] = [];
    vi.stubGlobal('location', { origin: 'http://host.test' });
    vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
      if (url.endsWith('/api/person/account')) return Response.json({ account: { server: 'https://server.example', address: 'ada' } });
      const grant = (init.headers as Record<string, string>)[ACCOUNT_GRANT_HEADER];
      if (!grant) return Response.json({ error: 'This needs your identity', needIdentity: true }, { status: 428 });
      granted.push(grant);
      return Response.json({ done: true });
    });
    askIdentityLineWith(async () => 'the grant');
    return granted;
  }

  it('is asked again with your identity’s line where an act needs its key', async () => {
    const granted = needingIdentity();
    const api = new HostApi('http://host.test', 'code');
    // Done, its route replying nothing, once your passkey gave the grant.
    expect(await api.featureRoute('f', def, {}, ME)).toBeUndefined();
    const shown = await api.formatRequest('box', 'POST', 'write', { body: { text: 'x' } });
    expect([shown.status, await shown.json()]).toEqual([200, { done: true }]);
    expect(granted).toEqual(['the grant', 'the grant']);
  });

  it('tells the hub’s list that the workspace is gone', async () => {
    answering(404, { error: 'No workspace w', noWorkspace: true });
    const gone = vi.fn();
    const api = new HostApi('http://host.test', 'code', gone);
    await failure(api.featureRoute('f', def, {}, ME));
    // A shown type's service's answer is its view's to read, as it came.
    expect((await api.formatRequest('box', 'GET', 'read')).status).toBe(404);
    expect(gone).toHaveBeenCalledTimes(2);
  });
});

// One error shape for the client's calls (0831 L8): a core route's (a workspace's host's, a hub's) and a feature's own
// fail with the one class, ApiError, a feature-kit RouteError: its status and code as the host said them, the one shape
// or a host's own words read alike, and the whole answer kept where it says more.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineRoute, RouteError } from '@kuraa-writer/feature-kit';
import { ApiError } from '../src/hostApi.js';
import { HubApi } from '../src/hubApi.js';

afterEach(() => vi.unstubAllGlobals());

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

  it('read the one shape as a feature’s route does, and say a status alone where nothing came', async () => {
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

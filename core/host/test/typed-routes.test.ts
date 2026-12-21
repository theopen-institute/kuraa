// Typed routes (0417 §8), as the host serves them: params, a query and a body checked, bytes both ways, who asked,
// a signal, the reply checked, and every failure in one shape.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { z } from 'zod';
import { ASKED_BY, BYTES, defineRoute, failureOf, pathWith, queryString, routeError } from '@kuraa-writer/feature-kit';
import { callRoute, route, type PartRoute } from '@kuraa-writer/host-kit';
import { findRoute, overlapping, serveTyped } from '../src/feature-routes.js';
import { MAX_BODY, sendFeatureFile } from '../src/http-core.js';

const SHAPE = defineRoute({ method: 'GET', path: 'shapes/:name', query: z.object({ size: z.coerce.number().int().positive() }), reply: z.object({ name: z.string(), size: z.number() }) });
const SAVE = defineRoute({ method: 'POST', path: 'save', body: z.object({ text: z.string() }), reply: z.object({ by: z.string().nullable(), length: z.number() }) });
const UPLOAD = defineRoute({ method: 'POST', path: 'upload', body: BYTES, reply: BYTES });
const REFUSE = defineRoute({ method: 'DELETE', path: 'things/:id', reply: z.object({ gone: z.boolean() }) });
const WRONG = defineRoute({ method: 'GET', path: 'wrong', reply: z.object({ n: z.number() }) });
const SLOW = defineRoute({ method: 'GET', path: 'slow' });
const FULL = defineRoute({ method: 'POST', path: 'full' });

let aborted = false;
const routes: PartRoute[] = [
  route(SHAPE, ({ params, query }) => ({ name: params.name, size: query.size })),
  route(SAVE, ({ body, person }) => ({ by: person?.name ?? null, length: body.text.length })),
  route(UPLOAD, ({ body }) => ({ data: body.slice().reverse(), type: 'application/octet-stream' })),
  route(REFUSE, ({ params }) => {
    if (params.id !== 'mine') throw routeError('forbidden', 'Only your own.');
    return { gone: true };
  }),
  route(WRONG, () => ({ n: 'not a number' }) as never),
  route(SLOW, ({ signal }) => new Promise<void>((resolve) => signal.addEventListener('abort', () => ((aborted = true), resolve())))),
  // What Node throws where the disk is full, naming a path of the host's computer.
  route(FULL, () => {
    throw Object.assign(new Error("ENOSPC: no space left on device, write '/Users/ada/Kuraa Workspaces/Notes/.kuraa/cache.json'"), { code: 'ENOSPC' });
  }),
];

const logged: string[] = [];
let server: Server;
let base = '';
beforeAll(async () => {
  server = createServer((req, res) => {
    const url = new URL(req.url!, 'http://x');
    const found = findRoute(routes, req.method as 'GET', url.pathname.slice(1));
    if (!found || !('def' in found.route)) return void res.writeHead(404).end(JSON.stringify({ error: 'no such route' }));
    void serveTyped({ route: found.route as never, params: found.params, req, res, query: url.searchParams, sendFile: sendFeatureFile, log: (m) => void logged.push(m), maxBody: MAX_BODY, failures: 'one' });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));

const ADA = { name: 'Ada', email: 'ada@example.org', color: '#123456' };
const json = (path: string, body: unknown, method = 'POST') =>
  fetch(base + path, { method, headers: { 'content-type': 'application/json', [ASKED_BY]: encodeURIComponent(JSON.stringify(ADA)) }, body: JSON.stringify(body) });

describe('typed routes', () => {
  it('fill in their params and check their query', async () => {
    const ok = await fetch(base + pathWith(SHAPE.path, { name: 'a star/b' }) + queryString({ size: 3 }));
    expect(await ok.json()).toEqual({ name: 'a star/b', size: 3 });
    const bad = await fetch(base + pathWith(SHAPE.path, { name: 'x' }) + queryString({ size: -1 }));
    expect(bad.status).toBe(400);
    expect(((await bad.json()) as { code: string }).code).toBe('bad-request');
  });

  it('check their body, and are told who asked', async () => {
    expect(await (await json('save', { text: 'hello' })).json()).toEqual({ by: 'Ada', length: 5 });
    const bad = await json('save', { text: 5 });
    expect(bad.status).toBe(400);
    expect(((await bad.json()) as { error: string }).error).toMatch(/text/);
    // A body that does not say it is JSON (as a form anywhere could send one) is refused.
    const form = await fetch(base + 'save', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: '{"text":"x"}' });
    expect(form.status).toBe(400);
  });

  it('take and give bytes', async () => {
    const r = await fetch(base + 'upload', { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: new Uint8Array([1, 2, 3]) });
    expect([...new Uint8Array(await r.arrayBuffer())]).toEqual([3, 2, 1]);
  });

  it('fail in one shape, which the page reads as a RouteError', async () => {
    const r = await fetch(base + 'things/yours', { method: 'DELETE' });
    expect(r.status).toBe(403);
    const said = await r.json();
    // The core's routes' shape, with its code (1000 K7).
    expect(said).toEqual({ error: 'Only your own.', code: 'forbidden' });
    const e = failureOf(r.status, said, '');
    expect([e.code, e.message, e.status]).toEqual(['forbidden', 'Only your own.', 403]);
    // A host's own refusal, in its own shape, read as one too.
    expect(failureOf(409, { error: 'Marks is off for this workspace' }, '').code).toBe('conflict');
    // As hosts before 1000 K7 sent it, and the server's web side still does: read alike.
    expect(failureOf(403, { error: { code: 'forbidden', message: 'Only your own.' } }, '').message).toBe('Only your own.');
  });

  it('say the kind of what failed, as a core route does, and no path of the host’s in a 500: that is logged (1000 K7)', async () => {
    const r = await fetch(base + 'full', { method: 'POST' });
    expect(r.status).toBe(500);
    const said = (await r.json()) as { error: string; code: string; kind?: string };
    expect(said).toEqual({ error: "ENOSPC: no space left on device, write '…/cache.json'", code: 'failed', kind: 'disk-full' });
    expect(logged.some((m) => m.includes('/Users/ada/Kuraa Workspaces/Notes/.kuraa/cache.json'))).toBe(true);
    // As the server's web side still sends it (core/server's serverWeb.ts): its code and words, a 500's plain too.
    expect(failureOf(500, { error: { code: 'failed', message: 'x' } }, '').code).toBe('failed');
  });

  it('check their reply as it is sent: one not as the route says is the feature’s failure', async () => {
    const r = await fetch(base + 'wrong');
    expect(r.status).toBe(500);
    expect(((await r.json()) as { code: string }).code).toBe('failed');
  });

  it('tell the handler when the page stops asking', async () => {
    const stop = new AbortController();
    const asked = fetch(base + 'slow', { signal: stop.signal }).catch(() => null);
    await new Promise((r) => setTimeout(r, 100));
    stop.abort();
    await asked;
    await expect.poll(() => aborted).toBe(true);
  });

  it('are asked without a server in a component’s own tests, checked as the host checks them', async () => {
    expect(await callRoute(routes, SAVE, { body: { text: 'hi' }, person: ADA })).toEqual({ by: 'Ada', length: 2 });
    expect(await callRoute(routes, SHAPE, { params: { name: 'star' }, query: { size: 2 } })).toEqual({ name: 'star', size: 2 });
    await expect(callRoute(routes, SAVE, { body: { text: 1 } as never })).rejects.toMatchObject({ code: 'bad-request' });
    await expect(callRoute(routes, REFUSE, { params: { id: 'yours' } })).rejects.toMatchObject({ code: 'forbidden', status: 403 });
  });

  it('are found by their paths, and a workspace part’s that could be a person part’s are told', () => {
    const star: PartRoute = route(defineRoute({ method: 'GET', path: 'shapes/star' }), () => undefined);
    expect(findRoute([star, ...routes], 'GET', 'shapes/star')!.route).toBe(star);
    expect(findRoute(routes, 'GET', 'shapes/moon')!.params).toEqual({ name: 'moon' });
    expect(findRoute(routes, 'GET', 'shapes')).toBeUndefined();
    expect(overlapping([star], routes)).toEqual([routes[0]]);
    expect(overlapping([star], [routes[1]!])).toEqual([]);
  });
});

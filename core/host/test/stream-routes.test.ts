// Routes whose reply streams (0907), as the host serves them: each chunk checked and sent as the handler gives it, a
// line of JSON each, then the end; a failure at once with its status, one on the way on a line of its own; the page
// gone, the handler's signal aborted and its iterator ended.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { z } from 'zod';
import { STREAM_TYPE, defineRoute, routeError, streamOf, type StreamLine } from '@kuraa-writer/feature-kit';
import { callRoute, route, type PartRoute } from '@kuraa-writer/host-kit';
import { findRoute, serveTyped } from '../src/feature-routes.js';
import { MAX_BODY, sendFeatureFile } from '../src/http-core.js';

const WORD = z.object({ word: z.string() });
const SAY = defineRoute({ method: 'POST', path: 'say', body: z.object({ words: z.array(z.string()) }), reply: streamOf(WORD) });
const REFUSED = defineRoute({ method: 'GET', path: 'refused', reply: streamOf(WORD) });
const BROKEN = defineRoute({ method: 'GET', path: 'broken', reply: streamOf(WORD) });
const WRONG = defineRoute({ method: 'GET', path: 'wrong', reply: streamOf(WORD) });
const NONE = defineRoute({ method: 'GET', path: 'none', reply: streamOf(WORD) });
const PACED = defineRoute({ method: 'GET', path: 'paced', reply: streamOf(WORD) });
const ENDLESS = defineRoute({ method: 'GET', path: 'endless', reply: streamOf(WORD) });

/** What the handlers saw: their iterators ended (`finally`), their signals aborted. */
const seen = { wrongEnded: false, endlessEnded: false, endlessAborted: false };
/** Lets the paced stream give its second chunk. */
let goOn: () => void = () => undefined;

const routes: PartRoute[] = [
  route(SAY, async function* ({ body }) {
    for (const word of body.words) yield { word };
  }),
  route(REFUSED, () => {
    throw routeError('forbidden', 'Not yours.');
  }),
  route(BROKEN, async function* () {
    yield { word: 'one' };
    throw routeError('unavailable', 'The model went away.');
  }),
  route(WRONG, async function* () {
    try {
      yield { word: 'one' };
      yield { word: 2 } as never;
      yield { word: 'never' };
    } finally {
      seen.wrongEnded = true;
    }
  }),
  route(NONE, async function* () {}),
  route(PACED, async function* () {
    yield { word: 'first' };
    await new Promise<void>((r) => (goOn = r));
    yield { word: 'second' };
  }),
  route(ENDLESS, async function* ({ signal }) {
    signal.addEventListener('abort', () => (seen.endlessAborted = true));
    try {
      for (let i = 0; ; i++) {
        yield { word: String(i) };
        await new Promise((r) => setTimeout(r, 5));
      }
    } finally {
      seen.endlessEnded = true;
    }
  }),
];

let server: Server;
let base = '';
beforeAll(async () => {
  server = createServer((req, res) => {
    const url = new URL(req.url!, 'http://x');
    const found = findRoute(routes, req.method as 'GET', url.pathname.slice(1))!;
    void serveTyped({ route: found.route as never, params: found.params, req, res, query: url.searchParams, sendFile: sendFeatureFile, log: () => undefined, maxBody: MAX_BODY });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));

/** A stream's lines, as they come. */
async function* lines(res: Response): AsyncGenerator<StreamLine> {
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let held = '';
  for (;;) {
    const { done, value } = await reader.read();
    held += done ? '' : decoder.decode(value, { stream: true });
    for (let nl = held.indexOf('\n'); nl >= 0; nl = held.indexOf('\n')) {
      yield JSON.parse(held.slice(0, nl)) as StreamLine;
      held = held.slice(nl + 1);
    }
    if (done) return;
  }
}
const all = async (res: Response) => {
  const out: StreamLine[] = [];
  for await (const l of lines(res)) out.push(l);
  return out;
};

describe('a streamed reply', () => {
  it('sends each chunk checked, a line of JSON each, then its end', async () => {
    const r = await fetch(base + 'say', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ words: ['tide', 'out'] }) });
    expect([r.status, r.headers.get('content-type')]).toEqual([200, STREAM_TYPE]);
    expect(await all(r)).toEqual([{ chunk: { word: 'tide' } }, { chunk: { word: 'out' } }, { end: true }]);
    expect(await all(await fetch(base + 'none'))).toEqual([{ end: true }]);
  });

  it('sends each chunk as it is made, not when the stream is done', async () => {
    const it = lines(await fetch(base + 'paced'));
    expect((await it.next()).value).toEqual({ chunk: { word: 'first' } });
    goOn();
    expect((await it.next()).value).toEqual({ chunk: { word: 'second' } });
    expect((await it.next()).value).toEqual({ end: true });
  });

  it('fails at once as any route does, with its status', async () => {
    const r = await fetch(base + 'refused');
    expect(r.status).toBe(403);
    expect(await r.json()).toEqual({ error: { code: 'forbidden', message: 'Not yours.' } });
  });

  it('says a failure on the way on a line of its own, in the one shape', async () => {
    expect(await all(await fetch(base + 'broken'))).toEqual([{ chunk: { word: 'one' } }, { error: { code: 'unavailable', message: 'The model went away.' } }]);
  });

  it('fails a chunk not as its route says, and ends the handler', async () => {
    const got = await all(await fetch(base + 'wrong'));
    expect(got[0]).toEqual({ chunk: { word: 'one' } });
    expect(got[1]).toMatchObject({ error: { code: 'failed' } });
    expect(got).toHaveLength(2);
    await expect.poll(() => seen.wrongEnded).toBe(true);
  });

  it('stops the handler when the page stops reading', async () => {
    const stop = new AbortController();
    const it = lines(await fetch(base + 'endless', { signal: stop.signal }));
    await it.next();
    await it.next();
    stop.abort();
    await expect.poll(() => [seen.endlessAborted, seen.endlessEnded]).toEqual([true, true]);
  });

  it('is asked without a server in a component’s own tests, each chunk checked as it comes', async () => {
    const said: unknown[] = [];
    for await (const c of await callRoute(routes, SAY, { body: { words: ['a', 'b'] } })) said.push(c);
    expect(said).toEqual([{ word: 'a' }, { word: 'b' }]);
    await expect(callRoute(routes, REFUSED)).rejects.toMatchObject({ code: 'forbidden', status: 403 });
    const wrong: unknown[] = [];
    await expect((async () => {
      for await (const c of await callRoute(routes, WRONG)) wrong.push(c);
    })()).rejects.toMatchObject({ code: 'failed' });
    expect(wrong).toEqual([{ word: 'one' }]);
  });

  it('is a reply only, never a body', () => {
    expect(() => defineRoute({ method: 'POST', path: 'x', body: streamOf(WORD) as never })).toThrow(/not a stream/);
  });
});

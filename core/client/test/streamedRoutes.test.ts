// A feature's route whose reply streams (0907), as the page reads it: its chunks as they come, a failure on the way
// thrown from the loop as the one class, one stopped short said, and the response cancelled where the page stops.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineRoute, RouteError, streamOf, type StandardSchemaV1 } from '@kuraa-writer/feature-kit';
import { ApiError } from '../src/hostApi.js';
import { HubApi } from '../src/hubApi.js';

afterEach(() => vi.unstubAllGlobals());

/** A schema taking anything (the page does not check what the host checked). */
const any = <T>(): StandardSchemaV1<T> => ({ '~standard': { version: 1, vendor: 'test', validate: (value) => ({ value: value as T }) } });
const ASK = defineRoute({ method: 'POST', path: 'ask', body: any<{ q: string }>(), reply: streamOf(any<{ text: string }>()) });
const ME = { name: 'A', email: '', color: '' };
const api = () => new HubApi('http://hub.test', 'code').workspaceApi('w');

/** The host answering with these pieces of a stream's text, each as it comes (split anywhere, a line across two). */
function streaming(pieces: string[], told: { cancelled?: boolean; asked?: RequestInit } = {}): void {
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    told.asked = init;
    const bytes = pieces.map((p) => new TextEncoder().encode(p));
    const body = new ReadableStream<Uint8Array>({
      pull(c) {
        const next = bytes.shift();
        if (next) c.enqueue(next);
        else c.close();
      },
      cancel() {
        told.cancelled = true;
      },
    });
    return new Response(body, { status: 200, headers: { 'content-type': 'application/x-ndjson' } });
  });
}

async function chunks(stream: AsyncIterable<unknown>): Promise<unknown[]> {
  const out: unknown[] = [];
  for await (const c of stream) out.push(c);
  return out;
}

describe('a streamed reply, on the page', () => {
  it('gives its chunks as they come, a line split anywhere read whole', async () => {
    const told: { asked?: RequestInit } = {};
    streaming(['{"chunk":{"text":"The ti', 'de"}}\n{"chunk":{"te', 'xt":" was out"}}\n', '{"end":true}\n'], told);
    const reply = (await api().featureRoute('f', ASK, { body: { q: 'tides?' } }, ME)) as AsyncIterable<unknown>;
    expect(await chunks(reply)).toEqual([{ text: 'The tide' }, { text: ' was out' }]);
    expect(told.asked!.body).toBe('{"q":"tides?"}');
  });

  it('throws a failure on the way from the loop, as the one class', async () => {
    // TRANSITION(1000, until 0.39): as hosts before 1000 K7 sent it, and the server's web side still does.
    streaming(['{"chunk":{"text":"a"}}\n{"error":{"code":"unavailable","message":"The model went away."}}\n']);
    const got: unknown[] = [];
    const e = await (async () => {
      for await (const c of (await api().featureRoute('f', ASK, { body: { q: '' } }, ME)) as AsyncIterable<unknown>) got.push(c);
    })().then(() => null, (err: unknown) => err);
    expect(got).toEqual([{ text: 'a' }]);
    expect(e).toBeInstanceOf(ApiError);
    expect(e).toBeInstanceOf(RouteError);
    expect([(e as ApiError).code, (e as ApiError).status, (e as ApiError).message]).toEqual(['unavailable', 503, 'The model went away.']);
  });

  it('reads a failure on the way in the core’s shape, its kind kept (1000 K7)', async () => {
    streaming(['{"chunk":{"text":"a"}}\n{"error":"No space left on device","code":"failed","kind":"disk-full"}\n']);
    const e = await (async () => {
      for await (const c of (await api().featureRoute('f', ASK, { body: { q: '' } }, ME)) as AsyncIterable<unknown>) void c;
    })().then(() => null, (err: unknown) => err);
    expect([(e as ApiError).code, (e as ApiError).status, (e as ApiError).message]).toEqual(['failed', 500, 'No space left on device']);
    expect(((e as ApiError).body as { kind?: string }).kind).toBe('disk-full');
  });

  it('says a stream stopped before its end', async () => {
    streaming(['{"chunk":{"text":"a"}}\n']);
    await expect(chunks((await api().featureRoute('f', ASK, { body: { q: '' } }, ME)) as AsyncIterable<unknown>)).rejects.toMatchObject({ code: 'failed', message: 'The stream stopped before its end' });
  });

  it('cancels the response when the page leaves the loop, so the handler is told', async () => {
    const told: { cancelled?: boolean } = {};
    streaming(['{"chunk":{"text":"a"}}\n', '{"chunk":{"text":"b"}}\n', '{"end":true}\n'], told);
    for await (const c of (await api().featureRoute('f', ASK, { body: { q: '' } }, ME)) as AsyncIterable<unknown>) {
      expect(c).toEqual({ text: 'a' });
      break;
    }
    expect(told.cancelled).toBe(true);
  });
});

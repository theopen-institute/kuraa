// Open in Browser's code good once (0976): traded at the page's own hub for its access code; refused, nothing.
import { describe, expect, it } from 'vitest';
import { ONCE_PATH } from '@kuraa-writer/kernel/once';
import { tradeOnce } from '../src/once.js';

const PAGE = 'http://127.0.0.1:4321';

/** A hub answering the trade with `status` and `body`, keeping what it was asked. */
function hub(status: number, body: unknown) {
  const asked: { url: string; init: RequestInit }[] = [];
  const ask = (async (url: string, init: RequestInit) => {
    asked.push({ url, init });
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  }) as unknown as typeof fetch;
  return { asked, ask };
}

describe('a code good once', () => {
  it('is traded at the page’s own hub, posted, for the access code it answers', async () => {
    const h = hub(200, { token: 'the-code' });
    expect(await tradeOnce('abc', PAGE, h.ask)).toBe('the-code');
    expect(h.asked).toHaveLength(1);
    expect(h.asked[0]!.url).toBe(`${PAGE}${ONCE_PATH}`);
    expect(h.asked[0]!.init.method).toBe('POST');
    expect(JSON.parse(String(h.asked[0]!.init.body))).toEqual({ code: 'abc' });
  });

  it('refused, or answered with no code, or not reached, is nothing', async () => {
    expect(await tradeOnce('abc', PAGE, hub(401, { error: 'Unauthorized' }).ask)).toBeNull();
    expect(await tradeOnce('abc', PAGE, hub(200, {}).ask)).toBeNull();
    expect(await tradeOnce('abc', PAGE, hub(200, { token: '' }).ask)).toBeNull();
    expect(await tradeOnce('abc', PAGE, (async () => Promise.reject(new Error('offline'))) as unknown as typeof fetch)).toBeNull();
  });
});

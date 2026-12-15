// A server not listening for workspaces handed to it (0442: no DHT when it started) offers no pairing words: paired,
// every hand-off would be "not reached". Asked for words, it listens anew first, each time: one listening since it
// started was seen unreached while new words were found, and a restart mended it. Words not announced within a minute
// are refused, saying why; words taken and never claimed end the pairing unclaimed, not paired.
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';

const dht = { up: false, listens: 0, closes: 0 };
/** The next offer's: whether it is announced, and how it ends. */
const next: { ready: Promise<void>; done: Promise<string> } = { ready: Promise.resolve(), done: new Promise(() => undefined) };

vi.mock('@kuraa-writer/host', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kuraa-writer/host')>()),
  serverAdds: async () => ({
    addKeyPair: () => ({ publicKey: Buffer.alloc(32, 1), secretKey: Buffer.alloc(64, 1) }),
    newClaim: () => 'claim',
    serverLine: () => 'line',
    listenForAdds: async () => {
      dht.listens++;
      if (!dht.up) throw new Error('no DHT');
      return { close: async () => void dht.closes++ };
    },
  }),
  pairingWords: async () => ({
    OFFER_MS: 600_000,
    offerPairing: () => ({ code: 'one two three', ready: next.ready, done: next.done, cancel: async () => undefined }),
  }),
}));

const { Paired } = await import('../src/paired.js');

type Answer = { status: number; body: { code?: string; id?: string; error?: string; state?: string; taken?: boolean } };

/** The server's API, as it is asked: its status and body. */
async function api(p: InstanceType<typeof Paired>, method: string, path: string): Promise<Answer> {
  const got: Answer = { status: 0, body: {} };
  const res = { writeHead: (status: number) => void (got.status = status), end: (text: string) => void (got.body = JSON.parse(text) as Answer['body']) };
  const req = { method, headers: {}, async *[Symbol.asyncIterator]() {} };
  await p.api(req as unknown as IncomingMessage, res as unknown as ServerResponse, new URL(`http://x${path}`));
  return got;
}
const askWords = (p: InstanceType<typeof Paired>) => api(p, 'POST', '/hub/api/server/pair');

const made: InstanceType<typeof Paired>[] = [];
const paired = () => {
  const p = new Paired({ data: mkdtempSync(join(tmpdir(), 'kuraa-paired-')), signing: { publicKey: Buffer.alloc(32), secretKey: Buffer.alloc(64) } as never, name: 'Server', join: async () => undefined });
  made.push(p);
  return p;
};

afterEach(async () => {
  vi.useRealTimers();
  for (const p of made.splice(0)) await p.close();
  Object.assign(next, { ready: Promise.resolve(), done: new Promise(() => undefined) });
});

describe('pairing words from a server (0442)', () => {
  it('are refused, saying so, where it is not listening; offered once it listens again, listening anew each time', async () => {
    dht.up = false;
    const p = paired();
    await expect(p.start()).rejects.toThrow('no DHT');
    const refused = await askWords(p);
    expect(refused.status).toBe(503);
    expect(refused.body.error).toMatch(/not listening for workspaces handed to it \(no DHT\)/);
    expect(dht.listens).toBe(2);
    // The network back: asked again, it listens, and offers words.
    dht.up = true;
    expect(await askWords(p)).toEqual({ status: 201, body: expect.objectContaining({ code: 'one two three' }) });
    expect(dht.listens).toBe(3);
    // Listening: the listener closed and opened anew, announced afresh, for the next words.
    const closes = dht.closes;
    await askWords(p);
    expect(dht.listens).toBe(4);
    expect(dht.closes).toBe(closes + 1);
  });

  it('not announced within a minute: refused, saying why, rather than waited for with nothing said', async () => {
    dht.up = true;
    const p = paired();
    await p.start();
    // Timers alone faked: its files are written for real before its minute starts, so time is moved on until it answers.
    const realTimeout = setTimeout;
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    next.ready = new Promise(() => undefined);
    let got: Answer | null = null;
    void askWords(p).then((a) => (got = a));
    for (let i = 0; i < 500 && !got; i++) {
      await new Promise((r) => realTimeout(r, 10));
      await vi.advanceTimersByTimeAsync(1_000);
    }
    const answer = got as Answer | null;
    if (!answer) throw new Error('no answer');
    expect(answer.status).toBe(503);
    expect(answer.body.error).toMatch(/could not announce the words on the network within a minute/);
  });

  it('taken but never claimed: taken said, then unclaimed after two minutes, not paired', async () => {
    dht.up = true;
    const p = paired();
    await p.start();
    let take!: (end: string) => void;
    next.done = new Promise((resolve) => (take = resolve));
    const { body } = await askWords(p);
    const state = async () => (await api(p, 'GET', `/hub/api/server/pair/${body.id}`)).body;
    expect(await state()).toEqual({ state: 'waiting' });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    take('paired');
    await vi.advanceTimersByTimeAsync(0);
    expect(await state()).toEqual({ state: 'waiting', taken: true });
    await vi.advanceTimersByTimeAsync(2 * 60_000);
    expect(await state()).toEqual({ state: 'unclaimed', taken: true });
  });
});

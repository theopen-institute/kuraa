// A server not listening for workspaces handed to it (0442: no DHT when it started) offers no pairing words: paired,
// every hand-off would be "not reached". Asked for words, it tries to listen again first.
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { describe, expect, it, vi } from 'vitest';

const dht = { up: false, listens: 0 };

vi.mock('@kuraa-writer/host', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kuraa-writer/host')>()),
  serverAdds: async () => ({
    addKeyPair: () => ({ publicKey: Buffer.alloc(32, 1), secretKey: Buffer.alloc(64, 1) }),
    newPairing: () => ({ pair: 'pairing-1', secret: 'secret' }),
    serverLine: () => 'line',
    listenForAdds: async () => {
      dht.listens++;
      if (!dht.up) throw new Error('no DHT');
      return { close: async () => undefined };
    },
  }),
  pairingWords: async () => ({
    OFFER_MS: 600_000,
    offerPairing: () => ({ code: 'one two three', ready: Promise.resolve(), done: new Promise(() => undefined), cancel: async () => undefined }),
  }),
}));

const { Paired } = await import('../src/paired.js');

/** POST /hub/api/server/pair, as the server's API takes it: its status and body. */
async function askWords(p: InstanceType<typeof Paired>): Promise<{ status: number; body: { code?: string; error?: string } }> {
  const got = { status: 0, body: {} };
  const res = { writeHead: (status: number) => void (got.status = status), end: (text: string) => void (got.body = JSON.parse(text)) };
  await p.api({ method: 'POST' } as IncomingMessage, res as unknown as ServerResponse, new URL('http://x/hub/api/server/pair'));
  return got;
}

describe('pairing words from a server (0442)', () => {
  it('are refused, saying so, where it is not listening; offered once it listens again', async () => {
    const p = new Paired({ data: mkdtempSync(join(tmpdir(), 'kuraa-paired-')), signing: { publicKey: Buffer.alloc(32), secretKey: Buffer.alloc(64) } as never, name: 'Server', join: async () => undefined });
    await expect(p.start()).rejects.toThrow('no DHT');
    const refused = await askWords(p);
    expect(refused.status).toBe(503);
    expect(refused.body.error).toMatch(/not listening for workspaces handed to it \(no DHT\)/);
    expect(dht.listens).toBe(2);
    // The network back: asked again, it listens, and offers words.
    dht.up = true;
    expect(await askWords(p)).toEqual({ status: 201, body: expect.objectContaining({ code: 'one two three' }) });
    expect(dht.listens).toBe(3);
    // Listening: not started again.
    await askWords(p);
    expect(dht.listens).toBe(3);
    await p.close();
  });
});

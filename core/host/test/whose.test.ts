// Whose a connection through the DHT is (0677, whose.ts): the device key an end signs for over the connection, not the
// key it connected under; nothing for a claim that does not hold; the key it connected under for an end that says nothing.
import { createServer, connect, type Socket } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import crypto from 'hypercore-crypto';
import c from 'compact-encoding';
import NoiseSecretStream from '@hyperswarm/secret-stream';
import Protomux from 'protomux';
import type { SwarmConnection } from 'hyperswarm';
import { WHOSE, whose } from '../src/peers/whose.js';
import { weeklyKeyPair } from '../src/peers/topics.js';

const hex = (b: Buffer) => b.toString('hex');
const open: { destroy(): void }[] = [];

afterEach(() => {
  for (const s of open.splice(0)) s.destroy();
});

/** Two ends of a Noise connection over TCP on this computer, made under the key pairs given. */
async function ends(a: { publicKey: Buffer; secretKey: Buffer }, b: { publicKey: Buffer; secretKey: Buffer }): Promise<[SwarmConnection, SwarmConnection]> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const accepted = new Promise<Socket>((resolve) => server.once('connection', resolve));
  const x = connect((server.address() as { port: number }).port, '127.0.0.1');
  const y = await accepted;
  server.close();
  open.push(x, y);
  const one = new NoiseSecretStream(true, x, { keyPair: a, remotePublicKey: b.publicKey });
  const two = new NoiseSecretStream(false, y, { keyPair: b });
  for (const s of [one, two]) s.on('error', () => undefined);
  await Promise.all([one.opened, two.opened]);
  return [one as unknown as SwarmConnection, two as unknown as SwarmConnection];
}

describe('whose a connection is', () => {
  it('is the device key an end signs for, connected under its key of the week; the key itself, connected under that', async () => {
    const ada = crypto.keyPair();
    const bo = crypto.keyPair();
    const week = weeklyKeyPair('ab'.repeat(32), hex(ada.publicKey), 2900);
    const [one, two] = await ends(week, bo);
    const [seen, heard] = await Promise.all([whose(one, ada), whose(two, bo)]);
    expect(seen).toBe(hex(bo.publicKey));
    expect(heard).toBe(hex(ada.publicKey));
  });

  it('is no one where an end says it is a device it cannot sign for, or signs for another connection', async () => {
    const ada = crypto.keyPair();
    const bo = crypto.keyPair();
    const [one, two] = await ends(crypto.keyPair(), bo);
    const heard = whose(two, bo);
    // Claimed with a signature over a handshake that is not this connection's.
    const ch = Protomux.from(one as never).createChannel({ protocol: WHOSE })!;
    const m = ch.addMessage({ encoding: c.json, onmessage: () => undefined });
    ch.open();
    m.send({ key: hex(ada.publicKey), sig: hex(crypto.sign(Buffer.concat([Buffer.from(`${WHOSE}\0`), Buffer.alloc(64, 7)]), ada.secretKey)) });
    expect(await heard).toBeNull();
  });

  it('is the key it connected under where the other end says nothing (a Kuraa of before)', async () => {
    const ada = crypto.keyPair();
    const bo = crypto.keyPair();
    const [one, two] = await ends(ada, bo);
    expect(await whose(two, bo, 200)).toBe(hex(ada.publicKey));
    void one;
  });

  // 0970: a stranger could have the device read 16 MiB of JSON on this channel, frame after frame, for as long as the
  // connection lasted: never closed, every message parsed.
  it('reads only one short message, measured before it is read, and closes the channel once it knows', async () => {
    const bo = crypto.keyPair();
    const stranger = crypto.keyPair();
    const [one, two] = await ends(stranger, bo);
    const parse = vi.spyOn(JSON, 'parse');
    try {
      const heard = whose(two, bo);
      let closed = false;
      const ch = Protomux.from(one as never).createChannel({ protocol: WHOSE, onclose: () => void (closed = true) })!;
      const m = ch.addMessage({ encoding: c.json, onmessage: () => undefined });
      ch.open();
      // Long: not read, and no one.
      const long = { key: hex(stranger.publicKey), pad: 'x'.repeat(2048) };
      m.send(long);
      m.send({ key: hex(stranger.publicKey) });
      expect(await heard).toBeNull();
      await expect.poll(() => closed, { timeout: 2000 }).toBe(true);
      expect(parse.mock.calls.some(([text]) => typeof text === 'string' && text.includes('xxxx'))).toBe(false);
    } finally {
      parse.mockRestore();
    }
  });

  it('closes the channel once the other end has said whose it is, and reads nothing more on it', async () => {
    const bo = crypto.keyPair();
    const stranger = crypto.keyPair();
    const [one, two] = await ends(stranger, bo);
    const heard = whose(two, bo);
    let closed = false;
    const ch = Protomux.from(one as never).createChannel({ protocol: WHOSE, onclose: () => void (closed = true) })!;
    const m = ch.addMessage({ encoding: c.json, onmessage: () => undefined });
    ch.open();
    m.send({ key: hex(stranger.publicKey) });
    expect(await heard).toBe(hex(stranger.publicKey));
    await expect.poll(() => closed, { timeout: 2000 }).toBe(true);
  });
});

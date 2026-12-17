// Pairing words (peers/pairing.ts, 0171): a line handed from one computer to
// another by a short code, over a local DHT; wrong words learn nothing and cost
// one of the code's few tries; an offer ends when taken, refused or expired.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import HyperDHT from 'hyperdht';
import crypto from 'hypercore-crypto';
import { Relay } from '../src/peers/relay.js';
import { ATTEMPTS, PAIR_PROTOCOL, PairError, WORDS, dropAhead, formatCode, localOpaque, makeCode, offerAhead, offerPairing, parseCode, redeemPairing, type OpaqueRunner } from '../src/peers/pairing.js';

let testnet: Testnet;
beforeAll(async () => {
  testnet = await createTestnet(3);
});
afterAll(async () => {
  await testnet.destroy();
});

const invite = 'kuraa-invite:' + Buffer.from('a|b|c').toString('base64url');
const server = 'kuraa-server:' + Buffer.from('{"name":"A"}').toString('base64url');

/** The same first words, other secret words. */
function wrongWords(code: string): string {
  const c = parseCode(code)!;
  let other = makeCode();
  while (other.words.join() === c.words.join()) other = makeCode();
  return formatCode({ nameplate: c.nameplate, words: other.words });
}

describe('a pairing code', () => {
  it('is words, the first two where the two meet (0702, M16), read back however it is typed', () => {
    const c = makeCode();
    expect(c.words).toHaveLength(WORDS);
    expect(c.nameplate.split(' ')).toHaveLength(2);
    const s = formatCode(c);
    expect(s).toMatch(new RegExp(`^[a-z]+( [a-z]+){${WORDS + 1}}$`));
    expect(parseCode(s)).toEqual(c);
    expect(parseCode(`  ${c.nameplate.toUpperCase()} - ${c.words.join(', ').toUpperCase()} `)).toEqual(c);
    // A word by its first four letters, which no other word shares.
    expect(parseCode('mapl-guit-suns-ocea')).toEqual({ nameplate: 'maple guitar', words: ['sunset', 'ocean'] });
    expect(parseCode('maple guitar sunset')).toBeNull();
    expect(parseCode('427 guitar sunset ocean')).toBeNull();
    expect(parseCode('maple guitar sunset zzzz')).toBeNull();
  });
});

describe('pairing', () => {
  const bootstrap = () => testnet.bootstrap;

  it('hands the line over to whoever types the code, and the offer ends taken', async () => {
    const offer = offerPairing('invite', invite, { bootstrap: bootstrap() });
    await offer.ready;
    const got = await redeemPairing(offer.code, { bootstrap: bootstrap(), ms: 20_000 });
    expect(got).toEqual({ kind: 'invite', line: invite });
    expect(await offer.done).toBe('paired');
  }, 40_000);

  it('names the link’s relay in its answer (0850), gone through by whoever types the words', async () => {
    const relayDht = new HyperDHT({ bootstrap: bootstrap() });
    const relay = new Relay(relayDht, HyperDHT.keyPair(), true);
    await relay.start();
    try {
      const offer = offerPairing('invite', invite, { bootstrap: bootstrap(), relays: [relay.key] });
      await offer.ready;
      expect(await redeemPairing(offer.code, { bootstrap: bootstrap(), ms: 20_000 })).toEqual({ kind: 'invite', line: invite });
      expect(await offer.done).toBe('paired');
      const stats = (relay as unknown as { relay: { stats: { pairings: { matched: number } } } }).relay.stats;
      expect(stats.pairings.matched).toBeGreaterThan(0);
    } finally {
      await relay.close();
      await relayDht.destroy();
    }
  }, 40_000);

  it('goes through a relay the words typed name (0867), where the offer names none: a device asking to be yours knows none yet', async () => {
    const relayDht = new HyperDHT({ bootstrap: bootstrap() });
    const relay = new Relay(relayDht, HyperDHT.keyPair(), true);
    await relay.start();
    try {
      // (Of any kind: an invite's here, whose offer names no relay.)
      const offer = offerPairing('invite', invite, { bootstrap: bootstrap() });
      await offer.ready;
      expect(await redeemPairing(offer.code, { bootstrap: bootstrap(), relays: [relay.key], ms: 20_000 })).toEqual({ kind: 'invite', line: invite });
      expect(await offer.done).toBe('paired');
      const stats = (relay as unknown as { relay: { stats: { pairings: { matched: number } } } }).relay.stats;
      expect(stats.pairings.matched).toBeGreaterThan(0);
    } finally {
      await relay.close();
      await relayDht.destroy();
    }
  }, 40_000);

  it('hands the line over from a swarm made ahead (0837), which nothing reaches before it is taken', async () => {
    offerAhead({ bootstrap: bootstrap() });
    offerAhead({ bootstrap: bootstrap() }); // one at most, made once
    try {
      const offer = offerPairing('invite', invite, { bootstrap: bootstrap() });
      await offer.ready;
      expect(await redeemPairing(offer.code, { bootstrap: bootstrap(), ms: 20_000 })).toEqual({ kind: 'invite', line: invite });
      expect(await offer.done).toBe('paired');
      // Taken: the next offer makes its own, and is found as well.
      const next = offerPairing('invite', invite, { bootstrap: bootstrap() });
      await next.ready;
      expect(await redeemPairing(next.code, { bootstrap: bootstrap(), ms: 20_000 })).toEqual({ kind: 'invite', line: invite });
      expect(await next.done).toBe('paired');
    } finally {
      await dropAhead();
    }
  }, 60_000);

  it('hands over a server’s line too, typed loosely', async () => {
    const offer = offerPairing('server', server, { bootstrap: bootstrap() });
    await offer.ready;
    const typed = offer.code.replace(/ /g, '-').toUpperCase();
    expect(await redeemPairing(typed, { bootstrap: bootstrap(), ms: 20_000 })).toEqual({ kind: 'server', line: server });
    expect(await offer.done).toBe('paired');
  }, 40_000);

  it('refuses wrong words, which leave the offer standing for the right ones', async () => {
    const offer = offerPairing('invite', invite, { bootstrap: bootstrap() });
    await offer.ready;
    const e = await redeemPairing(wrongWords(offer.code), { bootstrap: bootstrap(), ms: 20_000 }).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(PairError);
    expect((e as PairError).reason).toBe('words');
    expect(await redeemPairing(offer.code, { bootstrap: bootstrap(), ms: 20_000 })).toEqual({ kind: 'invite', line: invite });
    expect(await offer.done).toBe('paired');
  }, 60_000);

  it(`gives up after ${ATTEMPTS} wrong tries: the right words then find no one`, async () => {
    const offer = offerPairing('invite', invite, { bootstrap: bootstrap() });
    await offer.ready;
    for (let i = 0; i < ATTEMPTS; i++) {
      const e = await redeemPairing(wrongWords(offer.code), { bootstrap: bootstrap(), ms: 20_000 }).catch((x: unknown) => x);
      expect((e as PairError).reason).toBe('words');
    }
    expect(await offer.done).toBe('refused');
    const e = await redeemPairing(offer.code, { bootstrap: bootstrap(), ms: 3_000 }).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(PairError);
  }, 120_000);

  it('says when no one offers the code', async () => {
    const e = await redeemPairing(formatCode(makeCode()), { bootstrap: bootstrap(), ms: 2_000 }).catch((x: unknown) => x);
    expect((e as PairError).reason).toBe('nobody');
    // Its sentence first; under it (0836), on lines of their own, what was seen: none found, and this computer.
    const [lead, ...details] = (e as PairError).message.split('\n');
    expect(lead).toMatch(/^No computer is offering this code/);
    expect(details.join('\n')).toMatch(/No offer found under the first two words/);
    expect(details.join('\n')).toMatch(/This computer/);
  }, 20_000);

  it('says an offer found but not reached (0836): what to check, and under it each try with why it failed', async () => {
    // An offer announced where nothing answers, as a code closed on its computer is still found for a while.
    const code = makeCode();
    const node = new HyperDHT({ bootstrap: bootstrap() });
    const topic = crypto.hash(Buffer.from(`${PAIR_PROTOCOL}\0topic\0${code.nameplate}`));
    const keyPair = HyperDHT.keyPair();
    const announced = node.announce(topic, keyPair);
    await announced.finished();
    try {
      const e = await redeemPairing(formatCode(code), { bootstrap: bootstrap(), ms: 8_000 }).catch((x: unknown) => x);
      expect((e as PairError).reason).toBe('failed');
      const [lead, ...details] = (e as PairError).message.split('\n');
      expect(lead).toMatch(/^The computer offering this code was found, but could not be reached: .*VPN.*Local Network/);
      expect(details.join('\n')).toContain(`The offer from ${keyPair.publicKey.toString('hex').slice(0, 8)}…: tried`);
      expect(details.join('\n')).toMatch(/This computer: /);
    } finally {
      await node.destroy();
    }
  }, 30_000);

  it('refuses what is not a code, and an offer of a line not of its kind', async () => {
    expect(((await redeemPairing('guitar sunset').catch((x: unknown) => x)) as PairError).reason).toBe('code');
    expect(() => offerPairing('invite', server)).toThrow('kuraa-invite:');
  });

  // As an iPhone's host has them run, in its render page (0300): each step's input and output as JSON, a while later.
  const copied = (v: unknown) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)) as unknown);
  const away: OpaqueRunner = async (step, input) => {
    await new Promise((r) => setTimeout(r, 5));
    return copied(await localOpaque(step, copied(input)));
  };

  it('pairs with OPAQUE’s steps run elsewhere, on either side, and still refuses wrong words', async () => {
    const offer = offerPairing('server', server, { bootstrap: bootstrap(), opaque: away });
    await offer.ready;
    expect(await redeemPairing(offer.code, { bootstrap: bootstrap(), ms: 20_000 })).toEqual({ kind: 'server', line: server });
    expect(await offer.done).toBe('paired');

    const other = offerPairing('invite', invite, { bootstrap: bootstrap() });
    await other.ready;
    const e = await redeemPairing(wrongWords(other.code), { bootstrap: bootstrap(), ms: 20_000, opaque: away }).catch((x: unknown) => x);
    expect((e as PairError).reason).toBe('words');
    expect(await redeemPairing(other.code, { bootstrap: bootstrap(), ms: 20_000, opaque: away })).toEqual({ kind: 'invite', line: invite });
    expect(await other.done).toBe('paired');
  }, 60_000);

  it('finds an offer announced several seconds after it began looking (0748), not only at its first look', async () => {
    // The offer's announce held back by its first OPAQUE step, as a computer new to the network is slow to announce.
    const slow: OpaqueRunner = async (step, input) => {
      if (step === 'server.createSetup') await new Promise((r) => setTimeout(r, 6_000));
      return localOpaque(step, input);
    };
    const offer = offerPairing('invite', invite, { bootstrap: bootstrap(), opaque: slow });
    const begun = Date.now();
    const got = redeemPairing(offer.code, { bootstrap: bootstrap(), ms: 30_000 });
    await offer.ready;
    expect(Date.now() - begun).toBeGreaterThan(5_000);
    expect(await got).toEqual({ kind: 'invite', line: invite });
    expect(await offer.done).toBe('paired');
  }, 60_000);

  it('says an offer was reached but its exchange did not finish (0748), and why, soon: not that no one offers it', async () => {
    const offer = offerPairing('invite', invite, { bootstrap: bootstrap() });
    await offer.ready;
    // As a render page whose step fails (0430) would.
    const failing: OpaqueRunner = async (step, input) => {
      if (step === 'client.finishLogin') throw new Error('out of memory');
      return localOpaque(step, input);
    };
    const begun = Date.now();
    const e = await redeemPairing(offer.code, { bootstrap: bootstrap(), ms: 40_000, opaque: failing }).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(PairError);
    expect((e as PairError).reason).toBe('failed');
    expect((e as PairError).message).toContain('out of memory');
    expect(Date.now() - begun).toBeLessThan(20_000);
    await offer.cancel();
  }, 60_000);

  it('says at once when OPAQUE’s steps cannot run (no render page), and an offer ends', async () => {
    const none: OpaqueRunner = () => Promise.reject(new Error('the render page is not open'));
    await expect(redeemPairing(formatCode(makeCode()), { bootstrap: bootstrap(), ms: 20_000, opaque: none })).rejects.toThrow('the render page is not open');
    const offer = offerPairing('invite', invite, { bootstrap: bootstrap(), opaque: none });
    await expect(offer.ready).rejects.toThrow('the render page is not open');
    expect(await offer.done).toBe('cancelled');
  }, 20_000);

  it('expires, or is called off', async () => {
    const short = offerPairing('invite', invite, { bootstrap: bootstrap(), ms: 500 });
    expect(await short.done).toBe('expired');
    const off = offerPairing('invite', invite, { bootstrap: bootstrap() });
    await off.ready;
    await off.cancel();
    expect(await off.done).toBe('cancelled');
  }, 20_000);
});

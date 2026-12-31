import createTestnet from 'hyperdht/testnet.js';
import HyperDHT from 'hyperdht';
import { describe, expect, it } from 'vitest';
import { dhtNodeAt, startFromToo } from '../src/peers/dht.js';

describe('a DHT node another device names', () => {
  it('is taken by its IPv4 address: a name looked up, an IPv6 address or a name without one passed over', async () => {
    expect(await dhtNodeAt({ host: '203.0.113.5', port: 5872 })).toEqual({ host: '203.0.113.5', port: 5872 });
    expect(await dhtNodeAt({ host: 'localhost', port: 5872 })).toEqual({ host: '127.0.0.1', port: 5872 });
    expect(await dhtNodeAt({ host: '2001:db8::5', port: 5872 })).toBeNull();
    expect(await dhtNodeAt({ host: 'no-such-host.invalid', port: 5872 })).toBeNull();
  });

  // 1130: a server says its node in every hello. Each time kept again, eight copies were a full table to HyperDHT, which
  // then asked too few others how this device's router treats it, and refused connections that needed an opening made.
  it('is kept once, however often it is named', async () => {
    const testnet = await createTestnet(3);
    const dht = new HyperDHT({ bootstrap: testnet.bootstrap as never });
    try {
      await dht.ready();
      const node = { host: '127.0.0.1', port: 49_737 };
      for (let i = 0; i < 10; i++) startFromToo(dht, node);
      expect(dht.toArray().filter((n) => n.port === node.port)).toEqual([node]);
    } finally {
      await dht.destroy();
      await testnet.destroy();
    }
  }, 30_000);
});

import { describe, expect, it } from 'vitest';
import { dhtNodeAt } from '../src/peers/dht.js';

describe('a DHT node another device names', () => {
  it('is taken by its IPv4 address: a name looked up, an IPv6 address or a name without one passed over', async () => {
    expect(await dhtNodeAt({ host: '203.0.113.5', port: 5872 })).toEqual({ host: '203.0.113.5', port: 5872 });
    expect(await dhtNodeAt({ host: 'localhost', port: 5872 })).toEqual({ host: '127.0.0.1', port: 5872 });
    expect(await dhtNodeAt({ host: '2001:db8::5', port: 5872 })).toBeNull();
    expect(await dhtNodeAt({ host: 'no-such-host.invalid', port: 5872 })).toBeNull();
  });
});

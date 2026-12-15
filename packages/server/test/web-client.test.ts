// Whose a request to the web side is (0170): the address of the client, from a proxy's word only where the proxy is
// trusted (an address or a range of them, proxy-addr), and counted at signing in by its IPv6 /64 (0497).
import { describe, expect, it } from 'vitest';
import type { IncomingMessage } from 'node:http';
import { Web, type WebOptions } from '../src/web.js';

const web = (trustProxy?: string[]) => new Web({ serverDevices: { onSessionsEnded: () => undefined, onDied: () => undefined }, ...(trustProxy ? { trustProxy } : {}) } as unknown as WebOptions);
const req = (remoteAddress: string, forwarded?: string) => ({ socket: { remoteAddress }, connection: { remoteAddress }, headers: forwarded ? { 'x-forwarded-for': forwarded } : {} }) as unknown as IncomingMessage;
type Private = { clientOf(r: IncomingMessage): string; tooOften(r: IncomingMessage): boolean };
const open = (w: Web) => w as unknown as Private;

describe('the client of a request to the web side', () => {
  it('is the proxy’s word only from a proxy trusted, by its address or a range', () => {
    // On this computer, by default.
    expect(open(web()).clientOf(req('127.0.0.1', '203.0.113.9'))).toBe('203.0.113.9');
    expect(open(web()).clientOf(req('::ffff:127.0.0.1', '203.0.113.9'))).toBe('203.0.113.9');
    // A proxy in a range named.
    const ranged = open(web(['10.0.0.0/8', 'fd00::/8']));
    expect(ranged.clientOf(req('10.4.5.6', '203.0.113.9'))).toBe('203.0.113.9');
    expect(ranged.clientOf(req('fd00::17', '2001:db8::1'))).toBe('2001:db8::1');
    // One not trusted: its word is passed over, and it is the client.
    expect(ranged.clientOf(req('198.51.100.4', '203.0.113.9'))).toBe('198.51.100.4');
    expect(open(web(['192.0.2.7'])).clientOf(req('192.0.2.8', '203.0.113.9'))).toBe('192.0.2.8');
    // An address named, as the option took before: exactly that one.
    expect(open(web(['192.0.2.7'])).clientOf(req('192.0.2.7', '203.0.113.9'))).toBe('203.0.113.9');
    // Through a chain of proxies trusted, each naming the one before; what the client said of itself is not taken.
    expect(ranged.clientOf(req('10.0.0.1', '1.2.3.4, 203.0.113.9, 10.0.0.2'))).toBe('203.0.113.9');
    // A word that is no address: the proxy is the client.
    expect(ranged.clientOf(req('10.0.0.1', 'not an address'))).toBe('10.0.0.1');
  });

  it('is refused what is not an address or range, at start', () => {
    expect(() => web(['proxy.example.org'])).toThrow('--trust-proxy takes addresses and ranges');
  });

  it('is counted at signing in by its IPv6 /64, which one network is given whole', () => {
    const w = open(web());
    // Sixty a minute from one /64, each from an address of its own: the next is too many.
    for (let i = 1; i <= 60; i++) expect(w.tooOften(req('127.0.0.1', `2001:db8:1:2::${i.toString(16)}`))).toBe(false);
    expect(w.tooOften(req('127.0.0.1', '2001:db8:1:2:ffff::1'))).toBe(true);
    // Another /64, and an IPv4 address: counted apart.
    expect(w.tooOften(req('127.0.0.1', '2001:db8:1:3::1'))).toBe(false);
    expect(w.tooOften(req('127.0.0.1', '203.0.113.9'))).toBe(false);
  });
});

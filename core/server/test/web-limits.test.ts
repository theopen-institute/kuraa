// The web side's limits against a stranger with many addresses (0968, S-3): an IPv6 /48 counted as well as each /64 in
// it, so that a free tunnel broker's 65,536 /64s are not as many people; the hour's passcodes not all a few networks'; and
// the tables shared by everyone (passkeys' questions, apps' asks) costing whoever floods them, not someone else.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Web } from '../src/web.js';
import { Accounts } from '../src/accounts.js';
import { HeldByNetwork, Paced, networksOf } from '../src/networks.js';

const dirs: string[] = [];
const closing: Web[] = [];
afterEach(async () => {
  for (const w of closing.splice(0)) await w.close();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const tmp = () => {
  const d = mkdtempSync(join(tmpdir(), 'kuraa-web-limits-'));
  dirs.push(d);
  return d;
};

/** A server's web side keeping accounts (their mail kept here), asked from whatever address its proxy (this computer) says. */
async function site() {
  const staticDir = tmp();
  writeFileSync(join(staticDir, 'auth.html'), '<!doctype html><title>Sign in</title>');
  let mailed = 0;
  const accounts = new Accounts({ file: join(tmp(), 'accounts.json'), mail: async () => void mailed++, serverKey: 'ee'.repeat(32), name: 'Field server', origin: 'http://localhost' });
  const serverDevices = { onSessionsEnded: () => undefined, onDied: () => undefined, session: async () => null, sessionOf: async () => null, findPasskey: async () => null };
  const web = new Web({ domain: 'localhost', origin: 'http://localhost', host: '127.0.0.1', port: 0, staticDir, serverDevices: serverDevices as never, server: {} as never, serverKey: 'ab'.repeat(32), name: 'Field server', accounts });
  const { port } = await web.start();
  closing.push(web);
  const post = (path: string, from: string, body: unknown = {}) =>
    fetch(`http://127.0.0.1:${port}${path}`, { method: 'POST', headers: { origin: 'http://localhost', 'content-type': 'application/json', 'x-forwarded-for': from }, body: JSON.stringify(body) }).then((r) => r.status);
  return { post, mailed: () => mailed };
}

/** The `i`th /64 of one /48 (2001:db8:5::/48), an address in it. */
const inOneSite = (i: number) => `2001:db8:5:${i.toString(16)}::1`;

describe('the web side’s limits (0968, S-3)', () => {
  it('counts an IPv6 address by its /48 as well as its /64, so that one /48 is not thousands of people', async () => {
    const { post } = await site();
    // Sign-in questions asked from 300 /64s of one /48, once each: the /48 is refused past its own number a minute.
    const answered: number[] = [];
    for (let i = 0; i < 300; i++) answered.push(await post('/auth/api/signin', inOneSite(i)));
    expect(answered.filter((s) => s === 200)).toHaveLength(240);
    expect(answered.slice(240).every((s) => s === 429)).toBe(true);
    // Anyone else, from another /48 or an IPv4 address, signs in still.
    expect(await post('/auth/api/signin', '2001:db8:6::1')).toBe(200);
    expect(await post('/auth/api/signin', '192.0.2.7')).toBe(200);
  });

  it('mails passcodes asked from one /48 as for a few addresses, and keeps the hour’s last for networks that asked none', async () => {
    const { post, mailed } = await site();
    for (let i = 0; i < 31; i++) expect(await post('/auth/api/account/passcode', inOneSite(i), { email: `x${i}@example.org` })).toBe(i < 30 ? 202 : 429);
    expect(mailed()).toBe(30);
    // The rest of the hour's most part asked from a hundred IPv4 addresses: past it, one that asked already is refused,
    // under its own number, and one that asked none is still mailed.
    let n = 0;
    while (mailed() < 800) {
      const from = `198.51.100.${(n % 100) + 1}`;
      expect(await post('/auth/api/account/passcode', from, { email: `y${n++}@example.org` })).toBe(202);
    }
    expect(await post('/auth/api/account/passcode', '198.51.100.1', { email: 'z@example.org' })).toBe(429);
    expect(await post('/auth/api/account/passcode', '203.0.113.9', { email: 'ada@example.org' })).toBe(202);
  });
});

describe('the tables shared by everyone (0968, S-3)', () => {
  it('paces by network: past a /48’s number its other /64s refused, an address elsewhere not', () => {
    const p = new Paced({ per: 60_000, each: 2, site: 3 });
    expect(networksOf('2001:db8:5:7::1')).toEqual({ site: '2001:db8:5::/48', each: '2001:db8:5:7::/64' });
    expect(networksOf('::ffff:192.0.2.7')).toEqual({ site: '192.0.2.7', each: null });
    expect([0, 1, 2, 3].map((i) => p.tooOften(inOneSite(i), 0))).toEqual([false, false, false, true]);
    expect(p.tooOften('192.0.2.7', 0)).toBe(false);
    expect(p.tooOften('192.0.2.7', 0)).toBe(false);
    expect(p.tooOften('192.0.2.7', 0)).toBe(true);
    // A minute on, counted afresh.
    expect(p.tooOften(inOneSite(3), 60_000)).toBe(false);
    // Full of networks counted this minute, one more is refused, never one of them let go of for it.
    const full = new Paced({ per: 60_000, each: 2, site: 3 }, 2);
    expect(full.tooOften('192.0.2.1', 0)).toBe(false);
    expect(full.tooOften('192.0.2.2', 0)).toBe(false);
    expect(full.tooOften('192.0.2.3', 0)).toBe(true);
    expect(full.tooOften('192.0.2.3', 60_000)).toBe(false);
  });

  it('lets a flood of questions push out its own, never a question someone elsewhere is about to answer', () => {
    const wiped: string[] = [];
    const held = new HeldByNetwork<string>({ most: 10, eachMost: 4, letGo: (v) => wiped.push(v) });
    held.set('ada', 'ada', '192.0.2.7');
    held.set('bob', 'bob', '2001:db8:9::1');
    // One /48 asks and asks, from /64 after /64: only its own four kept, its oldest let go of each time.
    for (let i = 0; i < 50; i++) held.set(`flood ${i}`, `flood ${i}`, inOneSite(i));
    expect([...held].map(([k]) => k)).toEqual(['ada', 'bob', 'flood 46', 'flood 47', 'flood 48', 'flood 49']);
    // Many networks at once, two each: past the most in all, the oldest of whichever network holds most goes first.
    for (let i = 0; i < 4; i++) for (const j of [0, 1]) held.set(`net ${i}.${j}`, `net ${i}.${j}`, `198.51.100.${i}`);
    expect(held.size).toBe(10);
    expect(held.get('ada')).toBe('ada');
    expect(held.get('bob')).toBe('bob');
    expect(wiped).toContain('flood 0');
    // Taken away as used: not "let go of".
    expect(held.delete('ada')).toBe(true);
    expect(wiped).not.toContain('ada');
  });

  it('keeps an app’s ask from one network while another floods asks (accounts)', () => {
    const accounts = new Accounts({ file: join(tmp(), 'accounts.json'), mail: async () => undefined, serverKey: 'ee'.repeat(32), name: 'Field server', origin: 'http://localhost' });
    const ask = (from: string) => accounts.ask({ for: 'sign-in', device: 'Laptop', hash: 'ab'.repeat(32) }, from).id;
    const hers = ask('192.0.2.7');
    for (let i = 0; i < 10_050; i++) ask(inOneSite(i % 60_000));
    expect(accounts.askShown(hers)).toMatchObject({ device: 'Laptop', from: '192.0.2.7' });
  });
});

// What a server device writes, said by your computers (0661): each sealed setting (a credential, a server) and each taken out
// signed by the computer that wrote it, over its name, what is sealed and its date; taken only where a computer of
// yours signed it, or, unsigned, where it is dated before your computers sign.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { entryMessage, keepSignedSince, readSignedSince, sealedSaid, serversSaid, signedSinceMessage, signer, sinceOf, type Said } from '../src/settingsSigned.js';
import { changeSealed, changeServers, changeSettingsSigned, readSealedEntries } from '../src/you.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');
const SERVER = 'cd'.repeat(32);

/** An entry written as anyone with the store may write it (a server device, its server): any value, any date. */
function write(text: string, k: string, value: unknown, at: number): string {
  const e = (text.trim() ? JSON.parse(text) : {}) as Record<string, unknown>;
  e[k] = { value, at };
  return JSON.stringify(e);
}
const entryOf = (text: string, k: string) => (JSON.parse(text) as Record<string, { value: unknown; at: number }>)[k]!;

describe('what is sealed in your settings, said by your computers (0661)', () => {
  const [sa, sb, serverDevice] = [crypto.keyPair(), crypto.keyPair(), crypto.keyPair()];
  const said: Said = { me: hex(sa), mine: new Set([hex(sa), hex(sb)]) };

  it('takes what a computer of yours signs, set and taken out, and not what another key signs', () => {
    let t = changeSealed('', { sealed: { 'online/a': 'sealed-a', 'online/b': 'sealed-b' } }, 1000, signer(sa));
    t = changeServers(t, { [SERVER]: 'sealed-server' }, 1000, signer(sb));
    t = changeSealed(t, { sealed: { 'online/b': null } }, 2000, signer(sb));
    expect(sealedSaid(t, said)).toMatchObject({ sealed: { 'online/a': 'sealed-a' }, out: ['online/b'] });
    expect(serversSaid(t, said)).toEqual({ [SERVER]: 'sealed-server' });
    // Each entry signed with the date it is kept at.
    const e = readSealedEntries(t)['online/a']!;
    expect(crypto.verify(entryMessage('credential:online/a', 'sealed-a', hex(sa), e.at), Buffer.from(e.sig!, 'hex'), sa.publicKey)).toBe(true);
    // B no longer yours: what it alone signed is neither there nor taken out.
    const onlyA: Said = { me: hex(sa), mine: new Set([hex(sa)]) };
    expect(sealedSaid(t, onlyA)).toMatchObject({ sealed: { 'online/a': 'sealed-a' }, out: [] });
    expect(serversSaid(t, onlyA)).toEqual({});
    // Your keys not known here: this computer's own only.
    expect(sealedSaid(t, { me: hex(sa), mine: null }).sealed).toEqual({ 'online/a': 'sealed-a' });
    // Signed by a server device's key: not taken.
    const theirs = changeSealed(t, { sealed: { 'online/c': 'sealed-c' } }, 3000, signer(serverDevice));
    expect(sealedSaid(theirs, said).sealed).toEqual({ 'online/a': 'sealed-a' });
  });

  it('takes no old value put back, nor an entry taken out, by a server device', () => {
    const t = changeSealed('', { sealed: { 'online/a': 'first' } }, 1000, signer(sa));
    const old = entryOf(t, 'credential:online/a');
    const now = changeSealed(t, { sealed: { 'online/a': 'second' } }, 2000, signer(sa));
    // The first value, signed as it was, put back with a later date (to win the merge): its signature no longer fits.
    const replayed = write(now, 'credential:online/a', old.value, 3000);
    expect(sealedSaid(replayed, said)).toMatchObject({ sealed: {}, out: [] });
    // Or with its own date: said by a computer of yours, but older, so it loses any merge with what your computers have.
    expect(sealedSaid(write(now, 'credential:online/a', old.value, old.at), said).sealed).toEqual({ 'online/a': 'first' });
    // Taken out, unsigned, after your computers sign: neither there nor taken out (a computer that has it keeps it).
    const out = write(now, 'credential:online/a', null, 3000);
    expect(sealedSaid(out, said)).toMatchObject({ sealed: {}, out: [] });
    const gone = write(changeServers('', { [SERVER]: 'x' }, 1000, signer(sa)), `server:${SERVER}`, null, 3000);
    expect(serversSaid(gone, said)).toEqual({});
    // A server put back, unsigned, after: not taken.
    expect(serversSaid(write('', `server:${SERVER}`, 'old', 3000), said)).toEqual({});
  });

  it('takes no unsigned entry, whatever its date (0673: a server device’s, dated back, under a name not yet used)', () => {
    let t = write('', 'credential:online/a', 'legacy-a', 100);
    t = write(t, 'credential:online/b', null, 120);
    t = write(t, `server:${SERVER}`, 'legacy-server', 150);
    expect(sealedSaid(t, said)).toMatchObject({ sealed: {}, out: [] });
    expect(serversSaid(t, said)).toEqual({});
  });

  it('takes the time your computers sign from only where a computer of yours said it, the earliest kept here', async () => {
    const d = mkdtempSync(join(tmpdir(), 'kuraa-settings-signed-'));
    dirs.push(d);
    const person = join(d, 'person.json');
    const mark = (since: number, by: typeof sa, key = by) => changeSettingsSigned('', { since, by: hex(by), sig: crypto.sign(signedSinceMessage(hex(by), since), key.secretKey).toString('hex') }, 5000);
    expect(sinceOf(mark(200, sb), said, null)).toBe(200);
    // Said by a server device's key, or signed by another than the key it names: none.
    expect(sinceOf(mark(9_999_999, serverDevice), said, null)).toBeNull();
    expect(sinceOf(mark(9_999_999, sa, serverDevice), said, null)).toBeNull();
    // The earlier of the store's and this computer's.
    expect(sinceOf(mark(200, sb), said, 150)).toBe(150);
    expect(sinceOf(mark(100, sb), said, 150)).toBe(100);
    expect(sinceOf('', said, 150)).toBe(150);
    expect(await readSignedSince(person)).toBeNull();
    expect(await keepSignedSince(300, person)).toBe(300);
    expect(await keepSignedSince(400, person)).toBe(300);
    expect(await keepSignedSince(250, person)).toBe(250);
    expect(await readSignedSince(person)).toBe(250);
  });
});

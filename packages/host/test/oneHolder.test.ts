// One place holds your identity (0454, step 5): Move… between two devices, kept only here where it was copied to
// several before, and a device seeing the move in a workspace letting its copy go.
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useKeyStore } from '../src/credentials.js';
import { resolve, vouchCounts } from '../src/peers/kel.js';
import { createPerson, exportPerson, identityUnderApp, importPerson, readPerson, signingFile, signingKey, vouchedFile } from '../src/peers/person.js';
import { adoptLog, keepOnlyHere, moveHere, moveOffer, movedAway, moveRequest, readMoveRequest, takeMove } from '../src/peers/holder.js';
import { readVouched } from '../src/peers/approvals.js';

const dir = () => mkdtempSync(join(tmpdir(), 'kuraa-one-holder-'));
const signingOf = async (file: string) => (await signingKey(signingFile(file))).publicKey.toString('hex');
const onFile = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;

describe('one place holds your identity (0454)', () => {
  const before = process.env.KURAA_PERSON;
  let a = '';
  let b = '';
  beforeEach(() => {
    a = join(dir(), 'person.json');
    b = join(dir(), 'person.json');
    // Development: each identity in its file (identityHome), as a device with a key store keeps it there.
    process.env.KURAA_PERSON = a;
  });
  afterEach(() => {
    identityUnderApp(false);
    useKeyStore(null);
    process.env.KURAA_PERSON = before;
  });

  it('is kept only here, where it was copied to several devices: moved to a key made here, and the other copy let go of as it sees the move', async () => {
    const made = await createPerson('Ada', a);
    expect(made.only).toBe(true);
    // Copied to another device before (an older Kuraa, a line pasted): not kept only anywhere.
    const copied = await importPerson(exportPerson(made), b);
    expect(copied.only).toBeUndefined();
    const [sa, sb] = [await signingOf(a), await signingOf(b)];

    const kept = await keepOnlyHere([sa, sb], a);
    expect(kept.only).toBe(true);
    expect(kept.publicKey.equals(made.publicKey)).toBe(false);
    expect(kept.events.at(-1)).toMatchObject({ t: 'mov', from: made.publicKey.toString('hex'), keep: [sa, sb].sort() });
    // A line copied before the move, pasted on the device keeping it: nothing older replaces it.
    await expect(importPerson(exportPerson(made), a)).resolves.toMatchObject({ id: made.id });

    // The other device sees the move (a workspace's records): its copy let go of, its own key vouched for first.
    const healed = await adoptLog(kept.events, b);
    expect(healed?.secretKey).toBeNull();
    expect(healed?.publicKey.equals(kept.publicKey)).toBe(true);
    expect(onFile(b).secretKey).toBeUndefined();
    const vouched = readVouched(JSON.parse(readFileSync(vouchedFile(b), 'utf8')), sb);
    expect(vouched?.personKey).toBe(made.publicKey.toString('hex'));
    // What the old key vouched for counts still, the move keeping that signing key.
    expect(vouchCounts(resolve(kept.events)!, vouched!.personKey, sb)).toBe(true);
    // The line from before the move: not the identity's key now, said so.
    await expect(importPerson(exportPerson(made), b)).rejects.toThrow('from before your identity moved');
    // Nothing more to take: a log no longer than its own.
    expect(await adoptLog(kept.events, b)).toBeNull();
  });

  it('is moved by Move…: the new holder asks with a key made there, the holder signs the move, and lets its key go once the new holder signed too', async () => {
    const made = await createPerson('Ada', a);
    // The other device knows the identity's public half (vouched for, 0454): from a copy let go of here, for the test.
    await importPerson(exportPerson(made), b);
    const sa = await signingOf(a);
    const sb = await signingOf(b);
    await keepOnlyHere([sa, sb], a);
    await adoptLog((await readPerson(a))!.events, b);

    // On the device to keep it: a key made for it, asked for by its words.
    await expect(moveHere(a)).rejects.toThrow('kept on this device already');
    const { key } = await moveHere(b);
    const asked = readMoveRequest(moveRequest({ key: key.publicKey.toString('hex'), signing: sb, name: 'Ada’s iPhone' }));
    expect(asked).toEqual({ key: key.publicKey.toString('hex'), signing: sb, name: 'Ada’s iPhone' });
    expect(() => readMoveRequest('kuraa-device:abc')).toThrow('Not a device’s request to keep your identity');

    // On the holder: the move to that key, signed by its key now.
    const holder = (await readPerson(a))!;
    const offer = JSON.parse(JSON.stringify(moveOffer(holder, asked.key, [sa, sb]))) as unknown;
    // Another key than the one made there: refused.
    await expect(takeMove(offer, (await moveHere(b)).key, b)).rejects.toThrow('not to the key this device made');
    const event = await takeMove(offer, key, b);
    const there = (await readPerson(b))!;
    expect(there.secretKey?.equals(key.secretKey)).toBe(true);
    expect(there.only).toBe(true);
    expect(existsSync(vouchedFile(b))).toBe(false);

    // Back on the old holder: the move taken in, its key let go of; it goes on vouched for.
    await expect(movedAway(JSON.parse(JSON.stringify(event)), 'cd'.repeat(32), a)).rejects.toThrow('not the move to the device asking');
    const after = await movedAway(JSON.parse(JSON.stringify(event)), asked.key, a);
    expect(after.secretKey).toBeNull();
    expect(after.events.at(-1)).toMatchObject({ t: 'mov', key: asked.key });
    expect(onFile(a).secretKey).toBeUndefined();
    expect(readVouched(JSON.parse(readFileSync(vouchedFile(a), 'utf8')), sa)?.personKey).toBe(holder.publicKey.toString('hex'));
    expect(vouchCounts(resolve(after.events)!, holder.publicKey.toString('hex'), sa)).toBe(true);
  });

  it('is not moved to a device with nowhere to keep its key: an app with no key store', async () => {
    const made = await createPerson('Ada', a);
    await importPerson(exportPerson(made), b);
    await keepOnlyHere([], a);
    await adoptLog((await readPerson(a))!.events, b);
    // This computer's own identity (identityHome: another file than its own keeps it there).
    process.env.KURAA_PERSON = b;
    identityUnderApp(true, false);
    await expect(moveHere(b)).rejects.toThrow('no key store');
  });
});

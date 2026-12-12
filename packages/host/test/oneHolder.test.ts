// One place holds your identity (0454, step 5): Move… between two devices, kept only here where it was copied to
// several before, and a device seeing the move in a workspace letting its copy go.
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useKeyStore } from '../src/credentials.js';
import crypto from 'hypercore-crypto';
import { move, moveText, resolve, rotate, vouchCounts, type Move } from '../src/peers/kel.js';
import { edSigner } from '../src/peers/keyKinds.js';
import { keyFromSecret } from '../src/keys.js';
import { createPerson, exportPerson, identityKeyOf, identityUnderApp, importPerson, personInfo, readPerson, recoveryFile, signingFile, signingKey, vouchedFile } from '../src/peers/person.js';
import { adoptLog, keepOnlyHere, moveHere, moveNotMadeHere, moveOffer, movedAway, movedWithout, moveRequest, readMoveRequest, stopMove, takeMove } from '../src/peers/holder.js';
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
    const offer = JSON.parse(JSON.stringify(await moveOffer(holder, asked.key, [sa, sb], a))) as unknown;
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

  it('keeps its key from a move it never made, and stops it by one of its own; follows its own moves, and a recovery (0702, M6)', async () => {
    const made = await createPerson('Ada', a);
    const sa = await signingOf(a);
    // Someone with the identity's key moves it to a key of theirs: this device never made that move.
    const thief = crypto.keyPair();
    const taken = await move(made.events, edSigner(identityKeyOf(made)), edSigner(thief), []);
    expect(await moveNotMadeHere([...made.events, taken], a)).toMatchObject({ key: thief.publicKey.toString('hex') });
    expect(await adoptLog([...made.events, taken], a)).toBeNull();
    const kept = (await readPerson(a))!;
    expect(kept.secretKey?.equals(made.secretKey!)).toBe(true);
    expect(await movedWithout(a)).toMatchObject({ to: thief.publicKey.toString('hex') });
    expect((await personInfo([], undefined, a)).identity?.movedWithout).toEqual(expect.any(Number));

    // Stopped: a move of this device's own at the same place, so the two are a dispute wherever both are known.
    const stopped = await stopMove([sa], a);
    const counter = stopped.events.at(-1)!;
    expect(counter).toMatchObject({ t: 'mov', prior: taken.prior });
    expect(resolve([...stopped.events, taken])!.disputed).toBe(true);
    expect(await movedWithout(a)).toBeNull();
    await expect(stopMove([sa], a)).rejects.toThrow('No move of your identity');

    // A move this device made itself (Move… cut short, seen later in a workspace): followed, its key let go of.
    const own = await createPerson('Bea', b);
    const to = crypto.keyPair();
    const offer = await moveOffer(own, to.publicKey.toString('hex'), [], b);
    const finished = { ...offer.move, keySig: crypto.sign(moveText(offer.move), to.secretKey).toString('hex') };
    expect(await moveNotMadeHere([...own.events, finished as Move], b)).toBeNull();
    expect((await adoptLog([...own.events, finished as Move], b))?.secretKey).toBeNull();
  });

  it('follows a recovery made after a move it never made: a rotation outweighs any move (0702, M6)', async () => {
    const made = await createPerson('Ada', a);
    const thief = crypto.keyPair();
    const taken = await move(made.events, edSigner(identityKeyOf(made)), edSigner(thief), []);
    // The person recovers with their recovery key, after the thief's move, on another device.
    const recovery = keyFromSecret((onFile(recoveryFile(a)).secretKey as string))!;
    const rotation = rotate([...made.events, taken], recovery, crypto.keyPair(), []);
    expect(await moveNotMadeHere([...made.events, taken, rotation], a)).toBeNull();
    const after = await adoptLog([...made.events, taken, rotation], a);
    expect(after?.publicKey.toString('hex')).toBe(recovery.publicKey.toString('hex'));
    expect(after?.secretKey).toBeNull();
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

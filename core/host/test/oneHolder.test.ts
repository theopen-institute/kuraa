// One place holds your identity (0454, step 5): Move… between two devices, and a move the holder never made (0702, M6).
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useKeyStore } from '../src/credentials.js';
import crypto from 'hypercore-crypto';
import { move, moveText, resolve, rotate, vouchCounts, type Move } from '../src/peers/kel.js';
import { edSigner } from '../src/peers/keyKinds.js';
import { keyFromSecret } from '../src/base/keys.js';
import { createPerson, vouchFor, identityKeyOf, identityUnderApp, personInfo, readPerson, recoveryFile, signingFile, signingKey, vouchedFile } from '../src/peers/person.js';
import { nameXwing, xwingNamedHere } from '../src/peers/xwingNamed.js';
import { xwingKeyMessage } from '../src/peers/records.js';
import { adoptLog, deviceRequest, deviceToVouch, keptSaid, keyAnswered, keepVouched, keepXwingAnswered, readDeviceRequest, requestKey, moveHere, moveNotMadeHere, moveOffer, movedAway, movedWithout, moveRequest, readMoveRequest, stopMove, takeMove } from '../src/peers/holder.js';
import { readVouched } from '../src/peers/approvals.js';
import { vouchedDevice } from './vouchedDevice.js';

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

  it('is moved by Move…: the new holder asks with a key made there, the holder signs the move, and lets its key go once the new holder signed too', async () => {
    const made = await createPerson('Ada', a);
    // The other device knows the identity's public half: vouched for by the holder (0454).
    await vouchedDevice(made, b);
    const sa = await signingOf(a);
    const sb = await signingOf(b);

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
    await vouchedDevice(made, b);
    // This computer's own identity (identityHome: another file than its own keeps it there).
    process.env.KURAA_PERSON = b;
    identityUnderApp(true, false);
    await expect(moveHere(b)).rejects.toThrow('no key store');
  });

  it('adds a device with its X-Wing key named in the same act, from the request it asks with (0755)', async () => {
    const holder = await createPerson('Ada', a);
    const asked = await requestKey(b);
    const signing = asked.key.publicKey.toString('hex');
    expect(asked.xwing?.xwing).toMatch(/^[0-9a-f]{2432}$/);
    const r = readDeviceRequest(deviceRequest(signing, 'Ada’s iPhone', asked.box, asked.xwing));
    expect(r.xwing).toEqual(asked.xwing);
    // A word for it by another key: no X-Wing key read from the request (named later, if at all, as the device says it).
    const forged = crypto.sign(xwingKeyMessage(signing, asked.xwing!.xwing), crypto.keyPair().secretKey).toString('hex');
    expect(readDeviceRequest(deviceRequest(signing, 'Ada’s iPhone', asked.box, { xwing: asked.xwing!.xwing, proof: forged })).xwing).toBeUndefined();
    const named = nameXwing(holder, r.signing, r.xwing!.xwing, r.xwing!.proof);
    await keepVouched(JSON.parse(JSON.stringify(vouchFor(holder, r.signing, 'Ada', { box: r.box }))) as unknown, asked, b);
    expect(await keepXwingAnswered(JSON.parse(JSON.stringify(named)) as unknown, asked, b)).toBe(true);
    expect(await xwingNamedHere(signing, asked.xwing!.xwing, b)).toEqual(named);
    // From a holder from before, none; for another key, not kept.
    expect(await keepXwingAnswered(undefined, asked, b)).toBe(false);
    const other = crypto.keyPair();
    const otherWord = crypto.sign(xwingKeyMessage(other.publicKey.toString('hex'), asked.xwing!.xwing), other.secretKey).toString('hex');
    expect(await keepXwingAnswered(nameXwing(holder, other.publicKey.toString('hex'), asked.xwing!.xwing, otherWord), asked, b)).toBe(false);
  });

  it('keeps the key a device has when the same identity is asked again; a key removed, or another identity’s, gives way to a new one (1040)', async () => {
    const holder = await createPerson('Ada', a);
    const first = await requestKey(b);
    expect(first.kept).toBeUndefined();
    await keepVouched(JSON.parse(JSON.stringify(vouchFor(holder, first.key.publicKey.toString('hex'), 'Ada', { box: first.box }))) as unknown, first, b);
    const had = (await signingKey(signingFile(b))).publicKey.toString('hex');

    // Asked again (Reconnect…): a key made for the request, and the one it has beside it.
    const again = await requestKey(b);
    expect(again.pending).toBe(true);
    expect(keptSaid(again)).toMatchObject({ signing: had, id: holder.id });
    const line = deviceRequest(again.key.publicKey.toString('hex'), 'Ada’s iPhone', again.box, again.xwing, keptSaid(again));
    const r = deviceToVouch(readDeviceRequest(line), holder.id, new Set());
    expect(r.signing).toBe(had);
    expect(r.xwing?.proof).toBe(again.kept!.xwing!.proof);
    const vouch = JSON.parse(JSON.stringify(vouchFor(holder, r.signing, 'Ada', { box: r.box }))) as unknown;
    const answered = keyAnswered(vouch, again);
    expect(answered.pending).toBe(false);
    await keepVouched(vouch, again, b);
    expect((await signingKey(signingFile(b))).publicKey.toString('hex')).toBe(had);
    expect(await keepXwingAnswered(JSON.parse(JSON.stringify(nameXwing(holder, r.signing, r.xwing!.xwing, r.xwing!.proof))) as unknown, answered, b)).toBe(true);

    // Removed meanwhile, or asked of another identity: the key made for the request, as before.
    const asked = readDeviceRequest(line);
    expect(deviceToVouch(asked, holder.id, new Set([had])).signing).toBe(again.key.publicKey.toString('hex'));
    expect(deviceToVouch(asked, 'someone-else', new Set()).signing).toBe(again.key.publicKey.toString('hex'));
    // A key named without its word for this request, or with its word for another (another box key, another key asked
    // with): whoever asks does not hold it, or asks for what is sealed to it to be sealed to them. The key made is vouched for.
    const made = again.key.publicKey.toString('hex');
    const { proof: _word, ...unsigned } = asked.kept!;
    expect(deviceToVouch({ ...asked, kept: unsigned as typeof asked.kept }, holder.id, new Set()).signing).toBe(made);
    expect(deviceToVouch({ ...asked, box: 'ab'.repeat(32) }, holder.id, new Set()).signing).toBe(made);
    const theirs = crypto.keyPair().publicKey.toString('hex');
    expect(deviceToVouch({ ...asked, signing: theirs }, holder.id, new Set()).signing).toBe(theirs);
    expect(deviceToVouch({ ...asked, kept: { ...asked.kept!, proof: '00'.repeat(64) } }, holder.id, new Set()).signing).toBe(made);
    // A holder from before reads no kept key and vouches for the one made: taken as this device's from then on.
    const old = JSON.parse(JSON.stringify(vouchFor(holder, again.key.publicKey.toString('hex'), 'Ada', { box: again.box }))) as unknown;
    expect(keyAnswered(old, again).pending).toBe(true);
    await keepVouched(old, again, b);
    expect((await signingKey(signingFile(b))).publicKey.toString('hex')).toBe(again.key.publicKey.toString('hex'));
  });
});

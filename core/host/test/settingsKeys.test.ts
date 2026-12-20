// The settings key (0454; 0453, M2 and M3): kept with those it replaced, taken from the key file before it; sealed to
// each computer of yours by its box key, never to a key that is not yours now; made anew without the device removed.
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { RingDamaged, anewFile, boxKeys, ensureSealKey, keyId, newSealKey, openSealedTo, readSealKey, seal, sealKeyFile, sealKeys, unsealAny } from '../src/sealing.js';
import { SettingsKeys, boxMessage, boxesSaid, keyNowMessage, openWithBackup, sealedForMessage, type KeyStore } from '../src/settingsKeys.js';
import { backupXwingOf } from '../src/peers/backupXwing.js';
import { sealToKey, xwingKeys } from '../src/boxKey.js';
import { xwingWord } from '../src/peers/xwingNamed.js';
import { xwingMake } from '../src/signerCore.js';
import { changeKeys, readKeys } from '../src/you.js';

const before = process.env.KURAA_PERSON;
const dirs: string[] = [];
const temp = () => {
  const d = mkdtempSync(join(tmpdir(), 'kuraa-settings-key-'));
  dirs.push(d);
  return d;
};
/** This process as one computer of yours or another: its folder for your identity's files. */
const as = (dir: string) => (process.env.KURAA_PERSON = join(dir, 'person.json'));
/**
 * Where your identity's statements say to seal to each computer (0708), here as each computer says in the store: as an
 * honest holder states them. The test that a box no statement names is sealed to by no one says its own.
 */
const statedIn = (st: Pick<KeyStore, 'keys'>) => async () => {
  const k = await st.keys();
  return k ? new Map(Object.entries(boxesSaid(k)).map(([sig, box]) => [sig, new Set([box])])) : null;
};

afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
afterAll(() => {
  if (before === undefined) delete process.env.KURAA_PERSON;
  else process.env.KURAA_PERSON = before;
});

describe('the settings key on one computer', () => {
  it('keeps the keys a new one replaced, to open what they sealed; the key file from before 0454 read no more', async () => {
    const d = temp();
    as(d);
    writeFileSync(join(d, 'you-seal.key'), 'cd'.repeat(32));
    expect(await readSealKey()).toBeNull();
    const old = (await newSealKey()).toString('hex');
    const sealed = seal(Buffer.from(old, 'hex'), { a: 1 }, 'thing');
    const next = await newSealKey();
    expect(JSON.parse(readFileSync(join(d, 'settings-key.json'), 'utf8'))).toEqual({ current: next.toString('hex'), before: [old], format: 1 });
    // Opened by the key before, said to be: to be sealed again with the one now.
    expect(unsealAny(await sealKeys(), sealed, 'thing')).toEqual({ value: { a: 1 }, by: 1 });
    expect(unsealAny(await sealKeys(), seal(next, { b: 2 }, 'thing'), 'thing')).toEqual({ value: { b: 2 }, by: 0 });
  });

  // 0660: only a ring that is not there is none. One that cannot be read, or is not a ring, is said so and left as it
  // is: a new key over it would lose what only the old ones open.
  it('says a ring it cannot read, or that is not one, and writes nothing over it (0660)', async () => {
    const d = temp();
    as(d);
    writeFileSync(sealKeyFile(), '{"current": "not a key"');
    await expect(readSealKey()).rejects.toThrow(RingDamaged);
    await expect(ensureSealKey()).rejects.toThrow(RingDamaged);
    await expect(newSealKey()).rejects.toThrow(RingDamaged);
    expect(readFileSync(sealKeyFile(), 'utf8')).toBe('{"current": "not a key"');
    writeFileSync(sealKeyFile(), JSON.stringify({ current: 'ab'.repeat(32), before: ['not a key'] }));
    await expect(ensureSealKey()).rejects.toThrow(RingDamaged);
    // Not readable at all (here, a folder where the file is): said so too, and left.
    rmSync(sealKeyFile());
    mkdirSync(sealKeyFile());
    await expect(ensureSealKey()).rejects.toThrow(/could not be read/);
    expect(existsSync(join(sealKeyFile(), '.'))).toBe(true);
  });

  it('seals to an X-Wing key that only its secret half opens, for what it was sealed for; to a box key, nothing (0871)', async () => {
    as(temp());
    const xwing = await xwingKeys();
    const key = await ensureSealKey();
    const sealed = sealToKey(xwing.publicKey.toString('hex'), key, 'kuraa-settings-key');
    expect(openSealedTo(xwing, sealed, 'kuraa-settings-key')!.equals(key)).toBe(true);
    expect(openSealedTo(xwing, sealed, 'kuraa-account-vault')).toBeNull();
    const box = await boxKeys();
    expect(() => sealToKey(box.publicKey.toString('hex'), key, 'kuraa-settings-key')).toThrow(/box key/);
    expect(() => openSealedTo(box, sealed, 'kuraa-settings-key')).toThrow(/box key/);
    as(temp());
    expect(openSealedTo(await xwingKeys(), sealed, 'kuraa-settings-key')).toBeNull();
  });
});

describe('the settings key among your computers', () => {
  /** Your settings' store, as far as the key goes: one file's text, as the store keeps it. */
  function store() {
    let text = '';
    return {
      keys: async () => readKeys(text),
      changeKeys: async (c: Parameters<typeof changeKeys>[1]) => void (text = changeKeys(text, c, Date.now())),
      text: () => text,
      /** An entry written as anyone with the store may write it (a server device, its server): any value, any date. */
      write: (k: string, value: unknown, at: number) => {
        const e = (text.trim() ? JSON.parse(text) : {}) as Record<string, unknown>;
        e[k] = { value, at };
        text = JSON.stringify(e);
      },
    };
  }
  const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');
  const sign = (m: Buffer, k: { secretKey: Buffer }) => crypto.sign(m, k.secretKey).toString('hex');
  /** Your computers' X-Wing keys as your identity named them (0755): here, each as the computer says it in the store. */
  const namedIn = (s: { text: () => string }) => async () => new Map(Object.entries(readKeys(s.text()).boxes).flatMap(([k, v]) => (v.xwing ? [[k, v.xwing] as [string, string]] : [])));

  it('reaches another computer of yours by its box key, not a key that is not yours, and is made anew without one removed', async () => {
    const s = store();
    const [a, b, c] = [temp(), temp(), temp()];
    const [sa, sb, sc] = [crypto.keyPair(), crypto.keyPair(), crypto.keyPair()];
    // Yours: A's and B's keys; C's is not (another's, or a server's), though it puts its box in your store.
    let yours = new Set([hex(sa), hex(sb)]);
    const changed: string[] = [];
    const keys = (dir: string, signing: typeof sa, name: string) => new SettingsKeys({ store: () => s, signing: async () => signing, mine: async () => yours, stated: statedIn(s), xwings: namedIn(s), changed: async () => void changed.push(name), log: () => undefined });
    const [ka, kb, kc] = [keys(a, sa, 'A'), keys(b, sb, 'B'), keys(c, sc, 'C')];

    as(a);
    const first = await ensureSealKey();
    await ka.sync();
    expect(readKeys(s.text()).current).toMatchObject({ id: keyId(first), by: hex(sa) });
    // B, with no key yet, says where to seal it to it; and waits.
    as(b);
    await kb.sync();
    expect(await readSealKey()).toBeNull();
    as(c);
    await kc.sync();
    // A seals it to B, not to C.
    as(a);
    await ka.sync();
    expect(Object.keys(readKeys(s.text()).sealedFor).sort()).toEqual([hex(sa), hex(sb)].sort());
    as(b);
    await kb.sync();
    expect((await readSealKey())!.equals(first)).toBe(true);
    expect(changed).toEqual(['B']);
    // A box said to be B's but not signed by B's key is sealed to by no one.
    const forged = await boxKeys();
    await s.changeKeys({ boxes: { [hex(sb)]: { box: forged.publicKey.toString('hex'), proof: crypto.sign(boxMessage(forged.publicKey.toString('hex')), sc.secretKey).toString('hex') } } });

    // B removed as lost or stolen: a new key, sealed to A alone; B keeps the old, and never takes the new.
    as(a);
    yours = new Set([hex(sa)]);
    const id = await ka.anew([hex(sb)]);
    const now = readKeys(s.text());
    expect(now.current?.id).toBe(id);
    expect(Object.keys(now.sealedFor)).toEqual([hex(sa)]);
    expect(keyId((await readSealKey())!)).toBe(id);
    expect((await sealKeys())[1]!.equals(first)).toBe(true);
    as(b);
    await kb.sync();
    expect((await readSealKey())!.equals(first)).toBe(true);
  });

  // 0708: a box is sealed to only where your identity's statement for that computer names it. Whoever has a computer's
  // signing key alone (taken from it, or a server's on its disk) cannot name a box of its own and be sealed the key.
  it('never seals to a box your identity did not name for that computer, though its own key signed it (0708)', async () => {
    const s = store();
    const [a, b] = [temp(), temp()];
    const [sa, sb] = [crypto.keyPair(), crypto.keyPair()];
    const yours = new Set([hex(sa), hex(sb)]);
    as(b);
    const bBox = (await boxKeys()).publicKey.toString('hex');
    const bXwing = (await xwingKeys()).publicKey.toString('hex');
    // Your identity's statement for B names B's own box.
    const stated = async () => new Map([[hex(sb), new Set([bBox])]]);
    const ka = new SettingsKeys({ store: () => s, signing: async () => sa, mine: async () => yours, stated, xwings: namedIn(s), changed: async () => undefined, log: () => undefined });
    // Someone with B's signing key says another box is B's (one they hold), with an X-Wing key, signed by B's key.
    as(temp());
    const other = (await boxKeys()).publicKey.toString('hex');
    const theirXwing = (await xwingKeys()).publicKey.toString('hex');
    const said = (box: string, xwing: string) => ({ box, proof: sign(boxMessage(box), sb), xwing, xwingProof: xwingWord(sb, xwing) });
    await s.changeKeys({ boxes: { [hex(sb)]: said(other, theirXwing) } });
    as(a);
    await ensureSealKey();
    // A says its own X-Wing key first, which your identity then names: sealed to it the next time round.
    await ka.sync();
    await ka.sync();
    expect(Object.keys(readKeys(s.text()).sealedFor)).toEqual([hex(sa)]);
    // B's own box, as its statement names it: sealed to its X-Wing key (0871).
    await s.changeKeys({ boxes: { [hex(sb)]: said(bBox, bXwing) } });
    await ka.sync();
    expect(readKeys(s.text()).sealedFor[hex(sb)]?.box).toBe(bXwing);
    // Made anew, the same: to the box the statement names alone.
    await s.changeKeys({ boxes: { [hex(sb)]: said(other, theirXwing) } });
    await ka.anew([]);
    expect(Object.keys(readKeys(s.text()).sealedFor)).toEqual([hex(sa)]);
  });

  /** Computers of yours (A, B) and one that is not (C: a server device's key, which its server holds), sharing one store. */
  async function yoursAndAServerDevice() {
    const s = store();
    const [a, b, c] = [temp(), temp(), temp()];
    const [sa, sb, sc] = [crypto.keyPair(), crypto.keyPair(), crypto.keyPair()];
    const yours = new Set([hex(sa), hex(sb)]);
    const keys = (signing: typeof sa) => new SettingsKeys({ store: () => s, signing: async () => signing, mine: async () => yours, stated: statedIn(s), xwings: namedIn(s), changed: async () => undefined, log: () => undefined });
    const [ka, kb] = [keys(sa), keys(sb)];
    as(a);
    const first = await ensureSealKey();
    await ka.sync();
    as(b);
    await kb.sync();
    as(a);
    await ka.sync();
    as(b);
    await kb.sync();
    expect((await readSealKey())!.equals(first)).toBe(true);
    return { s, a, b, c, sa, sb, sc, yours, ka, kb, keys, first };
  }

  it('takes no key a server device says, signed by its own key, nor one it seals to your computers (0655)', async () => {
    const { s, a, b, sb, sc, ka, kb, first } = await yoursAndAServerDevice();
    const theirs = crypto.randomBytes(32);
    const id = keyId(theirs);
    const at = Date.now() + 10 * 365 * 24 * 3600_000;
    s.write('settings-key', { id, by: hex(sc), sig: sign(keyNowMessage(id, hex(sc), at), sc) }, at);
    as(b);
    const box = (await xwingKeys()).publicKey.toString('hex');
    const sealed = sealToKey(box, theirs, 'kuraa-settings-key');
    s.write(`settings-key-for:${hex(sb)}`, { id, sealed, box, by: hex(sc), sig: sign(sealedForMessage(hex(sb), box, id, sealed), sc) }, at);
    as(b);
    await kb.sync();
    expect((await readSealKey())!.equals(first)).toBe(true);
    as(a);
    await ka.sync();
    expect((await readSealKey())!.equals(first)).toBe(true);
    // Nor written over: it may be a computer of yours this one does not know yet. It waits.
    expect(readKeys(s.text()).current?.by).toBe(hex(sc));
  });

  // 0661: a key said by a key known to be no computer of yours (a server's, cut, revoked), or signed by none, would hold
  // every computer of yours to a key none has; written over. One unknown here is still waited on.
  it('writes over a key said by a server’s key, by no key, or unsigned (0661; 0655: unsigned, none of its form)', async () => {
    const { s, b, sb, sc, yours, kb, first } = await yoursAndAServerDevice();
    const theirs = keyId(crypto.randomBytes(32));
    const far = Date.now() + 10 * 365 * 24 * 3600_000;
    const held = new SettingsKeys({ store: () => s, signing: async () => sb, mine: async () => yours, stated: statedIn(s), cut: async () => new Set([hex(sc)]), xwings: namedIn(s), changed: async () => undefined, log: () => undefined });
    as(b);
    s.write('settings-key', { id: theirs, by: hex(sc), sig: sign(keyNowMessage(theirs, hex(sc), far), sc) }, far);
    // Not known here to be a server's: waited on.
    await kb.sync();
    expect(readKeys(s.text()).current?.by).toBe(hex(sc));
    await held.sync();
    const now = readKeys(s.text()).current!;
    expect(now).toMatchObject({ id: keyId(first), by: hex(sb) });
    expect(now.at).toBeGreaterThan(far);
    // Signed by none: said to be another's, the signature a stranger's.
    const stranger = crypto.randomBytes(32).toString('hex');
    s.write('settings-key', { id: theirs, by: stranger, sig: sign(keyNowMessage(theirs, stranger, far + 10), crypto.keyPair()) }, far + 10);
    await kb.sync();
    expect(readKeys(s.text()).current).toMatchObject({ id: keyId(first), by: hex(sb) });
    // Unsigned (as before 0655): none of its form, so written over.
    s.write('settings-key', { id: theirs, by: stranger }, far + 20);
    expect(readKeys(s.text()).current).toBeNull();
    await held.sync();
    expect(readKeys(s.text()).current).toMatchObject({ id: keyId(first), by: hex(sb) });
    expect((await readSealKey())!.equals(first)).toBe(true);
  });

  it('takes no key said or sealed unsigned, as before 0655, nor one a computer of yours did not seal (0655)', async () => {
    const { s, b, sa, sb, kb, first } = await yoursAndAServerDevice();
    const theirs = crypto.randomBytes(32);
    const id = keyId(theirs);
    const at = Date.now() + 1000;
    // Said to be A's, unsigned; sealed to B's box, unsigned, then said to be sealed by A but signed by no one of yours.
    s.write('settings-key', { id, by: hex(sa) }, at);
    as(b);
    const box = (await xwingKeys()).publicKey.toString('hex');
    const sealed = sealToKey(box, theirs, 'kuraa-settings-key');
    s.write(`settings-key-for:${hex(sb)}`, { id, sealed }, at);
    await kb.sync();
    expect((await readSealKey())!.equals(first)).toBe(true);
    s.write('settings-key', { id, by: hex(sa), sig: sign(keyNowMessage(id, hex(sa), at + 1), crypto.keyPair()) }, at + 1);
    s.write(`settings-key-for:${hex(sb)}`, { id, sealed, box, by: hex(sa), sig: sign(sealedForMessage(hex(sb), box, id, sealed), crypto.keyPair()) }, at + 1);
    await kb.sync();
    expect((await readSealKey())!.equals(first)).toBe(true);
  });

  it('says its own key, signed, over one said unsigned, as before 0655: none of its form', async () => {
    const { s, a, sa, ka, first } = await yoursAndAServerDevice();
    s.write('settings-key', { id: keyId(first), by: hex(sa) }, readKeys(s.text()).currentAt + 1);
    expect(readKeys(s.text()).current).toBeNull();
    as(a);
    await ka.sync();
    const now = readKeys(s.text()).current!;
    expect(now).toMatchObject({ id: keyId(first), by: hex(sa) });
    expect(crypto.verify(keyNowMessage(now.id, now.by, now.at), Buffer.from(now.sig!, 'hex'), sa.publicKey)).toBe(true);
  });

  it('never takes again a key it replaced: a computer behind saying it is answered with the one after (0655)', async () => {
    const { s, a, b, sb, ka, kb, first } = await yoursAndAServerDevice();
    // B goes offline; A makes a new key (a device of yours lost, still yours here), sealed to B too.
    as(a);
    const id = await ka.anew([]);
    // The store's word taken away (by whoever can write to it); B, still behind, says its own: the key before.
    s.write('settings-key', null, readKeys(s.text()).currentAt + 1);
    as(b);
    expect((await readSealKey())!.equals(first)).toBe(true);
    await kb.sync();
    expect(readKeys(s.text()).current).toMatchObject({ id: keyId(first), by: hex(sb) });
    // A had replaced it: never again. It says its own after it, and B takes that.
    as(a);
    await ka.sync();
    expect(readKeys(s.text()).current?.id).toBe(id);
    expect(keyId((await readSealKey())!)).toBe(id);
    as(b);
    await kb.sync();
    expect(keyId((await readSealKey())!)).toBe(id);
  });

  // 0660: which key anything is sealed with is SettingsKeys' to say. A computer waiting for the key another of yours
  // made makes none of its own, and seals nothing, until it is sealed to it.
  it('seals with no key of its own while it waits for the one your store says (0660)', async () => {
    const s = store();
    const [a, b] = [temp(), temp()];
    const [sa, sb] = [crypto.keyPair(), crypto.keyPair()];
    const yours = new Set([hex(sa), hex(sb)]);
    const keys = (signing: typeof sa) => new SettingsKeys({ store: () => s, signing: async () => signing, mine: async () => yours, stated: statedIn(s), xwings: namedIn(s), changed: async () => undefined, log: () => undefined });
    const [ka, kb] = [keys(sa), keys(sb)];
    // The first of your computers to seal anything: a key made, and said in your store.
    as(a);
    const first = (await ka.sealKeyNow())!;
    await ka.sync();
    expect(readKeys(s.text()).current).toMatchObject({ id: keyId(first), by: hex(sa) });
    // B: none to seal with, and none made, while it waits.
    as(b);
    expect(await kb.sealKeyNow()).toBeNull();
    expect(await readSealKey()).toBeNull();
    await kb.sync();
    expect(await kb.sealKeyNow()).toBeNull();
    // Sealed to it by A: the key your store says, its own.
    as(a);
    await ka.sync();
    as(b);
    await kb.sync();
    expect((await kb.sealKeyNow())!.equals(first)).toBe(true);
    // Your store not open: none.
    const closed = new SettingsKeys({ store: () => null, signing: async () => sb, mine: async () => yours, stated: async () => null, xwings: namedIn(s), changed: async () => undefined, log: () => undefined });
    expect(await closed.sealKeyNow()).toBeNull();
  });

  // 0660: a new key asked for after a lost device is kept, here then in your store, and made until it is: across a
  // restart, after a failure half way, and by any computer of yours; a server device's request only for a device yours no longer.
  it('makes a new key asked for, however soon it stops, and after a failure half way (0660)', async () => {
    const { s, a, b, sa, sb, yours, kb, first } = await yoursAndAServerDevice();
    let failing = false;
    const flaky: KeyStore = {
      keys: s.keys,
      changeKeys: async (c) => {
        if (failing && c.current) {
          failing = false;
          throw new Error('the disk is full');
        }
        await s.changeKeys(c);
      },
    };
    let open = false;
    const keysAt = () => new SettingsKeys({ store: () => (open ? flaky : null), signing: async () => sa, mine: async () => yours, stated: statedIn(s), xwings: namedIn(s), changed: async () => undefined, log: () => undefined });
    as(a);
    // Asked while your store is not open here: kept in a file, and nothing made.
    const before = keysAt();
    expect(await before.anew([hex(sb)])).toBeNull();
    expect(existsSync(anewFile())).toBe(true);
    expect(readKeys(s.text()).current?.id).toBe(keyId(first));
    // Kuraa started again, the store open, and the first try failing half way: the request is in the store, not made.
    open = true;
    failing = true;
    const again = keysAt();
    await again.sync();
    again.close();
    expect(readKeys(s.text()).anew?.except).toEqual([hex(sb)]);
    expect(readKeys(s.text()).current?.id).toBe(keyId(first));
    // Tried again: made, sealed to A alone, B's box taken out; the request answered.
    await again.sync();
    const now = readKeys(s.text());
    expect(now.current?.id).not.toBe(keyId(first));
    expect(keyId((await readSealKey())!)).toBe(now.current!.id);
    expect(Object.keys(now.sealedFor)).toEqual([hex(sa)]);
    expect(now.boxes[hex(sb)]).toBeUndefined();
    expect(now.current!.at).toBeGreaterThan(now.anew!.at);
    // Answered: not made again, and the request kept here let go of once it is seen so.
    expect(existsSync(anewFile())).toBe(true);
    await again.sync();
    expect(readKeys(s.text()).current?.id).toBe(now.current!.id);
    expect(existsSync(anewFile())).toBe(false);
    // Taken away from the store before it was answered (here, by whoever writes to it): asked again by the computer
    // that asked, which keeps it until it sees it answered.
    await again.anew([]);
    const asked = readKeys(s.text()).anew!;
    const answered = readKeys(s.text()).current!.id;
    expect(answered).not.toBe(now.current!.id);
    expect(existsSync(anewFile())).toBe(true);
    s.write('settings-key-anew', null, asked.at + 1);
    s.write('settings-key', null, readKeys(s.text()).currentAt + 1);
    await again.sync();
    expect(readKeys(s.text()).anew).toMatchObject({ except: [], by: hex(sa) });
    as(b);
    await kb.sync();
    expect((await readSealKey())!.equals(first)).toBe(true);
  });

  it('makes a new key a server device asks for only where each device it names is yours no longer (0660)', async () => {
    const { s, a, sa, sb, yours, first } = await yoursAndAServerDevice();
    const lost = crypto.keyPair();
    let cut = new Set<string>();
    const ka = new SettingsKeys({ store: () => s, signing: async () => sa, mine: async () => yours, stated: statedIn(s), cut: async () => cut, xwings: namedIn(s), changed: async () => undefined, log: () => undefined });
    // A server device asks, unsigned, naming B, which is yours: nothing made.
    s.write('settings-key-anew', { except: [hex(sb)] }, readKeys(s.text()).currentAt + 1);
    as(a);
    await ka.sync();
    expect((await readSealKey())!.equals(first)).toBe(true);
    // Naming a device removed (known here to be yours no longer): made.
    s.write('settings-key-anew', { except: [hex(lost)] }, readKeys(s.text()).currentAt + 1);
    await ka.sync();
    expect((await readSealKey())!.equals(first)).toBe(true);
    cut = new Set([hex(lost)]);
    await ka.sync();
    expect((await readSealKey())!.equals(first)).toBe(false);
    expect(readKeys(s.text()).current?.id).toBe(keyId((await readSealKey())!));
  });

  it('seals again to a computer whose X-Wing key changed (0655, 0871)', async () => {
    const { s, a, sa, sb, ka } = await yoursAndAServerDevice();
    const box = readKeys(s.text()).boxes[hex(sb)]!.box;
    const xwing = xwingMake().publicKey.toString('hex');
    await s.changeKeys({ boxes: { [hex(sb)]: { box, proof: sign(boxMessage(box), sb), xwing, xwingProof: xwingWord(sb, xwing) } } });
    as(a);
    await ka.sync();
    const entry = readKeys(s.text()).sealedFor[hex(sb)]!;
    expect(entry).toMatchObject({ box: xwing, by: hex(sa) });
  });

  // 0871: sealed to X-Wing keys alone; a computer of yours whose X-Wing key your identity has not named (a Kuraa from
  // before, saying its box alone, or one not named yet) is sealed nothing until it is.
  it('seals to X-Wing keys alone, and to a computer whose X-Wing key is not named, nothing until it is (0755, 0871)', async () => {
    const s = store();
    const [a, b] = [temp(), temp()];
    const [sa, sb] = [crypto.keyPair(), crypto.keyPair()];
    const yours = new Set([hex(sa), hex(sb)]);
    as(a);
    const aXwing = (await xwingKeys()).publicKey.toString('hex');
    as(b);
    const bBox = (await boxKeys()).publicKey.toString('hex');
    const bXwing = (await xwingKeys()).publicKey.toString('hex');
    const named = new Map([[hex(sa), aXwing]]);
    const keys = (signing: typeof sa) => new SettingsKeys({ store: () => s, signing: async () => signing, mine: async () => yours, stated: statedIn(s), xwings: async () => named, changed: async () => undefined, log: () => undefined });
    const [ka, kb] = [keys(sa), keys(sb)];
    // B as a Kuraa from before says its box alone: sealed nothing.
    await s.changeKeys({ boxes: { [hex(sb)]: { box: bBox, proof: sign(boxMessage(bBox), sb) } } });
    as(a);
    const first = await ensureSealKey();
    await ka.sync();
    expect(readKeys(s.text()).sealedFor[hex(sb)]).toBeUndefined();
    expect(readKeys(s.text()).sealedFor[hex(sa)]?.box).toBe(aXwing);
    // B updated: says its X-Wing key, not yet named: still nothing, and B has no key.
    as(b);
    await kb.sync();
    expect(await readSealKey()).toBeNull();
    expect(readKeys(s.text()).boxes[hex(sb)]?.xwing).toBe(bXwing);
    as(a);
    await ka.sync();
    expect(readKeys(s.text()).sealedFor[hex(sb)]).toBeUndefined();
    // Named: sealed to it, the same key, which B takes.
    named.set(hex(sb), bXwing);
    await ka.sync();
    const now = readKeys(s.text());
    expect(now.current?.id).toBe(keyId(first));
    expect(now.sealedFor[hex(sb)]?.box).toBe(bXwing);
    as(b);
    await kb.sync();
    expect((await readSealKey())!.equals(first)).toBe(true);
  });

  // The security audit of 2026-12-20, CK-1: a computer of yours saying no X-Wing key made the new key's sealing throw
  // (to its box key, which nothing is sealed to since 0871), after the ring had turned; each try turned it again, until
  // the key your store still says fell out of it.
  it('makes a new key though a computer of yours says no X-Wing key, sealed to the others, and turns the ring once (CK-1)', async () => {
    const s = store();
    const [a, b] = [temp(), temp()];
    const [sa, sb] = [crypto.keyPair(), crypto.keyPair()];
    const yours = new Set([hex(sa), hex(sb)]);
    const logged: string[] = [];
    as(b);
    const bBox = (await boxKeys()).publicKey.toString('hex');
    as(a);
    const ka = new SettingsKeys({ store: () => s, signing: async () => sa, mine: async () => yours, stated: statedIn(s), xwings: namedIn(s), changed: async () => undefined, log: (m) => void logged.push(m) });
    // B as a Kuraa from before (or its entry replayed so by a server holding a server device of yours): its box alone.
    await s.changeKeys({ boxes: { [hex(sb)]: { box: bBox, proof: sign(boxMessage(bBox), sb) } } });
    const first = await ensureSealKey();
    await ka.sync();
    expect(readKeys(s.text()).current?.id).toBe(keyId(first));
    // A recovery, or a lost device removed: made anew, sealed to A's X-Wing key, B's box sealed nothing.
    const id = await ka.anew([]);
    expect(id).not.toBeNull();
    const now = readKeys(s.text());
    expect(now.current?.id).toBe(id);
    expect(now.sealedFor[hex(sa)]?.box).toBe(readKeys(s.text()).boxes[hex(sa)]?.xwing);
    expect(now.sealedFor[hex(sb)] ?? null).toBeNull();
    // Synced again and again: the ring turned once, the key before kept beside the one said now.
    for (let i = 0; i < 12; i++) await ka.sync();
    const ring = await sealKeys();
    expect(keyId(ring[0]!)).toBe(id);
    expect(ring.slice(1).map(keyId)).toEqual([keyId(first)]);
    expect(logged.filter((m) => m.includes('tried again'))).toEqual([]);
    ka.close();
  });

  it('is sealed to your backup key’s X-Wing half too, as the key changes, and your recovery key alone opens it (0806)', async () => {
    const s = store();
    const sa = crypto.keyPair();
    const yours = new Set([hex(sa)]);
    const recovery = crypto.keyPair();
    const backup = backupXwingOf(recovery);
    let named: string | null = null;
    as(temp());
    const ka = new SettingsKeys({ store: () => s, signing: async () => sa, mine: async () => yours, stated: statedIn(s), backup: async () => named, xwings: namedIn(s), changed: async () => undefined, log: () => undefined });
    const first = await ensureSealKey();
    await ka.sync();
    expect(readKeys(s.text()).backup).toBeNull();
    // Its X-Wing half named (by your backup key, made from the recovery key): sealed there at the next sync.
    named = hex(backup);
    await ka.sync();
    const now = readKeys(s.text());
    expect(now.backup?.box).toBe(named);
    expect(now.backup?.by).toBe(hex(sa));
    expect(openWithBackup(now, backup, yours)!.equals(first)).toBe(true);
    // Once: synced again, nothing more written.
    const text = s.text();
    await ka.sync();
    expect(s.text()).toBe(text);
    // Only by a computer of yours, and only with your backup key.
    expect(openWithBackup(now, backup, new Set())).toBeNull();
    expect(openWithBackup(now, backupXwingOf(crypto.keyPair()), yours)).toBeNull();
    // Made anew (a device removed, a recovery): sealed there with the new key.
    await ka.anew();
    const after = readKeys(s.text());
    expect(after.current?.id).not.toBe(keyId(first));
    expect(keyId(openWithBackup(after, backup, yours)!)).toBe(after.current?.id);
    // Sealed there by a key not yours (anyone with the store may write it): not opened.
    const other = crypto.keyPair();
    const forged = { ...after.backup!, by: hex(other), sig: sign(sealedForMessage('backup', after.backup!.box, after.backup!.id, after.backup!.sealed), other) };
    expect(openWithBackup({ ...after, backup: forged }, backup, yours)).toBeNull();
  });

  it('after a recovery on a device that had nothing, takes the key said now with your backup key before making one anew (0806, step 3)', async () => {
    const s = store();
    const sa = crypto.keyPair();
    const recovery = crypto.keyPair();
    const backup = backupXwingOf(recovery);
    const a = temp();
    as(a);
    const ka = new SettingsKeys({ store: () => s, signing: async () => sa, mine: async () => new Set([hex(sa)]), stated: statedIn(s), backup: async () => hex(backup), xwings: namedIn(s), changed: async () => undefined, log: () => undefined });
    const first = await ensureSealKey();
    await ka.sync();
    const sealed = seal(first, { workspace: 'yours' }, 'thing');
    // Every computer of yours lost: this one recovered with the recovery key alone, and A's key let go of (cut).
    const sb = crypto.keyPair();
    const b = temp();
    as(b);
    let cut = new Set<string>();
    const kb = new SettingsKeys({ store: () => s, signing: async () => sb, mine: async () => new Set([hex(sb)]), stated: statedIn(s), cut: async () => cut, backup: async () => hex(backup), xwings: namedIn(s), changed: async () => undefined, log: () => undefined });
    kb.recoveredWith(backup);
    // Not yet known whose computer sealed it there (your workspaces not here yet): nothing made anew meanwhile.
    expect(await kb.anew([hex(sa)])).toBeNull();
    expect(readKeys(s.text()).current?.id).toBe(keyId(first));
    // Your workspaces arrived, saying A was yours: the key taken with your backup key, then made anew without A.
    cut = new Set([hex(sa)]);
    await kb.sync();
    const now = readKeys(s.text());
    expect(now.current?.id).not.toBe(keyId(first));
    expect(now.sealedFor[hex(sa)] ?? null).toBeNull();
    // What was sealed with the key before opens here still.
    expect(unsealAny(await sealKeys(), sealed, 'thing')).toEqual({ value: { workspace: 'yours' }, by: 1 });
    kb.close();
  });
});

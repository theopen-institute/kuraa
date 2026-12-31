// Your settings, taken by your computers only from you (0673): every setting a key of yours writes is signed, a
// browser's change through its server device by its present key; a computer takes only those, what a server device says of itself, and
// what it kept of them, so that a server device can neither change one, nor hide one, nor put an older one back.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { boxMessage } from '../src/settingsKeys.js';
import { signer } from '../src/settingsSigned.js';
import { changedFile, keepTaken, readTaken, saidMessage, settingHash, signKept, take, type Judge } from '../src/settingsTaken.js';
import { changeKeys, changeSealed, changeServers, changeWorkspaces, changeYou, entriesText, readEntries, readSealed, readServerEntries, readWorkspaces, readYou, type Kept } from '../src/you.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');
const WS = 'ab'.repeat(16);

/** A change made and signed by one with `key`, as YouKeeper writes it over all the file has. */
const signChanged = (before: string, after: string, key: ReturnType<typeof crypto.keyPair>) => readEntries(changedFile(before, before, after, (name, k) => signKept(name, k, key)));

/** An entry written as anyone with the store may write it (a server device, its server): any value, any date, any fields. */
function write(text: string, name: string, entry: Kept): string {
  const e = readEntries(text);
  e[name] = entry;
  return entriesText(e);
}

describe('your settings, taken by your computers only from you (0673)', () => {
  const [laptop, desk, serverDevice, browser, removed] = [crypto.keyPair(), crypto.keyPair(), crypto.keyPair(), crypto.keyPair(), crypto.keyPair()];
  // The laptop judges: the desk and the browser's present key are yours; the server device's key is held by its server; one removed.
  const judge: Judge = { me: hex(laptop), mine: new Set([hex(laptop), hex(desk), hex(browser)]), gone: new Set([hex(serverDevice), hex(removed)]) };
  const taken = (text: string, kept: Record<string, Kept> = {}) => take(text, kept, judge);
  /** A change made on a computer, signed by it, as YouKeeper writes it. */
  const onComputer = (before: string, change: Parameters<typeof changeYou>[1], at: number, key = laptop) => entriesText(signChanged(before, changeYou(before, change, at), key));

  it('takes what your computers write, signed, and not what a server device writes over it, unsigned or signed by its own key', () => {
    let t = onComputer('', { name: 'Ada', color: '#30a46c' }, 1000);
    t = onComputer(t, { color: '#8e4ec6' }, 2000, desk);
    expect(readYou(entriesText(taken(t).entries))).toEqual({ name: 'Ada', color: '#8e4ec6' });
    // The server device (PATCH /hub/api/you, for its page; or its server, by hand), later: none taken.
    const unsigned = write(t, 'name', { value: 'Mallory', at: 3000 });
    expect(readYou(entriesText(taken(unsigned).entries))).toEqual({ color: '#8e4ec6' });
    const byServerDevice = entriesText(signChanged(t, changeYou(t, { name: 'Mallory' }, 3000), serverDevice));
    expect(readYou(entriesText(taken(byServerDevice).entries))).toEqual({ color: '#8e4ec6' });
    // Its value changed under a computer's signature: not taken either.
    const forged = write(t, 'color', { ...readEntries(t).color!, value: '#000000' });
    expect(readYou(entriesText(taken(forged).entries))).toEqual({ name: 'Ada' });
    // A kind of setting no Kuraa knows yet, from a server device: not taken; from a computer of yours: taken.
    const newKind = write(t, 'later:thing', { value: 1, at: 3000 });
    expect(taken(newKind).entries['later:thing']).toBeUndefined();
  });

  it('takes a change made in a browser on a server device, signed by its present key, all at once; not one the server device changed or added', () => {
    const before = onComputer('', { name: 'Ada' }, 1000);
    const after = changeYou(before, { color: '#30a46c', shortcuts: { 'core:settings': 'Mod-,' } }, 2000);
    // As the server device builds it (youStore presentSigned): the hashes of what changed, signed by the browser's key.
    const e = readEntries(after);
    const names = ['color', 'item:shortcuts:core%3Asettings'];
    const hashes = names.map((n) => settingHash(n, e[n]!)!);
    const sig = crypto.sign(saidMessage(hex(browser), hashes), browser.secretKey).toString('hex');
    for (const n of names) e[n] = { ...e[n]!, by: hex(browser), sig, batch: hashes };
    const signed = entriesText(e);
    expect(readYou(entriesText(taken(signed).entries))).toEqual({ name: 'Ada', color: '#30a46c', shortcuts: { 'core:settings': 'Mod-,' } });
    // The server device changes one of them, or adds one of its own under the same signature: that one is not taken.
    const changed = write(signed, 'color', { ...e.color!, value: '#000000' });
    expect(readYou(entriesText(taken(changed).entries)).color).toBeUndefined();
    const added = write(signed, 'name', { value: 'Mallory', at: 3000, by: hex(browser), sig, batch: hashes });
    expect(readYou(entriesText(taken(added).entries)).name).toBeUndefined();
    expect(readYou(entriesText(taken(added, taken(signed).kept).entries)).name).toBe('Ada');
  });

  it('takes what a server device says of itself: its browsers’ box keys, the workspaces it holds', () => {
    let t = onComputer('', { name: 'Ada' }, 1000);
    // POST /hub/api/you/box, signed by the browser's present key; POST /hub/api/yours/noted, sealed by the browser.
    const box = crypto.keyPair();
    t = changeKeys(t, { boxes: { [hex(browser)]: { box: hex(box), proof: crypto.sign(boxMessage(hex(box)), browser.secretKey).toString('hex') } } }, 3000);
    t = changeWorkspaces(t, { workspaces: { [WS]: 'v2.sealed.by.browser' }, holders: [{ id: WS, key: hex(serverDevice), sealed: 'v2.device.name.x' }] }, 3000);
    const got = entriesText(taken(t).entries);
    expect(readEntries(got)[`box:${hex(browser)}`]).toBeDefined();
    expect(readWorkspaces(got)).toEqual({ [WS]: { sealed: 'v2.sealed.by.browser', at: 3000, holders: [{ key: hex(serverDevice), sealed: 'v2.device.name.x', at: 3000 }] } });
    // But none taken out by it: neither a workspace (you out of it) nor a holder.
    const signedHere = entriesText(signChanged('', changeWorkspaces('', { workspaces: { [WS]: 'v2.sealed.by.laptop' }, holders: [{ id: WS, key: hex(laptop), sealed: 'v2.laptop.name.x' }] }, 2000), laptop));
    let out = write(signedHere, `workspace:${WS}`, { value: null, at: 4000 });
    out = write(out, `holder:${WS}/${hex(laptop)}`, { value: null, at: 4000 });
    expect(readWorkspaces(entriesText(taken(out).entries))[WS]).toBeUndefined();
    expect(readWorkspaces(entriesText(taken(out, taken(signedHere).kept).entries))).toEqual({ [WS]: { sealed: 'v2.sealed.by.laptop', at: 2000, holders: [{ key: hex(laptop), sealed: 'v2.laptop.name.x', at: 2000 }] } });
  });

  it('no longer lets a server device hide a credential, or a setting, by writing over it later or taking it out', () => {
    let t = changeSealed('', { sealed: { 'online/github.com': 'sealed-token' } }, 1000, signer(laptop));
    t = onComputer(t, { name: 'Ada' }, 1000);
    // What this computer took, kept beside its keys (as signAgain keeps it).
    const kept = taken(t).kept;
    // The server device writes over both, dated later: the store's are not taken; what was kept is.
    let hidden = write(t, 'credential:online/github.com', { value: null, at: 9e12 });
    hidden = write(hidden, 'name', { value: 'Mallory', at: 9e12 });
    expect(readSealed(entriesText(taken(hidden).entries)).sealed).toEqual({});
    const h = taken(hidden, kept);
    expect(readSealed(entriesText(h.entries)).sealed).toEqual({ 'online/github.com': 'sealed-token' });
    expect(readYou(entriesText(h.entries)).name).toBe('Ada');
    // Written over later by a key not known here (it may be a computer of yours): never written back over.
    expect(h.back).toEqual({});
    // Taken out of the file: put back as it was.
    const gone = readEntries(t);
    delete gone.name;
    expect(taken(entriesText(gone), kept).back).toEqual({ name: readEntries(t).name });
    // An older one of yours put back: the later, kept, taken, and put back.
    const newer = onComputer(t, { name: 'Ada L.' }, 2000);
    const rolled = taken(t, taken(newer).kept);
    expect(readYou(entriesText(rolled.entries)).name).toBe('Ada L.');
    expect(rolled.back.name).toEqual(readEntries(newer).name);
  });

  it('takes no unsigned setting, whatever its date (a server device’s dated back; a Kuraa’s from before 0673)', () => {
    let t = write('', 'name', { value: 'Ada', at: 100 });
    t = write(t, 'theme', { value: { from: 'app' }, at: 600 });
    expect(readYou(entriesText(taken(t).entries))).toEqual({});
  });

  it('keeps a setting a computer of yours since removed signed, as this computer took it, signed again by it', () => {
    const t = onComputer('', { name: 'Ada' }, 1000, removed);
    // Taken while it was yours.
    const before: Judge = { ...judge, mine: new Set([...judge.mine!, hex(removed)]) };
    const kept = take(t, {}, before).kept;
    expect(kept.name).toBeDefined();
    // Removed: the store's is not taken alone; what was kept, the same, is, and is signed again here.
    expect(taken(t).entries.name).toBeUndefined();
    const again = taken(t, kept);
    expect(readYou(entriesText(again.entries)).name).toBe('Ada');
    expect([...again.signs]).toEqual(['name']);
    expect(again.back.name!.at).toBeGreaterThan(readEntries(t).name!.at);
  });

  it('keeps a server a computer of yours since removed paired, and what it said of it, signed again by this one (1000 R5); not a credential (0661)', () => {
    const SERVER = 'cd'.repeat(32);
    const by = signer(removed);
    let t = changeServers('', { [SERVER]: 'v2.line', [`${SERVER}/500/handed/${'ab'.repeat(16)}`]: 'v2.handed', [`${SERVER}/500/role`]: 'v2.role' }, 1000, by);
    t = changeServers(t, { [`${SERVER}/500/role`]: null }, 1500, by);
    t = changeSealed(t, { sealed: { 'online/github.com': 'sealed-token' } }, 1000, by);
    const before: Judge = { ...judge, mine: new Set([...judge.mine!, hex(removed)]) };
    const kept = take(t, {}, before).kept;
    // Not kept here while the key was yours: not taken.
    expect(readServerEntries(entriesText(taken(t).entries))).toEqual({});
    const again = taken(t, kept);
    const got = readServerEntries(entriesText(again.entries));
    expect(Object.fromEntries(Object.entries(got).map(([name, e]) => [name, e.sealed]))).toEqual({ [SERVER]: 'v2.line', [`${SERVER}/500/handed/${'ab'.repeat(16)}`]: 'v2.handed', [`${SERVER}/500/role`]: null });
    expect([...again.signs].sort()).toEqual(Object.keys(got).map((name) => `server:${name}`).sort());
    expect(readSealed(entriesText(again.entries)).sealed).toEqual({});
    // Written since by that key, after it was removed: not taken, and what was kept is not said over it.
    const since = changeServers(t, { [SERVER]: 'v2.theirs' }, 2000, by);
    expect(readServerEntries(entriesText(taken(since, kept).entries))[SERVER]).toBeUndefined();
  });

  it('keeps what it took beside your keys, for your identity alone', async () => {
    const person = join(mkdtempSync(join(tmpdir(), 'kuraa-taken-')), 'person.json');
    dirs.push(join(person, '..'));
    expect(await readTaken('ada', person)).toEqual({});
    const kept = taken(onComputer('', { name: 'Ada' }, 1000)).kept;
    await keepTaken(kept, 'ada', person);
    expect(await readTaken('ada', person)).toEqual(kept);
    // This computer's identity replaced by another's: none of hers taken for it.
    expect(await readTaken('grace', person)).toEqual({});
  });
});

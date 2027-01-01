// What the person made of their notifications, carried between their devices (1113 §3): each device's file signed by
// it and taken only where a key of theirs signed it; keys named by the workspace's own id in the store; a round after
// each change here and each change of the store, what is taken from elsewhere not written back as this device's.
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from '../src/base/crypto.js';
import { NotificationList, type ReadEntries } from '../src/notificationList.js';
import { clearReadStates, ReadCarrier, readCanonical, readFileSaid, readFileText, type ReadStore } from '../src/readCarried.js';
import { signKept } from '../src/settingsTaken.js';
import type { SigningKey } from '../src/signer.js';

const key = () => crypto.keyPair() as unknown as SigningKey;
const hex = (k: SigningKey) => k.publicKey.toString('hex');
const settingsKey = randomBytes(32);

describe('a device’s file of what was read (1113 §3)', () => {
  it('is taken where the device it names signed it and is one of yours; not changed, not another’s, not under another’s name', () => {
    const mine = key();
    const other = key();
    const read: ReadEntries = { 'comments:ab12:c1': { seen: 10, dismissed: 20 }, 'core::update': { dismissed: 5 } };
    const text = readFileText(read, mine, 100, settingsKey);
    const said = { me: hex(other), mine: new Set([hex(mine)]), gone: null };
    expect(readFileSaid(text, hex(mine), said, [settingsKey])).toEqual(read);
    // Sealed: no key in it to read, and not opened without your settings key, or by another.
    expect(text).not.toContain('comments');
    expect(readFileSaid(text, hex(mine), said, [])).toBeNull();
    expect(readFileSaid(text, hex(mine), said, [randomBytes(32)])).toBeNull();
    expect(readFileSaid(text, hex(mine), said, [randomBytes(32), settingsKey])).toEqual(read);
    // This device's own.
    expect(readFileSaid(text, hex(mine), { me: hex(mine), mine: null, gone: null }, [settingsKey])).toEqual(read);
    // A key that is not yours (a server's, one cut).
    expect(readFileSaid(text, hex(mine), { me: hex(other), mine: new Set(), gone: null }, [settingsKey])).toBeNull();
    // Under another device's name; an entry added, a time moved, the date changed.
    expect(readFileSaid(text, hex(other), said, [settingsKey])).toBeNull();
    const file = JSON.parse(text) as { value: string; at: number };
    // What is sealed changed, or sealed anew by who has the settings key but not the device's.
    expect(readFileSaid(JSON.stringify({ ...file, value: `${file.value}A` }), hex(mine), said, [settingsKey])).toBeNull();
    expect(readFileSaid(JSON.stringify({ ...file, value: JSON.parse(readFileText({ ...read, 'comments:ab12:c2': { dismissed: 30 } }, other, 100, settingsKey)).value }), hex(mine), said, [settingsKey])).toBeNull();
    // One of your settings, signed by the same device: not its file.
    expect(readFileSaid(JSON.stringify(signKept('color', { value: file.value, at: 100 }, mine)), hex(mine), said, [settingsKey])).toBeNull();
    expect(readFileSaid(JSON.stringify({ ...file, at: 101 }), hex(mine), said, [settingsKey])).toBeNull();
    expect(readFileSaid('{ not json', hex(mine), said, [settingsKey])).toBeNull();
    expect(readFileSaid('null', hex(mine), said, [settingsKey])).toBeNull();
  });

  it('is taken away by another of your devices once a month old, or once its device is not yours (1142)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-read-'));
    try {
      const day = 24 * 3600_000;
      const now = 100 * day;
      const [me, idle, recent, cut, forged] = [key(), key(), key(), key(), key()];
      const put = (k: SigningKey, text: string) => {
        mkdirSync(join(dir, 'notifications', hex(k)), { recursive: true });
        writeFileSync(join(dir, 'notifications', hex(k), 'read.json'), text);
      };
      const text = (k: SigningKey, at: number) => readFileText({ 'core::update': { seen: at } }, k, at, settingsKey);
      put(me, text(me, now - 60 * day));
      put(idle, text(idle, now - 31 * day));
      put(recent, text(recent, now - 29 * day));
      put(cut, text(cut, now - day));
      // Said to be old by who did not sign it: left.
      put(forged, JSON.stringify({ ...(JSON.parse(text(forged, now)) as object), at: now - 90 * day }));
      const host = { dir, replaceFolder: async (folder: string) => (rmSync(join(dir, folder), { recursive: true }), { created: [], skipped: [] }) };
      await clearReadStates(host, { me: hex(me), mine: new Set([hex(idle), hex(recent)]), gone: new Set([hex(cut)]) }, now);
      expect(readdirSync(join(dir, 'notifications')).sort()).toEqual([hex(me), hex(recent), hex(forged)].sort());
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('is the same however its entries were made, and leaves out what is none', () => {
    expect(readCanonical({ b: { seen: 1 }, a: { dismissed: 2 } })).toBe(readCanonical({ a: { dismissed: 2 }, b: { seen: 1 } }));
    const mine = key();
    const text = readFileText({ a: { seen: 1 }, b: {} as never, c: { seen: 'x' } as never }, mine, 1, settingsKey);
    expect(readFileSaid(text, hex(mine), { me: hex(mine), mine: null, gone: null }, [settingsKey])).toEqual({ a: { seen: 1 } });
  });
});

/** A device: its list, the workspaces it has (its id for each by the workspace's own), and a carrier over a store all share. */
function device(files: Map<string, ReadEntries>, name: string, workspaces: Record<string, string>, o: { open?: () => boolean } = {}) {
  const logs: string[] = [];
  const list = new NotificationList({ file: null, log: (m) => void logs.push(m) });
  let saves = 0;
  const store: ReadStore = {
    all: async () => [...files.values()],
    save: async (read) => {
      saves++;
      files.set(name, read);
      return true;
    },
  };
  const carrier = new ReadCarrier({
    list,
    store: () => (o.open?.() === false ? null : store),
    ids: async () => new Map(Object.entries(workspaces).map(([own, here]) => [here, own])),
    log: (m) => void logs.push(m),
  });
  list.onChange((change) => {
    if (change.kind === 'read' && change.by !== 'taken') carrier.changedHere(change.by);
  });
  return { list, carrier, logs, saves: () => saves };
}

describe('what was read, carried between a person’s devices (1113 §3)', () => {
  it('dismissed on one device is gone on another, which names the workspace its own way; nothing written back', async () => {
    const files = new Map<string, ReadEntries>();
    // A comment's time is its own, one on every device: read from the clock on each, a millisecond on, it is a newer one.
    const at = Date.now();
    // The same workspace (its own id `ab12`), called `notes` on the Mac and `field-notes` on the phone.
    const mac = device(files, 'mac', { ab12: 'notes' });
    const phone = device(files, 'phone', { ab12: 'field-notes' });
    mac.list.raise('comments', 'notes', { key: 'c1', kind: 'comments', title: 'Ana replied', at });
    phone.list.raise('comments', 'field-notes', { key: 'c1', kind: 'comments', title: 'Ana replied', at });
    phone.list.raise('comments', 'field-notes', { key: 'c2', kind: 'comments', title: 'Ben replied', at });
    mac.carrier.look();
    await mac.carrier.settled();
    expect(files.get('mac')).toEqual({});
    mac.list.dismiss('comments:notes:c1');
    await mac.carrier.settled();
    // In the store, by the workspace's own id.
    expect(Object.keys(files.get('mac')!)).toEqual(['comments:ab12:c1']);
    const macSaves = mac.saves();
    // The store changed: the phone takes it, and writes its own once (it had not yet), not again for what it took.
    phone.carrier.look();
    await phone.carrier.settled();
    expect(phone.list.current().map((n) => n.key)).toEqual(['comments:field-notes:c2']);
    expect(phone.saves()).toBe(1);
    phone.carrier.look();
    await phone.carrier.settled();
    expect(phone.saves()).toBe(1);
    // Seen on the phone: not written for itself, but with the next round there is (here, as the hub closes); the Mac,
    // which has not worked that one out yet, remembers it for when it does.
    phone.list.seen(['comments:field-notes:c2']);
    await phone.carrier.settled();
    expect(phone.saves()).toBe(1);
    await phone.carrier.flush();
    expect(phone.saves()).toBe(2);
    mac.carrier.look();
    await mac.carrier.settled();
    expect(mac.saves()).toBe(macSaves);
    mac.list.raise('comments', 'notes', { key: 'c2', kind: 'comments', title: 'Ben replied', at });
    expect(mac.list.listed().find((n) => n.key === 'comments:notes:c2')?.unseen).toBeUndefined();
  });

  it('carries nothing of a workspace not shared, and takes nothing of one not here; what is of no workspace as it is', async () => {
    const files = new Map<string, ReadEntries>();
    const mac = device(files, 'mac', { ab12: 'notes' });
    mac.list.raise('comments', 'only-here', { key: 'c1', kind: 'comments', title: 'In a workspace not shared', at: Date.now() });
    mac.list.raise('core', null, { key: 'welcome', kind: 'update', title: 'Of no workspace', at: Date.now() });
    mac.list.dismiss('comments:only-here:c1');
    mac.list.dismiss('core::welcome');
    await mac.carrier.settled();
    expect(Object.keys(files.get('mac')!)).toEqual(['core::welcome']);
    files.set('phone', { 'comments:ffff:c9': { dismissed: Date.now() }, 'not a key': { dismissed: Date.now() } });
    mac.carrier.look();
    await mac.carrier.settled();
    expect(Object.keys(mac.list.readState()).sort()).toEqual(['comments:only-here:c1', 'core::welcome']);
  });

  it('writes what was made here once the store is there', async () => {
    const files = new Map<string, ReadEntries>();
    let open = false;
    const mac = device(files, 'mac', { ab12: 'notes' }, { open: () => open });
    mac.list.raise('comments', 'notes', { key: 'c1', kind: 'comments', title: 'Ana replied', at: Date.now() });
    mac.list.dismiss('comments:notes:c1');
    await mac.carrier.settled();
    expect(files.size).toBe(0);
    open = true;
    mac.carrier.look();
    await mac.carrier.settled();
    expect(Object.keys(files.get('mac')!)).toEqual(['comments:ab12:c1']);
  });
});

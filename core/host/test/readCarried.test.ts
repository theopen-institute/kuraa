// What the person made of their notifications, carried between their devices (1113 §3): each device's file signed by
// it and taken only where a key of theirs signed it; keys named by the workspace's own id in the store; a round after
// each change here and each change of the store, what is taken from elsewhere not written back as this device's.
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { NotificationList, type ReadEntries } from '../src/notificationList.js';
import { ReadCarrier, readCanonical, readFileSaid, readFileText, type ReadStore } from '../src/readCarried.js';
import { signKept } from '../src/settingsTaken.js';
import type { SigningKey } from '../src/signer.js';

const key = () => crypto.keyPair() as unknown as SigningKey;
const hex = (k: SigningKey) => k.publicKey.toString('hex');

describe('a device’s file of what was read (1113 §3)', () => {
  it('is taken where the device it names signed it and is one of yours; not changed, not another’s, not under another’s name', () => {
    const mine = key();
    const other = key();
    const read: ReadEntries = { 'comments:ab12:c1': { seen: 10, dismissed: 20 }, 'core::update': { dismissed: 5 } };
    const text = readFileText(read, mine, 100);
    const said = { me: hex(other), mine: new Set([hex(mine)]), gone: null };
    expect(readFileSaid(text, hex(mine), said)).toEqual(read);
    // This device's own.
    expect(readFileSaid(text, hex(mine), { me: hex(mine), mine: null, gone: null })).toEqual(read);
    // A key that is not yours (a server's, one cut).
    expect(readFileSaid(text, hex(mine), { me: hex(other), mine: new Set(), gone: null })).toBeNull();
    // Under another device's name; an entry added, a time moved, the date changed.
    expect(readFileSaid(text, hex(other), said)).toBeNull();
    const file = JSON.parse(text) as { value: ReadEntries; at: number };
    expect(readFileSaid(JSON.stringify({ ...file, value: { ...file.value, 'comments:ab12:c2': { dismissed: 30 } } }), hex(mine), said)).toBeNull();
    expect(readFileSaid(JSON.stringify({ ...file, value: { ...file.value, 'core::update': { dismissed: 6 } } }), hex(mine), said)).toBeNull();
    // One of your settings, signed by the same device: not its file.
    expect(readFileSaid(JSON.stringify(signKept('color', { value: read, at: 100 }, mine)), hex(mine), said)).toBeNull();
    expect(readFileSaid(JSON.stringify({ ...file, at: 101 }), hex(mine), said)).toBeNull();
    expect(readFileSaid('{ not json', hex(mine), said)).toBeNull();
    expect(readFileSaid('null', hex(mine), said)).toBeNull();
  });

  it('is the same however its entries were made, and leaves out what is none', () => {
    expect(readCanonical({ b: { seen: 1 }, a: { dismissed: 2 } })).toBe(readCanonical({ a: { dismissed: 2 }, b: { seen: 1 } }));
    const mine = key();
    const text = readFileText({ a: { seen: 1 }, b: {} as never, c: { seen: 'x' } as never }, mine, 1);
    expect(readFileSaid(text, hex(mine), { me: hex(mine), mine: null, gone: null })).toEqual({ a: { seen: 1 } });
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
    ownIdOf: (ws) => Object.entries(workspaces).find(([, here]) => here === ws)?.[0],
    hereOf: (own) => workspaces[own],
    log: (m) => void logs.push(m),
  });
  list.onChange((change) => {
    if (change.kind === 'read') carrier.changedHere();
  });
  return { list, carrier, logs, saves: () => saves };
}

describe('what was read, carried between a person’s devices (1113 §3)', () => {
  it('dismissed on one device is gone on another, which names the workspace its own way; nothing written back', async () => {
    const files = new Map<string, ReadEntries>();
    // The same workspace (its own id `ab12`), called `notes` on the Mac and `field-notes` on the phone.
    const mac = device(files, 'mac', { ab12: 'notes' });
    const phone = device(files, 'phone', { ab12: 'field-notes' });
    mac.list.raise('comments', 'notes', { key: 'c1', kind: 'comments', title: 'Ana replied' });
    phone.list.raise('comments', 'field-notes', { key: 'c1', kind: 'comments', title: 'Ana replied' });
    phone.list.raise('comments', 'field-notes', { key: 'c2', kind: 'comments', title: 'Ben replied' });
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
    // Seen on the phone: carried; the Mac, which has not worked that one out yet, remembers it for when it does.
    phone.list.seen(['comments:field-notes:c2']);
    await phone.carrier.settled();
    expect(phone.saves()).toBe(2);
    mac.carrier.look();
    await mac.carrier.settled();
    expect(mac.saves()).toBe(macSaves);
    mac.list.raise('comments', 'notes', { key: 'c2', kind: 'comments', title: 'Ben replied' });
    expect(mac.list.listed().find((n) => n.key === 'comments:notes:c2')?.unseen).toBeUndefined();
  });

  it('carries nothing of a workspace not shared, and takes nothing of one not here; what is of no workspace as it is', async () => {
    const files = new Map<string, ReadEntries>();
    const mac = device(files, 'mac', { ab12: 'notes' });
    mac.list.raise('comments', 'only-here', { key: 'c1', kind: 'comments', title: 'In a workspace not shared' });
    mac.list.raise('core', null, { key: 'welcome', kind: 'update', title: 'Of no workspace' });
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
    mac.list.raise('comments', 'notes', { key: 'c1', kind: 'comments', title: 'Ana replied' });
    mac.list.dismiss('comments:notes:c1');
    await mac.carrier.settled();
    expect(files.size).toBe(0);
    open = true;
    mac.carrier.look();
    await mac.carrier.settled();
    expect(Object.keys(files.get('mac')!)).toEqual(['comments:ab12:c1']);
  });
});

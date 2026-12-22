// A hub's workspaces in one table (0831 R6): a host closed one way (off the table first, then closed), a workspace
// dropped one way (everything known of it forgotten, then the list saved), the list saved one save after another.
import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { errorKindOf, WorkspaceTable } from '../src/hub-workspaces.js';
import { NEWER_DATA_SAID } from '../src/base/newerData.js';
import { serialQueue } from '../src/base/serial.js';
import type { KeptHost } from '../src/host-start.js';
import type { Host } from '../src/host.js';
import type { Entry } from '../src/hub-types.js';
import { Peers } from '../src/peers/peers.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function table(registry: string | null = join(mkdtempSync(join(tmpdir(), 'kuraa-table-')), 'list.json')) {
  if (registry) dirs.push(join(registry, '..'));
  const told: string[] = [];
  const t = new WorkspaceTable({ registry: () => registry, told: (c) => void told.push(`${c.kind} ${c.workspace}`), log: () => undefined });
  return { t, told, registry };
}

const entry = (id: string): Entry => ({ id, name: id, dir: join(tmpdir(), `kuraa-table-${id}`), added: new Date(0).toISOString() });
const saved = (registry: string) => (JSON.parse(readFileSync(registry, 'utf8')) as Entry[]).map((e) => e.id);
const host = (close: () => Promise<void> = async () => undefined): KeptHost => ({ host: { peers: { node: {} } } as unknown as Host, token: 't', close });

describe('a hub’s table of workspaces', () => {
  it('closes a host off the table first: nothing asked of it reaches it while it closes, and it is told closed', async () => {
    const { t, told } = table();
    await t.add(entry('thesis'));
    let seen: { onTable: boolean; told: string[] } | null = null;
    t.opened('thesis', host(async () => void (seen = { onTable: !!t.hostOf('thesis'), told: [...told] })));
    await t.closeHost('thesis');
    expect(seen).toEqual({ onTable: false, told: ['opened thesis', 'closed thesis'] });
    // Its entry stays: closing a host is not dropping its workspace.
    expect(t.get('thesis')).toBeDefined();
  });

  it('drops a workspace whole: its host closed, everything known of it forgotten, the list saved without it', async () => {
    const { t, registry } = table();
    await t.setEntries([entry('thesis'), entry('diary')]);
    // All there is to know of it: why it could not open (newer), its cloud, its own id, an early host, an opening.
    t.failed('thesis', 'Its folder is gone: /x', true);
    t.noteCloud('thesis', 'iCloud Drive');
    t.noteOwnId('thesis', 'ab'.repeat(16));
    t.answersEarly('thesis', {} as Host);
    void t.openingUntil('thesis', new Promise<void>(() => undefined));
    expect(t.rows()[0]).toMatchObject({ error: 'Its folder is gone: /x', gone: true, newer: true, cloud: 'iCloud Drive', workspace: 'ab'.repeat(16), opening: true });
    // As told to whoever is not the hub's owner: the kind alone, no folder named.
    expect(t.errorKind('thesis')).toBe(NEWER_DATA_SAID);
    expect(errorKindOf('Its folder is gone: /Users/ada/Thesis')).toBe('Its folder is gone');
    expect(errorKindOf('Its history is not on this computer (it was kept in /Volumes/Disk/.kuraa/ada)')).toBe('Its history is not on this computer');
    expect(errorKindOf('Its folder was opened on another computer. (Its history here is whole, in /Users/ada/.kuraa/x)')).toBe('Its folder was opened on another computer');
    expect(errorKindOf('Its folder is a copy of /Users/ada/Thesis, on the same history: open it with Open a folder…')).not.toContain('/Users');
    expect(errorKindOf("ENOENT: no such file or directory, open '/Users/ada/Thesis/.kuraa/x'")).toBe('It could not be opened');
    let closed = 0;
    t.opened('thesis', host(async () => void closed++));
    await t.drop('thesis');
    expect(closed).toBe(1);
    expect(t.hostOf('thesis')).toBeUndefined();
    expect(t.earlyOf('thesis')).toBeUndefined();
    expect(t.errorOf('thesis')).toBeUndefined();
    expect(t.opening('thesis')).toBe(false);
    expect(saved(registry!)).toEqual(['diary']);
    // An id given again finds nothing of the one dropped.
    await t.add(entry('thesis'));
    expect(t.rows().find((w) => w.id === 'thesis')).toEqual({ id: 'thesis', name: 'thesis', path: entry('thesis').dir, peers: false });
  });

  it('says of a copy waiting for its history why it waits, and nothing once it has come (0846, the trial of 0868)', async () => {
    const { t } = table();
    await t.add(entry('testing'));
    const awaiting = { awaitingHistory: true, historyWait: { why: 'policy', from: ['Ada’s Mac'] } as Host['historyWait'] };
    t.opened('testing', { host: awaiting as unknown as Host, token: 't', close: async () => undefined });
    expect(t.rows()[0]).toMatchObject({ awaiting: true, waits: { why: 'policy', from: ['Ada’s Mac'] } });
    // Where it does not sync, waiting all the same: said to wait, the why left to the app.
    Object.assign(awaiting, { historyWait: null });
    expect(t.rows()[0]!.awaiting).toBe(true);
    expect(t.rows()[0]).not.toHaveProperty('waits');
    Object.assign(awaiting, { awaitingHistory: false });
    expect(t.rows()[0]).not.toHaveProperty('awaiting');
    // Why, as a copy's peers tell it: the disk all but full first, then the policy and whose, then connected or not.
    // The devices whose work waits on the policy by name, as signed in the records; one not named, left out.
    const named = new Map([['ab'.repeat(32), 'Ada’s Mac']]);
    const peers = (o: { roomShort?: boolean; anyConnected?: boolean; from?: string[]; came?: { came: number; of: number; quiet: number }; keyAwaited?: boolean; carriesSealed?: boolean }) => ({
      node: { roomShort: !!o.roomShort, anyConnected: !!o.anyConnected, identity: { deviceNames: async () => named }, copyCount: () => o.came ?? null, historyKeyAwaited: !!o.keyAwaited, myKey: 'me', withholdsBranches: (k: string) => k === 'me' && !!o.carriesSealed },
      sync: { policyWaitsOn: () => o.from ?? [] },
      namesForWait: new Map<string, string>(),
    }) as unknown as Peers;
    const why = (o: Parameters<typeof peers>[0]) => Peers.prototype.historyWait.call(peers(o));
    expect(why({ roomShort: true, anyConnected: true, from: ['ab'.repeat(32)] })).toEqual({ why: 'room' });
    const asked = peers({ anyConnected: true, from: ['ab'.repeat(32), 'cd'.repeat(32)] });
    expect(Peers.prototype.historyWait.call(asked)).toEqual({ why: 'policy', from: [] });
    await new Promise((r) => setTimeout(r, 0));
    expect(Peers.prototype.historyWait.call(asked)).toEqual({ why: 'policy', from: ['Ada’s Mac'] });
    expect(why({ anyConnected: true })).toEqual({ why: 'arriving' });
    expect(why({})).toEqual({ why: 'devices' });
    // How far it has come (0927), whatever it waits for: what came before is still here.
    const came = { came: 120, of: 480, quiet: 0 };
    expect(why({ anyConnected: true, came })).toEqual({ why: 'arriving', came });
    expect(why({ came })).toEqual({ why: 'devices', came });
    expect(why({ roomShort: true, came })).toEqual({ why: 'room', came });
    // Its sealed history here, all of it, but its key not given it (0961): not "coming in", nor "All here".
    const all = { came: 480, of: 480, quiet: 60_000 };
    expect(why({ anyConnected: true, keyAwaited: true, came: all })).toEqual({ why: 'key', came: all });
    expect(why({ keyAwaited: true })).toEqual({ why: 'key' });
    // A server carrying it sealed (0757): never holds it in the clear, so not waiting, whatever else.
    expect(why({ carriesSealed: true, anyConnected: true, came: all })).toEqual({ why: 'sealed' });
  });

  it('keeps a workspace listed where its host would not close, saying why it is not open (1000 B10)', async () => {
    const { t, registry } = table();
    await t.add(entry('thesis'));
    t.opened('thesis', host(async () => Promise.reject(new Error('could not commit'))));
    await expect(t.drop('thesis')).rejects.toThrow('could not commit');
    expect(t.get('thesis')).toBeDefined();
    expect(saved(registry!)).toEqual(['thesis']);
    // Listed with no host: why, as for one that could not open, until it opens again.
    expect(t.hostOf('thesis')).toBeUndefined();
    expect(t.errorOf('thesis')).toBe('It could not be closed: could not commit');
    expect(t.rows()[0]).toMatchObject({ error: 'It could not be closed: could not commit' });
    t.opened('thesis', host());
    expect(t.errorOf('thesis')).toBeUndefined();
  });

  it('lists a workspace as opening until its opening settles, unless another took its place', async () => {
    const { t } = table();
    let done!: () => void;
    const first = new Promise<void>((r) => (done = r));
    void t.openingUntil('thesis', first);
    expect(t.opening('thesis')).toBe(true);
    // Opened again meanwhile (settings applied): the first one settling leaves the new opening listed.
    let again!: () => void;
    const second = t.openingUntil('thesis', new Promise<void>((r) => (again = r)));
    done();
    await first;
    expect(t.opening('thesis')).toBe(true);
    again();
    await second;
    expect(t.opening('thesis')).toBe(false);
    await t.allOpened();
  });

  it('runs a step for a workspace in the list’s turn once it is not opening, waiting outside the turn (0831 R10d)', async () => {
    const { t } = table();
    await t.add(entry('thesis'));
    const serial = serialQueue();
    let opened!: () => void;
    void t.openingUntil('thesis', new Promise<void>((r) => (opened = r)));
    const ran: string[] = [];
    const removing = t.inTurnOnceOpen(serial, 'thesis', async () => void ran.push('thesis, once open'));
    // Meanwhile the list's turn is free: a change of another kind goes at once.
    await serial(async () => void ran.push('a setting'));
    expect(ran).toEqual(['a setting']);
    // Opened again before its turn came (settings applied): waited for too.
    let again!: () => void;
    const reopening = new Promise<void>((r) => (again = r));
    opened();
    void t.openingUntil('thesis', reopening);
    await new Promise((r) => setTimeout(r, 20));
    expect(ran).toEqual(['a setting']);
    again();
    await removing;
    expect(ran).toEqual(['a setting', 'thesis, once open']);
    // Not on the list: settled at once, and said so.
    expect(await t.settled('diary')).toBe(false);
    expect(await t.settled('thesis')).toBe(true);
  });

  it('follows a folder moved: its entry and the list, why it was not open forgotten', async () => {
    const { t, registry } = table();
    await t.add(entry('thesis'));
    t.failed('thesis', 'Its folder is gone: /x', false);
    await t.relocate('thesis', '/found/here');
    expect(t.get('thesis')!.dir).toBe('/found/here');
    expect(t.errorOf('thesis')).toBeUndefined();
    expect((JSON.parse(readFileSync(registry!, 'utf8')) as Entry[])[0]!.dir).toBe('/found/here');
  });

  it('saves nothing for a hub of one folder, and reads a list it cannot read as none, setting it aside', async () => {
    const one = table(null);
    await one.t.setEntries([entry('thesis')]);
    expect(one.t.entries().map((e) => e.id)).toEqual(['thesis']);
    const { t, registry } = table();
    writeFileSync(registry!, '{ not json');
    await t.load();
    expect(t.entries()).toEqual([]);
    expect(existsSync(registry!)).toBe(false);
    expect(readdirSync(join(registry!, '..')).some((n) => n.startsWith('list.json.unreadable-'))).toBe(true);
  });
});

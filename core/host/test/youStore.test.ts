// Your settings' workspace (0205): kept by a hub, on no list; and kept in step between two computers of one person,
// the second taking it from the first as the holder hands it with its vouch (0454), with no invite link.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import crypto from 'hypercore-crypto';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { standardTypes } from '@kuraa-writer/own-components/formats';
import { createPerson, personFile, readPerson, youOf, type Person } from '../src/peers/person.js';
import { PersonKeys } from '../src/peers/personKeys.js';
import { revokeKeyMessage } from '../src/peers/records.js';
import { bootedAt } from '../src/processLock.js';
import { randomBytes } from '../src/base/crypto.js';
import { readSignedSince, signer } from '../src/settingsSigned.js';
import { READ_DIR, READ_FILE, readFileText } from '../src/readCarried.js';
import { YouKeeper } from '../src/youStore.js';
import { changeServers, YOU_FILE } from '../src/you.js';
import { startHub, type RunningHub } from './kuraa-host.js';
import { Git } from '../src/git.js';

const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 };
const SLOW = Number(process.env.KURAA_TEST_SLOW ?? 1) || 1;

let testnet: Testnet;
const dirs: string[] = [];
const keepers: YouKeeper[] = [];
const hubs: RunningHub[] = [];
/** What this test's computers logged: said where it failed, so a wait that ran out names the step it stopped at. */
const logged: string[] = [];

beforeAll(async () => {
  testnet = await createTestnet(3);
});
afterAll(async () => {
  await testnet.destroy();
});
afterEach(async ({ task }) => {
  if (task.result?.state === 'fail' && logged.length) console.log(`What the computers logged:\n${logged.slice(-300).join('\n')}`);
  logged.length = 0;
  // This test's folders taken now, not after the closing: a closing that outlasts the hook's time (a join still
  // looking) ends during the next try, and would take that try's folders from under it.
  const ours = dirs.splice(0);
  for (const k of keepers.splice(0)) await k.close().catch(() => undefined);
  for (const h of hubs.splice(0)) await h.close().catch(() => undefined);
  for (const d of ours) rmSync(d, { recursive: true, force: true });
});

/** What is sealed of each server's setting, by name. */
const sealedServers = (s: Awaited<ReturnType<YouKeeper['servers']>>) => s && Object.fromEntries(Object.entries(s).map(([name, e]) => [name, e.sealed]));
const temp = (prefix: string) => {
  const d = mkdtempSync(join(tmpdir(), prefix));
  dirs.push(d);
  return d;
};

async function until(cond: () => boolean | Promise<boolean>, ms = 20_000, what = 'condition'): Promise<void> {
  const end = Date.now() + ms * SLOW;
  while (Date.now() < end) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

/** One of Ada's computers: its own signing key and store, her identity; `changed` told when her settings change there. */
function computer(person: Person, name: string, changed?: () => void, o: { dir?: string; copyMs?: number } = {}): YouKeeper {
  const k = new YouKeeper({
    keys: new PersonKeys(personFile()),
    dir: o.dir ?? join(temp(`kuraa-you-${name}-`), 'you'),
    peers: () => ({ bootstrap: testnet.bootstrap as never, signing: crypto.keyPair(), person, lan: false }),
    types: standardTypes, timings: FAST, ...(o.copyMs ? { copyMs: o.copyMs } : {}),
    log: (m) => {
      logged.push(`${new Date().toISOString().slice(11, 23)} [${name}] ${m}`);
      if (process.env.PEER_LOG) console.log(`[${name}] ${m}`);
    },
    ...(changed ? { changed } : {}),
  });
  keepers.push(k);
  return k;
}

describe('your settings’ workspace (0205)', () => {
  it('is founded with you as its owner, its settings changed and committed, on no list', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-you-person-'), 'person.json'));
    const k = computer(ada, 'one');
    await k.start();
    expect(await k.read()).toEqual({});
    expect(await k.change({ color: '#30A46C', editorsOff: ['rmarkdown'] })).toEqual({ color: '#30a46c', editorsOff: ['rmarkdown'] });
    // Filling takes only what is not set.
    expect(await k.change({ color: '#e5484d', name: 'Ada' }, { fill: true })).toEqual({ color: '#30a46c', editorsOff: ['rmarkdown'], name: 'Ada' });
    const dir = k.host!.host.dir;
    const log = (await new Git(dir).run(['log', '--format=%s'])).stdout;
    expect(log).toContain('Change your settings');
    // A workspace of one: shared (an id and secret), with a policy whose owner is Ada.
    const ws = await k.host!.host.peers!.node.identity.workspace();
    expect(ws?.secret).toBeTruthy();
    expect((await new Git(dir).run(['config', '--get', 'kuraa.youperson'])).stdout.trim()).toBe(ada.id);
  });

  it('carries what an older Kuraa kept in them as it opens (0754): the formatting bar hidden, the text editor’s setting now (1000 M5)', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-you-person-'), 'person.json'));
    const k = computer(ada, 'one');
    await k.start();
    await k.change({ color: '#30A46C', features: { editor: { smartPunctuation: false } } });
    const dir = k.host!.host.dir;
    await k.close();
    // As the older one left it, committed.
    const file = join(dir, YOU_FILE);
    writeFileSync(file, JSON.stringify({ ...(JSON.parse(readFileSync(file, 'utf8')) as object), formatBar: { value: false, at: 5000 } }));
    const git = new Git(dir);
    await git.run(['-c', 'user.name=Ada', '-c', 'user.email=ada@example.org', 'commit', '-qam', 'As before 0.37']);
    const again = new YouKeeper((k as unknown as { o: ConstructorParameters<typeof YouKeeper>[0] }).o);
    keepers.push(again);
    await again.start();
    await until(async () => (await again.read())?.features?.editor?.formatBar === false, 20_000, 'the formatting bar to be carried');
    expect(await again.read()).toEqual({ color: '#30a46c', features: { editor: { smartPunctuation: false, formatBar: false } } });
    await until(async () => (await git.run(['log', '-1', '--format=%s'])).stdout.includes('Keep the formatting bar'), 20_000, 'it to be committed');
  });

  it('never writes over a file of your settings it cannot read: the change refused, the file as it was (0809)', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-you-person-'), 'person.json'));
    const k = computer(ada, 'one');
    await k.start();
    await k.change({ color: '#30A46C', name: 'Ada' });
    const file = join(k.host!.host.dir, YOU_FILE);
    // Not JSON (cut short, or edited by hand): read as nothing, and refused, not written from nothing.
    writeFileSync(file, '{ "color": ');
    await expect(k.change({ name: 'Ada Lovelace' })).rejects.toThrow(/can’t be read/);
    expect(readFileSync(file, 'utf8')).toBe('{ "color": ');
    // Not readable now (as a disk's error, or too many files open): refused too.
    writeFileSync(file, '{}');
    chmodSync(file, 0o000);
    try {
      await expect(k.change({ name: 'Ada Lovelace' })).rejects.toThrow();
    } finally {
      chmodSync(file, 0o644);
    }
    expect(readFileSync(file, 'utf8')).toBe('{}');
  });

  it('is held by one process on a computer: not opened while another live one holds the lock; taken from one gone', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-you-person-'), 'person.json'));
    const k = computer(ada, 'one');
    const dir = (k as unknown as { o: { dir: string } }).o.dir;
    // Another process here (this one's parent, alive) holds it: the page keeps your settings meanwhile.
    writeFileSync(`${dir}.lock`, `${process.ppid} ${bootedAt()}\n`);
    await k.start();
    expect(await k.read()).toBeNull();
    await expect(k.change({ name: 'Ada' })).rejects.toMatchObject({ status: 404 });
    // That process gone (a pid no process has): taken, and opened.
    writeFileSync(`${dir}.lock`, '999999');
    await k.open();
    expect(await k.read()).toEqual({});
    expect(readFileSync(`${dir}.lock`, 'utf8').split(' ')[0]).toBe(String(process.pid));
  });

  it('is read, never changed, where another process here keeps it, and by pnpm dev always (0582)', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-you-person-'), 'person.json'));
    const keeper = computer(ada, 'app');
    await keeper.start();
    await keeper.change({ name: 'Ada', color: '#30a46c' });
    const dir = (keeper as unknown as { o: { dir: string } }).o.dir;
    let told = 0;
    const reader = (readOnly: boolean) => {
      const k = new YouKeeper({ keys: new PersonKeys(personFile()), dir, peers: () => ({ bootstrap: testnet.bootstrap as never, signing: crypto.keyPair(), person: ada, lan: false }), types: standardTypes, timings: FAST, log: () => undefined, changed: () => told++, ...(readOnly ? { readOnly } : {}) });
      keepers.push(k);
      return k;
    };
    // pnpm dev's: read as the app keeps it, every change refused, the lock never taken.
    const dev = reader(true);
    await dev.start();
    expect(dev.readOnly).toBe(true);
    expect(await dev.read()).toEqual({ name: 'Ada', color: '#30a46c' });
    await expect(dev.change({ name: 'Other' })).rejects.toMatchObject({ status: 409 });
    await expect(dev.changeWorkspaces({ workspaces: {} })).rejects.toMatchObject({ status: 409 });
    // Changed where it is kept: read again here, and the pages told.
    const before = told;
    await keeper.change({ name: 'Ada Lovelace' });
    await until(async () => (await dev.read())?.name === 'Ada Lovelace' && told > before, 10_000, 'the change read');
    // The keeper gone, and the lock free: pnpm dev still only reads it.
    await keeper.close();
    await dev.open();
    expect(dev.readOnly).toBe(true);
    expect(existsSync(`${dir}.lock`) ? readFileSync(`${dir}.lock`, 'utf8') : '').not.toContain(String(process.pid));
    // Another process: read while a live one holds the lock, then kept once that one is gone.
    writeFileSync(`${dir}.lock`, `${process.ppid} ${bootedAt()}\n`);
    const second = reader(false);
    await second.start();
    expect(second.readOnly).toBe(true);
    expect((await second.read())?.name).toBe('Ada Lovelace');
    await expect(second.change({ name: 'Other' })).rejects.toMatchObject({ status: 409 });
    writeFileSync(`${dir}.lock`, '999999');
    await second.open();
    expect(second.readOnly).toBe(false);
    expect(await second.change({ name: 'Ada L.' })).toMatchObject({ name: 'Ada L.' });
  });

  it('read by a hub as pnpm dev runs it (0582): your settings and your workspaces on the app offered, nothing changed', async () => {
    const home = temp('kuraa-you-hub-');
    const before = process.env.KURAA_PERSON;
    process.env.KURAA_PERSON = join(home, 'person.json');
    try {
      await createPerson('Ada', process.env.KURAA_PERSON);
      const youDir = join(home, 'you');
      const peers = { bootstrap: testnet.bootstrap as never, lan: false };
      // The desktop app: keeps your settings, and a workspace, listed in them for your other computers.
      const app = await startHub({ defaultRoot: join(home, 'app'), registry: join(home, 'app.json'), you: { dir: youDir }, hosts: { timings: FAST }, peers });
      hubs.push(app);
      const at = (h: RunningHub) => (path: string, init: RequestInit = {}) => fetch(h.url + path, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
      await until(async () => (await at(app)('/hub/api/you')).status === 200, 20_000, 'the app to keep your settings');
      await at(app)('/hub/api/you', { method: 'PATCH', body: JSON.stringify({ change: { name: 'Ada' } }) });
      expect((await at(app)('/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Field notes' }) })).status).toBe(201);
      // pnpm dev: its own workspaces, your settings read.
      const dev = await startHub({ defaultRoot: join(home, 'dev'), registry: join(home, 'dev.json'), you: { dir: youDir, readOnly: true }, hosts: { timings: FAST }, peers });
      hubs.push(dev);
      const call = at(dev);
      await until(async () => (await call('/hub/api/you')).status === 200, 20_000, 'pnpm dev to read your settings');
      expect(await (await call('/hub/api/you')).json()).toEqual({ settings: { name: 'Ada' }, readOnly: true });
      // Filling in, as a page first asks: nothing filled; a change refused.
      const filled = await call('/hub/api/you', { method: 'PATCH', body: JSON.stringify({ change: { color: '#30a46c' }, fill: true }) });
      expect(await filled.json()).toEqual({ settings: { name: 'Ada' }, readOnly: true });
      expect((await call('/hub/api/you', { method: 'PATCH', body: JSON.stringify({ change: { name: 'Other' } }) })).status).toBe(409);
      // The app's workspace offered here, from the app.
      await until(async () => {
        const r = await call('/hub/api/yours');
        return r.status === 200 && ((await r.json()) as { workspaces: { name: string }[] }).workspaces.some((w) => w.name === 'Field notes');
      }, 20_000, 'the app’s workspace offered in pnpm dev');
      expect((await at(app)('/hub/api/you').then((r) => r.json()) as { settings: unknown }).settings).toEqual({ name: 'Ada' });
    } finally {
      if (before === undefined) delete process.env.KURAA_PERSON;
      else process.env.KURAA_PERSON = before;
    }
  });

  it('is taken by your other computer as the holder hands it with its vouch, and kept in step both ways', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-you-person-'), 'person.json'));
    let laptopTold = 0;
    const laptop = computer(ada, 'laptop', () => laptopTold++);
    await laptop.start();
    await laptop.change({ color: '#30a46c', name: 'Ada' });
    // The laptop vouching for her desktop hands it the store, as the laptop's device of it knows it (0454).
    const src = youOf(JSON.parse(JSON.stringify(await laptop.source())));
    expect(src?.workspace.id).toBe((await laptop.host!.host.peers!.node.identity.workspace())?.id);

    const desktop = computer(ada, 'desktop');
    await desktop.start();
    // The desktop had founded one of its own (Ada's identity was here already): what it set is filled in.
    await desktop.change({ editorsOff: ['text'], color: '#0090ff' });
    await desktop.join(src!);
    await until(async () => (await desktop.read())?.name === 'Ada', 30_000, 'the desktop to take the laptop’s settings');
    expect(await desktop.read()).toMatchObject({ name: 'Ada', color: '#30a46c', editorsOff: ['text'] });

    // Changed on the desktop: the laptop takes it, and says so (for the hub to tell its pages, 0204's feed).
    const toldBefore = laptopTold;
    await desktop.change({ color: '#8e4ec6' });
    await until(async () => (await laptop.read())?.color === '#8e4ec6', 30_000, 'the laptop to take the desktop’s change');
    await until(() => laptopTold > toldBefore, 10_000, 'the laptop to say your settings changed');
    expect((await laptop.read())?.editorsOff).toEqual(['text']);
  });

  // The owner's iPhone of 21 December: removed while it was off, its removal carrying the secret anew (0916), and signed
  // in again. It held your settings already, so it took nothing of what it was handed, and looked for the others by the
  // secret of before: turned away for four days, saying nothing. Now nothing is taken of what it is handed (1040, 3d): the
  // two meet as devices under its new key, and the secret made anew comes sealed to it.
  it('meets your other computer again, removed while it was off and signed in again: they sync as devices, nothing taken of what it is handed (1025, 1040)', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-you-person-'), 'person.json'));
    const laptop = computer(ada, 'laptop');
    await laptop.start();
    await laptop.change({ color: '#30a46c', name: 'Ada' });
    const phoneDir = join(temp('kuraa-you-phone-'), 'you');
    const phone = computer(ada, 'phone', undefined, { dir: phoneDir });
    await phone.start();
    await phone.join(youOf(JSON.parse(JSON.stringify(await laptop.source())))!);
    await until(async () => (await phone.read())?.name === 'Ada', 30_000, 'the phone to take the laptop’s settings');
    const old = (await phone.host!.host.peers!.node.signingKeyNow()).publicKey.toString('hex');
    const secretOf = async (k: YouKeeper) => (await k.host!.host.peers!.node.identity.workspace())!.secret;
    const before = await secretOf(laptop);
    await phone.close();

    // Removed on the laptop: the phone's key revoked by Ada's identity; the secret stays (1056).
    const node = laptop.host!.host.peers!.node;
    await node.identity.revokeKey(ada.id, ada.publicKey.toString('hex'), old, crypto.sign(revokeKeyMessage(old), ada.secretKey!).toString('hex'), await node.tipsApart());
    await node.membersChanged();
    expect(await secretOf(laptop)).toBe(before);
    await laptop.change({ color: '#0090ff' });

    // Signed in again, with a key of its own anew (computer(), each time it opens): its store here is the same one.
    const again = computer(ada, 'phone', undefined, { dir: phoneDir });
    await again.start();
    expect(await secretOf(again)).toBe(before);
    await again.change({ editorsOff: ['text'] });
    await again.join(youOf(JSON.parse(JSON.stringify(await laptop.source())))!);
    // The two meet as devices.
    await until(async () => (await again.read())?.color === '#0090ff', 30_000, 'the phone to take what the laptop changed meanwhile');
    await until(async () => (await laptop.read())?.editorsOff?.[0] === 'text', 30_000, 'the laptop to take what the phone changed');
  });

  it('stops taking them from your other computer as it closes, not looking on for the copy’s two minutes (0613 M7)', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-you-person-'), 'person.json'));
    const laptop = computer(ada, 'laptop');
    await laptop.start();
    const src = youOf(JSON.parse(JSON.stringify(await laptop.source())))!;
    // The laptop gone: the desktop looks for it, and would for as long as a copy waits to be let in.
    await laptop.close();
    const desktop = computer(ada, 'desktop');
    await desktop.start();
    await desktop.change({ name: 'Ada' });
    const joining = desktop.join(src);
    await until(() => desktop.arriving && !desktop.host, 10_000, 'the desktop to look for the laptop, its own store shut');
    const began = Date.now();
    await desktop.close();
    await joining;
    expect(Date.now() - began).toBeLessThan(20_000);
    // What it had, as it was: put aside, and named with where yours come from, to be taken when it next opens (1018).
    const dir = (desktop as unknown as { o: { dir: string } }).o.dir;
    const taking = JSON.parse(readFileSync(`${dir}.taking.json`, 'utf8')) as { aside: string; source: { workspace: { id: string } } };
    expect(taking.source.workspace.id).toBe(src.workspace.id);
    expect(readFileSync(join(taking.aside, 'settings.json'), 'utf8')).toContain('Ada');
    expect(existsSync(dir)).toBe(false);
  });

  it('founds no store of its own where your other computer is not reached: yours taken when it next opens, what was here filled in (1018)', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-you-person-'), 'person.json'));
    const laptopDir = join(temp('kuraa-you-laptop-'), 'you');
    const laptop = computer(ada, 'laptop', undefined, { dir: laptopDir });
    await laptop.start();
    await laptop.change({ color: '#30a46c', name: 'Ada' });
    const src = youOf(JSON.parse(JSON.stringify(await laptop.source())))!;
    // The laptop's lid closed as its words are accepted: the desktop looks for it, and gives up.
    await laptop.close();
    const desktopDir = join(temp('kuraa-you-desktop-'), 'you');
    const desktop = computer(ada, 'desktop', undefined, { dir: desktopDir, copyMs: 2_000 });
    await desktop.start();
    await desktop.change({ editorsOff: ['text'], nameInFiles: true });
    await desktop.join(src);
    const waiting = Date.now();
    // No store here now, least of all a new one of its own, which yours would never meet: still on their way.
    expect(desktop.host).toBeNull();
    expect(desktop.arriving).toBe(true);
    // Said to a page as awaited, not as kept nowhere (1092).
    expect(await desktop.whenOpened()).toBe('awaited');
    expect(existsSync(desktopDir)).toBe(false);
    // Opened again, as the app does now and then: still none founded, and not tried again at once (the pause
    // doubles with each try that failed).
    await desktop.open();
    expect((desktop as unknown as { joining: unknown }).joining).toBeNull();
    expect(desktop.host).toBeNull();
    expect(desktop.arriving).toBe(true);
    await desktop.close();

    // The laptop back, and the desktop started again: yours taken, from what was kept on the disk.
    const laptopAgain = computer(ada, 'laptop', undefined, { dir: laptopDir });
    await laptopAgain.start();
    expect((await laptopAgain.source())?.from.key).toBe(src.from.key);
    const desktopAgain = computer(ada, 'desktop', undefined, { dir: desktopDir });
    await desktopAgain.start();
    await until(async () => (await desktopAgain.read())?.name === 'Ada', 60_000, 'the desktop to take the laptop’s settings');
    expect((await desktopAgain.host!.host.peers!.node.identity.workspace())?.id).toBe(src.workspace.id);
    await until(async () => (await desktopAgain.read())?.editorsOff?.[0] === 'text', 20_000, 'what the desktop had filled in');
    await until(() => !existsSync(`${desktopDir}.taking.json`), 20_000, 'nothing awaited any longer');
    expect(desktopAgain.arriving).toBe(false);
    // One a page changed as yours were awaited, sent once they are here: later than what the store put aside had (1093).
    expect((await desktopAgain.change([{ path: ['nameInFiles'], was: true, now: false }], { at: waiting })).nameInFiles).toBe(false);
  });

  // The review of 24 December: with the device that vouched gone, your others, holding the same store, were never
  // asked, and this one kept no settings and refused every change for good.
  it('takes your store from another device that holds it, where the one that vouched is gone (1018)', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-you-person-'), 'person.json'));
    const laptop = computer(ada, 'laptop');
    await laptop.start();
    await laptop.change({ color: '#30a46c', name: 'Ada' });
    const tablet = computer(ada, 'tablet');
    await tablet.start();
    await tablet.join(youOf(JSON.parse(JSON.stringify(await laptop.source())))!);
    await until(async () => (await tablet.read())?.color === '#30a46c', 30_000, 'the tablet to take the store');
    await until(async () => ((await laptop.source())?.workspace.records as { by: string }[]).some((r) => r.by === tablet.peers()?.node.myKey), 30_000, 'the laptop to hold the tablet’s records');
    const src = youOf(JSON.parse(JSON.stringify(await laptop.source())))!;
    await laptop.close();
    const desktop = computer(ada, 'desktop', undefined, { copyMs: 20_000 });
    await desktop.start();
    await desktop.join(src);
    expect(desktop.arriving).toBe(false);
    expect((await desktop.read())?.color).toBe('#30a46c');
  });

  it('goes on with the store that was here, where you ask it to wait no longer for one that does not come (1018)', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-you-person-'), 'person.json'));
    const laptop = computer(ada, 'laptop');
    await laptop.start();
    const src = youOf(JSON.parse(JSON.stringify(await laptop.source())))!;
    await laptop.close();
    const desktop = computer(ada, 'desktop', undefined, { copyMs: 2_000 });
    await desktop.start();
    await desktop.change({ editorsOff: ['text'] });
    expect(desktop.stalled).toBe(false);
    await desktop.join(src);
    expect(desktop.host).toBeNull();
    expect(desktop.stalled).toBe(true);
    await expect(desktop.change({ name: 'Ada' })).rejects.toThrow();
    await desktop.startHere();
    expect(desktop.arriving).toBe(false);
    expect((await desktop.read())?.editorsOff).toEqual(['text']);
    await desktop.change({ name: 'Ada' });
    expect((await desktop.read())?.name).toBe('Ada');
  });

  // Found by the review of 1018 (24 December): a note left by a try that failed, and a store opened here since, which
  // the next try removed as if it were a copy cut short.
  it('puts a store opened here aside, never removes it, where a note of a store still to be taken was left (1018)', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-you-person-'), 'person.json'));
    const laptop = computer(ada, 'laptop');
    await laptop.start();
    const src = youOf(JSON.parse(JSON.stringify(await laptop.source())))!;
    await laptop.close();
    const desktopDir = join(temp('kuraa-you-desktop-'), 'you');
    const desktop = computer(ada, 'desktop', undefined, { dir: desktopDir });
    await desktop.start();
    await desktop.change({ editorsOff: ['text'] });
    await desktop.close();
    writeFileSync(`${desktopDir}.taking.json`, JSON.stringify({ person: ada.id, source: { workspace: src.workspace, from: { key: src.from.key, name: src.from.name } }, aside: null }));
    const again = computer(ada, 'desktop', undefined, { dir: desktopDir, copyMs: 2_000 });
    await again.start();
    await until(() => !(again as unknown as { joining: unknown }).joining && !existsSync(desktopDir), 30_000, 'the try to give up');
    const aside = (JSON.parse(readFileSync(`${desktopDir}.taking.json`, 'utf8')) as { aside: string | null }).aside;
    expect(aside).toMatch(/\.replaced-\d+$/);
    expect(existsSync(join(aside!, '.git')) || existsSync(join(aside!, 'HEAD'))).toBe(true);
    await again.close();
  });

  // The audit of 29 December: two of the three places that clear the store's folder removed whatever was in it.
  it.each(['nothing was put aside', 'it was not put aside yet'] as const)('goes on with a store opened here, never removed, where you wait no longer and %s (1089)', async (how) => {
    const ada = await createPerson('Ada', join(temp('kuraa-you-person-'), 'person.json'));
    const dir = join(temp('kuraa-you-desktop-'), 'you');
    const desktop = computer(ada, 'desktop', undefined, { dir });
    await desktop.start();
    await desktop.change({ editorsOff: ['text'] });
    const src = youOf(JSON.parse(JSON.stringify(await desktop.source())))!;
    await desktop.close();
    writeFileSync(`${dir}.taking.json`, JSON.stringify({ person: ada.id, source: { workspace: { ...src.workspace, id: 'ab'.repeat(16) }, from: { key: 'cd'.repeat(32), name: 'Laptop' } }, aside: how === 'nothing was put aside' ? null : `${dir}.replaced-1` }));
    const again = computer(ada, 'desktop', undefined, { dir });
    await again.startHere();
    expect((await again.read())?.editorsOff).toEqual(['text']);
    expect(existsSync(`${dir}.taking.json`)).toBe(false);
    await again.close();
  });

  it('puts a store opened here aside, never removes it, where the one awaited was for an identity gone from here (1089)', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-you-person-'), 'person.json'));
    const dir = join(temp('kuraa-you-desktop-'), 'you');
    const desktop = computer(ada, 'desktop', undefined, { dir });
    await desktop.start();
    await desktop.change({ editorsOff: ['text'] });
    const src = youOf(JSON.parse(JSON.stringify(await desktop.source())))!;
    await desktop.close();
    // The store there before it, put aside for it.
    execFileSync('cp', ['-R', dir, `${dir}.replaced-1`]);
    writeFileSync(join(dir, 'only-here'), '');
    writeFileSync(`${dir}.taking.json`, JSON.stringify({ person: 'ef'.repeat(32), source: src, aside: `${dir}.replaced-1` }));
    const again = computer(ada, 'desktop', undefined, { dir });
    await again.start();
    expect((await again.read())?.editorsOff).toEqual(['text']);
    const beside = readdirSync(dirname(dir)).filter((n) => n.startsWith('you.replaced-'));
    expect(beside.map((n) => existsSync(join(dirname(dir), n, 'only-here')))).toEqual([true]);
    await again.close();
  });

  it('keeps your themes with their fonts, and takes them to your other computer (0471, step 5)', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-you-person-'), 'person.json'));
    const laptop = computer(ada, 'laptop');
    await laptop.start();
    const font = new Uint8Array([0x77, 0x4f, 0x46, 0x32, 1, 2, 3]);
    const theme = { label: 'Night', dark: { bg: '#101010' }, fonts: { serif: 'Lit' }, fontFiles: [{ family: 'Lit', file: 'fonts/Lit.woff2' }] };
    await laptop.saveTheme('own-ab12', theme, [font]);
    expect(await laptop.themes()).toEqual([{ id: 'own-ab12', theme }]);
    expect(await laptop.themeFont('own-ab12', 'fonts/Lit.woff2')).toEqual(font);
    // Saved again with no fonts given: those it has kept; one it no longer names taken away.
    await laptop.saveTheme('own-ab12', { ...theme, label: 'Night 2' }, null);
    expect((await laptop.themes())![0]!.theme.label).toBe('Night 2');
    expect(await laptop.themeFont('own-ab12', 'fonts/Lit.woff2')).toEqual(font);
    await laptop.saveTheme('own-ab12', { label: 'Night 3', dark: { bg: '#101010' } }, null);
    expect(existsSync(join(laptop.host!.host.dir, 'themes/own-ab12/fonts/Lit.woff2'))).toBe(false);
    // What is not a theme, or fonts that are not fonts: refused, nothing changed.
    await expect(laptop.saveTheme('own-ab12', { label: 3 }, null)).rejects.toThrow(/not a theme/);
    await expect(laptop.saveTheme('own-cd34', theme, [new Uint8Array([1, 2, 3, 4])])).rejects.toThrow(/not a font/);
    await expect(laptop.saveTheme('../x', theme, [font])).rejects.toThrow(/not a name/);
    await laptop.saveTheme('own-cd34', theme, [font]);

    // The desktop takes them from the laptop, as it hands the store, fonts and all; one taken away there goes here too.
    const desktop = computer(ada, 'desktop');
    await desktop.join(youOf(JSON.parse(JSON.stringify(await laptop.source())))!);
    await until(async () => (await desktop.themes())?.length === 2, 30_000, 'the desktop to take the themes');
    expect(await desktop.themeFont('own-cd34', 'fonts/Lit.woff2')).toEqual(font);
    await laptop.removeTheme('own-ab12');
    await until(async () => (await desktop.themes())?.map((t) => t.id).join() === 'own-cd34', 30_000, 'the desktop to take the removal');
  });

  it('is kept by a hub that is given its folder, and answered at /hub/api/you; not on its list; its name your identity’s', async () => {
    const home = temp('kuraa-you-hub-');
    const before = process.env.KURAA_PERSON;
    process.env.KURAA_PERSON = join(home, 'person.json');
    try {
      await createPerson('Ada', process.env.KURAA_PERSON);
      const youDir = join(home, 'you');
      const h = await startHub({ defaultRoot: join(home, 'workspaces'), registry: join(home, 'workspaces.json'), you: { dir: youDir }, hosts: { timings: FAST }, peers: { bootstrap: testnet.bootstrap as never, lan: false } });
      hubs.push(h);
      const call = (path: string, init: RequestInit = {}) => fetch(h.url + path, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
      await until(async () => (await call('/hub/api/you')).status === 200, 20_000, 'the hub to keep your settings');
      const changed = await call('/hub/api/you', { method: 'PATCH', body: JSON.stringify({ change: { name: 'Ada', color: '#30a46c' } }) });
      expect(await changed.json()).toEqual({ settings: { name: 'Ada', color: '#30a46c' } });
      const filled = await call('/hub/api/you', { method: 'PATCH', body: JSON.stringify({ change: { name: 'Other', editorsOff: ['search'] }, fill: true }) });
      expect(await filled.json()).toEqual({ settings: { name: 'Ada', color: '#30a46c', editorsOff: ['search'] } });
      expect((await call('/hub/api/you', { method: 'PATCH', body: '{}' })).status).toBe(400);
      expect(((await (await call('/hub/api/workspaces')).json()) as { workspaces: unknown[] }).workspaces).toEqual([]);
      // The theme you chose, a setting of yours (0471, step 5); your own themes, at their routes.
      const chose = await call('/hub/api/you', { method: 'PATCH', body: JSON.stringify({ change: { theme: { from: 'own', id: 'own-1', theme: { label: 'Mine', dark: { bg: '#101010' } } } } }) });
      expect(((await chose.json()) as { settings: { theme: unknown } }).settings.theme).toEqual({ from: 'own', id: 'own-1', theme: { label: 'Mine', dark: { bg: '#101010' } } });
      const font = Buffer.from([0x77, 0x4f, 0x46, 0x32, 9]);
      const theme = { label: 'Mine', fonts: { serif: 'Lit' }, fontFiles: [{ family: 'Lit', file: 'Lit.woff2' }] };
      const put = await call('/hub/api/you/themes/own-1', { method: 'PUT', body: JSON.stringify({ theme, fonts: [font.toString('base64')] }) });
      expect(await put.json()).toEqual({ themes: [{ id: 'own-1', theme }] });
      const got = await call('/hub/api/you/themes/own-1/font?file=Lit.woff2');
      expect(Buffer.from(await got.arrayBuffer())).toEqual(font);
      expect((await call('/hub/api/you/themes/own-1/font?file=Other.woff2')).status).toBe(404);
      expect((await call('/hub/api/you/themes/own-1', { method: 'PUT', body: JSON.stringify({ theme: { label: 1 } }) })).status).toBe(400);
      expect(await (await call('/hub/api/you/themes/own-1', { method: 'DELETE' })).json()).toEqual({ themes: [] });
      // Your own export styles (0471, step 5): kept in the store's styles/, offered to every workspace's host as yours.
      const ws = await call('/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Notes' }) });
      const wid = ((await ws.json()) as { workspace: { id: string } }).workspace.id;
      const others = h.hub.hostOf(wid)!.host.options.otherStyles!;
      const kept = await others.keepYours({ id: 'memo', files: [{ name: 'style.yml', bytes: new TextEncoder().encode('name: Memo\n') }], replacing: false });
      expect(kept.id).toBe('memo');
      expect(existsSync(join(youDir, 'styles/memo/style.yml'))).toBe(true);
      const offered = await others.styles();
      expect(offered).toEqual([{ workspace: kept.workspace, name: 'your styles', id: 'memo', version: kept.version, yml: 'name: Memo\n', yours: true }]);
      expect((await others.styleFiles(kept.workspace, 'memo'))?.version).toBe(kept.version);
      // Another by the same id, not in place of it: an id of its own.
      expect((await others.keepYours({ id: 'memo', files: [{ name: 'style.yml', bytes: new TextEncoder().encode('name: Memo 2\n') }], replacing: false })).id).toBe('memo-2');
      await others.removeYours('memo');
      expect((await others.styles()).map((s) => s.id)).toEqual(['memo-2']);
      expect(existsSync(join(youDir, 'settings.json'))).toBe(true);
      // Your name changed: your identity's too (0292), its keys as they were.
      expect((await readPerson(process.env.KURAA_PERSON))?.name).toBe('Ada');
      const id = (await readPerson(process.env.KURAA_PERSON))!.id;
      await call('/hub/api/you', { method: 'PATCH', body: JSON.stringify({ change: { name: 'Ada Lovelace' } }) });
      await until(async () => (await readPerson(process.env.KURAA_PERSON))?.name === 'Ada Lovelace', 10_000, 'the identity renamed');
      expect((await readPerson(process.env.KURAA_PERSON))!.id).toBe(id);
    } finally {
      if (before === undefined) delete process.env.KURAA_PERSON;
      else process.env.KURAA_PERSON = before;
    }
  });

  it('is opened by the hub once a workspace’s peers make this computer an identity, not a minute later', async () => {
    const home = temp('kuraa-you-hub-');
    const before = process.env.KURAA_PERSON;
    process.env.KURAA_PERSON = join(home, 'person.json');
    try {
      // No identity yet (a phone's first run, the welcome not done): the store waits on one, its next try a minute away.
      const h = await startHub({ defaultRoot: join(home, 'workspaces'), registry: join(home, 'workspaces.json'), you: { dir: join(home, 'you') }, hosts: { timings: FAST }, peers: { bootstrap: testnet.bootstrap as never, lan: false } });
      hubs.push(h);
      const call = (path: string, init: RequestInit = {}) => fetch(h.url + path, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
      expect((await call('/hub/api/you')).status).toBe(404);
      // A workspace made: its peers make the identity, and say so to the hub, which opens the store at once.
      expect((await call('/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Notes' }) })).status).toBe(201);
      await until(async () => (await call('/hub/api/you')).status === 200, 20_000, 'the hub to keep your settings');
      expect(await readPerson(process.env.KURAA_PERSON)).not.toBeNull();
    } finally {
      if (before === undefined) delete process.env.KURAA_PERSON;
      else process.env.KURAA_PERSON = before;
    }
  });

  it('is waited for by a page that asks as the hub starts, never said as not kept (1090)', async () => {
    const home = temp('kuraa-you-hub-');
    const before = process.env.KURAA_PERSON;
    process.env.KURAA_PERSON = join(home, 'person.json');
    try {
      await createPerson('Ada', process.env.KURAA_PERSON);
      const start = async () => {
        const h = await startHub({ defaultRoot: join(home, 'workspaces'), registry: join(home, 'workspaces.json'), you: { dir: join(home, 'you') }, hosts: { timings: FAST }, peers: { bootstrap: testnet.bootstrap as never, lan: false } });
        hubs.push(h);
        return { h, call: (init: RequestInit = {}) => fetch(`${h.url}/hub/api/you`, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } }) };
      };
      const off: { features: { editor: Record<string, boolean> } } = { features: { editor: { smartPunctuation: false } } };
      const first = await start();
      // Asked, and changed, at once, the store being founded: both answered once it is open.
      const [asked, changed] = await Promise.all([first.call(), first.call({ method: 'PATCH', body: JSON.stringify({ change: off }) })]);
      expect([asked.status, changed.status]).toEqual([200, 200]);
      // One made before that, reaching it only now (1092): what was set since stays.
      const late = { change: {}, steps: [{ path: ['features', 'editor', 'smartPunctuation'], now: true }, { path: ['features', 'editor', 'formatBar'], now: false }], ago: 60_000 };
      expect(await (await first.call({ method: 'PATCH', body: JSON.stringify(late) })).json()).toEqual({ settings: { features: { editor: { smartPunctuation: false, formatBar: false } } } });
      const large = { change: {}, steps: [{ path: ['features', 'words', 'notes'], now: 'x'.repeat(70_000) }] };
      expect((await first.call({ method: 'PATCH', body: JSON.stringify(large) })).status).toBe(413);
      off.features.editor = { smartPunctuation: false, formatBar: false };
      await first.h.close();
      const again = await (await start()).call();
      expect(again.status).toBe(200);
      expect(await again.json()).toEqual({ settings: off });
    } finally {
      if (before === undefined) delete process.env.KURAA_PERSON;
      else process.env.KURAA_PERSON = before;
    }
  });

  it('says that they are not open yet where they take too long, or could not be opened; none only where none is kept (1090)', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-you-person-'), 'person.json'));
    const slow = computer(ada, 'slow');
    const started = slow.start();
    await expect(slow.whenOpened(0)).rejects.toMatchObject({ status: 503 });
    await started;
    expect(await slow.whenOpened(0)).toBe('open');
    // Its folder's place taken by a file: not opened.
    const place = join(temp('kuraa-you-place-'), 'file');
    writeFileSync(place, '');
    const broken = computer(ada, 'broken', undefined, { dir: join(place, 'you') });
    await expect(broken.start()).rejects.toThrow();
    await expect(broken.whenOpened()).rejects.toMatchObject({ status: 503 });
  });

  it('is not kept by a hub not given its folder: the page keeps your settings', async () => {
    const home = temp('kuraa-you-hub-');
    const h = await startHub({ defaultRoot: join(home, 'workspaces'), registry: join(home, 'workspaces.json'), hosts: { timings: FAST } });
    hubs.push(h);
    const r = await fetch(`${h.url}/hub/api/you`, { headers: { authorization: `Bearer ${h.token}` } });
    expect(r.status).toBe(404);
  });

  it('keeps your servers as a computer of yours that paired them is removed: signed again by this one (1000 R5)', async () => {
    const folder = temp('kuraa-you-person-');
    const ada = await createPerson('Ada', join(folder, 'person.json'));
    const [mine, old] = [crypto.keyPair(), crypto.keyPair()];
    const hexOf = (p: { publicKey: Buffer }) => p.publicKey.toString('hex');
    const cut = new Set<string>();
    const k = new YouKeeper({
      keys: new PersonKeys(personFile()), dir: join(temp('kuraa-you-signed-'), 'you'),
      peers: () => ({ person: ada, signing: mine, bootstrap: testnet.bootstrap as never, lan: false }),
      types: standardTypes, timings: FAST, log: (m) => logged.push(m),
      said: { signing: async () => mine, mine: async () => new Set([hexOf(mine), hexOf(old)].filter((x) => !cut.has(x))), cut: async () => cut, person: join(folder, 'person.json') },
    });
    keepers.push(k);
    await k.start();
    await k.change({ name: 'Ada' });
    const file = join(k.host!.host.dir, 'settings.json');
    // As the old computer's comes: a server paired there, and a workspace handed to it.
    const names = ['ab'.repeat(32), `${'ab'.repeat(32)}/500/handed/${'01'.repeat(16)}`];
    writeFileSync(file, changeServers(readFileSync(file, 'utf8'), Object.fromEntries(names.map((n) => [n, `sealed-${n.length}`])), Date.now(), signer(old)));
    await k.signAgain();
    cut.add(hexOf(old));
    expect(Object.keys((await k.servers())!).sort()).toEqual([...names].sort());
    await k.signAgain();
    const kept = JSON.parse(readFileSync(file, 'utf8')) as Record<string, { value: { by: string } }>;
    expect(names.map((n) => kept[`server:${n}`]!.value.by)).toEqual([hexOf(mine), hexOf(mine)]);
    expect(Object.keys((await k.servers())!).sort()).toEqual([...names].sort());
  });

  // 1113 §3: what you made of your notifications on a device, a file of its own in the store, signed by it.
  it('keeps what you have seen of your notifications in a file of this device’s own, signed; one a server device writes not taken (1113)', async () => {
    const folder = temp('kuraa-you-person-');
    const ada = await createPerson('Ada', join(folder, 'person.json'));
    const [mine, serverDevice] = [crypto.keyPair(), crypto.keyPair()];
    let moved = 0;
    const k = new YouKeeper({
      keys: new PersonKeys(personFile()),
      dir: join(temp('kuraa-you-read-'), 'you'),
      peers: () => ({ bootstrap: testnet.bootstrap as never, signing: mine, person: ada, lan: false }),
      types: standardTypes, timings: FAST, log: (m) => logged.push(m),
      said: { signing: async () => mine, mine: async () => new Set([mine.publicKey.toString('hex')]), person: join(folder, 'person.json') },
      moved: () => void moved++,
    });
    keepers.push(k);
    // Not open yet: nothing read, nothing written.
    const settingsKey = randomBytes(32);
    const keys = { seal: settingsKey, open: [settingsKey] };
    const at = Date.now();
    expect(await k.readStates(keys.open)).toBeNull();
    expect(await k.saveReadState({ 'core::update': { dismissed: at } }, keys)).toBe(false);
    await k.start();
    expect(await k.readStates(keys.open)).toEqual([]);
    // Nothing made of anything yet: no file for it.
    expect(await k.saveReadState({}, keys)).toBe(true);
    expect(existsSync(join(k.host!.host.dir, READ_DIR))).toBe(false);
    const read = { 'comments:ab12:c1': { seen: at - 20, dismissed: at - 10 }, 'core::update': { dismissed: at } };
    expect(await k.saveReadState(read, keys)).toBe(true);
    expect(await k.readStates(keys.open)).toEqual([read]);
    // Not to be read without your settings key.
    expect(await k.readStates([randomBytes(32)])).toEqual([]);
    await until(() => moved > 0, 10_000, 'the store to say it moved');
    const dir = k.host!.host.dir;
    const log = () => new Git(dir).run(['log', '--format=%s']).then((r) => r.stdout.split('\n').filter((l) => l.includes('notifications')).length);
    expect(await log()).toBe(1);
    // The same again: nothing written.
    expect(await k.saveReadState({ 'core::update': { dismissed: at }, 'comments:ab12:c1': { dismissed: at - 10, seen: at - 20 } }, keys)).toBe(true);
    expect(await log()).toBe(1);
    // What it cannot name now (a workspace whose folder is away) is not taken back: what it said before stays, and
    // what is new is added.
    expect(await k.saveReadState({ 'core::update': { dismissed: at }, 'core::other': { seen: at } }, keys)).toBe(true);
    expect(await log()).toBe(2);
    const all = { ...read, 'core::other': { seen: at } };
    expect(await k.readStates(keys.open)).toEqual([all]);
    // A server device keeps the store too: its own file, signed by its own key, is not one of yours; nor one it
    // writes under this device's name.
    const theirs = serverDevice.publicKey.toString('hex');
    mkdirSync(join(dir, READ_DIR, theirs), { recursive: true });
    writeFileSync(join(dir, READ_DIR, theirs, READ_FILE), readFileText({ 'comments:ab12:c2': { dismissed: 30 } }, serverDevice, 40, settingsKey));
    expect(await k.readStates(keys.open)).toEqual([all]);
    writeFileSync(join(dir, READ_DIR, mine.publicKey.toString('hex'), READ_FILE), readFileText({ 'comments:ab12:c2': { dismissed: 30 } }, serverDevice, 40, settingsKey));
    expect(await k.readStates(keys.open)).toEqual([]);
  });

  // 0661: what is sealed in it, signed by the computer that wrote it; what a server device writes there not taken.
  it('signs what it seals, signs again what was sealed before, and takes nothing a server device writes after (0661)', async () => {
    const folder = temp('kuraa-you-person-');
    const ada = await createPerson('Ada', join(folder, 'person.json'));
    const [mine, serverDevice] = [crypto.keyPair(), crypto.keyPair()];
    const k = new YouKeeper({
      keys: new PersonKeys(personFile()),
      dir: join(temp('kuraa-you-signed-'), 'you'),
      peers: () => ({ bootstrap: testnet.bootstrap as never, signing: mine, person: ada, lan: false }),
      types: standardTypes, timings: FAST, log: (m) => logged.push(m),
      said: { signing: async () => mine, mine: async () => new Set([mine.publicKey.toString('hex')]), person: join(folder, 'person.json') },
    });
    keepers.push(k);
    await k.start();
    const file = join(k.host!.host.dir, 'settings.json');
    const write = (key: string, value: unknown, at: number) => {
      const e = (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}) as Record<string, unknown>;
      e[key] = { value, at };
      writeFileSync(file, JSON.stringify(e));
    };
    // From before 0673 (or a server device's), unsigned: not taken, nor signed again as this computer's.
    write('credential:online/old', 'sealed-unsigned', 1000);
    write('email', 'eve@example.org', 1000);
    expect((await k.sealed())!.sealed).toEqual({});
    expect(await k.read()).toEqual({});
    await k.signAgain();
    expect(JSON.parse(readFileSync(file, 'utf8')).email).toEqual({ value: 'eve@example.org', at: 1000 });
    // The times your computers sign from, said: kept here, and in the store.
    const since = (await readSignedSince(join(folder, 'person.json')))!;
    expect(since).toBeGreaterThan(1000);
    expect(existsSync(join(folder, 'settings-signed.json'))).toBe(true);
    // Sealed here: signed, taken.
    await k.changeSealed({ sealed: { 'online/old': 'sealed-old', 'online/now': 'sealed-now' } });
    await k.changeServers({ ['ab'.repeat(32)]: 'sealed-server' });
    expect((await k.sealed())!.sealed).toEqual({ 'online/old': 'sealed-old', 'online/now': 'sealed-now' });
    expect(sealedServers(await k.servers())).toEqual({ ['ab'.repeat(32)]: 'sealed-server' });
    // Your settings themselves (0673): signed by this computer as it changes them.
    expect(await k.change({ email: 'ada@example.org', name: 'Ada', color: '#30a46c' })).toEqual({ email: 'ada@example.org', name: 'Ada', color: '#30a46c' });
    expect(JSON.parse(readFileSync(file, 'utf8')).name).toMatchObject({ value: 'Ada', by: mine.publicKey.toString('hex') });
    // What it took, kept beside its keys (0673), as your settings are read.
    await k.signAgain();
    expect(existsSync(join(folder, 'settings-taken.json'))).toBe(true);
    // A server device writes: unsigned, an old value put back, one taken out, one signed by its own key; your name and colour,
    // as PATCH /hub/api/you on a server device writes them for its page. None taken: what this computer took is (0673: a server device
    // writing over an entry with a later date no longer hides it).
    const later = Date.now() + 60_000;
    write('credential:online/old', 'sealed-before-that', later);
    write('credential:online/now', null, later);
    write(`server:${'ab'.repeat(32)}`, null, later);
    write('credential:online/theirs', { sealed: 'x', by: serverDevice.publicKey.toString('hex'), sig: crypto.sign(Buffer.from('anything'), serverDevice.secretKey).toString('hex') }, later);
    write('name', 'Mallory', later);
    write('color', null, later);
    expect(await k.sealed()).toMatchObject({ sealed: { 'online/old': 'sealed-old', 'online/now': 'sealed-now' }, out: [] });
    expect(sealedServers(await k.servers())).toEqual({ ['ab'.repeat(32)]: 'sealed-server' });
    // Your servers changed as they are now (1000 R5): given them as judged (the server device's removal not taken), and
    // what it gives written in the same turn, signed by this computer.
    let given: Awaited<ReturnType<typeof k.servers>> = null;
    await k.changeServersBy((now) => ((given = now), { ['cd'.repeat(32)]: 'sealed-other' }));
    expect(sealedServers(given)).toEqual({ ['ab'.repeat(32)]: 'sealed-server' });
    expect(sealedServers(await k.servers())).toEqual({ ['ab'.repeat(32)]: 'sealed-server', ['cd'.repeat(32)]: 'sealed-other' });
    expect(JSON.parse(readFileSync(file, 'utf8'))[`server:${'cd'.repeat(32)}`].value).toMatchObject({ sealed: 'sealed-other', by: mine.publicKey.toString('hex') });
    expect(await k.read()).toEqual({ email: 'ada@example.org', name: 'Ada', color: '#30a46c' });
    // A server device's new entries, unsigned, dated before the time, under names not yet used (0673): neither taken, nor signed
    // again as this computer's.
    write('credential:online/backdated', 'sealed-by-no-one', 1);
    write('nameInFiles', false, 1);
    expect((await k.sealed())!.sealed).not.toHaveProperty('online/backdated');
    expect(await k.read()).not.toHaveProperty('nameInFiles');
    await k.signAgain();
    const after = JSON.parse(readFileSync(file, 'utf8'));
    expect(after['credential:online/backdated'].value).toBe('sealed-by-no-one');
    expect(after.nameInFiles).toEqual({ value: false, at: 1 });
    expect((await k.sealed())!.sealed).not.toHaveProperty('online/backdated');
    expect(await k.read()).not.toHaveProperty('nameInFiles');
    // Nor is the time moved by the store: this computer keeps the earliest it saw.
    write('settings-signed', null, later);
    write('settings-all-signed', null, later);
    expect(await readSignedSince(join(folder, 'person.json'))).toBe(since);
    expect(await k.read()).toEqual({ email: 'ada@example.org', name: 'Ada', color: '#30a46c' });
  });
});

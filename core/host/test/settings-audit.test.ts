// What the audit of your settings found (1110), each on the real keeper of them (YouKeeper), or a hub's, and mended.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { standardTypes } from '@kuraa-writer/own-components/formats';
import type { YouStep } from '@kuraa-writer/core-routes';
import { HttpError } from '../src/base/errors.js';
import { newBoxKeys } from '../src/boxKey.js';
import { createPerson, readPerson } from '../src/peers/person.js';
import { PersonKeys } from '../src/peers/personKeys.js';
import { signKept, take, type Judge } from '../src/settingsTaken.js';
import { YouKeeper, type YouKeeperOptions } from '../src/youStore.js';
import { entriesText, mergeYouFile, readEntries, readYou, stepYou, type Kept } from '../src/you.js';
import { startHub, type RunningHub } from './kuraa-host.js';

const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 };
const dirs: string[] = [];
const keepers: YouKeeper[] = [];
const hubs: RunningHub[] = [];
afterEach(async () => {
  vi.restoreAllMocks();
  for (const k of keepers.splice(0)) await k.close().catch(() => undefined);
  for (const h of hubs.splice(0)) await h.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const temp = (p: string) => {
  const d = mkdtempSync(join(tmpdir(), p));
  dirs.push(d);
  return d;
};
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');

/** Ada's computer, its keys yours and gone as given; what it logged. */
async function computer(o: { mine?: Set<string>; cut?: Set<string>; more?: Partial<YouKeeperOptions>; dir?: string; folder?: string } = {}) {
  const folder = o.folder ?? temp('kuraa-audit-person-');
  const file = join(folder, 'person.json');
  const ada = (await readPerson(file).catch(() => null)) ?? (await createPerson('Ada', file));
  const signing = crypto.keyPair();
  const logged: string[] = [];
  const mine = o.mine ?? new Set<string>();
  mine.add(hex(signing));
  const cut = o.cut ?? new Set<string>();
  const k = new YouKeeper({
    keys: new PersonKeys(file), dir: o.dir ?? join(temp('kuraa-audit-you-'), 'you'),
    peers: () => ({ person: ada, signing, bootstrap: [] as never, lan: false }), types: standardTypes, timings: FAST, log: (m) => logged.push(m),
    said: { signing: async () => signing, mine: async () => new Set([...mine].filter((x) => !cut.has(x))), cut: async () => cut, person: file },
    ...o.more,
  });
  keepers.push(k);
  await k.start();
  const store = join(k.host!.host.dir, 'settings.json');
  const put = (name: string, e: Kept) => writeFileSync(store, entriesText({ ...readEntries(readFileSync(store, 'utf8')), [name]: e }));
  return { k, signing, logged, put, store, folder, ada };
}
const step = (path: string[], now: YouStep['now'], was?: YouStep['was']): YouStep => ({ path, now, ...(was === undefined ? {} : { was }) });

describe('the audit of your settings', () => {
  it('A: what is set here takes, though the store has the same from a device since signed out', async () => {
    const old = crypto.keyPair();
    const { k, put } = await computer({ mine: new Set([hex(old)]), cut: new Set([hex(old)]) });
    await k.change([step(['color'], '#30a46c')]);
    await k.signAgain();
    // The laptop's last change, heard of here only after it was signed out: passed over, as it should be.
    put('color', signKept('color', { value: '#e5484d', at: Date.now() + 5 }, old));
    expect((await k.read())!.color).toBe('#30a46c');
    // The same colour, chosen here.
    expect((await k.change([step(['color'], '#e5484d', '#30a46c')])).color).toBe('#e5484d');
  });

  it('A2: a component’s setting set here takes, though the store has the same from a device since signed out', async () => {
    const old = crypto.keyPair();
    const { k, put } = await computer({ mine: new Set([hex(old)]), cut: new Set([hex(old)]) });
    await k.change([step(['features', 'editor', 'smart'], true)]);
    await k.signAgain();
    put('feature:editor:smart', signKept('feature:editor:smart', { value: false, at: Date.now() + 5 }, old));
    expect((await k.read())!.features).toEqual({ editor: { smart: true } });
    expect((await k.change([step(['features', 'editor', 'smart'], false, true)])).features).toEqual({ editor: { smart: false } });
  });

  it('B: a list changed here is never signed with what a server wrote in it', async () => {
    const { k, put } = await computer();
    await k.change([step(['personFeatures', 'graph'], false)]);
    await k.signAgain();
    // A server that carries the store writes a list of its own, unsigned: not taken.
    put('personFeatures', { value: { graph: false, evil: true }, at: Date.now() + 5 });
    expect((await k.read())!.personFeatures).toEqual({ graph: false });
    expect((await k.change([step(['personFeatures', 'words'], true)])).personFeatures).toEqual({ graph: false, words: true });
  });

  it('C: two changes to one list at once on a server device both stay', async () => {
    const signing = crypto.keyPair();
    const { k } = await computer({ more: { said: undefined } });
    const o = (k as unknown as { o: { serverDevice?: unknown } }).o;
    o.serverDevice = { source: async () => null, signing: async () => signing };
    const both = Promise.all([k.change([step(['shortcuts', 'a'], 'Mod-1')]), k.change([step(['shortcuts', 'b'], 'Mod-2')])]);
    await both;
    expect((await k.read())!.shortcuts).toEqual({ a: 'Mod-1', b: 'Mod-2' });
  });

  it('D: what the store put aside had is filled in, though the copy waits for its history as it opens', async () => {
    const { k, logged } = await computer();
    const aside = temp('kuraa-audit-aside-');
    writeFileSync(join(aside, 'settings.json'), entriesText({ color: { value: '#30a46c', at: 1000 } }));
    const host = k.host!.host;
    // As a copy from a server of a sealed store opens (join.ts, sealedWait): nothing written till its history is here.
    const waits = vi.spyOn(host, 'requireWritable').mockImplementation(async () => {
      throw new HttpError(409, 'This workspace is still waiting for its history');
    });
    const taken = (k as unknown as { taken(aside: string): Promise<void> }).taken(aside);
    await taken;
    expect((await k.read())!.color).toBeUndefined();
    expect(logged.filter((l) => l.includes('not filled in yet'))).toHaveLength(1);
    expect(existsSync(`${host.dir}.filling.json`)).toBe(true);
    // Its history here, which moves the store's refs.
    waits.mockRestore();
    await k.change([step(['name'], 'Ada')]);
    await vi.waitFor(async () => expect(await k.read()).toMatchObject({ name: 'Ada', color: '#30a46c' }), 10_000);
    await vi.waitFor(() => expect(existsSync(`${host.dir}.filling.json`)).toBe(false), 10_000);
  });

  it('D2: your own themes and backups in the store put aside are brought over too', async () => {
    const one = await computer();
    const backup = { workspace: 'ab'.repeat(16), name: 'online-notes', backup: { kind: 'sync-git.git', url: 'https://example.org/ada/notes.git' } };
    await one.k.change([step(['color'], '#30a46c')]);
    await one.k.saveTheme('own-1', { label: 'Mine', dark: { bg: '#101010' } }, []);
    await one.k.changeBackups([backup]);
    const dir = one.k.host!.host.dir;
    await one.k.close();
    const two = await computer();
    await (two.k as unknown as { taken(aside: string): Promise<void> }).taken(dir);
    expect({ color: (await two.k.read())!.color, themes: (await two.k.themes())!.map((t) => t.id), backups: (await two.k.backups())!.map((b) => b.name) })
      .toEqual({ color: '#30a46c', themes: ['own-1'], backups: ['online-notes'] });
  });

  it('D3: what was put aside and not filled in as Kuraa stopped is filled in as it opens again', async () => {
    const one = await computer();
    const dir = one.k.host!.host.dir;
    await one.k.close();
    const aside = temp('kuraa-audit-aside-');
    writeFileSync(join(aside, 'settings.json'), entriesText({ color: { value: '#30a46c', at: 1000 } }));
    writeFileSync(`${dir}.filling.json`, JSON.stringify([aside, `${aside}-gone`]));
    const again = await computer({ dir, folder: one.folder, mine: new Set([hex(one.signing)]) });
    expect((await again.k.read())!.color).toBe('#30a46c');
    expect(existsSync(`${dir}.filling.json`)).toBe(false);
  });

  it('E: a change written and not committed, as Kuraa was stopped, is committed as it opens again', async () => {
    const one = await computer();
    await one.k.change([step(['color'], '#30a46c')]);
    const dir = one.k.host!.host.dir;
    await one.k.close();
    const e = readEntries(readFileSync(one.store, 'utf8'));
    writeFileSync(one.store, entriesText({ ...e, name: signKept('name', { value: 'Ada', at: Date.now() }, one.signing) }));
    const again = await computer({ dir, folder: one.folder, mine: new Set([hex(one.signing)]) });
    expect(await again.k.read()).toMatchObject({ name: 'Ada', color: '#30a46c' });
    await vi.waitFor(() => expect(execFileSync('git', ['status', '--porcelain'], { cwd: dir }).toString()).toBe(''), 10_000);
  });

  it('G: two devices behind a third’s clock, each setting one thing apart, show the same once they meet', () => {
    // As which of the two is taken goes by their keys, too: several.
    for (let i = 0; i < 20; i++) {
    const [laptop, phone, tablet] = [crypto.keyPair(), crypto.keyPair(), crypto.keyPair()];
    const mine = new Set([laptop, phone, tablet].map(hex));
    const now = 1_800_000_000_000;
    // The laptop's clock is an hour ahead: what it set is dated so.
    const first = entriesText({ name: signKept('name', { value: 'Ada', at: now + 3_600_000 }, laptop) });
    const set = (value: string, by: typeof laptop, at: number) => {
      const e = readEntries(stepYou(first, [step(['name'], value, 'Ada')], at));
      return entriesText({ name: signKept('name', { value: e.name!.value, at: e.name!.at }, by) });
    };
    // Minutes apart, on the phone and on the tablet, neither having heard of the other's.
    const [p, t] = [set('Ada L.', phone, now + 60_000), set('Ada Lovelace', tablet, now + 600_000)];
    const merged = mergeYouFile('', p, t).text;
    const shows = (me: typeof laptop, had: string) => {
      const j: Judge = { me: hex(me), mine, gone: new Set() };
      return readYou(entriesText(take(merged, take(had, {}, j).kept, j).entries)).name;
    };
    expect([shows(phone, p), shows(tablet, t), shows(laptop, first)]).toEqual(Array(3).fill(readYou(merged).name));
    }
  });

  it('F: what your other devices set is shown while syncing starts again (signed in again)', async () => {
    const home = temp('kuraa-audit-hub-');
    const before = process.env.KURAA_PERSON;
    process.env.KURAA_PERSON = join(home, 'person.json');
    try {
      const ada = await createPerson('Ada', process.env.KURAA_PERSON);
      const h = await startHub({ defaultRoot: join(home, 'workspaces'), registry: join(home, 'workspaces.json'), you: { dir: join(home, 'you') }, hosts: { timings: FAST }, peers: { bootstrap: [] as never, lan: false } });
      hubs.push(h);
      const you = async () => {
        const r = await fetch(`${h.url}/hub/api/you`, { headers: { authorization: `Bearer ${h.token}` } });
        return { status: r.status, settings: ((await r.json()) as { settings?: Record<string, unknown> }).settings };
      };
      await vi.waitFor(async () => expect((await you()).status).toBe(200), 20_000);
      // Her desk, vouched for by her identity, set a colour.
      const desk = crypto.keyPair();
      const hub = h.hub as unknown as { you: YouKeeper; person: { personScope: { comeBack(): Promise<void> } } };
      const host = hub.you.host!.host;
      await vi.waitFor(() => expect(readFileSync(join(host.dir, 'settings.json'), 'utf8')).toContain('settings-all-signed'), 10_000);
      await host.peers!.node.identity.vouch(ada, desk, { box: hex(newBoxKeys()) });
      await vi.waitFor(async () => expect((await host.peers!.node.identity.people()).flatMap((p) => p.keys)).toContain(hex(desk)), 10_000);
      const store = join(host.dir, 'settings.json');
      // In the store's own turn, beside what the hub writes as it opens.
      await host.serial(async (turn) => {
        const e = readEntries(readFileSync(store, 'utf8'));
        writeFileSync(store, entriesText({ ...e, color: signKept('color', { value: '#30a46c', at: Date.now() }, desk) }));
        await host.commitPaths(turn, ['settings.json'], 'The desk sets a colour');
      });
      expect(await you()).toEqual({ status: 200, settings: expect.objectContaining({ color: '#30a46c' }) as unknown });
      const seen: unknown[] = [];
      let done = false;
      // Your pages told of a change since: the only word on which one that asked meanwhile asks again.
      const told = vi.spyOn((hub.you as unknown as { o: { changed(): void } }).o, 'changed');
      const began = Date.now();
      let last = 0;
      const back = hub.person.personScope.comeBack().finally(() => (done = true));
      while (!done) {
        const a = await you();
        if (a.status === 200) seen.push(a.settings?.color ?? 'none');
        if (a.settings && !a.settings.color) last = Date.now() - began;
      }
      await back;
      const over = Date.now();
      while (Date.now() - over < 5000) {
        const a = await you();
        if (a.settings && !a.settings.color) last = Date.now() - began;
        await new Promise((r) => setTimeout(r, 20));
      }
      expect((await you()).settings).toMatchObject({ color: '#30a46c' });
      expect({ seen: [...new Set(seen)], last, told: told.mock.calls.length > 0 }).toEqual({ seen: ['#30a46c'], last: 0, told: true });
    } finally {
      if (before === undefined) delete process.env.KURAA_PERSON;
      else process.env.KURAA_PERSON = before;
    }
  });
});

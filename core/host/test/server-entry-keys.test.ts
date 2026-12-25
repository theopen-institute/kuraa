// A server's entry in your settings, a key for each field (1000 R5): two computers of one person, each with its own copy
// of their settings, change different things of one server's entry while apart; the copies merged, both ways round, keep
// both. A server removed takes its keys with it, and what is written late of it neither brings it back nor counts in a
// pairing made after. An entry from before, all in one value, is read as it was. The server's answers are given here.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import type { AddAnswer } from '../src/serverAdmin.js';
import type { Person } from '../src/peers/person.js';
import { PersonKeys } from '../src/peers/personKeys.js';
import { serverLine } from '../src/peers/serverLine.js';

const answers: AddAnswer[] = [];
vi.mock('../src/peers/serverAdd.js', async (original) => {
  const real = await original<typeof import('../src/peers/serverAdd.js')>();
  return {
    ...real,
    holdDht: async () => async () => undefined,
    askServer: async () => {
      const a = answers.shift();
      if (!a) throw new Error('No answer given');
      if (a.t === 'refused') throw new real.ServerAskError(`The server refused: ${a.message}`, 'refused', a.code);
      return a;
    },
  };
});

const { YourServers } = await import('../src/yourServers.js');
const { openServers } = await import('../src/serverEntry.js');
const { ensureSealKey, keepSealKey, seal } = await import('../src/sealing.js');
const { changeServers, entriesText, mergeYouFile, readServerEntries, serverSetting } = await import('../src/you.js');
const { signer } = await import('../src/settingsSigned.js');
const { take } = await import('../src/settingsTaken.js');

const dirs: string[] = [];
afterEach(() => {
  vi.useRealTimers();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  answers.length = 0;
});

const KEY = 'ab'.repeat(32);
const AT = 'cd'.repeat(32);
const AT2 = 'ce'.repeat(32);
const LINE = { name: 'Ours', key: KEY, at: AT };
const WS = (n: number) => n.toString(16).padStart(32, '0');

/** Two computers of Ada's, the desk and the laptop: a settings key of theirs both, a signing key each, a copy of her settings each. */
async function two() {
  vi.useFakeTimers({ toFake: ['Date'], now: 1_000_000 });
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-server-entry-'));
  dirs.push(dir);
  const signing = [crypto.keyPair(), crypto.keyPair()] as const;
  const mine = new Set(signing.map((s) => s.publicKey.toString('hex')));
  const ada = { name: 'Ada', id: 'ee'.repeat(32), publicKey: Buffer.alloc(32), secretKey: Buffer.alloc(64, 1) } as unknown as Person;
  const key = await ensureSealKey(join(dir, 'desk.json'));
  await keepSealKey(key.toString('hex'), join(dir, 'laptop.json'));
  const computer = (name: string, keyPair: (typeof signing)[number]) => {
    const c = { text: '' };
    /** As this computer takes its copy: only what a computer of hers signed. */
    const taken = () => readServerEntries(entriesText(take(c.text, {}, { me: keyPair.publicKey.toString('hex'), mine, gone: null }).entries));
    const change = (v: Parameters<typeof changeServers>[1]) => {
      c.text = changeServers(c.text, v, Date.now(), signer(keyPair));
    };
    const store = {
      servers: async () => taken(),
      /** As anything may write her copy, signed by this computer. */
      changeServers: async (v: Parameters<typeof changeServers>[1]) => change(v),
      changeServersBy: async (fn: (s: ReturnType<typeof taken>) => Parameters<typeof changeServers>[1]) => change(fn(taken())),
    };
    const servers = new YourServers({
      store: () => store, person: async () => ada, keys: new PersonKeys(join(dir, `${name}.json`)), bootstrap: () => undefined, log: () => undefined,
      redeem: async () => serverLine({ ...LINE, claim: 'A'.repeat(43) }),
    });
    return Object.assign(c, {
      servers, store, file: join(dir, `${name}.json`),
      /** Paired by its words, the server giving `role`. */
      pair: async (role: 'owner' | 'admin' = 'owner') => {
        answers.push({ t: 'claimed', role } as AddAnswer);
        return servers.pair('words');
      },
      /** Its people asked: the role it says. */
      heard: async (role: 'owner' | 'admin' | null, called?: string) => {
        answers.push({ t: 'people', owner: null, admins: [], you: role, ...(called ? { name: called } : {}) } as AddAnswer);
        await servers.people(KEY, { fresh: true });
      },
      remove: async () => {
        answers.push({ t: 'removed' } as unknown as AddAnswer);
        return servers.remove(KEY);
      },
    });
  };
  const desk = computer('desk', signing[0]);
  const laptop = computer('laptop', signing[1]);
  return {
    desk, laptop, key, signing,
    /** Both copies synced: merged both ways round, which come out the same. */
    sync: () => {
      const [a, b] = [mergeYouFile('', desk.text, laptop.text).text, mergeYouFile('', laptop.text, desk.text).text];
      expect(a).toBe(b);
      desk.text = a;
      laptop.text = a;
    },
    later: (ms = 1000) => void vi.setSystemTime(Date.now() + ms),
  };
}

describe('two computers changing one server’s entry while apart (1000 R5)', () => {
  it('keep what each changed: a role, a name, the marks of the server keeping your identity, a device, new workspaces', async () => {
    const { desk, laptop, sync, later } = await two();
    await desk.pair('owner');
    sync();
    later();
    // Apart: the desk hears its new name and that Ada is an admin now, and hands it a workspace.
    await desk.heard('admin', 'Ours, renamed');
    await desk.servers.markHanded(KEY, WS(1));
    await desk.servers.keepDevice(LINE);
    later();
    // The laptop finds it keeps her identity and workspaces, and what it gives; and she unticks New workspaces.
    await laptop.servers.keepAccount({ ...LINE, at: AT2 }, true);
    await laptop.servers.setKept(KEY, [WS(7)]);
    await laptop.servers.setSets(KEY, { components: { words: { on: true, fixed: true } } });
    await laptop.servers.set(KEY, { newWorkspaces: false });
    sync();
    for (const c of [desk, laptop]) {
      expect(await c.servers.accountServer()).toMatchObject({
        name: 'Ours, renamed', at: AT2, role: 'admin', account: true, keeps: true, device: true, newWorkspaces: false,
        handed: [WS(1)], kept: [WS(7)], sets: { components: { words: { on: true, fixed: true } } },
      });
    }
  });

  it('keep both of two workspaces handed to it, and joined from it, at once', async () => {
    const { desk, laptop, sync, later } = await two();
    await desk.servers.keepAccount(LINE, true);
    sync();
    later();
    await desk.servers.markHanded(KEY, WS(1));
    await desk.servers.markJoined(KEY, WS(3));
    await laptop.servers.markHanded(KEY, WS(2));
    await laptop.servers.markJoined(KEY, WS(4));
    sync();
    for (const c of [desk, laptop]) {
      const s = (await c.servers.accountServer())!;
      expect([...s.handed!].sort()).toEqual([WS(1), WS(2)]);
      expect([...s.joined!].sort()).toEqual([WS(3), WS(4)]);
    }
  });

  it('keep what each marked where both first kept it at once', async () => {
    const { desk, laptop, sync, later } = await two();
    // Each of her computers finds, by itself, that it keeps her identity; the desk hands it a workspace before they sync.
    await desk.servers.keepAccount(LINE, true);
    await desk.servers.markHanded(KEY, WS(1));
    later();
    await laptop.pair('admin');
    sync();
    for (const c of [desk, laptop]) {
      expect(await c.servers.accountServer()).toMatchObject({ account: true, keeps: true, role: 'admin', newWorkspaces: true, handed: [WS(1)] });
    }
  });

  it('remembers every workspace handed to it, however many', async () => {
    const { desk } = await two();
    await desk.servers.keepAccount(LINE, true);
    for (let i = 0; i < 300; i++) await desk.servers.markHanded(KEY, WS(i));
    expect((await desk.servers.accountServer())!.handed).toHaveLength(300);
  });

  it('keeps that a server is to be looked at since a recovery, and the role another computer heard meanwhile', async () => {
    const { desk, laptop, sync, later } = await two();
    await desk.pair('owner');
    sync();
    later();
    answers.push({ t: 'people', owner: null, admins: [], you: 'owner' } as AddAnswer);
    await desk.servers.tellAll();
    later();
    answers.push({ t: 'people', owner: null, admins: [], you: 'admin' } as AddAnswer);
    await laptop.servers.status(KEY);
    sync();
    for (const c of [desk, laptop]) expect(await c.servers.list()).toMatchObject([{ role: 'admin', recovered: true }]);
  });
});

describe('how a server stands (0520)', () => {
  it('is asked where it takes reports though it has just answered something else (1026)', async () => {
    const { desk } = await two();
    await desk.pair('owner');
    // Handed a link a moment ago: heard from, but not asked who its people are, which says where it takes reports.
    answers.push({ t: 'joining' } as AddAnswer);
    await desk.servers.give(KEY, 'a link', 'desk');
    const people = { t: 'people', owner: null, admins: [], you: 'owner', reports: 'https://kuraa.example.org' } as AddAnswer;
    answers.push(people);
    expect(await desk.servers.status(KEY)).toMatchObject({ reached: true, reports: 'https://kuraa.example.org' });
    // And within the minute said again without asking.
    expect(await desk.servers.status(KEY)).toMatchObject({ reached: true, reports: 'https://kuraa.example.org' });
  });
});

describe('a server removed (1000 R5)', () => {
  it('takes its keys with it, and does not come back by what a computer that was off writes of it late', async () => {
    const { desk, laptop, sync, later } = await two();
    await desk.pair('owner');
    await desk.servers.keepDevice(LINE);
    await desk.servers.markHanded(KEY, WS(1));
    sync();
    later();
    await desk.remove();
    // Every key of it null, but for what says it is removed.
    const left = Object.entries(readServerEntries(desk.text)).filter(([, e]) => e.sealed !== null).map(([name]) => name);
    expect(left).toEqual([`${KEY}/off`]);
    later();
    // The laptop, not having heard: its role, its name, where it is reached, a workspace handed, all later than that.
    await laptop.heard('admin', 'Ours, renamed');
    await laptop.servers.keepAccount({ ...LINE, at: AT2 }, true);
    await laptop.servers.markHanded(KEY, WS(2));
    await laptop.servers.set(KEY, { newWorkspaces: false });
    sync();
    for (const c of [desk, laptop]) {
      expect(await c.servers.list()).toEqual([]);
      expect(await c.servers.accountServer()).toBeNull();
      // Nor by anything written of it from here on.
      await c.servers.markHanded(KEY, WS(3));
      expect(await c.servers.list()).toEqual([]);
    }
  });

  it('paired again is paired afresh: nothing written late of the pairing before counts in it, nor over it', async () => {
    const { desk, laptop, sync, later } = await two();
    await desk.pair('owner');
    await desk.servers.markHanded(KEY, WS(1));
    sync();
    later();
    await desk.remove();
    later();
    await desk.pair('admin');
    later();
    // The laptop, off since before it was removed, writes of the pairing it knows, later than the new one.
    await laptop.heard('owner', 'Late');
    await laptop.servers.keepAccount(LINE, true);
    await laptop.servers.markHanded(KEY, WS(2));
    sync();
    for (const c of [desk, laptop]) {
      expect(await c.servers.list()).toEqual([{ key: KEY, name: 'Ours', newWorkspaces: true, role: 'admin', recovered: false, account: false, keeps: false }]);
      // Handed what the server keeping her identity is handed, from none.
      await c.servers.keepAccount(LINE, true);
      expect((await c.servers.accountServer())!.handed).toBeUndefined();
    }
  });

  it('stays where another computer paired it again after, not having heard it was removed; and does not where before', async () => {
    const { desk, laptop, key, sync, later } = await two();
    await desk.pair('owner');
    await desk.servers.markHanded(KEY, WS(1));
    sync();
    later();
    await desk.remove();
    later();
    await laptop.pair('admin');
    sync();
    // As the laptop knew it when it was paired there: New workspaces ticked, and what it was handed not handed again.
    for (const c of [desk, laptop]) {
      expect(await c.servers.list()).toMatchObject([{ role: 'admin', newWorkspaces: true }]);
      expect(openServers([key], readServerEntries(c.text))[0]!.handed).toEqual([WS(1)]);
    }
    // The other way: paired again on the laptop first, removed on the desk after.
    later();
    await laptop.pair('owner');
    later();
    await desk.remove();
    sync();
    for (const c of [desk, laptop]) expect(await c.servers.list()).toEqual([]);
  });

  it('is removed on both where both remove it at once, and can be paired again by a computer whose clock is behind', async () => {
    const { desk, laptop, sync, later } = await two();
    await desk.pair('owner');
    sync();
    later();
    await desk.remove();
    later();
    await laptop.remove();
    sync();
    for (const c of [desk, laptop]) expect(await c.servers.list()).toEqual([]);
    later(-600_000);
    await desk.pair('admin');
    sync();
    for (const c of [desk, laptop]) expect(await c.servers.list()).toMatchObject([{ role: 'admin' }]);
  });
});

describe('an entry from before, all in one value (1000 R5)', () => {
  const OLD = { ...LINE, newWorkspaces: true, paired: 500, role: 'owner', account: true, keeps: true, device: true, handed: [WS(1)], joined: [WS(2)], kept: [WS(3)], recovered: 700, sets: { components: { words: { on: true, fixed: false } } } };
  /** Both computers with such an entry, signed by the desk. */
  const both = async (old: Record<string, unknown> | null = OLD) => {
    const x = await two();
    x.desk.text = changeServers('', { [KEY]: 'x' }, 800, signer(x.signing[0]));
    x.desk.text = changeServers(x.desk.text, { [KEY]: old && seal(x.key, old, serverSetting(KEY)) }, 900, signer(x.signing[0]));
    x.laptop.text = x.desk.text;
    return x;
  };

  it('is read as it was, nothing written for it; a field changed since counts over it, whichever computer changed it', async () => {
    const { desk, laptop, sync, later } = await both();
    const before = desk.text;
    expect(await desk.servers.accountServer()).toEqual(OLD);
    expect(desk.text).toBe(before);
    await desk.heard('admin');
    await desk.servers.markHanded(KEY, WS(4));
    later();
    await laptop.servers.markHanded(KEY, WS(5));
    await laptop.servers.setSets(KEY, null);
    await laptop.servers.setKept(KEY, []);
    sync();
    const { recovered: _, sets: _s, kept: _k, ...rest } = OLD;
    void [_, _s, _k];
    for (const c of [desk, laptop]) expect(await c.servers.accountServer()).toEqual({ ...rest, role: 'admin', handed: [WS(1), WS(4), WS(5)] });
    // It no longer keeps her identity: said over the entry, which still holds it.
    await desk.servers.notAccount(KEY);
    sync();
    expect(await laptop.servers.accountServer()).toBeNull();
    expect(await laptop.servers.list()).toMatchObject([{ role: 'admin', account: false, keeps: false }]);
  });

  it('paired again keeps what it held, and what another computer changes of it meanwhile', async () => {
    const { desk, laptop, sync, later } = await both();
    // The laptop, just before it is paired again on the desk: said later than what the entry held, so it counts.
    await laptop.servers.markHanded(KEY, WS(6));
    await laptop.servers.set(KEY, { newWorkspaces: false });
    await laptop.servers.setKept(KEY, [WS(7)]);
    later();
    await desk.pair('admin');
    sync();
    for (const c of [desk, laptop]) {
      expect(await c.servers.accountServer()).toMatchObject({ role: 'admin', keeps: true, device: true, newWorkspaces: false, joined: [WS(2)], kept: [WS(7)], handed: expect.arrayContaining([WS(1), WS(6)]) as string[] });
      expect((await c.servers.list())![0]!.recovered).toBe(false);
    }
  });

  it('removed before, by a Kuraa from then, and paired again: what was written of it late does not count', async () => {
    const { desk, laptop, sync, later } = await both();
    await laptop.servers.markHanded(KEY, WS(6));
    // Removed on the desk while it still ran that Kuraa: its entry null, and no more said.
    later();
    await desk.store.changeServers({ [KEY]: null });
    sync();
    expect(await laptop.servers.list()).toEqual([]);
    later();
    await desk.pair('owner');
    sync();
    for (const c of [desk, laptop]) {
      expect(await c.servers.list()).toMatchObject([{ role: 'owner', account: false }]);
      await c.servers.keepAccount(LINE, true);
      expect((await c.servers.accountServer())!.handed).toBeUndefined();
    }
  });
});

describe('the settings key made anew (1000 R5, 0454)', () => {
  it('seals every key of a server again, over nothing another computer changed meanwhile', async () => {
    const { desk, laptop, sync, later } = await two();
    await desk.servers.keepAccount(LINE, true);
    await desk.servers.markHanded(KEY, WS(1));
    await desk.servers.set(KEY, { newWorkspaces: false });
    sync();
    later();
    // The laptop ticks New workspaces and hands a workspace; the desk, after, seals all of it with the new key.
    await laptop.servers.set(KEY, { newWorkspaces: true });
    await laptop.servers.markHanded(KEY, WS(2));
    later();
    const { newSealKey, readSealKey } = await import('../src/sealing.js');
    const anew = await newSealKey(desk.file);
    expect(await readSealKey(desk.file)).toEqual(anew);
    await desk.servers.reseal();
    await keepSealKey(anew.toString('hex'), laptop.file);
    sync();
    await laptop.servers.reseal();
    sync();
    for (const c of [desk, laptop]) {
      expect(await c.servers.accountServer()).toMatchObject({ keeps: true, newWorkspaces: true, handed: [WS(1), WS(2)] });
      // A computer that has the new key alone reads all of it.
      expect(openServers([anew], readServerEntries(c.text))).toEqual([await c.servers.accountServer()]);
    }
  });
});

describe('any changes on two computers, synced at any time (1000 R5)', () => {
  /** Numbers from a seed, the same each run. */
  const random = (seed: number) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  it('lose no change of a server that stays, and list it exactly where it was paired after it was last removed', async () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { desk, laptop, key, sync, later } = await two();
      const next = random(seed);
      const pick = (n: number) => Math.floor(next() * n);
      const removes = seed % 2 === 0;
      await desk.pair('owner');
      sync();
      /** What counts: each field's last change, the workspaces ever handed, and whether it was paired or removed last. */
      const now = { role: 'owner', new: true, name: 'Ours', on: true, handed: new Set<string>() };
      for (let i = 0; i < 25; i++) {
        later(1 + pick(50));
        const c = pick(2) ? desk : laptop;
        const listed = !!(await c.servers.list())!.length;
        const act = pick(removes ? 7 : 6);
        if (act === 0) sync();
        else if (act === 6 && listed) {
          await c.remove();
          now.on = false;
        } else if (act === 5) {
          now.role = pick(2) ? 'owner' : 'admin';
          await c.pair(now.role as 'owner');
          now.name = 'Ours';
          now.on = true;
        } else if (listed && act === 1) {
          now.role = pick(2) ? 'owner' : 'admin';
          await c.heard(now.role as 'owner');
        } else if (listed && act === 2) {
          now.new = !!pick(2);
          // Said though it says so already there: the other computer may have said otherwise meanwhile, earlier.
          if ((await c.servers.list())![0]!.newWorkspaces !== now.new) await c.servers.set(KEY, { newWorkspaces: now.new });
          else now.new = (await c.servers.set(KEY, { newWorkspaces: !now.new })).newWorkspaces;
        } else if (listed && act === 3) {
          const w = WS(pick(1000));
          await c.servers.markHanded(KEY, w);
          now.handed.add(w);
        } else if (listed && act === 4) {
          now.name = `Ours ${i}`;
          await c.heard((await c.servers.list())![0]!.role, now.name);
        }
      }
      sync();
      for (const c of [desk, laptop]) {
        const list = (await c.servers.list())!;
        expect([seed, list.length]).toEqual([seed, now.on ? 1 : 0]);
        if (removes) continue;
        const s = openServers([key], readServerEntries(c.text))[0]!;
        expect([seed, s.newWorkspaces, s.name, [...(s.handed ?? [])].sort()]).toEqual([seed, now.new, now.name, [...now.handed].sort()]);
      }
      expect(await desk.servers.list()).toEqual(await laptop.servers.list());
    }
  });
});

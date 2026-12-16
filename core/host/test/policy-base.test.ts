// A workspace's base (0504, policyBase.ts): devices' entries in one order, settled by the indexers the order itself
// names, through the module as the policy will use it. What 0504's spike found of Autobase holds through it: one
// indexer settles alone; of three, one lost, the other two settle on and a new one joins them; of two, one lost,
// settling stops; a dropped device's entries made apart never count; and it replicates over a link's own connection,
// beside the link's channels.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { duplexPair } from 'node:stream';
import NoiseSecretStream from '@hyperswarm/secret-stream';
import type { SwarmConnection } from 'hyperswarm';
import { PolicyBase, oddIndexers, type BaseEntry, type MembersRule } from '../src/peers/policyBase.js';
import { PeerLink, type ControlMessage } from '../src/peers/link.js';
import { BaseKeeper } from '../src/peers/baseKeeper.js';

const SECRET = 'the workspace secret, as step 3 will give it';
const dirs: string[] = [];
const open: PolicyBase[] = [];
const parting: (() => void)[] = [];

afterEach(async () => {
  for (const p of parting.splice(0)) p();
  for (const b of open.splice(0)) await b.close();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** A fake rule over plain entries: the first entry's writer, then `{ add, indexer? }` and `{ drop }`. */
const rule = (pick: (candidates: string[]) => string[] = oddIndexers): MembersRule => (order) => {
  const writers: string[] = [];
  const candidates: string[] = [];
  order.forEach(({ entry, writer }, i) => {
    if (i === 0) {
      writers.push(writer);
      candidates.push(writer);
    }
    if (typeof entry.add === 'string') {
      writers.push(entry.add);
      if (entry.indexer) candidates.push(entry.add);
    }
    if (typeof entry.drop === 'string') {
      writers.splice(writers.indexOf(entry.drop) >>> 0, 1);
      if (candidates.includes(entry.drop)) candidates.splice(candidates.indexOf(entry.drop), 1);
    }
  });
  return { writers, indexers: pick(candidates) };
};

async function device(o: { bootstrap?: string | null; dir?: string; members?: MembersRule; key?: string } = {}): Promise<PolicyBase> {
  const dir = o.dir ?? mkdtempSync(join(tmpdir(), 'kuraa-base-'));
  if (!o.dir) dirs.push(dir);
  const b = await PolicyBase.open(dir, { bootstrap: o.bootstrap ?? null, encryptionKey: o.key ?? SECRET, members: o.members ?? rule(), ackInterval: 0 });
  open.push(b);
  return b;
}

/** Two devices replicating until parted. */
function meet(a: PolicyBase, b: PolicyBase): () => void {
  const s1 = a.replicate(true);
  const s2 = b.replicate(false);
  s1.pipe(s2).pipe(s1);
  s1.on('error', () => undefined);
  s2.on('error', () => undefined);
  const part = () => {
    s1.destroy();
    s2.destroy();
  };
  parting.push(part);
  return part;
}

/**
 * Rounds of taking in and signing among the devices given, as the spike's. Every device asked to sign: one named an
 * indexer is not one until it has signed (or written), as every writer's timer asks it to (ackInterval).
 */
async function rounds(devices: PolicyBase[], n = 8): Promise<void> {
  for (let i = 0; i < n; i++) {
    for (const d of devices) await d.update();
    for (const d of devices) await d.ack();
    await new Promise((r) => setTimeout(r, 30));
  }
  for (const d of devices) await d.update();
}

/** How much longer to wait on a slow computer (KURAA_TEST_SLOW=2: twice as long). */
const SLOW = Number(process.env.KURAA_TEST_SLOW ?? 1) || 1;

/**
 * Rounds until `cond` holds: how many it takes depends on how soon each device's blocks reach the others over their
 * streams, which no number of rounds bounds on a busy runner. Only the time is limited.
 */
async function roundsUntil(devices: PolicyBase[], cond: () => boolean | Promise<boolean>, what: string, ms = 10_000): Promise<void> {
  const end = Date.now() + ms * SLOW;
  for (;;) {
    await rounds(devices, 1);
    if (await cond()) return;
    if (Date.now() > end) throw new Error(`Timed out waiting for ${what}`);
  }
}

const said = async (b: PolicyBase) => (await b.order()).map((i) => (i.entry as BaseEntry).op ?? (i.entry.add ? 'add' : 'drop'));

describe('a workspace’s base (0504)', () => {
  it('one indexer, a phone writing: the laptop settles alone, the phone’s once they meet; the phone dropped and apart counts for nothing', async () => {
    const laptop = await device();
    const phone = await device({ bootstrap: laptop.key });
    await laptop.append({ op: 'genesis' });
    expect(laptop.isIndexer).toBe(true);
    await laptop.append({ add: phone.writerKey });
    await rounds([laptop]);
    expect(laptop.settled).toBe(2);

    const part = meet(laptop, phone);
    await rounds([laptop, phone]);
    expect(phone.writable).toBe(true);
    expect(phone.isIndexer).toBe(false);
    await phone.append({ op: 'phone: grant bo' });
    await rounds([laptop, phone]);
    expect(await said(laptop)).toEqual(['genesis', 'add', 'phone: grant bo']);
    expect(laptop.settled).toBe(3);
    expect(phone.settled).toBe(3);

    // Lost, and dropped: nothing changes for the laptop; what the phone makes apart never counts.
    part();
    await laptop.append({ drop: phone.writerKey });
    await laptop.append({ op: 'laptop alone' });
    await rounds([laptop]);
    expect(laptop.settled).toBe(5);
    await phone.append({ op: 'phone apart, after its drop' });
    meet(laptop, phone);
    await rounds([laptop, phone]);
    expect(await said(laptop)).toEqual(['genesis', 'add', 'phone: grant bo', 'drop', 'laptop alone']);
    expect(await said(phone)).toEqual(await said(laptop));
    expect(phone.writable).toBe(false);
  });

  it('three indexers, one lost: the other two settle on, its drop with it, and a new one joins them', async () => {
    const laptop = await device();
    const phone = await device({ bootstrap: laptop.key });
    const tablet = await device({ bootstrap: laptop.key });
    await laptop.append({ op: 'genesis' });
    await laptop.append({ add: phone.writerKey, indexer: true });
    // Two to choose from: still one indexer.
    await rounds([laptop]);
    expect(laptop.isIndexer).toBe(true);
    await laptop.append({ add: tablet.writerKey, indexer: true });
    meet(laptop, phone);
    meet(laptop, tablet);
    const pt = meet(phone, tablet);
    const all = [laptop, phone, tablet];
    await roundsUntil(all, () => all.every((d) => d.isIndexer) && laptop.settled === laptop.length, 'three indexers, all settled');
    expect([laptop.isIndexer, phone.isIndexer, tablet.isIndexer]).toEqual([true, true, true]);
    const together = laptop.settled;
    expect(together).toBe(laptop.length);

    // The phone lost (parted from both).
    parting.splice(0, 1)[0]!();
    pt();
    await laptop.append({ op: 'phone away' });
    await laptop.append({ drop: phone.writerKey });
    // Timed out once on CI (20 s) and twice in 25 under load here (10 s): slow, or stuck with the tablet's acknowledgement
    // passed over? Given longer, and where it still times out, how each stood, and whether the tablet writing frees it.
    const stood = (d: PolicyBase) => ({ indexer: d.isIndexer, settled: d.settled, of: d.length, wrote: d.wrote, settlers: d.settlers.map((k) => k.slice(0, 6)) });
    await roundsUntil([laptop, tablet], () => laptop.settled === laptop.length, 'the two settle on, the drop with it', 20_000).catch(async (e: Error) => {
      const was = { laptop: stood(laptop), tablet: stood(tablet), phone: phone.writerKey.slice(0, 6) };
      await tablet.nudge();
      const freed = await roundsUntil([laptop, tablet], () => laptop.settled === laptop.length, 'a nudge', 5_000).then(() => true, () => false);
      throw new Error(`${e.message}: ${JSON.stringify(was)}; the tablet writing ${freed ? 'freed it' : 'did not free it'}`);
    });
    expect(laptop.settled).toBe(laptop.length);
    expect(laptop.settled).toBeGreaterThan(together);

    const phone2 = await device({ bootstrap: laptop.key });
    await laptop.append({ add: phone2.writerKey, indexer: true });
    meet(laptop, phone2);
    meet(tablet, phone2);
    const now = [laptop, tablet, phone2];
    await roundsUntil(now, () => phone2.writable, 'the new phone a writer');
    expect(phone2.writable).toBe(true);
    // Named an indexer with the tablet, which was one before, the new phone is one once it has written (Autobase 7.28:
    // its acknowledgement alone is sometimes passed over, 0504's to know).
    await phone2.append({ op: 'new phone' });
    const same = async () => JSON.stringify(await said(phone2)) === JSON.stringify(await said(laptop));
    await roundsUntil(now, async () => now.every((d) => d.isIndexer) && laptop.settled === laptop.length && (await same()), 'the new phone an indexer, all settled, the same order on it');
    expect([laptop.isIndexer, tablet.isIndexer, phone2.isIndexer]).toEqual([true, true, true]);
    expect(laptop.settled).toBe(laptop.length);
    expect(await said(phone2)).toEqual(await said(laptop));
    expect((await said(laptop)).at(-1)).toBe('new phone');
  }, 60_000);

  it('two indexers, one lost: settling stops, changes still take effect, and goes on once it is back (why indexers are odd)', async () => {
    const laptop = await device({ members: rule((c) => c.slice(0, 2)) });
    const phone = await device({ bootstrap: laptop.key, members: rule((c) => c.slice(0, 2)) });
    await laptop.append({ op: 'genesis' });
    await laptop.append({ add: phone.writerKey, indexer: true });
    const part = meet(laptop, phone);
    await rounds([laptop, phone]);
    expect(phone.isIndexer).toBe(true);
    part();
    const settled = laptop.settled;
    await laptop.append({ drop: phone.writerKey });
    await laptop.append({ op: 'laptop alone' });
    await rounds([laptop], 20);
    expect(laptop.settled).toBe(settled);
    expect(await said(laptop)).toContain('laptop alone');
    meet(laptop, phone);
    await rounds([laptop, phone]);
    expect(laptop.settled).toBe(laptop.length);
  }, 60_000);

  it('never removes the last indexer: a rule naming none leaves the one there', async () => {
    const laptop = await device({ members: (order) => ({ writers: order.length > 1 ? [] : [order[0]!.writer], indexers: [] }) });
    await laptop.append({ op: 'genesis' });
    await laptop.append({ op: 'and on' });
    await rounds([laptop]);
    expect(laptop.isIndexer).toBe(true);
    expect(laptop.settled).toBe(2);
  });

  it('is kept: opened again, its order and what was settled are there, and it goes on', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-base-'));
    dirs.push(dir);
    const first = await device({ dir });
    const key = first.key;
    await first.append({ op: 'genesis' });
    await first.append({ op: 'grant ann' });
    await rounds([first]);
    await first.close();
    open.splice(open.indexOf(first), 1);
    const again = await device({ dir });
    expect(again.key).toBe(key);
    await again.update();
    expect(await said(again)).toEqual(['genesis', 'grant ann']);
    expect(again.settled).toBe(2);
    let changed = 0;
    again.onChange(() => changed++);
    await again.append({ op: 'grant bo' });
    await rounds([again]);
    expect(changed).toBeGreaterThan(0);
    expect(again.settled).toBe(3);
  });

  it('is encrypted: no entry is readable in its files', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-base-'));
    dirs.push(dir);
    const b = await device({ dir });
    await b.append({ op: 'genesis', said: 'unmistakable-plain-words' });
    await rounds([b]);
    await b.close();
    open.splice(open.indexOf(b), 1);
    const files = readdirSync(dir, { recursive: true }).map(String).filter((f) => statSync(join(dir, f)).isFile());
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) expect(readFileSync(join(dir, f)).includes('unmistakable-plain-words')).toBe(false);
  });
});

describe('a base over a link (0504)', () => {
  /** Two devices' links over Noise, as Hyperswarm gives them: PeerLink's channels on the connection's protomux. */
  async function linked(): Promise<[PeerLink, PeerLink]> {
    const [x, y] = duplexPair();
    const a = new NoiseSecretStream(true, x);
    const b = new NoiseSecretStream(false, y);
    await Promise.all([a.opened, b.opened]);
    const links: [PeerLink, PeerLink] = [new PeerLink(a as unknown as SwarmConnection, () => undefined), new PeerLink(b as unknown as SwarmConnection, () => undefined)];
    parting.push(() => links.forEach((l) => l.close()));
    return links;
  }

  it('replicates beside the link’s own channels, which go on as before, and after the base is closed', async () => {
    const [la, lb] = await linked();
    const laptop = await device();
    const phone = await device({ bootstrap: laptop.key });
    laptop.replicate(la.conn);
    phone.replicate(lb.conn);
    await laptop.append({ op: 'genesis' });
    await laptop.append({ add: phone.writerKey });
    await rounds([laptop, phone]);
    expect(phone.writable).toBe(true);
    await phone.append({ op: 'phone: over the link' });
    await rounds([laptop, phone]);
    expect(await said(laptop)).toEqual(['genesis', 'add', 'phone: over the link']);
    expect(laptop.settled).toBe(3);

    const next = (l: PeerLink) => new Promise<ControlMessage>((resolve) => {
      const stop = l.onMessage((m) => {
        stop();
        resolve(m);
      });
    });
    let got = next(lb);
    la.send({ type: 'refs' });
    expect(await got).toEqual({ type: 'refs' });

    // The base closed, the link stays.
    await phone.close();
    open.splice(open.indexOf(phone), 1);
    await new Promise((r) => setTimeout(r, 100));
    expect(la.closed || lb.closed).toBe(false);
    got = next(la);
    lb.send({ type: 'refs' });
    expect(await got).toEqual({ type: 'refs' });
  });
});

// 0613 L14: a record whose append to the base failed was marked appended all the same, and never tried again while
// the base stayed open.
describe('a record appended to the base by the host (BaseKeeper)', () => {
  it('is tried again after an append that failed', async () => {
    const keeper = new BaseKeeper({} as never);
    let calls = 0;
    const base = {
      append: async () => {
        calls++;
        if (calls === 1) throw new Error('the disk is full');
      },
    };
    const k = keeper as unknown as { base: unknown; append(r: unknown): Promise<void> };
    k.base = base;
    const r = { kind: 'signs', sig: 'ab'.repeat(32) };
    await expect(k.append(r)).rejects.toThrow('the disk is full');
    await k.append(r);
    expect(calls).toBe(2);
    // Appended now: not again until the order shows it (or the base is opened anew).
    await k.append(r);
    expect(calls).toBe(2);
  });
});

// 0733: a device beginning settling again by itself, on and on (0731's loop, 900 bases an hour), would go on unseen;
// three in an hour, and it holds back, says so once, and leaves it to the owner.
describe('settling stopped for good, begun again by the owner’s device (BaseKeeper)', () => {
  it('by itself at most three times an hour, then held back, said once', async () => {
    const self = 'ab'.repeat(32);
    const bases: { kind: string; workspace: string; previous?: string; by: string; at: number }[] = [];
    const logs: string[] = [];
    const keeper = new BaseKeeper({
      self: () => self,
      log: (m: string) => logs.push(m),
      changed: async () => {},
      identity: {
        workspace: async () => ({ id: 'w1' }),
        members: async () => [],
        records: async () => bases,
        takeFromBase: async () => ({ order: { base: 'b', settled: 0, records: [] }, kept: [] }),
      },
    } as never);
    let begun = 0;
    const k = keeper as unknown as Record<string, unknown> & { readNow(): Promise<void>; state: { heldBack?: boolean } };
    k.base = { isIndexer: false };
    k.stoppedForGood = () => true;
    k.ownersDevice = async () => true;
    k.counted = () => true;
    k.relay = async () => {};
    k.beginAgainNow = async () => {
      begun++;
      bases.push({ kind: 'base', workspace: 'w1', previous: 'p', by: self, at: Date.now() });
    };
    // One begun long ago, and the workspace's first: neither counts.
    bases.push({ kind: 'base', workspace: 'w1', previous: 'p', by: self, at: Date.now() - 2 * 60 * 60_000 });
    bases.push({ kind: 'base', workspace: 'w1', by: self, at: Date.now() });
    for (let i = 0; i < 6; i++) await k.readNow();
    expect(begun).toBe(3);
    expect(k.state.heldBack).toBe('often');
    expect(logs.filter((m) => m.includes('not again by itself'))).toHaveLength(1);
  });
});

// 0735: the owner's device pinned to a fresh start its base's records do not follow (made by 0712's first steps) began
// a base every few seconds: each, carrying those records, counted nobody in, and stopped at once.
describe('settling stopped for good where the base’s records do not count this device in (BaseKeeper)', () => {
  it('is not begun again, by itself or from Settings, and says why once', async () => {
    const self = 'ab'.repeat(32);
    const logs: string[] = [];
    const keeper = new BaseKeeper({
      self: () => self,
      log: (m: string) => logs.push(m),
      changed: async () => {},
      identity: {
        workspace: async () => ({ id: 'w1' }),
        members: async () => [],
        records: async () => [],
        takeFromBase: async () => ({ order: { base: 'b', settled: 0, records: [] }, kept: [] }),
      },
    } as never);
    let begun = 0;
    const k = keeper as unknown as Record<string, unknown> & { readNow(): Promise<void>; beginAgain(): Promise<void>; state: { heldBack?: string } };
    k.base = { isIndexer: false, order: async () => [], settled: 0 };
    k.stoppedForGood = () => true;
    k.ownersDevice = async () => true;
    k.relay = async () => {};
    k.beginAgainNow = async () => {
      begun++;
    };
    for (let i = 0; i < 3; i++) await k.readNow();
    expect(begun).toBe(0);
    expect(k.state.heldBack).toBe('uncounted');
    expect(logs.filter((m) => m.includes('not begun again'))).toHaveLength(1);
    await expect(k.beginAgain()).rejects.toThrow('does not count this device in');
    expect(begun).toBe(0);
  });
});

// 0751: its own `signs` was appended again each time the base opened on a device that settles (a hub closed while
// memory was short, a phone sent to the background): byte for byte the same, kept in the order for good on every
// device, most of some workspaces' bases. Now an empty node, only where it became an indexer while open here.
describe('a device that settles, as the base opens and as it becomes an indexer (BaseKeeper)', () => {
  function keeper() {
    const keeper = new BaseKeeper({
      self: () => 'ab'.repeat(32),
      log: () => {},
      changed: async () => {},
      identity: {
        workspace: async () => ({ id: 'w1' }),
        members: async () => [],
        records: async () => [],
        takeFromBase: async () => ({ order: { base: 'b', settled: 0, records: [] }, kept: [] }),
      },
    } as never);
    const k = keeper as unknown as Record<string, unknown> & { readNow(): Promise<void>; closeNow(away: boolean): Promise<void> };
    const writes = { nudged: 0, appended: 0 };
    const base = { isIndexer: true, wrote: 5, settlers: [], nudge: async () => void writes.nudged++, append: async () => void writes.appended++, close: async () => {} };
    k.base = base;
    k.stoppedForGood = () => false;
    k.relay = async () => {};
    return { k, base, writes };
  }

  it('writes nothing where it opens as one, having written before, however often it opens', async () => {
    const { k, base, writes } = keeper();
    for (let i = 0; i < 3; i++) {
      k.base = base;
      await k.readNow();
      await k.readNow();
      await k.closeNow(false);
    }
    expect(writes).toEqual({ nudged: 0, appended: 0 });
  });

  it('writes an empty node once where it becomes one while open, or opens as one having written nothing', async () => {
    const { k, base, writes } = keeper();
    base.isIndexer = false;
    await k.readNow();
    base.isIndexer = true;
    await k.readNow();
    await k.readNow();
    expect(writes).toEqual({ nudged: 1, appended: 0 });
    await k.closeNow(false);
    k.base = { ...base, wrote: 0 };
    await k.readNow();
    expect(writes).toEqual({ nudged: 2, appended: 0 });
  });
});

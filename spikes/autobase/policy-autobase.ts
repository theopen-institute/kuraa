// 0504, its spike: the policy through Autobase itself. Devices (Ada's laptop, the one indexer; Ada's phone; Bo's and
// Cy's laptops) make policy operations on the policy as each knows it, meet and part at random, and each works the
// policy out in its base's order (evaluateInOrder over the view). After every step, on every device: what is settled
// (the view's signed part) is in the same order as before, and every operation in it judged as before. At the end,
// all met: every device the same order and the same policy.
// `pnpm exec tsx spikes/autobase/policy-autobase.ts [runs] [steps] [seed]` from the repository.
import Autobase from 'autobase';
import Corestore from 'corestore';
import crypto from 'hypercore-crypto';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { WORKSPACE } from '../../packages/host/src/peers/policy.js';
import { makeOp, type PolicyEntry, type PolicyOp } from '../../packages/host/src/peers/policyOps.js';
import { evaluateInOrder, type PolicyContext } from '../../packages/host/src/peers/judging.js';

const ROOT = '/private/tmp/claude-502/s/034016229828/scratchpad/autobase';
mkdirSync(ROOT, { recursive: true });
const WS = 'cd'.repeat(16);
const RUNS = Number(process.argv[2] ?? 20);
const STEPS = Number(process.argv[3] ?? 40);
let seed = Number(process.argv[4] ?? 502) >>> 0;
const rand = (n: number) => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0), seed % n);

type Key = { publicKey: Buffer; secretKey: Buffer };
const person = () => crypto.keyPair() as Key;
const hex = (k: Key) => k.publicKey.toString('hex');

interface Device { name: string; who: Key; store: Corestore; base: Autobase; settled: string[]; judged: Map<string, string> }

async function run(r: number) {
  const ada = person();
  const bo = person();
  const cy = person();
  const people = [ada, bo, cy];
  // Each person is their signing key here (identities are not what is tried).
  const ctx = (pin: string): PolicyContext => ({ workspace: WS, pin, personOf: (k) => (people.some((p) => hex(p) === k) ? k : null) });
  const genesis = makeOp(WS, { t: 'genesis', admins: [hex(ada)], legacy: false }, [], ada);

  const make = async (name: string, who: Key, key: Buffer | null): Promise<Device> => {
    const store = new Corestore(mkdtempSync(join(ROOT, `p${r}-${name}-`)));
    const base = new Autobase(store, key, {
      valueEncoding: 'json',
      ackInterval: 0,
      // Every device works the whole order out itself: fast-forwarding, a device behind takes the settled view from
      // peers and reads it from them, entry by entry, waiting for ever once they are gone (run 19 of seed 502).
      fastForward: process.env.FAST_FORWARD === '1',
      open: (s: Corestore) => s.get('view', { valueEncoding: 'json' }),
      // Writers added by what a node says (devices, not people: not what is tried); the rest kept in the order given.
      async apply(nodes: { value: { add?: string; indexer?: boolean } | PolicyEntry }[], view: { append(v: unknown): Promise<void> }, host: { addWriter(k: Buffer, o: { indexer: boolean }): Promise<void> }) {
        for (const { value } of nodes) {
          if ('add' in value && value.add) await host.addWriter(Buffer.from(value.add, 'hex'), { indexer: !!value.indexer });
          else await view.append(value);
        }
      },
    });
    await base.ready();
    base.on('fast-forward', (to: number, from: number) => console.log(`  ${name} fast-forwarded ${from} → ${to}`));
    return { name, who, store, base, settled: [], judged: new Map() };
  };
  const laptop = await make('ada-laptop', ada, null);
  const devices = [laptop, await make('ada-phone', ada, laptop.base.key), await make('bo', bo, laptop.base.key), await make('cy', cy, laptop.base.key)];
  await laptop.base.append(genesis);
  for (const d of devices.slice(1)) await laptop.base.append({ add: d.base.local.key.toString('hex'), indexer: false });
  // Bo and Cy in, as a start.
  await laptop.base.append(makeOp(WS, { t: 'grant', group: WORKSPACE, who: hex(bo), role: 'admin' }, [genesis.id], ada));

  const links = new Map<string, () => void>();
  const meet = (a: Device, b: Device) => {
    const k = [a.name, b.name].sort().join();
    if (links.has(k) || a === b) return;
    const s1 = a.base.replicate(true);
    const s2 = b.base.replicate(false);
    s1.pipe(s2).pipe(s1);
    s1.on('error', () => {});
    s2.on('error', () => {});
    links.set(k, () => (s1.destroy(), s2.destroy()));
  };
  const part = (a: Device, b: Device) => {
    const k = [a.name, b.name].sort().join();
    links.get(k)?.();
    links.delete(k);
  };
  const rounds = async (n = 4) => {
    for (let i = 0; i < n; i++) {
      for (const d of devices) {
        where = `run ${r} update ${d.name}`;
        await d.base.update();
      }
      where = `run ${r} ack`;
      if (laptop.base.isIndexer) await laptop.base.ack();
      await new Promise((res) => setTimeout(res, 15));
    }
    for (const d of devices) await d.base.update();
  };
  const viewOf = async (d: Device): Promise<PolicyEntry[]> => {
    const out: PolicyEntry[] = [];
    for (let i = 0; i < d.base.view.length; i++) out.push(await d.base.view.get(i));
    return out;
  };

  // Settled stays settled: the view's signed part in the same order, each in it judged as before.
  const problems: string[] = [];
  // How much was tried: the most left unsettled on a device, and how often an unsettled order changed.
  const seen = { unsettled: 0, reordered: 0 };
  const lastOrder = new Map<string, string[]>();
  const check = async (step: number) => {
    for (const d of devices) {
      where = `run ${r} step ${step} view ${d.name}`;
      const order = await viewOf(d);
      const signed = d.base.view.signedLength;
      seen.unsettled = Math.max(seen.unsettled, order.length - signed);
      const was = lastOrder.get(d.name) ?? [];
      const now = order.map((e) => e.id);
      if (was.some((id, i) => now[i] !== undefined && now[i] !== id)) seen.reordered++;
      lastOrder.set(d.name, now);
      const p = evaluateInOrder(order, ctx(genesis.id));
      const refused = new Set(p.clashes.filter((c) => c.why === 'refused').map((c) => c.lost));
      const ids = order.slice(0, signed).map((e) => e.id);
      for (let i = 0; i < Math.min(ids.length, d.settled.length); i++) if (ids[i] !== d.settled[i]) problems.push(`step ${step} ${d.name}: settled order changed at ${i}`);
      if (ids.length < d.settled.length) problems.push(`step ${step} ${d.name}: settled part shrank ${d.settled.length} → ${ids.length}`);
      for (const id of ids) {
        const now = p.counted.has(id) ? 'counted' : refused.has(id) ? 'refused' : 'not judged';
        const was = d.judged.get(id);
        if (was && was !== now) problems.push(`step ${step} ${d.name}: a settled operation was ${was}, now ${now}`);
        d.judged.set(id, now);
      }
      if (ids.length > d.settled.length) d.settled = ids;
    }
  };

  let made = 0;
  for (let step = 0; step < STEPS; step++) {
    const kind = rand(10);
    if (kind < 5) {
      // A device makes an operation on the policy as it knows it (or, now and then, on an old view of it).
      // One that has learnt it may write (it met one that knew it was added).
      const can = devices.filter((x) => x.base.writable);
      const d = can[rand(can.length)]!;
      const order = await viewOf(d);
      const p = evaluateInOrder(order, ctx(genesis.id));
      const old = rand(5) === 0 && order.length > 2 ? [order[rand(order.length)]!.id] : p.heads;
      const whom = hex(people[rand(people.length)]!);
      const ops: PolicyOp[] = [
        { t: 'grant', group: WORKSPACE, who: whom, role: rand(2) ? 'admin' : 'member' },
        { t: 'revoke', group: WORKSPACE, who: whom },
        { t: 'grant', group: 'team', who: whom, role: 'member' },
        { t: 'owner', who: whom },
      ];
      where = `run ${r} append ${d.name}`;
      await d.base.append(makeOp(WS, ops[rand(ops.length)]!, old, d.who));
      made++;
    } else if (kind < 8) meet(devices[rand(devices.length)]!, devices[rand(devices.length)]!);
    else {
      const [k] = [...links.keys()].slice(rand(Math.max(1, links.size)));
      if (k) {
        links.get(k)!();
        links.delete(k);
      }
    }
    await rounds(2);
    await check(step);
  }
  // All meet.
  for (const a of devices) for (const b of devices) meet(a, b);
  await rounds(10);
  await check(STEPS);
  const orders = await Promise.all(devices.map(viewOf));
  const same = orders.every((o) => JSON.stringify(o.map((e) => e.id)) === JSON.stringify(orders[0]!.map((e) => e.id)));
  if (!same) problems.push('the devices met, but their orders differ');
  const policies = orders.map((o) => JSON.stringify([...evaluateInOrder(o, ctx(genesis.id)).groups]));
  if (!policies.every((x) => x === policies[0])) problems.push('the devices met, but their policies differ');
  const signed = laptop.base.view.signedLength;
  for (const l of links.values()) l();
  for (const d of devices) {
    where = `run ${r} close ${d.name}`;
    await d.base.close();
    await d.store.close();
  }
  void part;
  return { problems, made, length: orders[0]!.length, signed, seen };
}

let where = '';
process.on('beforeExit', () => console.log(`stuck at: ${where}`));
let bad = 0;
for (let r = 0; r < RUNS; r++) {
  const { problems, made, length, signed, seen } = await run(r);
  if (problems.length) bad++;
  console.log(`run ${r}: ${made} operations made, ${length} in the order, ${signed} settled, at most ${seen.unsettled} unsettled at once, ${seen.reordered} reorderings${problems.length ? `; ${problems.length} problems: ${problems.slice(0, 3).join('; ')}` : ''}`);
}
console.log(bad ? `${bad} of ${RUNS} runs broke` : `all ${RUNS} runs held`);
process.exit(bad ? 1 : 0);

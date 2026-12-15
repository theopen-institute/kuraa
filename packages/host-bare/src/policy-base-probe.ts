// A workspace's base (0504, policyBase.ts) here, as on a phone: RocksDB and the rest of Autobase's native addons
// loaded, two devices' bases (a laptop's, the indexer, and a phone's) replicating, settling, and opened again. Run by
// bare.test.ts under Node and under Bare, each saying on one line, as JSON, what it saw, to be the same. KURAA_PROBE_DIR
// is where the bases are kept.
import { join } from 'node:path';
import { PolicyBase, oddIndexers, type MembersRule } from '@kuraa-writer/host/sync/policy-base';

const DIR = process.env.KURAA_PROBE_DIR!;
// The first entry's writer, and those an entry adds.
const members: MembersRule = (order) => {
  const writers = order.length ? [order[0]!.writer] : [];
  for (const { entry } of order) if (typeof entry.add === 'string') writers.push(entry.add);
  return { writers, indexers: oddIndexers(writers.slice(0, 1)) };
};
const open = (name: string, bootstrap: string | null) => PolicyBase.open(join(DIR, name), { bootstrap, encryptionKey: 'probe', members, ackInterval: 0 });

async function rounds(devices: PolicyBase[]): Promise<void> {
  for (let i = 0; i < 8; i++) {
    for (const d of devices) await d.update();
    for (const d of devices) await d.ack();
    await new Promise((r) => setTimeout(r, 30));
  }
}

// (Bundled as CommonJS for Bare: no await at the top.)
async function main(): Promise<void> {
  const laptop = await open('laptop', null);
  const phone = await open('phone', laptop.key);
  const s1 = laptop.replicate(true);
  const s2 = phone.replicate(false);
  s1.pipe(s2).pipe(s1);
  await laptop.append({ op: 'genesis' });
  await laptop.append({ add: phone.writerKey });
  await rounds([laptop, phone]);
  await phone.append({ op: 'phone: grant bo' });
  await rounds([laptop, phone]);
  const ops = async (b: PolicyBase) => (await b.order()).map((i) => i.entry.op ?? 'add');
  const saw: Record<string, unknown> = {
    laptop: await ops(laptop),
    phone: await ops(phone),
    settled: [laptop.settled, phone.settled],
    phoneWrites: phone.writable,
  };
  s1.destroy();
  s2.destroy();
  const key = laptop.key;
  await phone.close();
  await laptop.close();
  const again = await open('laptop', null);
  await again.update();
  saw.reopened = { sameKey: again.key === key, order: await ops(again), settled: again.settled };
  await again.close();
  process.stdout.write(`PROBE ${JSON.stringify(saw)}\n`);
}

main().then(
  () => process.exit(0),
  (e: Error) => {
    process.stdout.write(`PROBE-FAILED ${e.stack ?? e.message}\n`);
    process.exit(1);
  },
);

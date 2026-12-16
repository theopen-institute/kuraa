// 0073's spike, step 1: a reader device's pack log for a space as a Hypercore, sealed by the space's key for its
// epoch, carried by a device that has no key and checks only who wrote it, and read by another reader through that
// carrier alone. Says on one line, as JSON (PROBE …), what it saw, to be the same under Node and under Bare.
// KURAA_PROBE_DIR is where the stores are kept.
import { mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { EpochEncryption, chain, newKey, unchain } from './epochEncryption.js';
import { Corestore, type Store } from './natives.js';

const DIR = process.env.KURAA_PROBE_DIR ?? mkdtempSync(join(tmpdir(), 'kuraa-sealed-'));
const MARK = 'PLAIN-MARKER-';

/** Two stores replicating, until stopped. */
function link(a: Store, b: Store): () => void {
  const s1 = a.replicate(true);
  const s2 = b.replicate(false);
  s1.pipe(s2).pipe(s1);
  return () => {
    s1.destroy();
    s2.destroy();
  };
}

/** Every byte a store keeps on disk, read: whether a marker is among them. */
function holds(dir: string, mark: string): boolean {
  const needle = Buffer.from(mark);
  const walk = (d: string): boolean =>
    readdirSync(d).some((n) => {
      const p = join(d, n);
      return statSync(p).isDirectory() ? walk(p) : readFileSync(p).includes(needle);
    });
  return walk(dir);
}

const until = async (test: () => Promise<boolean> | boolean, what: string, ms = 10_000) => {
  const end = Date.now() + ms;
  while (!(await test())) {
    if (Date.now() > end) throw new Error(`timed out: ${what}`);
    await new Promise((r) => setTimeout(r, 20));
  }
};

async function main(): Promise<void> {
  const saw: Record<string, unknown> = {};
  const e1 = newKey();
  const e2 = newKey();

  // Ada's device: its pack log for the space, two packs under epoch 1, then (a reader removed) two under epoch 2.
  const ada = new Corestore(join(DIR, 'ada'));
  const sealing = new EpochEncryption(new Map([[1, e1]]), 1);
  const log = ada.get({ name: 'packs/space-1', encryption: sealing });
  await log.ready();
  for (const n of [1, 2]) await log.append(Buffer.from(`${MARK}${n} pack bytes`));
  sealing.add(2, e2, true);
  for (const n of [3, 4]) await log.append(Buffer.from(`${MARK}${n} pack bytes`));
  // A control: the same words in a core of hers sealed by nothing, to show a store keeps them where they can be found.
  const plain = ada.get({ name: 'control' });
  await plain.ready();
  await plain.append(Buffer.from(`${MARK}control`));

  // The device binds the log to itself by its own word (never its key handed to Corestore: 0696's limit).
  const device = crypto.keyPair();
  const word = Buffer.from(`kuraa-pack-log\0space-1\0${log.key!.toString('hex')}`);
  const signed = crypto.sign(word, device.secretKey);

  // The carrier: no key; it checks whose the log is (the device, which the policy would name a current reader's), then
  // keeps every block.
  const carrier = new Corestore(join(DIR, 'carrier'));
  saw.carrierChecks = crypto.verify(word, signed, device.publicKey);
  const carried = carrier.get({ key: log.key! });
  await carried.ready();
  const stopAda = link(ada, carrier);
  await until(async () => (await carried.update({ wait: true }), carried.length === 4), 'the carrier hears of four blocks');
  await carried.download({ start: 0, end: 4 }).done();
  stopAda();
  // What it holds, as it holds it: sealed, padding and all.
  const raw = await carried.get(3);
  saw.carrierBlockBytes = raw!.length;
  saw.carrierReadsPlain = raw!.includes(Buffer.from(MARK));

  // Bo's device, a reader, with only the current key, and Ada's device gone: through the carrier alone, the earlier
  // epoch opened by the chain (epoch 2's key seals epoch 1's).
  const sealed1 = chain(e2, e1);
  const bo = new Corestore(join(DIR, 'bo'));
  const opening = new EpochEncryption(new Map([[2, e2]]), null);
  opening.add(1, unchain(e2, sealed1));
  const read = bo.get({ key: log.key!, encryption: opening });
  await read.ready();
  const stopCarrier = link(carrier, bo);
  await until(async () => (await read.update({ wait: true }), read.length === 4), 'Bo hears of four blocks');
  saw.boReads = await Promise.all([0, 1, 2, 3].map(async (i) => (await read.get(i))!.toString()));

  // Cy's device read only epoch 1 (removed before epoch 2): what came after does not open for it.
  const cy = new Corestore(join(DIR, 'cy'));
  const cyRead = cy.get({ key: log.key!, encryption: new EpochEncryption(new Map([[1, e1]]), null) });
  await cyRead.ready();
  const stopCy = link(carrier, cy);
  await until(async () => (await cyRead.update({ wait: true }), cyRead.length === 4), 'Cy hears of four blocks');
  saw.cyReadsEpoch1 = (await cyRead.get(0))!.toString();
  saw.cyReadsEpoch2 = await cyRead.get(3).then(() => 'opened', (e: Error) => e.message);

  // A new reader fetching only the latest block (sparse): the rest stays with the carrier.
  const di = new Corestore(join(DIR, 'di'));
  const diRead = di.get({ key: log.key!, encryption: new EpochEncryption(new Map([[2, e2]]), null) });
  await diRead.ready();
  const stopDi = link(carrier, di);
  await until(async () => (await diRead.update({ wait: true }), diRead.length === 4), 'Di hears of four blocks');
  saw.diReadsLatest = (await diRead.get(3))!.toString();
  saw.diHas = await Promise.all([0, 1, 2, 3].map((i) => diRead.has(i)));

  stopCarrier();
  stopCy();
  stopDi();
  for (const s of [ada, carrier, bo, cy, di]) await s.close();

  // On disk: the control found where it was kept, the packs' words nowhere; not even on the devices that wrote or read
  // them (Hypercore keeps blocks as they were sealed).
  saw.controlFoundOnDisk = holds(join(DIR, 'ada'), `${MARK}control`);
  saw.packWordsOnDisk = Object.fromEntries(['ada', 'carrier', 'bo'].map((n) => [n, holds(join(DIR, n), `${MARK}1`) || holds(join(DIR, n), `${MARK}4`)]));
  console.log(`PROBE ${JSON.stringify(saw)}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

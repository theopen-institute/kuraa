// What the experiments share: a device's base, the policy's stand-in for an `apply`, and devices meeting.
import Autobase from 'autobase';
import Corestore from 'corestore';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.env.SPIKE_DIR ?? '/private/tmp/claude-502/s/034016229828/scratchpad/autobase';

/** A device: a store of its own on disk, and its base (the bootstrap's key, or null for the one that makes it). */
export async function device(name, key = null) {
  const store = new Corestore(mkdtempSync(join(ROOT, `${name}-`)));
  const base = new Autobase(store, key, { open, apply, valueEncoding: 'json', ackInterval: 0 });
  await base.ready();
  base.on('error', (e) => console.error(`[${name}] error`, e));
  return { name, store, base, key: base.local.key.toString('hex') };
}

const open = (store) => store.get('view', { valueEncoding: 'json' });

/** Writers added and removed by what the operations say, the rest kept in the view (our rules would judge here). */
async function apply(nodes, view, host) {
  for (const { value } of nodes) {
    if (value?.add) await host.addWriter(Buffer.from(value.add, 'hex'), { indexer: value.indexer !== false });
    else if (value?.remove) {
      if (host.removeable(Buffer.from(value.remove, 'hex'))) await host.removeWriter(Buffer.from(value.remove, 'hex'));
      else await view.append({ refused: value.remove, why: 'not removeable' });
    } else await view.append(value);
  }
}

/** Two devices connected until the returned function is called. */
export function connect(a, b) {
  const s1 = a.base.replicate(true);
  const s2 = b.base.replicate(false);
  s1.pipe(s2).pipe(s1);
  s1.on('error', () => {});
  s2.on('error', () => {});
  return () => {
    s1.destroy();
    s2.destroy();
  };
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Rounds of fetching and acknowledging among the devices given (those connected), until nothing changes. */
export async function rounds(devices, n = 8) {
  for (let i = 0; i < n; i++) {
    for (const d of devices) await d.base.update();
    for (const d of devices) if (d.base.isIndexer) await d.base.ack();
    await wait(50);
  }
  for (const d of devices) await d.base.update();
}

/** How a device stands. */
export async function state(d) {
  const view = [];
  for (let i = 0; i < d.base.view.length; i++) view.push(await d.base.view.get(i));
  return {
    device: d.name,
    indexer: d.base.isIndexer,
    writable: d.base.writable,
    length: d.base.length,
    signedLength: d.base.signedLength,
    // The indexers settling counts on now, and those the applied operations say (pending until settled by the first).
    indexers: d.base.linearizer?.indexers.length,
    indexersSaid: d.base._applyState?.system?.indexers.length,
    view: view.map((v) => v.op ?? (v.refused ? `refused ${v.refused.slice(0, 6)}` : JSON.stringify(v))),
  };
}

export async function show(label, devices) {
  console.log(`\n— ${label}`);
  for (const d of devices) console.log(JSON.stringify(await state(d)));
}

export async function close(devices) {
  for (const d of devices) {
    await d.base.close();
    await d.store.close();
  }
}

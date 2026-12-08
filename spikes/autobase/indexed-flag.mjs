// What `apply` is told of settling: each node's `indexed`. Is a node applied unsettled first applied again once
// settled, and do nodes ever reach apply settled before others still unsettled?
import Autobase from 'autobase';
import Corestore from 'corestore';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = '/private/tmp/claude-502/s/034016229828/scratchpad/autobase';
mkdirSync(ROOT, { recursive: true });
const log = [];
function make(name, key) {
  const store = new Corestore(mkdtempSync(join(ROOT, `f-${name}-`)));
  const base = new Autobase(store, key, {
    valueEncoding: 'json',
    ackInterval: 0,
    open: (s) => s.get('view', { valueEncoding: 'json' }),
    async apply(nodes, view, host) {
      for (const n of nodes) {
        log.push(`${name} apply ${JSON.stringify(n.value)} indexed=${n.indexed} heads=${n.heads.length}`);
        if (n.value?.add) await host.addWriter(Buffer.from(n.value.add, 'hex'), { indexer: n.value.indexer !== false });
        else await view.append(n.value);
      }
    },
  });
  return { name, store, base };
}
const a = make('laptop', null);
await a.base.ready();
const b = make('phone', a.base.key);
await b.base.ready();
const connect = () => {
  const s1 = a.base.replicate(true);
  const s2 = b.base.replicate(false);
  s1.pipe(s2).pipe(s1);
  return () => (s1.destroy(), s2.destroy());
};
const rounds = async (ds, n = 6) => {
  for (let i = 0; i < n; i++) {
    for (const d of ds) await d.base.update();
    for (const d of ds) if (d.base.isIndexer) await d.base.ack();
    await new Promise((r) => setTimeout(r, 40));
  }
};

// One indexer (the laptop), the phone a writer.
await a.base.append({ op: 'genesis' });
await a.base.append({ add: b.base.local.key.toString('hex'), indexer: false });
let off = connect();
await rounds([a, b]);
off();
log.push('--- apart: the phone writes P1, the laptop L1');
await b.base.append({ op: 'P1' });
await a.base.append({ op: 'L1' });
await rounds([a]);
await rounds([b]);
log.push('--- together again');
off = connect();
await rounds([a, b]);
off();
console.log(log.join('\n'));
await a.base.close();
await b.base.close();

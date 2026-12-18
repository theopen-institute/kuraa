// 0504: Autobase and its storage (Corestore on RocksDB, a native addon) under Bare, as the host runs on phones.
// `node_modules/.bin/bare bare-smoke.cjs`. CommonJS, as Bare runs it here.
/* eslint-disable @typescript-eslint/no-require-imports */
const Autobase = require('autobase');
const Corestore = require('corestore');

const dir = `/private/tmp/claude-502/s/034016229828/scratchpad/autobase/bare-${Date.now()}`;

async function main() {
  const store = new Corestore(dir);
  const base = new Autobase(store, null, {
    valueEncoding: 'json',
    ackInterval: 0,
    open: (s) => s.get('view', { valueEncoding: 'json' }),
    async apply(nodes, view) {
      for (const n of nodes) await view.append(n.value);
    },
  });
  await base.ready();
  await base.append({ op: 'genesis' });
  await base.append({ op: 'grant ann' });
  await base.update();
  console.log('bare: view', base.view.length, 'signed', base.signedLength, JSON.stringify(await base.view.get(1)));
  await base.close();
  await store.close();
  // Opened again: what was written is there.
  const again = new Corestore(dir);
  const base2 = new Autobase(again, base.key, { valueEncoding: 'json', ackInterval: 0, open: (s) => s.get('view', { valueEncoding: 'json' }), async apply(nodes, view) { for (const n of nodes) await view.append(n.value); } });
  await base2.ready();
  await base2.update();
  console.log('bare: reopened, view', base2.view.length, 'signed', base2.signedLength);
  await base2.close();
  await again.close();
}

main().catch((e) => {
  console.error('bare: failed', e);
  Bare.exit(1);
});

// Does rmapi-js's listItems leave a promise unsettled on a library of a few hundred items, with no real
// account? A cloud of our own (the component's test cloud) is filled with folders and documents, then
// listed by fresh clients (empty caches), each listing given a time limit. Run from the repository's top:
//   node_modules/.bin/tsx docs/spikes/remarkable/repro-hang.ts [items] [runs]
import { register, remarkable } from 'rmapi-js';
import { FakeCloud } from '../../components/device-remarkable/test/fake-cloud.ts';

const items = Number(process.argv[2] ?? 400);
const runs = Number(process.argv[3] ?? 20);
const PDF = new TextEncoder().encode('%PDF-1.4\n%%EOF\n');
const cloud = await new FakeCloud().start();
const hosts = { authHost: cloud.url, rawHost: cloud.url, uploadHost: cloud.url };
const client = async () => {
  const code = Math.random().toString(36).replace(/[^a-z]/g, '').padEnd(8, 'x').slice(0, 8);
  cloud.codes.add(code);
  return remarkable(await register(code, { authHost: cloud.url }), hosts);
};

// The library: folders, and documents spread among them.
const seed = await client();
const folders: string[] = [];
for (let i = 0; i < Math.ceil(items / 10); i++) folders.push((await seed.putFolder(`Folder ${i}`)).id);
for (let i = folders.length; i < items; i++) await seed.putPdf(`Document ${i}`, PDF, { parent: folders[i % folders.length]! });
console.log(`library: ${items} items (${folders.length} folders)`);

let hung = 0;
for (let r = 0; r < runs; r++) {
  const c = await client();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const t0 = Date.now();
  const out = await Promise.race([c.listItems(true).then((l) => l.length), new Promise<null>((res) => (timer = setTimeout(() => res(null), 20_000)))]);
  clearTimeout(timer);
  if (out === null) hung++;
  console.log(`run ${r + 1}: ${out === null ? 'NEVER FINISHED (20 s)' : `${out} items in ${Date.now() - t0} ms`}`);
}
console.log(`${hung} of ${runs} listings never finished`);
await cloud.stop();
process.exit(0);

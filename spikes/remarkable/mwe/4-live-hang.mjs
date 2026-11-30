// 4. Optional, against a real account (read only): list the library with fresh clients, counting the requests in
// flight, without and then with a limit on how many are made at once. With a device token from register():
//   RMAPI_DEVICE_TOKEN=… node 4-live-hang.mjs [runs] [limit]
// Seen on a schema-4 library of 397 items (Node 24, macOS): with no limit, 530–600 requests at once and 3 of 6
// listings never finished (each time one request, its headers or its body, never came); with at most 16 at once,
// 0 of 6 (but about 45 s each); with at most 64, 0 of 6, in 13–21 s, as fast as with no limit.
import { remarkable } from 'rmapi-js';

const token = process.env.RMAPI_DEVICE_TOKEN;
if (!token) {
  console.log('Set RMAPI_DEVICE_TOKEN to a device token (from register()) to run this against your own account.');
  process.exit(0);
}
const runs = Number(process.argv[2] ?? 6);
const limit = process.argv[3] ? Number(process.argv[3]) : Infinity;

const real = globalThis.fetch;
const inflight = new Map();
let next = 0;
let peak = 0;
let active = 0;
const waiting = [];
globalThis.fetch = async (input, init) => {
  if (active >= limit) await new Promise((r) => waiting.push(r));
  active++;
  const id = next++;
  inflight.set(id, { path: new URL(String(input instanceof Request ? input.url : input)).pathname.slice(0, 24), at: Date.now() });
  peak = Math.max(peak, inflight.size);
  try {
    return await real(input, init);
  } finally {
    inflight.delete(id);
    active--;
    waiting.shift()?.();
  }
};

let hung = 0;
for (let r = 0; r < runs; r++) {
  const api = await remarkable(token);
  peak = 0;
  const t0 = Date.now();
  let timer;
  const n = await Promise.race([api.listItems(true).then((l) => l.length), new Promise((res) => (timer = setTimeout(() => res(null), 60_000)))]);
  clearTimeout(timer);
  if (n === null) {
    hung++;
    console.log(`run ${r + 1}: never finished (60 s); requests still waiting for headers: ${inflight.size} (peak ${peak} at once)`);
    inflight.clear();
  } else console.log(`run ${r + 1}: ${n} items in ${((Date.now() - t0) / 1000).toFixed(1)} s (peak ${peak} at once)`);
}
console.log(`${hung} of ${runs} never finished${limit !== Infinity ? ` (at most ${limit} at once)` : ''}`);
process.exit(0);

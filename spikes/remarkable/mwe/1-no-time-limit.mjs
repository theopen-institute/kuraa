// 1. One request the cloud never answers, and listItems() never settles: rmapi-js gives a request no time limit
// (and no AbortSignal to pass one), so a caller cannot tell a slow listing from a stuck one. On the real cloud,
// with every item's files asked for at once (530–600 requests for a library of 397 items), a request stalls in
// about half of all listings (4-live-hang.mjs).
import { remarkable, register } from 'rmapi-js';
import { startStub } from './stub.mjs';

const stub = await startStub({ stall: '.metadata' });
const api = await remarkable(await register('abcdefgh', { authHost: stub.url }), stub.hosts);
const t0 = Date.now();
const timer = setTimeout(() => {
  console.log(`listItems() has not settled after ${Math.round((Date.now() - t0) / 1000)} s, and never will: the stalled request has no time limit.`);
  stub.close();
  process.exit(1);
}, 10_000);
const items = await api.listItems(true);
clearTimeout(timer);
console.log(`listed ${items.length} (not expected)`);
stub.close();

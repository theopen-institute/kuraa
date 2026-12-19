// A host's API asked from inside the sim (decision 0921), in the host's own namespace: what the app asks, as the app
// asks it. Prints the answer's body; fails on an answer that is not 2xx.
//
//   node dev/netsim/ask.mjs <method> <url> <token> [<json body>]
import { argv, exit, stderr, stdout } from 'node:process';

const [method, url, token, body] = argv.slice(2);
const res = await globalThis.fetch(url, {
  method,
  headers: { authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) },
  ...(body ? { body } : {}),
});
const text = await res.text();
if (!res.ok) {
  stderr.write(`${method} ${url}: ${res.status} ${text}\n`);
  exit(1);
}
stdout.write(text);

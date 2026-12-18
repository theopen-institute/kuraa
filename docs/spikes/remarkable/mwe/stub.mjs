// A local stand-in for reMarkable's cloud: the endpoints rmapi-js uses, serving one document (the files in
// ./fixture) on a schema-4 root. `stall` names a file a GET of which is never answered, as a request to the real
// cloud sometimes is.
import { createHash, randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';

const sha = (b) => createHash('sha256').update(b).digest('hex');
const jwt = (claims) => `${Buffer.from('{"alg":"none"}').toString('base64url')}.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.x`;

export async function startStub({ stall = null } = {}) {
  const dir = new URL('./fixture/', import.meta.url);
  const doc = readdirSync(dir).find((f) => f.endsWith('.content')).replace(/\.content$/, '');
  const files = new Map();
  const lines = [];
  let total = 0;
  const add = (name, bytes) => {
    const h = sha(bytes);
    files.set(h, { name, bytes });
    lines.push(`${h}:0:${name}:0:${bytes.length}`);
    total += bytes.length;
  };
  for (const e of readdirSync(dir, { withFileTypes: true })) if (e.isFile() && e.name.startsWith(doc)) add(e.name, readFileSync(new URL(e.name, dir)));
  for (const f of readdirSync(new URL(`${doc}/`, dir), { withFileTypes: true }).filter((e) => e.isFile()).map((e) => e.name).filter((n) => n.endsWith('.rm'))) {
    add(`${doc}/${f}`, readFileSync(new URL(`${doc}/${f}`, dir)));
  }
  lines.sort((a, b) => a.split(':')[2].localeCompare(b.split(':')[2]));
  const docIndex = Buffer.from(`4\n0:${doc}:${lines.length}:${total}\n${lines.join('\n')}\n`);
  const docHash = sha(docIndex);
  files.set(docHash, { name: `${doc}.docSchema`, bytes: docIndex });
  const rootIndex = Buffer.from(`4\n0:.:1:${total}\n${docHash}:0:${doc}:${lines.length}:${total}\n`);
  const root = sha(rootIndex);
  files.set(root, { name: 'root.docSchema', bytes: rootIndex });

  const server = createServer(async (req, res) => {
    for await (const _ of req);
    const path = req.url.split('?')[0];
    const send = (status, body, type = 'application/json') => { res.writeHead(status, { 'content-type': type }); res.end(body); };
    if (path === '/token/json/2/device/new') return send(200, jwt({ 'device-id': randomUUID() }), 'text/plain');
    if (path === '/token/json/2/user/new') return send(200, jwt({ 'device-id': randomUUID() }), 'text/plain');
    if (path === '/sync/v4/root') return send(200, JSON.stringify({ hash: root, generation: 1, schemaVersion: 4 }));
    const hash = /^\/sync\/v3\/files\/([0-9a-f]{64})$/.exec(path)?.[1];
    const f = hash && files.get(hash);
    if (f && stall && f.name.endsWith(stall)) return; // never answered
    if (f) return send(200, f.bytes, 'application/octet-stream');
    send(404, 'not found', 'text/plain');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}`;
  return { url, hosts: { authHost: url, rawHost: url, uploadHost: url }, doc, close: () => { server.closeAllConnections(); server.close(); } };
}

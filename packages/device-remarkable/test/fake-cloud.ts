// A reMarkable cloud of the tests' own (decision 0181): the endpoints rmapi-js
// uses, as reMarkable's cloud and rmfakecloud serve them, over HTTP on this
// computer, so the component's tests run rmapi-js's own code with no network.
//
//   POST /token/json/2/device/new   a one-time code → a device token (a pairing)
//   POST /token/json/2/user/new     a device token → a session token (a JWT naming the account)
//   GET  /sync/v4/root              the library's root: its hash, generation, schema (4)
//   PUT  /sync/v3/root              the root changed, only at the generation read (else 412)
//   GET  /sync/v3/files/<hash>      a file by its hash
//   PUT  /sync/v3/files/<hash>      a file, kept by its hash (which must be its sha256)
//
// Every request is recorded, so a test can say what was written.
import { createHash, randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface Request { method: string; path: string; file: string | null }

const jwt = (claims: Record<string, unknown>) =>
  `${Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url')}.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.sig`;

const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');

async function bodyOf(req: IncomingMessage): Promise<Buffer> {
  const parts: Buffer[] = [];
  for await (const c of req) parts.push(c as Buffer);
  return Buffer.concat(parts);
}

export class FakeCloud {
  readonly requests: Request[] = [];
  readonly files = new Map<string, Buffer>();
  root: string;
  generation = 1;
  /** The one-time codes it accepts. */
  readonly codes = new Set<string>(['abcdefgh']);
  /** Device tokens it made, and sessions. */
  private readonly devices = new Set<string>();
  private readonly sessions = new Set<string>();
  /** The account, as session tokens name it. */
  account = { email: 'ana@example.org', name: 'Ana', level: 'connect' };
  /** Reads of the library to answer with nothing at all (as a request to the real cloud sometimes is): how many more. */
  stall = 0;
  /** Reads of the library under way now, and the most at once. */
  inflight = 0;
  peak = 0;
  /** A file to answer a read of with nothing at all, once: the first whose name (rmapi-js's `rm-filename`) ends so. */
  stallFile: string | null = null;
  private server: Server | null = null;
  url = '';

  constructor() {
    const empty = Buffer.from('4\n0:.:0:0\n');
    this.root = sha(empty);
    this.files.set(this.root, empty);
  }

  /**
   * A document put in the library as a tablet leaves it (its files as the cloud holds them, from `dir`: `<id>.content`,
   * `<id>.metadata`, `<id>.pdf`, `<id>/<page>.rm`…), in the folder `parent`: its id.
   */
  seed(dir: string, parent: string): string {
    const doc = readdirSync(dir).find((f) => f.endsWith('.content'))!.replace(/\.content$/, '');
    const lines: string[] = [];
    let size = 0;
    const add = (name: string, bytes: Buffer) => {
      const h = sha(bytes);
      this.files.set(h, bytes);
      lines.push(`${h}:0:${name}:0:${bytes.length}`);
      size += bytes.length;
    };
    for (const f of readdirSync(dir, { withFileTypes: true })) {
      if (!f.isFile()) continue;
      let bytes = readFileSync(join(dir, f.name));
      if (f.name.endsWith('.metadata')) bytes = Buffer.from(JSON.stringify({ ...JSON.parse(bytes.toString('utf8')), parent }));
      add(f.name, bytes);
    }
    for (const f of readdirSync(join(dir, doc))) add(`${doc}/${f}`, readFileSync(join(dir, doc, f)));
    lines.sort((a, b) => a.split(':')[2]!.localeCompare(b.split(':')[2]!));
    const index = Buffer.from(`4\n0:${doc}:${lines.length}:${size}\n${lines.join('\n')}\n`);
    this.files.set(sha(index), index);
    // The root's list, with the document in it.
    const [, , ...entries] = this.files.get(this.root)!.toString('utf8').trimEnd().split('\n');
    const all = [...entries.filter((l) => l.split(':')[2] !== doc), `${sha(index)}:0:${doc}:${lines.length}:${size}`].sort((a, b) => a.split(':')[2]!.localeCompare(b.split(':')[2]!));
    const total = all.reduce((n, l) => n + Number(l.split(':')[4]), 0);
    const root = Buffer.from(`4\n0:.:${all.length}:${total}\n${all.join('\n')}\n`);
    this.files.set(sha(root), root);
    this.root = sha(root);
    this.generation++;
    return doc;
  }

  async start(): Promise<this> {
    this.server = createServer((req, res) => {
      void this.handle(req).then(({ status, body, type }) => {
        res.writeHead(status, { 'content-type': type ?? 'application/json' });
        res.end(body);
      }, (e: Error) => {
        res.writeHead(500);
        res.end(e.message);
      });
    });
    await new Promise<void>((r) => this.server!.listen(0, '127.0.0.1', r));
    this.url = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
    return this;
  }

  async stop(): Promise<void> {
    this.server?.closeAllConnections();
    await new Promise<void>((r) => this.server?.close(() => r()) ?? r());
  }

  private async handle(req: IncomingMessage): Promise<{ status: number; body: string | Buffer; type?: string }> {
    const path = (req.url ?? '').split('?')[0]!;
    const method = req.method ?? 'GET';
    this.requests.push({ method, path, file: (req.headers['rm-filename'] as string | undefined) ?? null });
    const body = await bodyOf(req);
    const bearer = /^Bearer (.*)$/.exec(req.headers.authorization ?? '')?.[1] ?? '';

    if (method === 'POST' && path === '/token/json/2/device/new') {
      const { code, deviceID } = JSON.parse(body.toString('utf8')) as { code: string; deviceID: string };
      if (!this.codes.delete(code)) return { status: 400, body: 'Invalid one-time code', type: 'text/plain' };
      const token = jwt({ 'device-id': deviceID, 'auth0-userid': 'auth0|ana', jti: randomUUID() });
      this.devices.add(token);
      return { status: 200, body: token, type: 'text/plain' };
    }
    if (method === 'POST' && path === '/token/json/2/user/new') {
      if (!this.devices.has(bearer)) return { status: 401, body: 'Unauthorized', type: 'text/plain' };
      const claims = JSON.parse(Buffer.from(bearer.split('.')[1]!, 'base64url').toString('utf8')) as { 'device-id': string };
      const session = jwt({ 'device-id': claims['device-id'], 'auth0-profile': { Email: this.account.email, Name: this.account.name }, level: this.account.level, jti: randomUUID() });
      this.sessions.add(session);
      return { status: 200, body: session, type: 'text/plain' };
    }
    if (!this.sessions.has(bearer)) return { status: 401, body: 'Unauthorized', type: 'text/plain' };

    if (method === 'GET' && path.startsWith('/sync/') && this.stall > 0) {
      this.stall--;
      return new Promise(() => undefined);
    }
    if (method === 'GET' && this.stallFile && (req.headers['rm-filename'] as string | undefined)?.endsWith(this.stallFile)) {
      this.stallFile = null;
      return new Promise(() => undefined);
    }
    if (method === 'GET' && path.startsWith('/sync/v3/files/')) {
      this.inflight++;
      this.peak = Math.max(this.peak, this.inflight);
      // Answered a moment later, as over a network, so that reads made at once overlap.
      await new Promise((r) => setTimeout(r, 2));
      this.inflight--;
    }
    if (method === 'GET' && path === '/sync/v4/root') return { status: 200, body: JSON.stringify({ hash: this.root, generation: this.generation, schemaVersion: 4 }) };
    if (method === 'PUT' && path === '/sync/v3/root') {
      const { hash, generation } = JSON.parse(body.toString('utf8')) as { hash: string; generation: number };
      if (generation !== this.generation) return { status: 412, body: '{"message":"precondition failed"}\n' };
      if (!this.files.has(hash)) return { status: 400, body: 'no such file' };
      this.root = hash;
      this.generation++;
      return { status: 200, body: JSON.stringify({ hash: this.root, generation: this.generation }) };
    }
    const file = /^\/sync\/v3\/files\/([0-9a-f]{64})$/.exec(path)?.[1];
    if (file && method === 'GET') {
      const b = this.files.get(file);
      return b ? { status: 200, body: b, type: 'application/octet-stream' } : { status: 404, body: 'not found' };
    }
    if (file && method === 'PUT') {
      if (sha(body) !== file) return { status: 400, body: 'hash does not match' };
      this.files.set(file, body);
      return { status: 200, body: '{}' };
    }
    return { status: 404, body: `no route ${method} ${path}` };
  }
}

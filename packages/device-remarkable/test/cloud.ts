// A reMarkable cloud for the component's tests (decisions 0181, 0277): rmapi-js 15's
// own (`rmapi-js/testing`'s FakeCloud, the core's test cloud: it refuses what the
// account refuses, and logs every request), with what these tests need around it:
//
// - one-time codes it accepts (each once), as reMarkable's cloud does; the library's
//   accepts any;
// - the account a session names (its email, name and plan), as reMarkable's sessions
//   say it;
// - requests left unanswered, as a request to the real cloud sometimes is (0181's
//   spike): until the library's time limit gives them up;
// - requests to the library refused with a 429, as the real cloud asks a client to slow down (0287);
// - how many reads of the library are in flight at once;
// - documents put in the library as a tablet leaves them, from recorded files.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FakeCloud, testHosts, type LoggedRequest } from 'rmapi-js/testing';

const claimsOf = (jwt: string) => JSON.parse(Buffer.from(jwt.split('.')[1] ?? '', 'base64url').toString('utf8')) as Record<string, unknown>;
const withClaims = (jwt: string, more: Record<string, unknown>) => {
  const [h, , s] = jwt.split('.');
  return `${h}.${Buffer.from(JSON.stringify({ ...claimsOf(jwt), ...more })).toString('base64url')}.${s}`;
};

export class TestCloud {
  readonly cloud = new FakeCloud();
  /** The one-time codes it accepts. */
  readonly codes = new Set<string>(['abcdefgh']);
  /** The account, as session tokens name it. */
  account = { email: 'ana@example.org', name: 'Ana', level: 'connect' };
  /** Reads of the library to leave unanswered (as a request to the real cloud sometimes is): how many more. */
  stall = 0;
  /** A file to leave a read of unanswered, once: the first whose name (the `rm-filename` the client sends) ends so. */
  stallFile: string | null = null;
  /** Reads of the library under way now, and the most at once. */
  inflight = 0;
  peak = 0;
  /** Requests to the library to refuse with a 429 ("Too Many Requests"): how many more. */
  tooMany = 0;
  /** Every request that reached the cloud. */
  asked = 0;

  /** The cloud's http, with codes, the account's claims and stalls, as the component's `fetch`. */
  readonly fetch = async (url: string | URL, init: RequestInit = {}): Promise<Response> => {
    const u = new URL(String(url));
    const method = (init.method ?? 'GET').toUpperCase();
    this.asked++;
    if (this.tooMany > 0 && u.pathname.startsWith('/sync/')) {
      this.tooMany--;
      return new Response('{"message":"Too Many Requests"}', { status: 429, headers: { 'content-type': 'application/json' } });
    }
    if (method === 'POST' && u.pathname === '/token/json/2/device/new') {
      // The library sends its bodies as bytes.
      const body = init.body instanceof Uint8Array ? new TextDecoder().decode(init.body) : String(init.body ?? '{}');
      const { code } = JSON.parse(body) as { code?: string };
      if (!code || !this.codes.delete(code)) return new Response('Invalid one-time code', { status: 400 });
    }
    if (method === 'GET' && u.pathname.startsWith('/sync/')) {
      const name = new Headers(init.headers).get('rm-filename') ?? '';
      if (this.stall > 0 || (this.stallFile && name.endsWith(this.stallFile))) {
        if (this.stall > 0) this.stall--;
        else this.stallFile = null;
        // Never answered: given up only when the client stops waiting.
        return new Promise((_, reject) => init.signal?.addEventListener('abort', () => reject(init.signal!.reason)));
      }
    }
    const blob = method === 'GET' && u.pathname.startsWith('/sync/v3/files/');
    if (blob) {
      this.inflight++;
      this.peak = Math.max(this.peak, this.inflight);
      // Answered a moment later, as over a network, so that reads made at once overlap.
      await new Promise((r) => setTimeout(r, 2));
    }
    try {
      const res = await this.cloud.fetch(url, init);
      if (method === 'POST' && u.pathname === '/token/json/2/user/new' && res.status === 200) {
        const token = withClaims(await res.text(), { 'auth0-profile': { Email: this.account.email, Name: this.account.name }, level: this.account.level });
        return new Response(token, { status: 200, headers: res.headers });
      }
      return res;
    } finally {
      if (blob) this.inflight--;
    }
  };

  /** What a client of the component is made with: the cloud's hosts, its http, its socket. */
  options() {
    return { ...testHosts(), fetch: this.fetch, connect: this.cloud.connect };
  }

  /** A folder of the person's own, made on another device: its id. */
  folder(name: string, parent = ''): string {
    const id = this.cloud.newItemId();
    this.cloud.seeding().folder(id, name, parent).put();
    return id;
  }

  /** A PDF of the person's own, added on another device: its id. */
  pdf(name: string, body: Uint8Array, parent = ''): string {
    const id = this.cloud.newItemId();
    this.cloud.seeding().pdf(id, name, body, parent).put();
    return id;
  }

  /**
   * A document put in the library as a tablet leaves it (its files as the cloud holds them, from `dir`: `<id>.content`,
   * `<id>.metadata`, `<id>.pdf`, `<id>/<page>.rm`…), in the folder `parent`: its id.
   */
  seed(dir: string, parent: string): string {
    const doc = readdirSync(dir).find((f) => f.endsWith('.content'))!.replace(/\.content$/, '');
    const files: [string, Uint8Array][] = [];
    for (const f of readdirSync(dir, { withFileTypes: true })) {
      if (!f.isFile()) continue;
      let bytes = new Uint8Array(readFileSync(join(dir, f.name)));
      if (f.name.endsWith('.metadata')) bytes = new TextEncoder().encode(JSON.stringify({ ...JSON.parse(new TextDecoder().decode(bytes)), parent }));
      files.push([f.name, bytes]);
    }
    for (const f of readdirSync(join(dir, doc))) files.push([`${doc}/${f}`, new Uint8Array(readFileSync(join(dir, doc, f)))]);
    this.cloud.seeding().files(doc, files).put();
    return doc;
  }

  /** An item's file, as the cloud holds it. */
  file(id: string, name: string): Uint8Array | undefined {
    return this.cloud.file(id, name);
  }

  /** A document's `.content`, as the cloud holds it. */
  content(id: string): Record<string, unknown> {
    return JSON.parse(new TextDecoder().decode(this.cloud.file(id, `${id}.content`)!)) as Record<string, unknown>;
  }

  /** Every request it was sent, from the `from`th. */
  requests(from = 0): LoggedRequest[] {
    return this.cloud.requests().slice(from);
  }

  /** The items each blob written after the `from`th request was of (by the name the client gave it: `<id>.pdf`, `<id>/<page>.rm`). */
  written(from = 0): Set<string> {
    const out = new Set<string>();
    for (const r of this.requests(from)) {
      if (r.method !== 'PUT') continue;
      const name = r.headers.find(([k]) => k.toLowerCase() === 'rm-filename')?.[1];
      if (name) out.add(name.replace(/[./].*$/, ''));
    }
    return out;
  }
}

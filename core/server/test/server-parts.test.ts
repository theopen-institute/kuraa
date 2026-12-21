// A server's own components (1001): a feature whose manifest says "scope": "server" has its part for the server made
// once as the server starts, where its settings turn it on (off where nothing says), given a context of the server's
// alone (its folder under the server's data, its log, its options, clocks, the network as its manifest says), and closed
// as it stops; a person's server device, a hub as any other, makes none.
import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { z } from 'zod';
import { BYTES, defineRoute, routeError } from '@kuraa-writer/feature-kit';
import { serverRequest, serverRoute, type ServerRoute } from '@kuraa-writer/host-kit';
import { SettingsStore, pairingWords, personKeys, serverAdds, startHub, type AddRequest, type Person, type RunningHub } from '../../host/test/kuraa-host.js';
import { keepComponent, optionTyped, optionsFor, pairServer, startServer, type RunningServer } from '../src/index.js';
import { manifestProblem } from '@kuraa-writer/host';
import { serverComponent } from './fixtures/server-component.js';

const dirs: string[] = [];
const running: { close(): Promise<void> }[] = [];
let testnet: Testnet | null = null;

afterEach(async () => {
  for (const r of running.splice(0).reverse()) await r.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  await testnet?.destroy();
  testnet = null;
});

const tmp = (name: string) => {
  const d = mkdtempSync(join(tmpdir(), `kuraa-server-parts-${name}-`));
  dirs.push(d);
  return d;
};

/** A server with the components given, its settings' `components` as said (none: nothing said). */
async function server(components: ReturnType<typeof serverComponent>[], on?: Record<string, boolean>, more: Parameters<typeof startServer>[0] = {}): Promise<{ s: RunningServer; log: string[]; data: string }> {
  testnet ??= await createTestnet(3);
  const data = more.data ?? tmp('data');
  if (on) writeFileSync(join(data, 'settings.json'), JSON.stringify({ v: 1, settings: { components: on }, changes: [] }));
  const log: string[] = [];
  const s = await startServer({
    data, port: 0, peerPort: 0, dhtPort: 0, bootstrap: testnet.bootstrap as never, log: (m) => log.push(m),
    components: { features: components.map((c) => c.feature), manifests: components.map((c) => c.manifest) },
    ...more,
  });
  running.push(s);
  return { s, log, data };
}

const freePort = () => new Promise<number>((done) => {
  const srv = createServer();
  srv.listen(0, '127.0.0.1', () => {
    const { port } = srv.address() as { port: number };
    srv.close(() => done(port));
  });
});

/** A web side for a server (0170), on this computer behind a proxy, its pages a stand-in. */
async function webSide(): Promise<NonNullable<Parameters<typeof startServer>[0]>['web']> {
  const staticDir = tmp('static');
  mkdirSync(join(staticDir, 'assets'));
  writeFileSync(join(staticDir, 'index.html'), '<!doctype html><title>Kuraa</title>');
  writeFileSync(join(staticDir, 'auth.html'), '<!doctype html><title>Sign in</title>');
  return { domain: 'localhost', behindProxy: true, port: await freePort(), staticDir, name: 'Test server' };
}

/** A manifest's words for routes of a server's web side (1001 §3). */
const WEB = { requires: { 'kuraa.server': '1.0', 'server.web': '1.0' }, may: ['server.web'] };

describe('a server’s own components (1001, step 1)', () => {
  it('makes a part for the server once as it starts where its settings turn it on, given its own folder and nothing of a workspace or a person, and closes it as it stops', async () => {
    const c = serverComponent();
    const { s, log, data } = await server([c], { fixture: true });
    expect(c.made).toMatchObject({ made: 1, closed: 0 });
    expect(log).toContain('fixture: its part for the server opened');
    expect(log).toContain('components: fixture is on');
    // Its context: the server's alone.
    const ctx = c.made.ctx!;
    expect(Object.keys(ctx).sort()).toEqual(['address', 'every', 'fetch', 'id', 'kept', 'log', 'options']);
    expect(ctx.id).toBe('fixture');
    expect(ctx.kept).toBe(join(data, 'components', 'fixture'));
    expect(statSync(ctx.kept).isDirectory()).toBe(true);
    expect(statSync(ctx.kept).mode & 0o077).toBe(0);
    expect(ctx.options()).toEqual({});
    // No web side: no address.
    expect(ctx.address).toBeNull();
    // The network only as its manifest says: it says nothing.
    await expect(ctx.fetch('https://example.org/')).rejects.toThrow(/without its manifest saying it may/);
    // A round on a clock, kept by the server.
    let rounds = 0;
    ctx.every({ ms: 20, first: 0, due: () => void rounds++ });
    await expect.poll(() => rounds).toBeGreaterThan(0);

    await s.close();
    running.splice(running.indexOf(s), 1);
    expect(c.made.closed).toBe(1);
    expect(log).toContain('fixture: its part for the server closed');
    // Closed: its context refuses what reaches beyond it, and its clocks stopped.
    await expect(ctx.fetch('https://example.org/')).rejects.toThrow(/closed/);
    expect(() => ctx.every({ ms: 20, due: () => undefined })).toThrow(/closed/);
    const after = rounds;
    await new Promise((r) => setTimeout(r, 100));
    expect(rounds).toBe(after);
  });

  it('makes none where nothing turns it on, or its settings turn it off; one whose manifest says it is on by default, unless they do', async () => {
    const off = serverComponent('fixture');
    const byDefault = serverComponent('fixture-on', { manifest: { onByDefault: true } });
    const turnedOff = serverComponent('fixture-off', { manifest: { onByDefault: true } });
    const { log } = await server([off, byDefault, turnedOff], { 'fixture-off': false });
    expect(off.made.made).toBe(0);
    expect(turnedOff.made.made).toBe(0);
    expect(byDefault.made.made).toBe(1);
    expect(log).toContain('components: fixture is off here (its settings\' "components" turn it on)');
  });

  it('uses no component that is not a server’s: one with another scope, a server part without its point, or with a part of another kind', async () => {
    const person = serverComponent('fixture-a', { manifest: { scope: 'person', requires: { 'kuraa.host': '6.0' } } });
    const unnamed = serverComponent('fixture-b', { manifest: { requires: { 'kuraa.host': '6.0' } } });
    const both = serverComponent('fixture-c');
    Object.assign(both.feature, { workspace: () => ({}) });
    const { log } = await server([person, unnamed, both], { 'fixture-a': true, 'fixture-b': true, 'fixture-c': true });
    expect([person, unnamed, both].map((c) => c.made.made)).toEqual([0, 0, 0]);
    expect(log.find((l) => l.startsWith('components: fixture-b not used'))).toMatch(/does not require "kuraa.server"/);
    expect(log.find((l) => l.startsWith('components: fixture-c not used'))).toMatch(/has no host part but its part for the server/);
  });

  it('a part whose opening throws is said, and the server starts; one that answers later is taken as it comes', async () => {
    const throws = serverComponent('fixture-throws', { part: () => { throw new Error('no'); } });
    const later = serverComponent('fixture-later');
    const make = later.feature.server!;
    Object.assign(later.feature, { server: (ctx: never) => Promise.resolve().then(() => make(ctx)) });
    const { log } = await server([throws, later], { 'fixture-throws': true, 'fixture-later': true });
    expect(log).toContain('components: fixture-throws: its part for the server could not start: no');
    expect(later.made.made).toBe(1);
    expect(log.some((l) => l.includes('fixture-later: server() answered later'))).toBe(true);
  });

  it('is never made by a person’s server device, nor any hub: its host half loaded there, its part for the server never made', async () => {
    const c = serverComponent();
    const base = tmp('device');
    const app = join(base, 'app');
    // A hub, as a server device's process starts one (serverDeviceProcess.ts) and every app does: the component's host
    // half loaded for a workspace opened.
    const h: RunningHub = await startHub({
      defaultRoot: join(base, 'workspaces'),
      registry: join(app, 'workspaces.json'),
      settings: new SettingsStore(join(app, 'settings.json'), {}, app),
      withoutComponents: true,
      hosts: { timings: { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000 }, features: [c.feature], manifests: [c.manifest] },
    });
    running.push(h);
    await h.hub.create('Notes');
    expect(c.made.made).toBe(0);
    // And the server device's process never reaches what makes server parts.
    const source = readFileSync(join(import.meta.dirname, '../src/serverDeviceProcess.ts'), 'utf8');
    expect(source).not.toMatch(/serverParts|ServerParts/);
    expect(existsSync(join(base, 'components'))).toBe(false);
  });
});

describe('what a server’s components answer on its web side with no one signed in (1001, step 2: server.web)', () => {
  it('answers a component’s routes under /c/<its id>/, as typed routes, paced and bounded by the core, given no cookie and no word of who asks', async () => {
    const calls: Record<string, unknown>[] = [];
    const routes: ServerRoute[] = [
      serverRoute(defineRoute({ method: 'GET', path: 'hello/:name', reply: z.object({ said: z.string() }) }), { why: 'A greeting for anyone, reading nothing of anyone’s', pace: 'page', anyOrigin: true }, (call) => {
        calls.push(call as never);
        return { said: `Hello, ${call.params.name}` };
      }),
      serverRoute(defineRoute({ method: 'POST', path: 'echo', body: z.object({ text: z.string() }), reply: z.object({ said: z.string() }) }), { why: 'Said back, from this server’s own pages alone', pace: 'device', maxBytes: 64 }, ({ body }) => {
        if (body.text === 'fail') throw routeError('conflict', 'Not now');
        return { said: body.text };
      }),
      serverRoute(defineRoute({ method: 'POST', path: 'upload', reply: z.object({ bytes: z.number() }) }), { why: 'An upload kept as it comes, from devices', pace: 'upload', anyOrigin: true, stream: true, maxBytes: 1000 }, async ({ stream }) => {
        let bytes = 0;
        for await (const chunk of stream!) bytes += chunk.length;
        return { bytes };
      }),
      serverRoute(defineRoute({ method: 'GET', path: 'file', reply: BYTES }), { why: 'A file of its own, for anyone', pace: 'page', anyOrigin: true }, () => ({ data: new TextEncoder().encode('hi'), type: 'text/plain' })),
    ];
    const c = serverComponent('acme.fixture', { manifest: WEB, part: () => ({ routes }) });
    const { s, log } = await server([c], { 'acme.fixture': true }, { web: await webSide() });
    const origin = s.web!.origin;
    const url = s.web!.url;
    expect(c.made.ctx!.address).toBe(origin);
    expect(log).toContain('components: acme.fixture is on, answering GET /c/acme.fixture/hello/:name, POST /c/acme.fixture/echo, POST /c/acme.fixture/upload, GET /c/acme.fixture/file');
    // Listed among what the web side answers with no session, saying why.
    expect(s.web!.web.opens.map((o) => o.why)).toContain('acme.fixture: A greeting for anyone, reading nothing of anyone’s');

    // A GET from anywhere: its params decoded, its handler given what a route is and no more (no cookie, no person).
    const hello = await fetch(`${url}/c/acme.fixture/hello/Ada%20L`, { headers: { cookie: '__Host-kuraa=whatever', origin: 'https://elsewhere.example' } });
    expect(hello.status).toBe(200);
    expect(await hello.json()).toEqual({ said: 'Hello, Ada L' });
    expect(hello.headers.get('x-frame-options')).toBe('DENY');
    expect(hello.headers.get('x-content-type-options')).toBe('nosniff');
    expect(Object.keys(calls[0]!).sort()).toEqual(['body', 'params', 'query', 'signal', 'stream']);
    expect(calls[0]!.stream).toBeNull();

    // Not anyOrigin: only from the server's own pages.
    const echo = (body: unknown, headers: Record<string, string> = { origin }) => fetch(`${url}/c/acme.fixture/echo`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
    expect((await echo({ text: 'hi' }, { origin: 'https://elsewhere.example' })).status).toBe(403);
    const said = await echo({ text: 'hi' });
    expect(said.status).toBe(200);
    expect(await said.json()).toEqual({ said: 'hi' });
    // Its body as its route says, and no larger than it takes; a failure in the routes' one shape.
    expect((await echo({ words: 1 })).status).toBe(400);
    expect((await echo({ text: 'x'.repeat(100) })).status).toBe(413);
    const failed = await echo({ text: 'fail' });
    expect(failed.status).toBe(409);
    expect(await failed.json()).toEqual({ error: { code: 'conflict', message: 'Not now' } });

    // Taken as it comes, as bytes alone, no more than it takes.
    const upload = (body: Uint8Array<ArrayBuffer>, type = 'application/octet-stream') => fetch(`${url}/c/acme.fixture/upload`, { method: 'POST', headers: { 'content-type': type }, body });
    expect(await (await upload(new Uint8Array(600))).json()).toEqual({ bytes: 600 });
    expect((await upload(new Uint8Array(10), 'text/plain')).status).toBe(400);
    expect((await upload(new Uint8Array(2000))).status).toBe(413);
    // Bytes sent as they are.
    expect(await (await fetch(`${url}/c/acme.fixture/file`)).text()).toBe('hi');

    // Under /c/, nothing else: not found, never asked for a session.
    expect((await fetch(`${url}/c/acme.fixture/nothing`)).status).toBe(404);
    expect((await fetch(`${url}/c/acme.other/hello/x`)).status).toBe(404);
    // Outside it, as before: a session asked for.
    expect((await fetch(`${url}/hub/api/workspaces`)).status).toBe(401);

    // Paced by the pace it names, for this component apart: an upload's, twenty an hour from one address (two tried above;
    // one said to be larger than it takes refused before it is counted, 1001 §5).
    for (let i = 0; i < 18; i++) expect((await upload(new Uint8Array(1))).status).toBe(200);
    const late = await upload(new Uint8Array(1));
    expect(late.status).toBe(429);
    expect(late.headers.get('retry-after')).toBe('3600');
    // The page's, apart: still answered.
    expect((await fetch(`${url}/c/acme.fixture/hello/Bob`)).status).toBe(200);
  });

  it('refuses as the part opens a route at another’s path, at the top for one from elsewhere, or at the core’s; answers one of Kuraa’s own at the top', async () => {
    const route = (path: string, o: { top?: boolean; method?: 'GET' | 'POST' } = {}) => serverRoute(defineRoute({ method: o.method ?? 'GET', path, reply: z.object({ at: z.string() }) }), { why: 'Where it is, for anyone to ask', pace: 'page', anyOrigin: true, ...(o.top ? { top: true } : {}) }, () => ({ at: path }));
    const own = serverComponent('fixture', { manifest: WEB, part: () => ({ routes: [route('hello', { top: true }), route('c/acme.fixture/hello', { top: true }), route('auth/x', { top: true }), route('reports/key', { top: true }), route('mine')] }) });
    const elsewhere = serverComponent('acme.fixture', { manifest: WEB, part: () => ({ routes: [route('hi', { top: true }), route('mine')] }) });
    const unsaid = serverComponent('acme.unsaid', { manifest: { requires: { 'kuraa.server': '1.0' } }, part: () => ({ routes: [route('mine')] }) });
    const { s, log } = await server([own, elsewhere, unsaid], { fixture: true, 'acme.fixture': true, 'acme.unsaid': true }, { web: await webSide() });
    const url = s.web!.url;
    expect(log).toContain('components: acme.fixture: a route not answered: GET hi is at the top of the server\'s paths, which Kuraa\'s own components alone may be: a component from elsewhere answers under /c/acme.fixture/');
    expect(log).toContain('components: fixture: a route not answered: GET c/acme.fixture/hello is under /c/, where each component\'s are under its own id: not another\'s');
    expect(log).toContain('components: fixture: a route not answered: GET auth/x is at a path the server keeps for itself (/auth)');
    expect(log).toContain('components: acme.unsaid: its routes are not answered: its manifest names "server.web" in "requires" and in "may"');
    // One of Kuraa's own at the top, and each under its own id.
    expect(await (await fetch(`${url}/hello`)).json()).toEqual({ at: 'hello' });
    expect(await (await fetch(`${url}/c/fixture/mine`)).json()).toEqual({ at: 'mine' });
    expect(await (await fetch(`${url}/c/acme.fixture/mine`)).json()).toEqual({ at: 'mine' });
    expect((await fetch(`${url}/c/acme.unsaid/mine`)).status).toBe(404);
    expect((await fetch(`${url}/hi`)).status).toBe(401);
    // A path another component answers (the reports inbox's key, one of Kuraa's own, on by default) stays that one's.
    expect(await (await fetch(`${url}/reports/key`)).json()).toEqual({ error: { code: 'not-found', message: 'This server takes no reports' } });
    expect(log).toContain('components: fixture: a route not answered: GET reports/key could be the same path as server-reports\'s GET /reports/key');
  });
});

describe('what a server’s components answer its people’s computers (1001, step 3: server.requests)', () => {
  /** Pairing words taken and claimed, as the app does: `who` given `role` (the owner's words, or `code`, an admin's). */
  async function claimed(s: RunningServer, who: Person, role: 'owner' | 'admin', code?: string) {
    const { readServerLine, askServer } = await serverAdds();
    const { redeemPairing } = await pairingWords();
    const offer = code ? null : await pairServer(s.data);
    const got = await redeemPairing(code ?? offer!.code, { bootstrap: testnet!.bootstrap as never, ms: 20_000 });
    const line = readServerLine(got.line)!;
    expect(await askServer(line.at, { t: 'claim', claim: line.claim! }, { bootstrap: testnet!.bootstrap as never, as: who })).toMatchObject({ t: 'claimed', role });
    if (offer) expect(await offer.until).toBe('paired');
    return line;
  }

  it('answers a request for whom it says (an admin: its owner and admins), refusing anyone else by its code before the component hears of it; its body and answer as it says', async () => {
    const heard: { kind: string; from: unknown; body: unknown }[] = [];
    const c = serverComponent('acme.fixture', {
      manifest: { requires: { 'kuraa.server': '1.0', 'server.requests': '1.0' }, may: ['server.requests'] },
      part: () => ({
        requests: [
          serverRequest({ kind: 'hello', who: 'admin', body: z.object({ name: z.string() }), reply: z.object({ said: z.string() }), answer: ({ body, from }) => {
            heard.push({ kind: 'hello', from, body });
            return { said: `Hello, ${body.name}, from ${from.name}` };
          } }),
          serverRequest({ kind: 'open-to-all', who: 'anyone', answer: ({ from }) => ({ you: from.role }) }),
          serverRequest({ kind: 'owners', who: 'owner', answer: () => 'yes' }),
          serverRequest({ kind: 'throws', who: 'anyone', answer: () => { throw new Error('not today'); } }),
        ],
      }),
    });
    const { s, log } = await server([c], { 'acme.fixture': true });
    expect(log).toContain('components: acme.fixture is on, answering hello (asked by its admin), open-to-all (asked by anyone), owners (asked by its owner), throws (asked by anyone)');
    const keys = await personKeys();
    const [ada, bob, carl] = await Promise.all(['Ada', 'Bob', 'Carl'].map((n) => keys.createPerson(n, join(tmp(n), 'person.json'))));
    const { askServer, ServerAskError } = await serverAdds();
    const line = await claimed(s, ada!, 'owner');
    const ask = (r: AddRequest, as: Person) => askServer(line.at, r, { bootstrap: testnet!.bootstrap as never, as });
    const words = (await ask({ t: 'admin-words' }, ada!)) as { code: string };
    await claimed(s, bob!, 'admin', words.code);
    const hello = (as: Person, body: unknown = { name: 'there' }) => ask({ t: 'component', feature: 'acme.fixture', kind: 'hello', body }, as);
    const refusal = async (p: Promise<unknown>) => {
      const e = await p.then(() => null, (x: unknown) => x);
      expect(e).toBeInstanceOf(ServerAskError);
      return { code: (e as InstanceType<typeof ServerAskError>).code, message: (e as Error).message };
    };

    // Its owner and an admin: answered, as who they are.
    expect(await hello(ada!)).toEqual({ t: 'component', body: { said: 'Hello, there, from Ada' }, name: line.name });
    expect(await hello(bob!)).toEqual({ t: 'component', body: { said: 'Hello, there, from Bob' }, name: line.name });
    expect(heard.map((h) => h.from)).toEqual([{ id: ada!.id, name: 'Ada', role: 'owner', account: false }, { id: bob!.id, name: 'Bob', role: 'admin', account: false }]);
    // Anyone else: refused by its code, the component never told.
    expect(await refusal(hello(carl!))).toEqual({ code: 'no-role', message: expect.stringMatching(/not this server’s owner or an admin/) });
    expect(heard).toHaveLength(2);
    // The owner's alone: an admin refused.
    expect(await refusal(ask({ t: 'component', feature: 'acme.fixture', kind: 'owners' }, bob!))).toMatchObject({ code: 'not-owner' });
    expect(await ask({ t: 'component', feature: 'acme.fixture', kind: 'owners' }, ada!)).toMatchObject({ t: 'component', body: 'yes' });
    // Anyone's: anyone, as the identity they ask as.
    expect(await ask({ t: 'component', feature: 'acme.fixture', kind: 'open-to-all' }, carl!)).toMatchObject({ t: 'component', body: { you: null } });
    // Its body as it says, else refused before it hears; no such request; one that throws, said.
    expect(await refusal(hello(ada!, { name: 7 }))).toMatchObject({ code: 'bad-request' });
    expect(heard).toHaveLength(2);
    expect(await refusal(ask({ t: 'component', feature: 'acme.fixture', kind: 'nothing' }, ada!))).toMatchObject({ code: 'no-such-request' });
    expect(await refusal(ask({ t: 'component', feature: 'acme.other', kind: 'hello' }, ada!))).toMatchObject({ code: 'no-such-request' });
    expect(await refusal(ask({ t: 'component', feature: 'acme.fixture', kind: 'throws' }, carl!))).toMatchObject({ code: 'failed', message: expect.stringMatching(/not today/) });
  });

  it('answers none of a component whose manifest does not say it may, nor one turned off', async () => {
    const asked = { n: 0 };
    const part = () => ({ requests: [serverRequest({ kind: 'hello', who: 'anyone', answer: () => ++asked.n })] });
    const unsaid = serverComponent('acme.unsaid', { manifest: { requires: { 'kuraa.server': '1.0', 'server.requests': '1.0' } }, part });
    const off = serverComponent('acme.off', { manifest: { requires: { 'kuraa.server': '1.0', 'server.requests': '1.0' }, may: ['server.requests'] }, part });
    const { s, log } = await server([unsaid, off], { 'acme.unsaid': true });
    expect(log).toContain('components: acme.unsaid: its requests are not answered: its manifest names "server.requests" in "requires" and in "may"');
    const ada = await (await personKeys()).createPerson('Ada', join(tmp('ada'), 'person.json'));
    const line = await claimed(s, ada, 'owner');
    const { askServer } = await serverAdds();
    for (const feature of ['acme.unsaid', 'acme.off']) {
      await expect(askServer(line.at, { t: 'component', feature, kind: 'hello' }, { bootstrap: testnet!.bootstrap as never, as: ada })).rejects.toMatchObject({ code: 'no-such-request' });
    }
    expect(asked.n).toBe(0);
  });
});

describe('a server component’s options (1001, step 4)', () => {
  /** A manifest's options: a key's file (a secret), a name, a count with its default, and whether it is taken. */
  const OPTIONS = {
    options: {
      type: 'object',
      properties: {
        keyFile: { type: 'string', secret: 'file', description: 'The key' },
        name: { type: 'string', maxLength: 20 },
        count: { type: 'integer', minimum: 1, default: 3 },
        takes: { type: 'boolean', default: false },
      },
      required: ['keyFile'],
    },
  };

  it('gives a part its options as kept with the server’s settings, those given on its command line winning, each as its manifest says; read again as they change', async () => {
    const c = serverComponent('fixture', { manifest: OPTIONS });
    const testnetData = tmp('opts');
    writeFileSync(join(testnetData, 'settings.json'), JSON.stringify({ v: 1, settings: { components: { fixture: true }, componentOptions: { fixture: { keyFile: '/etc/key.p8', name: 'Kept', count: 0, stray: 1 } } }, changes: [] }));
    const { log, data } = await server([c], undefined, { data: testnetData, componentOptions: { fixture: { name: 'Given' } } });
    expect(c.made.made).toBe(1);
    // Its defaults, what is kept, what is given (which wins); what it does not take left out and said.
    expect(c.made.ctx!.options()).toEqual({ keyFile: '/etc/key.p8', name: 'Given', count: 3, takes: false });
    expect(log).toContain('components: fixture: an option left out: count is at least 1, not 0');
    expect(log).toContain('components: fixture: an option left out: stray is not one of its options');
    // Set meanwhile (as `kuraa server components` does, from another process): read again.
    await keepComponent(data, 'fixture', { options: { takes: true, count: null } });
    expect(c.made.ctx!.options()).toMatchObject({ takes: true, count: 3 });
  });

  it('does not start a part whose required options nothing set, saying how to set them', async () => {
    const c = serverComponent('fixture', { manifest: OPTIONS });
    const { log } = await server([c], { fixture: true });
    expect(c.made.made).toBe(0);
    expect(log).toContain('components: fixture is on, but does not start until its option keyFile is set (kuraa server components fixture keyFile=…)');
  });

  it('takes a value typed for an option as its type reads it, a secret as a file’s path that is there, and refuses one it does not take', () => {
    const props = OPTIONS.options.properties as never as Record<string, Parameters<typeof optionTyped>[1]>;
    const dir = tmp('typed');
    writeFileSync(join(dir, 'key.p8'), 'secret');
    expect(optionTyped('count', props.count, '5')).toBe(5);
    expect(() => optionTyped('count', props.count, '1.5')).toThrow('count is a whole number, not 1.5');
    expect(optionTyped('takes', props.takes, 'true')).toBe(true);
    expect(() => optionTyped('takes', props.takes, 'yes')).toThrow('takes is true or false');
    expect(optionTyped('keyFile', props.keyFile, 'key.p8', dir)).toBe(join(dir, 'key.p8'));
    expect(() => optionTyped('keyFile', props.keyFile, 'nothing.p8', dir)).toThrow(/there is no file at/);
    expect(() => optionTyped('other', undefined, 'x')).toThrow('other is not one of its options');
    expect(optionsFor(OPTIONS.options as never, { name: 'x'.repeat(21) }, undefined).left).toEqual(['name is at most 20 characters']);
  });

  it('refuses a manifest whose options are not as a server’s feature’s may be', () => {
    const m = (more: object) => ({ id: 'fixture', label: 'Fixture', host: './host.js', scope: 'server', brings: { features: ['fixture'] }, requires: { 'kuraa.server': '1.0' }, ...more });
    expect(manifestProblem(m(OPTIONS), true)).toBeNull();
    expect(manifestProblem(m({ options: { type: 'object', properties: { key: { type: 'object' } } } }), true)).toMatch(/each of its "options"/);
    expect(manifestProblem(m({ options: { type: 'object', properties: { key: { type: 'string', secret: 'file', default: '/k' } } } }), true)).toMatch(/with no default/);
    expect(manifestProblem(m({ options: { type: 'object', properties: {}, required: ['key'] } }), true)).toMatch(/names options it has/);
    expect(manifestProblem({ ...m(OPTIONS), scope: 'person', requires: { 'kuraa.host': '6.0' } }, true)).toMatch(/only a server's feature has/);
  });
});

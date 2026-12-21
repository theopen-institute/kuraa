// A server's own components (1001): a feature whose manifest says "scope": "server" has its part for the server made
// once as the server starts, where its settings turn it on (off where nothing says), given a context of the server's
// alone (its folder under the server's data, its log, its options, clocks, the network as its manifest says), and closed
// as it stops; a person's server device, a hub as any other, makes none.
import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { SettingsStore, startHub, type RunningHub } from '../../host/test/kuraa-host.js';
import { startServer, type RunningServer } from '../src/index.js';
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
  const data = tmp('data');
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

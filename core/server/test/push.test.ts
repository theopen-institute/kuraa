// The wake relay (0400), a component of the server's since 1001 §6 (components/server-push): where whoever runs the
// server gives it the app's push key (its options, or the flags read as them), its web side answers a phone's
// registering, a device's wake and a forget at /push/, as phones and devices already out ask; without, it does not start.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FeatureSettings } from '@kuraa-writer/feature-kit';
import { serverPush, type MakeSender, type Pushed } from '@kuraa-writer/server-push';
import pkg from '@kuraa-writer/server-push/package.json' with { type: 'json' };
import { Web } from '../src/web.js';
import { ServerParts, serverFeatures } from '../src/serverParts.js';

const dirs: string[] = [];
const closing: { close(): Promise<void> }[] = [];
const temp = () => {
  const d = mkdtempSync(join(tmpdir(), 'kuraa-push-'));
  dirs.push(d);
  return d;
};
afterEach(async () => {
  for (const w of closing.splice(0).reverse()) await w.close();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const DEVICE = 'ab'.repeat(32);

/** A web side with the wake relay, its options as kept and given, its pushes a test's: where it is, and what it was told. */
async function site(kept: FeatureSettings, given?: FeatureSettings) {
  const data = temp();
  const sent: [string, boolean][] = [];
  const made: Parameters<MakeSender>[0][] = [];
  const o = { answer: 'sent' as Pushed };
  let closed = 0;
  const sender: MakeSender = async (options) => {
    made.push(options);
    return { send: async (device, sandbox) => (sent.push([device, sandbox]), o.answer), close: async () => void closed++ };
  };
  const log: string[] = [];
  const parts = new ServerParts({ data, address: null, on: {}, kept: () => ({ 'server-push': kept }), ...(given ? { given: { 'server-push': given } } : {}), log: (m) => log.push(m) });
  await parts.open(serverFeatures({ features: [serverPush(sender)], manifests: [pkg.kuraa] }));
  closing.push(parts);
  const staticDir = temp();
  mkdirSync(join(staticDir, 'assets'));
  writeFileSync(join(staticDir, 'index.html'), '<!doctype html><title>Kuraa</title>');
  writeFileSync(join(staticDir, 'auth.html'), '<!doctype html><title>Sign in</title>');
  const serverDevices = { onSessionsEnded: () => undefined, onDied: () => undefined, session: async () => null, sessionOf: async () => null, findPasskey: async () => null };
  const web = new Web({ domain: 'localhost', origin: 'http://localhost', host: '127.0.0.1', port: 0, staticDir, serverDevices: serverDevices as never, server: { publishedPage: async () => null } as never, serverKey: 'ab'.repeat(32), name: 'Field server', parts });
  const { port } = await web.start();
  closing.push(web);
  const url = `http://127.0.0.1:${port}`;
  const post = (call: string, body: unknown) => fetch(`${url}/push/${call}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { url, post, sent, made, o, log, parts, closed: () => closed };
}

describe('the wake relay, a component of the server’s', () => {
  it('registers a phone, wakes it and forgets it at /push/, as phones and devices already out ask; its options as kept, the flags winning', async () => {
    const { post, sent, made, o, parts, closed } = await site({ keyFile: '/keys/apns.p8', keyId: 'KEYID', team: 'TEAM' }, { keyId: 'FLAG' });
    expect(made).toEqual([{ keyFile: '/keys/apns.p8', keyId: 'FLAG', team: 'TEAM', topic: 'org.kuraa.ios' }]);
    const r = await post('register', { device: DEVICE, sandbox: true });
    expect(r.status).toBe(200);
    const { token } = (await r.json()) as { token: string };
    expect(token).toMatch(/^[A-Za-z0-9_-]{32}$/);
    // Pushed to once as it registered, then woken.
    expect(await (await post('wake', { token })).json()).toEqual({ woken: 'now' });
    expect(sent).toEqual([[DEVICE, true], [DEVICE, true]]);
    expect((await post('wake', { token: 'x'.repeat(32) })).status).toBe(404);
    expect((await post('register', { device: 'not hex' })).status).toBe(400);
    o.answer = 'failed';
    const later = await post('register', { device: 'cd'.repeat(32) });
    expect(later.status).toBe(503);
    expect(await later.json()).toEqual({ error: { code: 'unavailable', message: 'Apple’s push service could not be reached: try again later' } });
    expect((await post('forget', { token })).status).toBe(200);
    expect((await post('forget', { token })).status).toBe(404);
    // Not JSON: refused.
    expect((await fetch(`${(await post('x', {})).url.replace(/\/push\/x$/, '')}/push/wake`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{' })).status).toBe(400);
    await parts.close();
    expect(closed()).toBe(1);
  });

  it('does not start without the app’s push key, saying which options it needs', async () => {
    const { post, made, log } = await site({});
    expect(made).toEqual([]);
    expect(log).toContain('components: server-push is on, but does not start until its options keyFile, keyId, team are set (kuraa server components server-push keyFile=… keyId=… team=…)');
    expect((await post('register', { device: DEVICE })).status).not.toBe(200);
  });
});

// The catalogue paced by the device's budget (0988, 0944, 0389): looked at and its versions fetched on their own only
// while the device spends; put off, said once, while it saves data or battery or is offline, and done once it spends
// again; asked for (Check for updates), done regardless.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { ed25519 } from '@noble/curves/ed25519.js';
import { zipSync, strToU8 } from 'fflate';
import { DeviceBudget } from '../src/budget.js';
import { fetchedVersions } from '../src/catalogue-fetched.js';
import { HubComponents } from '../src/hub-components.js';
import type { SerialQueue } from '../src/base/serial.js';
import type { SettingsView } from '../src/settings.js';

const secret = ed25519.utils.randomSecretKey();
const KEY = Buffer.from(ed25519.getPublicKey(secret)).toString('base64');
const URL_ = 'https://example.org/catalogue.json';
const manifest = { id: 'demo', host: './host.mjs', brings: { features: ['demo'] }, requires: { 'kuraa.host': '6.0' } };
const zip = zipSync({
  'package.json': strToU8(JSON.stringify({ name: '@kuraa-writer/demo', version: '1.1.0', type: 'module', kuraa: manifest })),
  'host.mjs': strToU8("export default { id: 'demo', label: 'fetched', workspace: () => ({}) };\n"),
});
const zipUrl = 'https://example.org/demo-1.1.0.zip';
const catalogue = new TextEncoder().encode(JSON.stringify({
  catalogue: 1, serial: 1, issued: '2026-12-19T10:00:00Z', expires: '2099-01-01T00:00:00Z',
  components: [{
    id: 'demo', label: 'Demo', description: '', author: { name: 'Kuraa' },
    versions: [{ version: '1.1.0', manifest, package: '@kuraa-writer/demo', writes: [], archive: { url: zipUrl, size: zip.byteLength, sha256: createHash('sha256').update(zip).digest('hex') } }],
  }],
}));

let dir: string;
let asked: string[];
let logs: string[];
const serve = (async (url: string | URL | Request) => {
  const u = String(url);
  asked.push(u);
  if (u === URL_) return new Response(Buffer.from(catalogue));
  if (u === `${URL_}.sig`) return new Response(Buffer.from(ed25519.sign(catalogue, secret)).toString('base64'));
  if (u === zipUrl) return new Response(Buffer.from(zip));
  return new Response('', { status: 404 });
}) as typeof fetch;

function componentsWith(budget: DeviceBudget): HubComponents {
  return new HubComponents({
    o: { componentsDir: dir, hosts: { manifests: [{ ...manifest, version: '1.0.0' }] } },
    serial: {} as SerialQueue,
    mayOwn: () => undefined,
    runsHere: () => true,
    budget,
    catalogue: { keys: [KEY], url: URL_, fetch: serve },
    reconfigure: async () => undefined,
    settingsView: async () => ({}) as SettingsView,
    log: (m) => logs.push(m),
  });
}

async function until(cond: () => boolean | Promise<boolean>, what: string): Promise<void> {
  const end = Date.now() + 10_000;
  while (!(await cond())) {
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 20));
  }
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'kuraa-catalogue-budget-'));
  asked = [];
  logs = [];
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('the catalogue and the budget (0988)', () => {
  it('waits while the device saves data, says so once, and looks and fetches once it may spend again', async () => {
    const budget = new DeviceBudget();
    budget.setChoices({ saveBattery: 'system', saveData: 'always' });
    const c = componentsWith(budget);
    await c.readCatalogue();
    await c.readCatalogue();
    expect(asked).toEqual([]);
    expect(c.catalogueStanding()?.fetched).toBeNull();
    expect(logs.filter((m) => m.includes('wait while this device saves data'))).toHaveLength(1);
    // Data spent again: looked at, and the newer version fetched, on their own.
    budget.setChoices({ saveBattery: 'system', saveData: 'never' });
    await until(async () => (await fetchedVersions(dir, 'demo')).includes('1.1.0'), 'the version fetched');
    expect(asked).toEqual([URL_, `${URL_}.sig`, zipUrl]);
    expect(typeof c.catalogueStanding()?.fetched).toBe('number');
    c.close();
  });

  it('waits while the device saves battery, or is offline', async () => {
    const budget = new DeviceBudget();
    budget.setFacts({ lowPower: true });
    const c = componentsWith(budget);
    await c.readCatalogue();
    expect(asked).toEqual([]);
    expect(logs.some((m) => m.includes('saves battery'))).toBe(true);
    budget.setFacts({ online: false });
    await new Promise((r) => setTimeout(r, 50));
    expect(asked).toEqual([]);
    budget.setFacts({});
    await until(async () => (await fetchedVersions(dir, 'demo')).includes('1.1.0'), 'the version fetched');
    c.close();
  });

  it('looks and fetches when asked for, whatever the budget says', async () => {
    const budget = new DeviceBudget();
    budget.setFacts({ expensive: true });
    const c = componentsWith(budget);
    await c.readCatalogue(true);
    await until(async () => (await fetchedVersions(dir, 'demo')).includes('1.1.0'), 'the version fetched');
    expect(asked).toEqual([URL_, `${URL_}.sig`, zipUrl]);
    expect(logs.some((m) => m.includes('wait while'))).toBe(false);
    c.close();
  });
});

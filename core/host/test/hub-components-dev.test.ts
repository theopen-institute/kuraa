// A component an author is making (--component-dev, 0196 step 11): watched as its build changes, and loaded again,
// what it brought before taken out as what it brings now is put in (1000 C3).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DeviceBudget } from '../src/budget.js';
import { loadComponents, withLoaded } from '../src/component-packages.js';
import { HubComponents } from '../src/hub-components.js';
import type { HubOptions } from '../src/hub-types.js';
import type { SerialQueue } from '../src/base/serial.js';
import type { SettingsView } from '../src/settings.js';

let dir: string;
let logs: string[];

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'kuraa-component-dev-'));
  logs = [];
  // A shown type with its service in the host (0428 §6), and a page half, each built into a folder of its own.
  mkdirSync(join(dir, 'host'));
  mkdirSync(join(dir, 'dist'));
  writeFileSync(join(dir, 'package.json'), JSON.stringify({
    name: '@acme/box', type: 'module',
    kuraa: { id: 'acme.box', host: './host/host.mjs', page: './dist/page.js', brings: { formats: ['acme.box'] }, requires: { 'kuraa.host': '6.0', 'kuraa.page': '6.0' } },
  }));
  writeFileSync(join(dir, 'host', 'host.mjs'), `export default {
    type: { shown: true, id: 'acme.box', version: 1, label: 'Boxes', match: (p) => p.endsWith('.box'), mediaType: 'application/octet-stream' },
    service: { label: 'Box maker', open: () => ({ routes: [] }) },
  };\n`);
  writeFileSync(join(dir, 'dist', 'page.js'), 'export default {};\n');
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

async function until(cond: () => boolean, what: string): Promise<void> {
  const end = Date.now() + 10_000;
  while (!cond()) {
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 20));
  }
}

describe('a component an author is making', () => {
  it('is loaded again as its page half is built, its shown type’s service replaced, not added again', async () => {
    const loaded = await loadComponents([dir], { tolerant: true, from: 'flag' });
    expect(loaded.components[0]?.problem ?? null).toBeNull();
    const o: Pick<HubOptions, 'hosts'> = { hosts: withLoaded({}, loaded) };
    let reconfigured = 0;
    const c = new HubComponents({
      o,
      serial: ((fn) => fn({} as never)) as SerialQueue,
      mayOwn: () => undefined,
      runsHere: () => true,
      budget: new DeviceBudget(),
      reconfigure: async () => void reconfigured++,
      settingsView: async () => ({}) as SettingsView,
      log: (m) => logs.push(m),
    });
    c.watchComponents(new Map([[dir, loaded]]));
    try {
      // Its page half built again: loaded again.
      writeFileSync(join(dir, 'dist', 'page.js'), 'export default { again: true };\n');
      await until(() => reconfigured >= 1, 'the component loaded again');
      await c.reloadComponent(dir);
      expect(o.hosts?.formatServices?.map(([type]) => type)).toEqual(['acme.box']);
      expect(o.hosts?.types?.map((t) => t.id)).toEqual(['acme.box']);
    } finally {
      c.close();
    }
  });
});

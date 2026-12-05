// The component tested as its author would test it: built, checked, and on a real Kuraa host.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { checkComponent, startTestHost, type TestHost } from '@kuraa/component-test';
// @ts-expect-error: the build script is plain JavaScript.
import { buildComponent } from '../build.mjs';

const ROOT = join(import.meta.dirname, '..');
let host: TestHost;

beforeAll(async () => {
  await (buildComponent as (root: string) => Promise<void>)(ROOT);
  host = await startTestHost({ components: [ROOT] });
}, 60_000);
afterAll(async () => host?.close());

describe('the Hello component', () => {
  it('is ready to add', async () => {
    expect(await checkComponent(ROOT)).toEqual([]);
  });

  it('is a feature of the host, on, its route answering', async () => {
    const { features } = await host.json<{ features: { id: string; on: boolean }[] }>('/api/features');
    expect(features.map((f) => [f.id, f.on])).toEqual([['example.hello', true]]);
    expect(await host.json('/api/features/example.hello/hello')).toEqual({ hello: 'from the host' });
  });

  it('gives the page its half', async () => {
    const { clients } = await host.json<{ clients: { id: string; url: string }[] }>('/api/component-clients');
    expect(clients).toEqual([{ id: 'example.hello', url: '/components/example.hello/0.1.0/client.js', requires: { 'kuraa.host': '5.0', 'kuraa.page': '5.0', 'shell.menus': '1.0' } }]);
    const module = await fetch(host.url + clients[0]!.url);
    expect(module.status).toBe(200);
    expect(await module.text()).toContain('from "@kuraa/feature-kit/client"');
  });
});

// The component tested as its author would test it: built, checked, and on a real Kuraa host; its page part on its own,
// with a fake of the page's context (0417 §12).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { checkComponent, startTestHost, type TestHost } from '@kuraa-writer/component-test';
import { contributionsOf, fakeFooterDocument, fakePageContext } from '@kuraa-writer/component-test/fakes';
import { SHELL_MENUS_2 } from '@kuraa-writer/page-kit';
import manifest from '../package.json' with { type: 'json' };
import hello from '../src/client.js';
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
    // Its address: its version and a stamp of what is served, so that a build at the same version reaches the page.
    expect(clients).toEqual([{ id: 'example.hello', url: expect.stringMatching(/^\/components\/example\.hello\/0\.1\.0-[0-9a-f]{12}\/client\.js$/), requires: { 'kuraa.host': '6.0', 'kuraa.page': '6.0', 'shell.menus': '2.0' }, features: ['example.hello'] }]);
    const module = await fetch(host.url + clients[0]!.url);
    expect(module.status).toBe(200);
    expect(await module.text()).toContain('from "@kuraa-writer/page-kit"');
  });
});

describe('its page part', () => {
  it('says hello from its command, and has a line in a document’s ⋯ menu', () => {
    const ctx = fakePageContext({ id: 'example.hello', may: manifest.kuraa.may });
    const [menus] = contributionsOf(ctx.start(hello), SHELL_MENUS_2);
    expect(menus!.group).toBe('Hello');
    menus!.commands!.find((c) => c.id === 'say-hello')!.run!();
    expect(ctx.notified).toEqual([{ text: 'Hello from a component.', kind: 'info', document: false }]);
    expect(menus!.documentMenu!(fakeFooterDocument({ path: 'a.md' }))).toEqual([{ note: 'Hello from a component', testid: 'example-hello' }]);
  });

  it('says nothing where its manifest does not say it may', () => {
    const ctx = fakePageContext({ id: 'example.hello', may: [] });
    const [menus] = contributionsOf(ctx.start(hello), SHELL_MENUS_2);
    expect(() => menus!.commands![0]!.run!()).toThrow('"may": ["notify"]');
  });
});

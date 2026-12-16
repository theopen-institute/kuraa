// The person's workspaces on this device (0629): the hub's `kuraa.workspaces`, as a person part is given it (the list,
// changes told, reading and changing an open one through its own host's checks, each as the manifest says it may), and
// the system's search for the host's side, given as the hub's person's.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { standardManifests } from '@kuraa-writer/own-components';
import { defineHost, servicePoint, WORKSPACES_SERVICE, type PersonContext, type WorkspacesChange, type WorkspacesService } from '@kuraa-writer/host-kit';
import type { Platform, SearchIndexService } from '@kuraa-writer/platform-kit';
import { startHub, type RunningHub } from './kuraa-host.js';
import { manifestOf } from './manifest-of.js';

const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 };
const SEARCH_INDEX = servicePoint<SearchIndexService>('platform.searchIndex', 1);
const dirs: string[] = [];
const running: RunningHub[] = [];

afterEach(async () => {
  for (const r of running.splice(0)) await r.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** What the parts were given, by feature: their context, and what they were told. */
const given = new Map<string, { ctx: PersonContext; told: WorkspacesChange[] }>();

/** A feature whose person part asks for the person's workspaces, and is told each change. */
const across = (id: string) => defineHost({
  id,
  person: (ctx) => {
    const told: WorkspacesChange[] = [];
    ctx.service(WORKSPACES_SERVICE)?.on((c) => void told.push(c));
    given.set(id, { ctx, told });
    return {};
  },
});

async function hub() {
  const root = mkdtempSync(join(tmpdir(), 'kuraa-here-'));
  dirs.push(root);
  const put: unknown[] = [];
  const services: { [name: string]: unknown } = {
    searchIndex: { put: async (items: unknown) => void put.push(items), remove: async () => undefined, forget: async () => undefined, clear: async () => undefined },
  };
  const platform = { get: (n: string) => services[n] ?? null, has: (n: string) => n in services, offered: () => Object.keys(services) } as unknown as Platform;
  const h = await startHub({
    root,
    platform,
    hosts: {
      features: [across('reader'), across('looker')],
      manifests: [
        ...standardManifests,
        manifestOf('reader', { scope: 'person', onByDefault: true, requires: { 'kuraa.host.person': '1.0', 'kuraa.workspaces': '1.0' }, uses: { 'platform.searchIndex': '1.0' }, may: ['workspaces.read', 'workspaces.edit'] }),
        manifestOf('looker', { scope: 'person', onByDefault: true, requires: { 'kuraa.host.person': '1.0', 'kuraa.workspaces': '1.0' }, uses: { 'platform.searchIndex': '1.0' } }),
      ],
      timings: FAST,
    },
  });
  running.push(h);
  return { h, put };
}

async function workspace(h: RunningHub, name: string): Promise<{ id: string; path: string }> {
  const r = await fetch(`${h.url}/hub/api/workspaces`, { method: 'POST', headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'new', name }) });
  expect(r.status).toBe(201);
  return ((await r.json()) as { workspace: { id: string; path: string } }).workspace;
}

/** The service as a part was given it, once its parts have started. */
async function serviceOf(feature: string): Promise<WorkspacesService> {
  await vi.waitFor(() => expect(given.get(feature)).toBeDefined(), { timeout: 10_000 });
  return given.get(feature)!.ctx.service(WORKSPACES_SERVICE)!;
}

describe('the person’s workspaces on this device (kuraa.workspaces)', () => {
  it('lists them, reads an open one through its own host’s checks, and changes one only where it may', async () => {
    given.clear();
    const { h } = await hub();
    const thesis = await workspace(h, 'Thesis');
    const notes = await workspace(h, 'Notes');
    writeFileSync(join(thesis.path, 'one.md'), '---\ntitle: One\n---\n\nIt *began* with a word.\n');
    symlinkSync(join(notes.path, 'secret.md'), join(thesis.path, 'link.md'));
    writeFileSync(join(notes.path, 'secret.md'), 'Not through a link.\n');

    const ws = await serviceOf('reader');
    const listed = await ws.list();
    expect(listed.map((w) => [w.id, w.name, w.open])).toEqual([[thesis.id, 'Thesis', true], [notes.id, 'Notes', true]]);

    // Its documents as its index has them, each with its stamp; its words as its type reads them.
    await vi.waitFor(async () => expect((await ws.documents(thesis.id)).map((d) => [d.path, d.title])).toContainEqual(['one.md', 'One']), { timeout: 10_000 });
    expect((await ws.documents(thesis.id)).find((d) => d.path === 'one.md')!.stamp).toMatch(/^(file|room):/);
    expect(await ws.words(thesis.id, 'one.md')).toContain('It began with a word.');
    expect(await ws.read(thesis.id, 'one.md')).toContain('*began*');
    // Never through a link, nor out of the workspace.
    expect(await ws.read(thesis.id, 'link.md')).toBe(null);
    expect(await ws.read(thesis.id, '../notes/secret.md')).toBe(null);
    await expect(ws.documents('nowhere')).rejects.toThrow(/No workspace/);

    // Changed through its own host: committed there; never the core's own files.
    expect(await ws.edit(notes.id, 'made.md', () => 'Made from elsewhere.\n', { message: 'Made' })).toBe(true);
    await expect(ws.edit(notes.id, '.kuraa/features.json', () => '{}', { message: 'No' })).rejects.toThrow(/may not change/);

    // A part whose manifest does not say it may: refused, saying what it needs. The list is anyone's who names it.
    const looker = await serviceOf('looker');
    expect(await looker.list()).toHaveLength(2);
    await expect(looker.documents(thesis.id)).rejects.toThrow(/"may": \["workspaces.read"\]/);
    await expect(looker.edit(notes.id, 'x.md', () => 'x', { message: 'x' })).rejects.toThrow(/"may": \["workspaces.edit"\]/);
  });

  it('tells each change: opened, renamed, taken off the list, and the person leaving', async () => {
    given.clear();
    const { h } = await hub();
    const thesis = await workspace(h, 'Thesis');
    await serviceOf('reader');
    const told = given.get('reader')!.told;
    const notes = await workspace(h, 'Notes');
    await vi.waitFor(() => expect(told).toContainEqual({ kind: 'opened', workspace: notes.id }));
    const r = await fetch(`${h.url}/hub/api/workspaces/${notes.id}`, { method: 'DELETE', headers: { authorization: `Bearer ${h.token}` } });
    expect(r.status).toBe(200);
    await vi.waitFor(() => expect(told).toEqual(expect.arrayContaining([{ kind: 'closed', workspace: notes.id }, { kind: 'removed', workspace: notes.id }])));
    await h.hub.leave();
    expect(told.at(-1)).toEqual({ kind: 'left' });
    expect(told.some((c) => c.kind === 'removed' && c.workspace === thesis.id)).toBe(false);
  });

  it('gives a part the system’s search as the hub’s person’s', async () => {
    given.clear();
    const { h, put } = await hub();
    await workspace(h, 'Thesis');
    await serviceOf('reader');
    const index = given.get('reader')!.ctx.service(SEARCH_INDEX)!;
    await index.put([{ workspace: 'w', path: 'a.md', title: 'A' }]);
    expect(put).toEqual([[{ workspace: 'w', path: 'a.md', title: 'A', person: 'first' }]]);
  });
});

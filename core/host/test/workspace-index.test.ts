// The shared index of the workspace (0196, step 14): each document's title, id, header fields, headings and links, out
// and in, read again only as it changes, for every component (the core's `workspace-index` service).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, unlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineHost, type WorkspaceIndexService } from '@kuraa-writer/host-kit';
import { startHost, type RunningHost } from './kuraa-host.js';
import { manifestOf } from './manifest-of.js';

const HARBOUR = '---\ntitle: The Harbour\nkuraa-document-id: k7f3q2\ntags: [sea, town]\n---\n\n# Arrival\n\nWe came [by the quay](quay.md#east).\n\n## The tide\n\nSee <doc:m4n5p6> and [the web](https://example.org).\n';
const QUAY = '---\ntitle: The Quay\n---\n\nBack to [the harbour](doc:k7f3q2).\n';
const STORM = '---\ntitle: The Storm\nkuraa-document-id: m4n5p6\n---\n\nNo links here.\n';

describe('the workspace’s index (0196, step 14)', () => {
  let dir: string;
  let running: RunningHost;
  let index: WorkspaceIndexService;
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, stdio: 'pipe' });

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-index-'));
    git('init', '-q', '-b', 'main');
    git('config', 'user.name', 'T');
    git('config', 'user.email', 't@example.org');
    writeFileSync(join(dir, 'harbour.md'), HARBOUR);
    writeFileSync(join(dir, 'quay.md'), QUAY);
    writeFileSync(join(dir, 'storm.md'), STORM);
    writeFileSync(join(dir, 'data.csv'), 'a,b\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'Initial');
    // As a feature has it: the core's service, by its name, declared.
    let svc: WorkspaceIndexService | null = null;
    const reader = defineHost({ id: 'reader', workspace: (ctx) => {
      svc = ctx.service<WorkspaceIndexService>('workspace-index');
      return {};
    } });
    running = await startHost({ dir, features: [reader], manifests: [manifestOf('reader', { uses: { 'kuraa.workspace-index': '1.0' }, onByDefault: true })], run: { engines: [], components: [] } });
    index = svc!;
  });
  afterEach(async () => {
    await running.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('has each document’s title, id, fields, headings and links, each link where it goes', async () => {
    expect(index).not.toBeNull();
    const docs = await index.documents();
    expect(docs.map((d) => d.path)).toEqual(['harbour.md', 'quay.md', 'storm.md']);
    expect(await index.document('harbour.md')).toEqual({
      path: 'harbour.md',
      title: 'The Harbour',
      id: 'k7f3q2',
      fields: { title: 'The Harbour', 'kuraa-document-id': 'k7f3q2', tags: ['sea', 'town'] },
      headings: [{ level: 1, text: 'Arrival' }, { level: 2, text: 'The tide' }],
      links: [
        { href: 'quay.md#east', id: null, path: 'quay.md' },
        { href: 'doc:m4n5p6', id: 'm4n5p6', path: null },
        { href: 'https://example.org', id: null, path: null },
      ],
      shows: [],
    });
    expect(await index.document('data.csv')).toBeNull();
  });

  it('has the workspace’s files a document shows: its images, not what it links to (1153)', async () => {
    writeFileSync(join(dir, 'quay.md'), '---\ntitle: The Quay\n---\n\n![The quay](figures/quay.png)\n\n![Boats](figures/boats.png) and ![far](https://example.org/far.png), as [the plan](plan.pdf) has it.\n');
    expect((await index.document('quay.md'))?.shows).toEqual(['figures/quay.png', 'figures/boats.png']);
  });

  it('says what links to a document, by its path or by the id it carries', async () => {
    expect((await index.linksTo('quay.md')).map((d) => d.path)).toEqual(['harbour.md']);
    expect((await index.linksTo('harbour.md')).map((d) => d.path)).toEqual(['quay.md']);
    expect((await index.linksTo('storm.md')).map((d) => d.path)).toEqual(['harbour.md']);
  });

  it('reads a document again as it changes, and lets one go that is gone', async () => {
    expect((await index.document('storm.md'))!.headings).toEqual([]);
    writeFileSync(join(dir, 'storm.md'), STORM.replace('No links here.', '# Landfall\n\nTo [the quay](quay.md).'));
    // A later time, as a save has: what tells the index the file changed.
    const later = new Date(Date.now() + 5000);
    utimesSync(join(dir, 'storm.md'), later, later);
    expect((await index.document('storm.md'))!.headings).toEqual([{ level: 1, text: 'Landfall' }]);
    expect((await index.linksTo('quay.md')).map((d) => d.path)).toEqual(['harbour.md', 'storm.md']);
    unlinkSync(join(dir, 'quay.md'));
    git('add', '-A');
    git('commit', '-q', '-m', 'Gone');
    expect(await index.document('quay.md')).toBeNull();
    expect((await index.linksTo('harbour.md')).map((d) => d.path)).toEqual([]);
  });

  it('answers for one document without listing or reading the others (0613 2H), as the whole list has it', async () => {
    writeFileSync(join(dir, '.gitignore'), 'private.md\n');
    writeFileSync(join(dir, 'private.md'), STORM);
    const listed = vi.spyOn(running.host.workspaceFiles, 'list');
    expect((await index.document('storm.md'))?.title).toBe('The Storm');
    expect(await index.document('private.md')).toBeNull();
    expect(await index.document('nowhere.md')).toBeNull();
    expect(await index.document('data.csv')).toBeNull();
    expect(listed).not.toHaveBeenCalled();
    expect((await index.documents()).map((d) => d.path)).toEqual(['harbour.md', 'quay.md', 'storm.md']);
  });
});

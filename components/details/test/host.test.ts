// The details feature's host half follows what happens to files by what changed alone (0136): a rename, a deletion
// or work brought in from elsewhere let go of all it knew, and the next question read every document in the
// workspace again. Against a workspace of its own making, which counts what is read.
import { describe, expect, it } from 'vitest';
import type { DocumentType } from '@kuraa-writer/feature-kit';
import { callRoute, type WorkspaceContext, type FeatureEvents, type Json } from '@kuraa-writer/host-kit';
import { detailsFeature } from '../src/index.js';
import { DOCUMENTS } from '../src/routes.js';

/** A type whose header is a first line of `%key=value` pairs. */
const plain = {
  header: {
    read: (text: string) => (text.startsWith('%') ? Object.fromEntries(text.split('\n')[0]!.slice(1).split(';').map((kv) => kv.split('=').map((x) => x.trim()))) : {}),
    write: (text: string) => text,
  },
} as unknown as DocumentType;

function workspace(files: Record<string, string>) {
  const handlers: { [E in keyof FeatureEvents]?: (p: FeatureEvents[E]) => void | Promise<void> } = {};
  const w = {
    files: new Map(Object.entries(files)),
    read: [] as string[],
    told: [] as Json[],
    emit<E extends keyof FeatureEvents>(event: E, payload: FeatureEvents[E]) {
      void handlers[event]?.(payload);
    },
    ctx: {
      list: async () => [...w.files.keys()],
      typeOf: (p: string) => (p.endsWith('.md') ? plain : undefined),
      belongsTo: (p: string) => (/\.files\//.test(p) ? p.slice(0, p.indexOf('.files/')) : null),
      documentOf: () => null,
      read: async (p: string) => {
        w.read.push(p);
        return w.files.get(p) ?? null;
      },
      on: <E extends keyof FeatureEvents>(event: E, fn: (p: FeatureEvents[E]) => void | Promise<void>) => {
        (handlers as Record<string, unknown>)[event] = fn;
        return () => undefined;
      },
      tell: (m: Json) => void w.told.push(m),
      log: () => undefined,
    } as unknown as WorkspaceContext,
  };
  return w;
}

const settled = () => new Promise((r) => setTimeout(r, 0));

describe('what the host knows of documents’ details', () => {
  const start = async () => {
    const w = workspace({
      'novel/a.md': '%label=Chapter\n\nWe came.\n',
      'novel/b.md': 'Boats.\n',
      'novel/c.md': '%status=Done\n',
      'novel/a.md.files/aside.md': '%label=Aside\n',
      'map.png': 'a picture',
    });
    const open = await detailsFeature.workspace!(w.ctx);
    const documents = async () => (await callRoute(open!.routes, DOCUMENTS)).documents;
    return { w, documents };
  };

  it('is read once, every document of the workspace; then follows a merge by the files it changed', async () => {
    const { w, documents } = await start();
    expect(Object.keys(await documents())).toEqual(['novel/a.md', 'novel/c.md']);
    expect(w.read.sort()).toEqual(['novel/a.md', 'novel/b.md', 'novel/c.md']);
    w.read.length = 0;

    // Brought in from elsewhere: b given a label, c gone, a picture changed.
    w.files.set('novel/b.md', '%label=Scene\n');
    w.files.delete('novel/c.md');
    w.emit('merge', { from: 'x', to: 'y', paths: ['novel/b.md', 'novel/c.md', 'map.png'] });
    await settled();
    expect(await documents()).toMatchObject({ 'novel/a.md': { label: 'Chapter' }, 'novel/b.md': { label: 'Scene' } });
    expect(Object.keys(await documents())).toEqual(['novel/a.md', 'novel/b.md']);
    // Only the documents among what changed were read (the one gone asked for, and not there); the clients told once.
    expect(w.read.sort()).toEqual(['novel/b.md', 'novel/c.md']);
    expect(w.told).toEqual([{ changed: '' }]);

    // A merge that changes no document's details: nothing told.
    w.read.length = 0;
    w.files.set('novel/a.md', '%label=Chapter\n\nWe came by sea.\n');
    w.emit('merge', { from: 'y', to: 'z', paths: ['novel/a.md'] });
    await settled();
    expect(w.read).toEqual(['novel/a.md']);
    expect(w.told).toHaveLength(1);
  });

  it('follows a commit: a document made with its details, or its header changed without its room (1118)', async () => {
    const { w, documents } = await start();
    await documents();
    w.files.set('novel/new.md', '%label=Scene\n');
    w.emit('commit', { commit: 'x', paths: ['novel/new.md'] });
    await settled();
    expect(await documents()).toMatchObject({ 'novel/new.md': { label: 'Scene' } });
    // One that changed no document's details (its text saved before): nothing told.
    w.emit('commit', { commit: 'y', paths: ['novel/new.md'] });
    await settled();
    expect(w.told).toEqual([{ changed: '' }]);
  });

  it('follows a rename (a folder’s too) and a deletion without reading anything else', async () => {
    const { w, documents } = await start();
    await documents();
    w.read.length = 0;

    for (const p of [...w.files.keys()]) {
      if (!p.startsWith('novel/')) continue;
      w.files.set(`book/${p.slice('novel/'.length)}`, w.files.get(p)!);
      w.files.delete(p);
    }
    w.emit('rename', { from: 'novel', to: 'book', folder: true });
    await settled();
    expect(Object.keys(await documents()).sort()).toEqual(['book/a.md', 'book/c.md']);
    expect(w.read.sort()).toEqual(['book/a.md', 'book/b.md', 'book/c.md']);

    // Renamed to what is no document: nothing known of it.
    w.read.length = 0;
    w.files.set('book/c.txt', w.files.get('book/c.md')!);
    w.files.delete('book/c.md');
    w.emit('rename', { from: 'book/c.md', to: 'book/c.txt', folder: false });
    w.files.delete('book/a.md');
    w.emit('delete', { path: 'book/a.md', folder: false });
    await settled();
    expect(await documents()).toEqual({});
    expect(w.read).toEqual([]);
  });

  it('does not keep a reading begun before something happened', async () => {
    const { w, documents } = await start();
    const asked = documents();
    w.files.set('novel/b.md', '%label=Scene\n');
    w.emit('merge', { from: 'x', to: 'y', paths: ['novel/b.md'] });
    expect(Object.keys(await asked).sort()).toEqual(['novel/a.md', 'novel/b.md', 'novel/c.md']);
  });
});

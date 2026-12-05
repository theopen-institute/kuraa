// The inspector (0210): which sections it shows and in what order, and its host half making notes files.
import { describe, expect, it } from 'vitest';
import type { DocumentType } from '@kuraa/kernel';
import { callRoute, type WorkspaceContext } from '@kuraa/feature-kit/host';
import { notesOf, PROJECT_NOTES, type InspectorSection } from '../src/contract.js';
import { inspectorFeature } from '../src/index.js';
import { MAKE_NOTES, NOTES } from '../src/routes.js';
import { isOpen, shownSections, type Placed } from '../src/sections.js';

const section = (id: string, o: Partial<InspectorSection> = {}): Placed => ({
  key: `c:${id}`,
  from: 'c',
  section: { id, label: id, about: 'document', mount: () => () => undefined, ...o },
});

describe('the inspector’s sections', () => {
  it('shows a workspace’s always, a document’s only with one open, lower order first, else as given', () => {
    const all = [
      section('b', { order: 50 }),
      section('notes', { order: 40 }),
      section('project', { about: 'workspace', order: 90 }),
      section('a'),
      section('top', { order: 10 }),
    ];
    expect(shownSections(all, 'x.md').map((p) => p.section.id)).toEqual(['top', 'notes', 'b', 'a', 'project']);
    expect(shownSections(all, null).map((p) => p.section.id)).toEqual(['project']);
  });

  it('asks a section whether it shows for the document; one that throws is not shown, and said', () => {
    const failed: string[] = [];
    const all = [
      section('set', { shows: (p) => p.startsWith('set/') }),
      section('broken', { shows: () => { throw new Error('no'); } }),
    ];
    expect(shownSections(all, 'set/a.md', (p) => failed.push(p.key)).map((p) => p.section.id)).toEqual(['set']);
    expect(shownSections(all, 'b.md').map((p) => p.section.id)).toEqual([]);
    expect(failed).toEqual(['c:broken']);
  });

  it('opens a section as it was left on the device, else open unless it starts shut', () => {
    expect(isOpen({}, section('a'))).toBe(true);
    expect(isOpen({}, section('a', { shut: true }))).toBe(false);
    expect(isOpen({ 'c:a': true }, section('a', { shut: true }))).toBe(true);
    expect(isOpen({ 'c:a': false }, section('a'))).toBe(false);
  });

  it('keeps a document’s notes in its own files (0109), and the workspace’s at its top', () => {
    expect(notesOf('book/one.md')).toBe('book/one.md.files/notes.md');
    expect(PROJECT_NOTES).toBe('.kuraa-notes.md');
  });
});

describe('the inspector’s host half', () => {
  const md = {} as DocumentType;
  const start = async (files: Record<string, string>) => {
    const w = new Map(Object.entries(files));
    const made: { path: string; message: string; by: unknown }[] = [];
    const ctx = {
      list: async () => [...w.keys()],
      typeOf: (p: string) => (p.endsWith('.md') ? md : undefined),
      belongsTo: (p: string) => (/\.files\//.test(p) ? p.slice(0, p.indexOf('.files/')) : null),
      read: async (p: string) => w.get(p) ?? null,
      create: async (fs: { path: string; text?: string }[], o: { message: string; by?: unknown }) => {
        for (const f of fs) {
          w.set(f.path, f.text ?? '');
          made.push({ path: f.path, message: o.message, by: o.by });
        }
        return { created: fs.map((f) => f.path), skipped: [] };
      },
    } as unknown as WorkspaceContext;
    const routes = inspectorFeature.workspace!(ctx)!.routes!;
    const person = { name: 'Ana', email: 'ana@example.org', color: '#d33' };
    const ask = (document?: string) => callRoute(routes, NOTES, { query: document === undefined ? {} : { document }, person });
    const make = (document?: string) => callRoute(routes, MAKE_NOTES, { body: document === undefined ? {} : { document }, person });
    /** The status a route failed with. */
    const failed = (p: Promise<unknown>) => p.then(() => 0, (e: { status: number }) => e.status);
    return { w, made, ask, make, failed };
  };

  it('makes a document’s notes, empty, once, credited to whoever asked; then says they are there', async () => {
    const { w, made, ask, make } = await start({ 'a.md': 'Text.' });
    expect(await ask('a.md')).toEqual({ path: 'a.md.files/notes.md', there: false });
    expect(await make('a.md')).toEqual({ path: 'a.md.files/notes.md', made: true });
    expect(w.get('a.md.files/notes.md')).toBe('');
    expect(await make('a.md')).toEqual({ path: 'a.md.files/notes.md', made: false });
    expect(made).toEqual([{ path: 'a.md.files/notes.md', message: 'Notes for a.md', by: { name: 'Ana', email: 'ana@example.org', color: '#d33' } }]);
    expect(await ask('a.md')).toEqual({ path: 'a.md.files/notes.md', there: true });
  });

  it('makes the workspace’s notes where no document is named', async () => {
    const { w, make } = await start({});
    expect(await make()).toEqual({ path: PROJECT_NOTES, made: true });
    expect(w.has(PROJECT_NOTES)).toBe(true);
  });

  it('refuses a document that is not there, not a document, one of another’s files, or outside the workspace', async () => {
    const { make, failed } = await start({ 'a.md': '', 'pic.png': '', 'a.md.files/x.md': '' });
    expect(await failed(make('b.md'))).toBe(404);
    expect(await failed(make('pic.png'))).toBe(400);
    expect(await failed(make('a.md.files/x.md'))).toBe(404);
    expect(await failed(make('../a.md'))).toBe(400);
  });
});

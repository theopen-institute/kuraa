// Documents imported from another workspace (0415): the banner over one, and a link going to the workspace's own
// document before an import that carries the same id.
import { describe, expect, it } from 'vitest';
import { importOf } from '@kuraa-writer/kernel/imported';
import { DocumentIds, firstOwn, importView } from '../src/index.js';

const fields = {
  'kuraa-document-id': 'k7f3q2',
  'kuraa-imported-from': '3f9c00aa11bb22cc33dd44ee55ff6677',
  'kuraa-imported-workspace': 'Fieldwork',
  'kuraa-imported-path': 'notes/p01.md',
  'kuraa-imported-commit': '8e41aa',
  // YAML reads an unquoted time as a date.
  'kuraa-imported-at': new Date('2026-12-05T14:03:00Z'),
  'kuraa-imported-by': 'Ana Lima',
  'kuraa-imported-by-id': 'EAbc',
};

describe('imports (0415)', () => {
  it('reads where an import is from, a time read as a date given back as written', () => {
    expect(importOf(fields)).toEqual({ from: '3f9c00aa11bb22cc33dd44ee55ff6677', workspace: 'Fieldwork', path: 'notes/p01.md', commit: '8e41aa', at: '2026-12-05T14:03:00Z', by: { name: 'Ana Lima', id: 'EAbc' } });
    expect(importOf({ 'kuraa-imported-from': 'x' })).toBeNull();
    expect(importOf(null)).toBeNull();
  });

  it('gives its banner: read only, pinned at its time, whose', () => {
    const v = importView('.kuraa/imports/3f9c/k7f3q2.md', importOf(fields)!, 'EAbc');
    expect(v).toMatchObject({ path: '.kuraa/imports/3f9c/k7f3q2.md', source: 'Fieldwork', label: 'Imported from Fieldwork', both: false, state: 'pinned', at: '2026-12-05T14:03:00Z', by: { name: 'Ana Lima', you: true }, keptHere: false });
    expect(v.about).toContain('notes/p01.md');
    expect(importView('a', importOf(fields)!, 'someone-else').by).toEqual({ name: 'Ana Lima', you: false });
  });

  it('sends a link to the workspace’s own document before an import carrying its id', () => {
    const ids = new DocumentIds();
    ids.set('.kuraa/imports/3f9c/k7f3q2.md', { id: 'k7f3q2', title: 'Imported' });
    expect(ids.lookup(firstOwn).ids.k7f3q2).toBe('.kuraa/imports/3f9c/k7f3q2.md');
    ids.set('notes/p01.md', { id: 'k7f3q2', title: 'Ours' });
    expect(ids.lookup(firstOwn).ids.k7f3q2).toBe('notes/p01.md');
  });
});

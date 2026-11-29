// A document set's file (0142): read forgivingly, written with only what
// changed changed, comments and unknown keys kept.
import { describe, expect, it } from 'vitest';
import { emptySet, keyFor, nameFor, readSet, setFolder, writeSet, type DocumentSet } from '../src/set.js';

describe('a set’s file', () => {
  it('is found by its name, in a folder or at the top', () => {
    expect(setFolder('todo/.kuraa-set.yml')).toBe('todo');
    expect(setFolder('.kuraa-set.yml')).toBe('');
    expect(setFolder('todo/notes.md')).toBeNull();
    expect(setFolder('todo/x.kuraa-set.yml')).toBeNull();
  });

  it('writes a set with nothing yet, and one with a checkbox, and reads each back as it was', () => {
    expect(readSet('x', writeSet(emptySet('x')))).toEqual(emptySet('x'));
    const s: DocumentSet = { ...emptySet('todo'), properties: [{ key: 'done', name: 'Done', type: 'checkbox', default: false, options: [] }] };
    const text = writeSet(s);
    expect(text).toContain('properties:\n  - key: done\n    name: Done\n    type: checkbox\n    default: false\n');
    expect(text).toContain('views:\n  - type: list\n');
    expect(readSet('todo', text)).toEqual(s);
  });

  it('passes over what does not make sense, and keeps the title and text each document’s own', () => {
    const s = readSet('x', [
      'properties:',
      '  - key: done',
      '    type: checkbox',
      '    default: "yes"',
      '  - key: title',
      '  - key: body',
      '  - key: "has space"',
      '  - key: done',
      '    type: text',
      '  - key: due',
      '    type: when',
      '  - key: stage',
      '    type: select',
      '    options: [todo, doing, 3]',
      'views:',
      '  - type: board',
      '    group: stage',
      '  - type: list',
      '    body: false',
      '    titleAt: 2',
      '    filter:',
      '      - { key: done, op: unchecked }',
      '      - { key: due, op: sometimes }',
      '      - { key: stage, op: is, value: doing }',
      '    sort: { key: due, order: descending }',
    ].join('\n'));
    expect(s.properties).toEqual([
      { key: 'done', name: 'done', type: 'checkbox', default: true, options: [] },
      { key: 'due', name: 'due', type: 'text', default: null, options: [] },
      { key: 'stage', name: 'stage', type: 'select', default: null, options: ['todo', 'doing', '3'] },
    ]);
    expect(s.list).toEqual({
      body: false,
      titleAt: 2,
      filters: [{ key: 'done', op: 'unchecked', value: null }, { key: 'stage', op: 'is', value: 'doing' }],
      sort: { key: 'due', descending: true },
    });
    // Nothing a set can read: none of either, not an error.
    expect(readSet('x', '::: not yaml [')).toEqual({ folder: 'x', properties: [], list: { body: true, titleAt: 0, filters: [], sort: null } });
    // A title's place that is no place: first.
    expect(readSet('x', 'views: [{ type: list, titleAt: -1 }]').list.titleAt).toBe(0);
    expect(readSet('x', 'views: [{ type: list, titleAt: one }]').list.titleAt).toBe(0);
  });

  it('changes only what changed: comments, other views and unknown keys kept', () => {
    const was = [
      '# Our to-dos.',
      'owner: Ana # who looks after it',
      'properties:',
      '  # the box',
      '  - key: done',
      '    type: checkbox',
      'views:',
      '  - type: board',
      '    group: stage',
      '  - type: list',
      '    name: Open ones',
      '    filter:',
      '      - key: done',
      '        op: unchecked',
      '',
    ].join('\n');
    const s = readSet('t', was);
    // A sort chosen: the list's own keys change, its name and the board stay; properties untouched, comment and all.
    const sorted: DocumentSet = { ...s, list: { ...s.list, sort: { key: 'done', descending: false } } };
    const text = writeSet(sorted, was);
    expect(text).toContain('# Our to-dos.\nowner: Ana # who looks after it\nproperties:\n  # the box\n  - key: done\n');
    expect(text).toContain('  - type: board\n    group: stage\n');
    expect(text).toContain('name: Open ones');
    expect(readSet('t', text).list.sort).toEqual({ key: 'done', descending: false });
    expect(readSet('t', text).list.filters).toEqual(s.list.filters);
    // The title moved after the first column: said in the list, and read back.
    const moved = writeSet({ ...s, list: { ...s.list, titleAt: 1 } }, was);
    expect(moved).toContain('name: Open ones');
    expect(readSet('t', moved).list.titleAt).toBe(1);
    // Unchanged: as it was, byte for byte.
    expect(writeSet(s, was)).toBe(was);
  });

  it('makes keys from names', () => {
    expect(keyFor('Due date')).toBe('due-date');
    expect(keyFor('Priorité!')).toBe('priorite');
    expect(keyFor('  ')).toBe('');
    expect(nameFor('due-date')).toBe('Due date');
  });
});

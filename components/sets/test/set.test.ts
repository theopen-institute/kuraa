// A document set's file (0142): read forgivingly, written with only what
// changed changed, comments and unknown keys kept.
import { describe, expect, it } from 'vitest';
import { emptySet, keyFor, nameFor, openChoiceOf, openChoices, readSet, setFolder, writeSet, type DocumentSet, type OpenRoom } from '../src/set.js';

describe('a set’s file', () => {
  it('is found by its name, in a folder or at the top', () => {
    expect(setFolder('todo/.kuraa-set.yml')).toBe('todo');
    expect(setFolder('.kuraa-set.yml')).toBe('');
    expect(setFolder('todo/notes.md')).toBeNull();
    expect(setFolder('todo/x.kuraa-set.yml')).toBeNull();
  });

  it('writes a set with nothing yet, and one with a checkbox, and reads each back as it was', () => {
    expect(readSet('x', writeSet(emptySet('x')))).toEqual(emptySet('x'));
    const s: DocumentSet = { ...emptySet('todo'), properties: [{ key: 'done', name: 'Done', type: 'checkbox', default: false, options: [], finishes: false }] };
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
      { key: 'done', name: 'done', type: 'checkbox', default: true, options: [], finishes: false },
      { key: 'due', name: 'due', type: 'text', default: null, options: [], finishes: false },
      { key: 'stage', name: 'stage', type: 'select', default: null, options: ['todo', 'doing', '3'], finishes: false },
    ]);
    expect(s.list).toEqual({
      body: false,
      titleAt: 2,
      hideFinished: false,
      open: 'page',
      filters: [{ key: 'done', op: 'unchecked', value: null }, { key: 'stage', op: 'is', value: 'doing' }],
      sort: { key: 'due', descending: true },
    });
    // Nothing a set can read: none of either, not an error.
    expect(readSet('x', '::: not yaml [')).toEqual({ folder: 'x', properties: [], list: { body: true, titleAt: 0, hideFinished: false, open: 'page', filters: [], sort: null } });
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

  it('says a checkbox finishes its document, and that the list hides finished ones, only where so (0165)', () => {
    const s: DocumentSet = {
      ...emptySet('todo'),
      properties: [{ key: 'done', name: 'Done', type: 'checkbox', default: false, options: [], finishes: true }],
      list: { ...emptySet('todo').list, hideFinished: true },
    };
    const text = writeSet(s);
    expect(text).toContain('    default: false\n    finishes: true\n');
    expect(text).toContain('  - type: list\n    hideFinished: true\n');
    expect(readSet('todo', text)).toEqual(s);
    // Unsaid: not finishing, shown; said of what is not a checkbox, or not as true: passed over.
    expect(writeSet(emptySet('x'))).not.toMatch(/finishes|hideFinished/);
    const odd = readSet('x', 'properties: [{ key: due, type: date, finishes: true }, { key: done, type: checkbox, finishes: "yes" }]\nviews: [{ type: list, hideFinished: 1 }]');
    expect(odd.properties.map((p) => p.finishes)).toEqual([false, false]);
    expect(odd.list.hideFinished).toBe(false);
  });

  it('says a document added is opened at once only where so (1002)', () => {
    const s: DocumentSet = { ...emptySet('ideas'), list: { ...emptySet('ideas').list, openAdded: true } };
    const text = writeSet(s);
    expect(text).toContain('  - type: list\n    openAdded: true\n');
    expect(readSet('ideas', text)).toEqual(s);
    // Unsaid, or said as anything but true: not opened, and not written.
    expect(readSet('x', 'views: [{ type: list, openAdded: "yes" }]').list.openAdded).toBeUndefined();
    expect(writeSet({ ...s, list: { ...s.list, openAdded: false } })).not.toContain('openAdded');
    // Changed in a file that says it already: kept beside what Kuraa does not know.
    const was = 'views:\n  - type: list\n    name: Mine\n    openAdded: true\n';
    const off = writeSet({ ...s, list: { ...s.list, openAdded: false } }, was);
    expect(off).toContain('name: Mine');
    expect(off).not.toContain('openAdded');
  });

  it('says where its documents open only where it is not as a page (0490)', () => {
    const s: DocumentSet = { ...emptySet('reading'), list: { ...emptySet('reading').list, open: 'side-peek' } };
    const text = writeSet(s);
    expect(text).toContain('  - type: list\n    open: side-peek\n');
    expect(readSet('reading', text)).toEqual(s);
    expect(readSet('x', writeSet({ ...s, list: { ...s.list, open: 'center-peek' } })).list.open).toBe('center-peek');
    // A new tab or a new pane beside (0541).
    for (const open of ['tab', 'beside'] as const) expect(readSet('x', writeSet({ ...s, list: { ...s.list, open } })).list.open).toBe(open);
    // Unsaid, or said as nothing it can be: as a page.
    expect(writeSet(emptySet('x'))).not.toMatch(/open:/);
    expect(readSet('x', 'views: [{ type: list, open: sideways }]').list.open).toBe('page');
  });

  it('changes where its documents open over what the file said, back to a page too', () => {
    const was = writeSet({ ...emptySet('reading'), list: { ...emptySet('reading').list, open: 'side-peek' } });
    const center = writeSet({ ...emptySet('reading'), list: { ...emptySet('reading').list, open: 'center-peek' } }, was);
    expect(readSet('reading', center).list.open).toBe('center-peek');
    const page = writeSet(emptySet('reading'), was);
    expect(readSet('reading', page).list.open).toBe('page');
    expect(page).not.toMatch(/open:/);
  });

  it('says a column is shown under each document’s title only where so (0375)', () => {
    const s: DocumentSet = {
      ...emptySet('requests'),
      properties: [
        { key: 'done', name: 'Done', type: 'checkbox', default: false, options: [], finishes: true, page: true },
        { key: 'notes', name: 'Notes', type: 'text', default: null, options: [], finishes: false },
      ],
    };
    const text = writeSet(s);
    expect(text).toContain('    finishes: true\n    page: true\n');
    expect(text.match(/page:/g)).toHaveLength(1);
    expect(readSet('requests', text)).toEqual(s);
    // Said as anything but true: not shown there; an innate column is Kuraa's, never written with it.
    const odd = readSet('x', 'properties: [{ key: due, type: date, page: "yes" }, { key: file.modified, page: true }]');
    expect(odd.properties.map((p) => p.page ?? false)).toEqual([false, false]);
  });

  it('says a column is hidden from the list, its settings kept, only where so, an innate one too (0437)', () => {
    const s: DocumentSet = {
      ...emptySet('requests'),
      properties: [
        { key: 'done', name: 'Done', type: 'checkbox', default: false, options: [], finishes: true, page: true, hidden: true },
        { key: 'notes', name: 'Notes', type: 'text', default: null, options: [], finishes: false },
        { key: 'file.modified', name: 'Modified', type: 'date', default: null, options: [], finishes: false, hidden: true },
      ],
    };
    const text = writeSet(s);
    expect(text).toContain('    page: true\n    hidden: true\n');
    expect(text).toContain('  - key: file.modified\n    hidden: true\n');
    expect(text.match(/hidden:/g)).toHaveLength(2);
    expect(readSet('requests', text)).toEqual(s);
    const odd = readSet('x', 'properties: [{ key: due, type: date, hidden: "yes" }]');
    expect(odd.properties[0]!.hidden).toBeUndefined();
  });

  it('keeps innate columns by key alone, among the properties, sorted and filtered on as they are (0166)', () => {
    const s = readSet('x', [
      'properties:',
      '  - key: done',
      '    type: checkbox',
      '  - key: file.modified',
      '    name: Changed',
      '    type: checkbox',
      '  - key: file.elsewhere',
      '  - key: file.created-by',
      'views:',
      '  - type: list',
      '    filter: [{ key: file.modified, op: ge, value: 2026-11-01 }]',
      '    sort: { key: file.modified, order: descending }',
    ].join('\n'));
    // What it is called and its kind are Kuraa's; a key with a `.` Kuraa does not know is passed over.
    expect(s.properties.map((p) => [p.key, p.name, p.type])).toEqual([['done', 'done', 'checkbox'], ['file.modified', 'Modified', 'date'], ['file.created-by', 'Created by', 'text']]);
    expect(s.list.filters).toEqual([{ key: 'file.modified', op: 'ge', value: '2026-11-01' }]);
    expect(s.list.sort).toEqual({ key: 'file.modified', descending: true });
    const text = writeSet(s);
    expect(text).toContain('  - key: file.modified\n  - key: file.created-by\n');
    expect(readSet('x', text)).toEqual(s);
  });

  it('makes keys from names', () => {
    expect(keyFor('Due date')).toBe('due-date');
    expect(keyFor('Priorité!')).toBe('priorite');
    expect(keyFor('  ')).toBe('');
    expect(nameFor('due-date')).toBe('Due date');
  });
});

describe('where a document opens, offered by the room the window has (0679)', () => {
  const offered = (room: OpenRoom) => openChoices(room).map((c) => c.as);
  it('offers every place beside panes, no new pane where one pane is seen, one peek at a phone’s width', () => {
    expect(offered('wide')).toEqual(['page', 'side-peek', 'center-peek', 'tab', 'beside']);
    expect(offered('one-pane')).toEqual(['page', 'side-peek', 'center-peek', 'tab']);
    expect(offered('phone')).toEqual(['page', 'side-peek', 'tab']);
  });
  it('shows a set’s choice not offered as the one it opens like', () => {
    expect(openChoiceOf('phone', 'center-peek').as).toBe('side-peek');
    expect(openChoiceOf('one-pane', 'beside').as).toBe('tab');
    expect(openChoiceOf('wide', 'beside').as).toBe('beside');
  });
});

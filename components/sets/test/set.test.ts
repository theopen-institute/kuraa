// A document set's file (0142): read forgivingly, written with only what
// changed changed, comments and unknown keys kept.
import { describe, expect, it } from 'vitest';
import { emptySet, keyFor, nameFor, readSet, setFolder, writeSet, type DocumentSet } from '../src/set.js';
import { mergeLines } from '@kuraa-writer/feature-kit/workspace';
import { openChoiceOf, openChoices } from '../src/opens.js';
import type { WayToOpen } from '@kuraa-writer/page-kit';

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

  it('reads and writes what comes after a sort (1122); one that is no field, or the sort’s own, passed over', () => {
    const s = readSet('t', 'views: [{ type: list, sort: { key: doing, order: descending, then: { key: file.modified, order: descending } } }]');
    expect(s.list.sort).toEqual({ key: 'doing', descending: true, then: { key: 'file.modified', descending: true } });
    expect(writeSet(s)).toContain('    sort:\n      key: doing\n      order: descending\n      then:\n        key: file.modified\n        order: descending\n');
    expect(readSet('t', writeSet(s)).list.sort).toEqual(s.list.sort);
    expect(readSet('t', 'views: [{ type: list, sort: { key: doing, then: { key: doing } } }]').list.sort).toEqual({ key: 'doing', descending: false });
    expect(readSet('t', 'views: [{ type: list, sort: { key: doing, then: due } }]').list.sort).toEqual({ key: 'doing', descending: false });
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

  it('reads a place two devices changed at once as the first of them, and leaves no marks at its next change (1026)', () => {
    const file = [
      '# Ours', 'properties:', '  - key: done', '    type: checkbox', 'views:', '  - type: list', '    name: All', '    sort:',
      '<<<<<<< Ada (53d4edf)', '      key: done', '      order: ascending', '||||||| original', '      key: done', '      order: descending', '=======',
      '      key: file.modified', '      order: descending', '>>>>>>> Bo (a5277e9)', '',
    ].join('\n');
    const s = readSet('Issues', file);
    expect(s.list.sort).toEqual({ key: 'done', descending: false });
    const next = writeSet({ ...s, list: { ...s.list, body: false } }, file);
    expect(next).toMatch(/^# Ours\n/);
    expect(next).toContain('name: All');
    expect(next).not.toMatch(/^[<|=>]{7}/m);
    expect(readSet('Issues', next)).toEqual({ ...s, list: { ...s.list, body: false } });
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

  it('keeps innate columns by key, and by name where the set calls one otherwise, sorted and filtered on as they are (0166)', () => {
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
    // Its name is the set's to say, its kind Kuraa's; a key with a `.` Kuraa does not know is passed over.
    expect(s.properties.map((p) => [p.key, p.name, p.type])).toEqual([['done', 'done', 'checkbox'], ['file.modified', 'Changed', 'date'], ['file.created-by', 'Created by', 'text']]);
    expect(s.list.filters).toEqual([{ key: 'file.modified', op: 'ge', value: '2026-11-01' }]);
    expect(s.list.sort).toEqual({ key: 'file.modified', descending: true });
    const text = writeSet(s);
    expect(text).toContain('  - key: file.modified\n    name: Changed\n  - key: file.created-by\n');
    expect(readSet('x', text)).toEqual(s);
  });

  it('is shown as a board only where its file says so, and its list is kept beside it (1116)', () => {
    const s: DocumentSet = { ...emptySet('todo'), properties: [{ key: 'status', name: 'Status', type: 'select', default: null, options: ['To do', 'Done'], finishes: false }], board: 'status' };
    const text = writeSet(s);
    expect(text).toContain('views:\n  - type: board\n    group: status\n    shown: true\n  - type: list\n');
    expect(readSet('todo', text)).toEqual(s);
    // Back to the list: the board stays, not shown, with what Kuraa does not know in it; shown again, it is that one.
    const mine = text.replace('group: status\n', 'group: status\n    colours: true\n');
    const listed = writeSet({ ...s, board: undefined }, mine);
    expect(listed).toContain('  - type: board\n    group: status\n    colours: true\n  - type: list\n');
    expect(readSet('todo', listed).board).toBeUndefined();
    expect(writeSet({ ...s, board: 'stage' }, listed)).toContain('  - type: board\n    group: stage\n    colours: true\n    shown: true\n  - type: list\n');
    // A board written by hand, not said to be shown, or without a key it could be grouped by: the list.
    expect(readSet('x', 'views: [{ type: board, group: stage }, { type: list }]').board).toBeUndefined();
    expect(readSet('x', 'views: [{ type: board, shown: true }]').board).toBeUndefined();
    // The list changed as the board is shown: the board as it was.
    expect(readSet('todo', writeSet({ ...s, list: { ...s.list, body: false } }, text))).toEqual({ ...s, list: { ...s.list, body: false } });
    // A file with no views yet.
    expect(writeSet(s, 'properties:\n  - key: status\n    name: Status\n    type: select\n    options:\n      - To do\n      - Done\n')).toContain('views:\n  - type: board\n    group: status\n    shown: true\n');
  });

  it('keeps both of a board chosen on one device and a sort or a column chosen on another (1116)', () => {
    const status = { key: 'status', name: 'Status', type: 'select' as const, default: null, options: [], finishes: false };
    const s: DocumentSet = { ...emptySet('todo'), properties: [status] };
    const base = writeSet(s);
    const board = writeSet({ ...s, board: 'status' }, base);
    const list = writeSet({ ...s, properties: [status, { ...status, key: 'stage', name: 'Stage' }], list: { ...s.list, body: false, filters: [{ key: 'status', op: 'is', value: 'Done' }], sort: { key: 'title', descending: false } } }, base);
    const { text, conflicts } = mergeLines(base, board, list, [{ by: 'Ada' }, { by: 'Bo' }]);
    expect(conflicts).toBe(0);
    expect(readSet('todo', text)).toEqual({ ...readSet('todo', list), board: 'status' });
  });

  it('is shown as a calendar by a date where its file says so, one view at a time, each kept beside the list (1117)', () => {
    const due = { key: 'due', name: 'Due', type: 'date' as const, default: null, options: [], finishes: false };
    const s: DocumentSet = { ...emptySet('todo'), properties: [due], calendar: 'due' };
    const text = writeSet(s);
    expect(text).toContain('views:\n  - type: calendar\n    date: due\n    shown: true\n  - type: list\n');
    expect(readSet('todo', text)).toEqual(s);
    // The board instead: the calendar stays, not shown, with what Kuraa does not know in it; and the other way.
    const boarded = writeSet({ ...s, calendar: undefined, board: 'status' }, text.replace('date: due\n', 'date: due\n    weeks: true\n'));
    expect(boarded).toContain('views:\n  - type: board\n    group: status\n    shown: true\n  - type: calendar\n    date: due\n    weeks: true\n  - type: list\n');
    expect(readSet('todo', boarded)).toEqual({ ...s, calendar: undefined, board: 'status' });
    const back = writeSet({ ...s, calendar: 'start' }, boarded);
    expect(back).toContain('  - type: board\n    group: status\n  - type: calendar\n    date: start\n    weeks: true\n    shown: true\n  - type: list\n');
    // The list: both kept, neither shown.
    expect(writeSet({ ...s, calendar: undefined }, back)).not.toContain('shown: true');
    // Two said to be shown (an older app chose the board): the first; and once one is chosen, that one alone.
    const both = 'views:\n  - type: board\n    group: status\n    shown: true\n  - type: calendar\n    date: due\n    shown: true\n  - type: list\n';
    expect(readSet('x', both)).toMatchObject({ board: 'status' });
    expect(readSet('x', both).calendar).toBeUndefined();
    expect(writeSet({ ...readSet('x', both), board: undefined }, both)).not.toContain('shown: true');
    expect(readSet('x', 'views: [{ type: calendar, shown: true }]').calendar).toBeUndefined();
  });

  it('keeps both of a calendar chosen on one device and a sort chosen on another (1117)', () => {
    const due = { key: 'due', name: 'Due', type: 'date' as const, default: null, options: [], finishes: false };
    const s: DocumentSet = { ...emptySet('todo'), properties: [due] };
    const base = writeSet(s);
    const list = writeSet({ ...s, list: { ...s.list, sort: { key: 'due', descending: true } } }, base);
    const { text, conflicts } = mergeLines(base, writeSet({ ...s, calendar: 'due' }, base), list, [{ by: 'Ada' }, { by: 'Bo' }]);
    expect(conflicts).toBe(0);
    expect(readSet('todo', text)).toEqual({ ...readSet('todo', list), calendar: 'due' });
  });

  it('makes keys from names', () => {
    expect(keyFor('Due date')).toBe('due-date');
    expect(keyFor('Priorité!')).toBe('priorite');
    expect(keyFor('  ')).toBe('');
    expect(nameFor('due-date')).toBe('Due date');
  });
});

describe('where a document opens, of the ways the window has (0679, 1016)', () => {
  const way = (w: WayToOpen['in'], also: WayToOpen['also'] = []): WayToOpen => ({ in: w, name: w, menu: w, also });
  const wide = [way('here'), way('tab'), way('beside'), way('window'), way('side-peek'), way('center-peek')];
  const phone = [way('here'), way('tab', ['beside', 'window']), way('peek', ['side-peek', 'center-peek'])];
  it('has a word in the set’s file for each, a phone’s one peek kept as a side peek', () => {
    expect(openChoices(wide).map((c) => c.as)).toEqual(['page', 'tab', 'beside', 'window', 'side-peek', 'center-peek']);
    expect(openChoices(phone).map((c) => c.as)).toEqual(['page', 'tab', 'side-peek']);
    expect(openChoices(phone).at(-1)?.name).toBe('peek');
  });
  it('leaves out a way it has no word for', () => {
    expect(openChoices([...wide, way('hologram' as WayToOpen['in'])])).toHaveLength(6);
  });
  it('shows a set’s choice not offered as the one it opens like', () => {
    expect(openChoiceOf(openChoices(phone), 'center-peek')?.as).toBe('side-peek');
    expect(openChoiceOf(openChoices(phone), 'window')?.as).toBe('tab');
    expect(openChoiceOf(openChoices(wide), 'beside')?.as).toBe('beside');
  });
});

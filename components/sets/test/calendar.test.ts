// A document set as a calendar (1117): the day each document is on, and its date as it is moved to another.
import { describe, expect, it } from 'vitest';
import { byDay, calendarOf, datesOf, dayIn, timeIn } from '../src/calendar.js';
import { emptySet, innateProperty, type Property } from '../src/set.js';
import { newFields, onDay, asWritten, type SetItem } from '../src/values.js';

const due = (d: string | null = null): Property => ({ key: 'due', name: 'Due', type: 'date', default: d, options: [], finishes: false });
const item = (path: string, value?: unknown, file?: true): SetItem => ({ path, title: null, fields: value === undefined ? {} : { due: value }, body: '', ...(file ? { file } : {}) });

describe('a set’s calendar', () => {
  it('has each document on the day its date says, as written, whatever the time zone; the rest apart', () => {
    expect(dayIn(item('a', '2026-12-10'), due())).toBe('2026-12-10');
    expect(dayIn(item('a', '2026-12-10T23:30:00Z'), due())).toBe('2026-12-10');
    expect(dayIn(item('a', '2026-12-10 00:15'), due())).toBe('2026-12-10');
    for (const none of [undefined, '', 'soon', '2026-06-31', null]) expect(dayIn(item('a', none), due())).toBeNull();
  });

  it('takes a document without a date to have the default’s, but not a file that is no document', () => {
    expect(dayIn(item('a'), due('2026-12-24'))).toBe('2026-12-24');
    expect(timeIn(item('a'), due('2026-12-24'))).toBeNull();
    expect(dayIn(item('map.png', undefined, true), due('2026-12-24'))).toBeNull();
  });

  it('orders a day by the time of day where nothing sorts it, those without one first, else as given', () => {
    const items = [item('noon', '2026-12-10 12:00'), item('b', '2026-12-10'), item('dawn', '2026-12-10T06:00:00'), item('a', '2026-12-10'), item('c')];
    const said = (byTime: boolean) => byDay(items, due(), byTime).days.get('2026-12-10')!.map((i) => i.path);
    expect(said(true)).toEqual(['b', 'a', 'dawn', 'noon']);
    expect(said(false)).toEqual(['noon', 'b', 'dawn', 'a']);
    expect(byDay(items, due(), true).undated.map((i) => i.path)).toEqual(['c']);
  });

  it('gives a date moved to another day that day, its time kept', () => {
    expect(onDay('2026-12-10', '2027-01-02')).toBe('2027-01-02');
    expect(onDay('2026-12-10 14:30', '2027-01-02')).toBe('2027-01-02 14:30');
    expect(onDay('2026-12-10T14:30:00+01:00', '2027-01-02')).toBe('2027-01-02T14:30:00+01:00');
    for (const none of [undefined, null, 'soon']) expect(onDay(none, '2027-01-02')).toBe('2027-01-02');
    // As a field that shows the day alone writes it; a time given with it, or any other value, as it is.
    expect(asWritten('2026-12-10 14:30', 'date', '2027-01-02')).toBe('2027-01-02 14:30');
    expect(asWritten('2026-12-10 14:30', 'date', '2027-01-02 09:00')).toBe('2027-01-02 09:00');
    expect(asWritten('2026-12-10 14:30', 'date', null)).toBeNull();
    expect(asWritten('2026-12-10 14:30', 'text', '2027-01-02')).toBe('2027-01-02');
  });

  it('gives a document added on a day that date, none written where it is the default', () => {
    expect(newFields([], [due()], 'A', { key: 'due', value: '2026-12-10' })).toEqual({ due: '2026-12-10' });
    expect(newFields([], [due('2026-12-10')], 'A', { key: 'due', value: '2026-12-10' })).toEqual({});
  });

  it('is by the date the set names, while it has it and it is one; never by one from the history', () => {
    const set = { ...emptySet('x'), properties: [due(), innateProperty('file.modified')] };
    expect(datesOf(set).map((p) => p.key)).toEqual(['due']);
    expect(calendarOf(set)).toBeNull();
    expect(calendarOf({ ...set, calendar: 'due' })?.key).toBe('due');
    expect(calendarOf({ ...set, properties: [{ ...due(), type: 'text' }], calendar: 'due' })).toBeNull();
  });
});

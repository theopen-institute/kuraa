import { describe, expect, it } from 'vitest';
import { addMonths, byDay, journalOf, monthGrid, placeOf, span, step, weekOf } from '../src/calendar.js';

describe('a Khaani project’s observations on a calendar (0604)', () => {
  it('places each on its day observed, a time of day where it says one; the rest undated', () => {
    expect(placeOf({ dated: '2026-12-10 14:30' })).toMatchObject({ day: '2026-12-10', time: '14:30' });
    expect(placeOf({ dated: '2024-01-05' })).toMatchObject({ day: '2024-01-05', time: null });
    expect(placeOf({ dated: null })).toBeNull();
    const { days, undated } = byDay([
      { title: 'Noon', dated: '2026-12-10 12:00' },
      { title: 'All day', dated: '2026-12-10' },
      { title: 'Dawn', dated: '2026-12-10 06:00' },
      { title: 'Somewhere', dated: null },
    ]);
    expect(days.get('2026-12-10')!.map((x) => x.doc.title)).toEqual(['All day', 'Dawn', 'Noon']);
    expect(undated.map((d) => d.title)).toEqual(['Somewhere']);
  });

  it('shows a month as whole weeks, beginning on the language’s first day', () => {
    // December 2026 begins on a Tuesday and ends on a Thursday.
    const monday = monthGrid('2026-12-17', 1);
    expect(monday).toHaveLength(5);
    expect(monday[0]![0]).toBe('2026-11-30');
    expect(monday.at(-1)!.at(-1)).toBe('2027-01-03');
    const sunday = monthGrid('2026-12-17', 7);
    expect(sunday[0]![0]).toBe('2026-11-29');
    expect(sunday.flat()).toContain('2026-12-31');
    // February 2027 begins on a Monday and has 28 days: four weeks exactly.
    expect(monthGrid('2027-02-10', 1)).toHaveLength(4);
  });

  it('steps a month or a week at a time, a month’s day kept where the month has it', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-12-15', 1)).toBe('2027-01-15');
    expect(addMonths('2027-01-15', -1)).toBe('2026-12-15');
    expect(step('week', '2026-12-29', 1)).toBe('2027-01-05');
    expect(step('month', '2026-12-29', -1)).toBe('2026-11-29');
    expect(weekOf('2026-12-10', 1)).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13']);
    expect(span('month', '2026-12-10', 1)).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(span('week', '2026-12-10', 1)).toEqual({ from: '2026-12-07', to: '2026-12-13' });
  });

  it('runs the Field list latest first, by day, one not dated under the day it last changed (0606)', () => {
    const docs = [
      { title: 'Noon', dated: '2026-12-10 12:00' },
      { title: 'All day', dated: '2026-12-10' },
      { title: 'Dawn', dated: '2026-12-10 06:00' },
      { title: 'Before', dated: '2026-12-08' },
      // Changed at noon UTC: the same day wherever the test runs, but for a few places a day either side of it.
      { title: 'Imported', dated: null, changed: '2026-12-09T12:00:00Z' },
      { title: 'Nowhere', dated: null, changed: null },
    ];
    const days = journalOf(docs);
    expect(days.map((d) => d.day)).toEqual(['2026-12-10', '2026-12-09', '2026-12-08', null]);
    expect(days[0]!.entries.map((x) => x.doc.title)).toEqual(['Noon', 'Dawn', 'All day']);
    expect(days[1]!.entries[0]).toMatchObject({ undated: true });
    expect(journalOf(docs, 4).flatMap((d) => d.entries.map((x) => x.doc.title))).toEqual(['Noon', 'Dawn', 'All day', 'Imported']);
  });
});

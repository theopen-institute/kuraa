import { describe, expect, it } from 'vitest';
import { addDays, addMonths, dayString, firstDayOfWeek, monthGrid, weekOf, weekStart } from '../src/days.js';

describe('days on a calendar (1117)', () => {
  it('counts days across months, years and a change of the clocks', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2026-03-07', 2)).toBe('2026-03-09');
    expect(dayString(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });

  it('goes a month either side, the day of the month kept where the month has it', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-03-31', -1)).toBe('2026-02-28');
    expect(addMonths('2026-12-15', 1)).toBe('2027-01-15');
    expect(addMonths('2027-01-15', -1)).toBe('2026-12-15');
  });

  it('begins the week on the language’s first day', () => {
    // 2026-12-09 is a Wednesday.
    expect(weekStart('2026-12-09', 1)).toBe('2026-12-07');
    expect(weekStart('2026-12-09', 7)).toBe('2026-12-06');
    expect(weekStart('2026-12-07', 1)).toBe('2026-12-07');
    expect(weekStart('2026-12-06', 1)).toBe('2026-11-30');
    expect(weekOf('2026-12-10', 1)).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13']);
    expect(firstDayOfWeek('de-DE')).toBe(1);
    expect(firstDayOfWeek('en-US')).toBe(7);
    expect(firstDayOfWeek('no language')).toBe(1);
  });

  it('shows a month as whole weeks', () => {
    // December 2026 begins on a Tuesday and ends on a Thursday.
    const monday = monthGrid('2026-12-17', 1);
    expect(monday).toHaveLength(5);
    expect(monday[0]![0]).toBe('2026-11-30');
    expect(monday.at(-1)!.at(-1)).toBe('2027-01-03');
    const sunday = monthGrid('2026-12-17', 7);
    expect(sunday[0]![0]).toBe('2026-11-29');
    expect(sunday.flat()).toContain('2026-12-31');
    // February 2027 begins on a Monday and has 28 days: four weeks exactly; August 2026 on a Saturday: six.
    expect(monthGrid('2027-02-10', 1)).toHaveLength(4);
    expect(monthGrid('2026-08-10', 1)).toHaveLength(6);
  });
});

import { describe, expect, it } from 'vitest';
import { addDays, daysInARow, spokenDay, weekStart, writtenBetween, type ProjectWordsDay } from '../src/words.js';

const days: ProjectWordsDay[] = [
  { date: '2026-12-01', net: 500, added: 500 },
  { date: '2026-12-05', net: -100, added: 40 },
  { date: '2026-12-07', net: 200, added: 250 },
  { date: '2026-12-08', net: 50, added: 60 },
  { date: '2026-12-09', net: 30, added: 30 },
];

describe('a Khaani project’s words', () => {
  it('counts days across months and years', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('starts the week on the language’s first day', () => {
    // 2026-12-09 is a Wednesday.
    expect(weekStart('2026-12-09', 1)).toBe('2026-12-07');
    expect(weekStart('2026-12-09', 7)).toBe('2026-12-06');
    expect(weekStart('2026-12-07', 1)).toBe('2026-12-07');
    expect(weekStart('2026-12-06', 1)).toBe('2026-11-30');
  });

  it('adds up the words written today and this week', () => {
    expect(writtenBetween(days, '2026-12-09', '2026-12-09')).toBe(30);
    expect(writtenBetween(days, '2026-12-07')).toBe(340);
  });

  it('counts the days written in a row, today not over yet', () => {
    expect(daysInARow(days, '2026-12-09')).toBe(3);
    // Nothing yet today: the run to yesterday still stands.
    expect(daysInARow(days, '2026-12-10')).toBe(3);
    expect(daysInARow(days, '2026-12-11')).toBe(0);
  });

  it('says a day as a new document’s name says its moment', () => {
    // 2026-12-10 is a Thursday.
    const today = '2026-12-10';
    expect(spokenDay('2026-12-10', today)).toBe('Today');
    expect(spokenDay('2026-12-09', today)).toBe('Yesterday');
    expect(spokenDay('2026-12-11', today)).toBe('Tomorrow');
    expect(spokenDay('2026-12-08', today)).toBe('Tuesday');
    expect(spokenDay('2026-12-05', today)).toBe('Last Saturday');
    expect(spokenDay('2026-12-04', today)).toBe('Last Friday');
    expect(spokenDay('2026-12-03', today)).toBe('December 3rd');
    expect(spokenDay('2026-03-01', today)).toBe('March 1st');
    expect(spokenDay('2026-11-22', today)).toBe('November 22nd');
    expect(spokenDay('2026-11-12', today)).toBe('November 12th');
    expect(spokenDay('2025-12-13', today)).toBe('December 13th, 2025');
  });
});

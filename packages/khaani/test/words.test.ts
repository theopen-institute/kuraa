import { describe, expect, it } from 'vitest';
import { addDays, daysInARow, firstDay, weekStart, wordsOverTime, writtenBetween, type ProjectWordsDay } from '../src/words.js';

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

  it('works out the words there were each day from those there are now', () => {
    const points = wordsOverTime(680, days, '2026-11-30', '2026-12-09');
    expect(points.map((p) => p.words)).toEqual([0, 500, 500, 500, 500, 400, 400, 600, 650, 680]);
    expect(points.at(-1)).toEqual({ date: '2026-12-09', words: 680, added: 30 });
    expect(firstDay(days)).toBe('2026-12-01');
  });

  it('never goes below nought, nor counts a day dated ahead twice', () => {
    // Words that were there before the history began (an import of files counted elsewhere): nought before, not below.
    expect(wordsOverTime(100, days, '2026-11-30', '2026-12-09')[0]!.words).toBe(0);
    const ahead = [...days, { date: '2026-12-10', net: 20, added: 20 }];
    expect(wordsOverTime(700, ahead, '2026-12-08', '2026-12-09').map((p) => p.words)).toEqual([650, 680]);
  });
});

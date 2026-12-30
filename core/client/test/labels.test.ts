// How long ago a time was (0433), in the language the page shows (0269), by the platform's own words (0497).
import { afterEach, describe, expect, it } from 'vitest';
import { useLanguage } from '@kuraa-writer/language-kit';
import { ago, longUnused } from '../src/labels.js';

const at = Date.UTC(2026, 11, 8, 12);
const before = (minutes: number) => at - minutes * 60_000;

afterEach(() => useLanguage(null));

describe('longUnused (1109)', () => {
  it('is a device last seen over three months ago, not one never seen', () => {
    expect(longUnused(before(100 * 24 * 60), at)).toBe(true);
    expect(longUnused(before(80 * 24 * 60), at)).toBe(false);
    expect(longUnused(null, at)).toBe(false);
  });
});

describe('ago', () => {
  it('says it in English by default, in the unit that suits it', () => {
    expect(ago(at - 20_000, at)).toBe('20 seconds ago');
    expect(ago(before(5), at)).toBe('5 minutes ago');
    expect(ago(before(120), at)).toBe('2 hours ago');
    expect(ago(before(30 * 60), at)).toBe('yesterday');
    expect(ago(before(3 * 24 * 60), at)).toBe('3 days ago');
    expect(ago(before(70 * 24 * 60), at)).toBe('2 months ago');
  });

  it('says it in the language chosen', () => {
    useLanguage('de');
    expect(ago(before(120), at)).toBe('vor 2 Stunden');
    expect(ago(before(30 * 60), at)).toBe('gestern');
  });
});

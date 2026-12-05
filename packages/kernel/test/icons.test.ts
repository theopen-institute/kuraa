import { describe, expect, it } from 'vitest';
import { documentIcon, iconValue } from '../src/icons.js';

describe('documentIcon (0413)', () => {
  it('reads a name as an icon of the app’s', () => {
    expect(documentIcon('book-open')).toEqual({ name: 'book-open' });
    expect(documentIcon(' clock-12 ')).toEqual({ name: 'clock-12' });
  });

  it('keeps an emoji whole, however many code points it takes', () => {
    expect(documentIcon('🦊')).toEqual({ text: '🦊' });
    expect(documentIcon('👍🏽')).toEqual({ text: '👍🏽' });
    expect(documentIcon('🇳🇿')).toEqual({ text: '🇳🇿' });
    expect(documentIcon('👨‍👩‍👧')).toEqual({ text: '👨‍👩‍👧' });
  });

  it('shows anything else by its first character', () => {
    expect(documentIcon('🦊 and more')).toEqual({ text: '🦊' });
    expect(documentIcon('Book')).toEqual({ text: 'B' });
  });

  it('has none for what is not text, or is empty', () => {
    expect(documentIcon(undefined)).toBeNull();
    expect(documentIcon(3)).toBeNull();
    expect(documentIcon(['🦊'])).toBeNull();
    expect(documentIcon('   ')).toBeNull();
  });

  it('writes back what it read', () => {
    expect(iconValue({ name: 'book-open' })).toBe('book-open');
    expect(iconValue({ text: '🦊' })).toBe('🦊');
  });
});

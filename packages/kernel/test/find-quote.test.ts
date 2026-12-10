import { describe, expect, it } from 'vitest';
import { findQuote } from '../src/readable.js';

const text = 'The harbour wall held. The harbour wall fell in the storm of 1953, and the town rebuilt it.';

describe('findQuote', () => {
  it('finds a passage exactly, the first occurrence where no context is given', () => {
    expect(findQuote(text, 'The harbour wall')).toEqual({ start: 0, end: 16, errors: 0 });
  });

  it('takes the occurrence its prefix and suffix agree with best', () => {
    const s = text.indexOf('The harbour wall fell');
    expect(findQuote(text, 'The harbour wall', { suffix: ' fell' })).toEqual({ start: s, end: s + 16, errors: 0 });
    expect(findQuote(text, 'The harbour wall', { prefix: 'held. ' })).toEqual({ start: s, end: s + 16, errors: 0 });
  });

  it('finds a passage of 12 characters or more approximately, at most one in eight wrong', () => {
    const found = findQuote(text, 'fell in the sturm of 1953');
    expect(found).toMatchObject({ start: text.indexOf('fell in the storm'), errors: 1 });
    expect(text.slice(found!.start, found!.end)).toBe('fell in the storm of 1953');
  });

  it('finds nothing where it is not there, too changed, or too short to tell', () => {
    expect(findQuote(text, 'the lighthouse keeper')).toBeNull();
    expect(findQuote(text, 'fe11 1n th3 sturm 0f 1953')).toBeNull();
    expect(findQuote(text, 'harbor wal')).toBeNull();
    expect(findQuote(text, '')).toBeNull();
  });
});

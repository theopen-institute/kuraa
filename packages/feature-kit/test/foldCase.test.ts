// Case set aside with every character where it was (0136), as a Search result is found again in the document.
import { describe, expect, it } from 'vitest';
import { foldCase } from '@kuraa-writer/feature-kit/client';

describe('foldCase (finding a Search result in the document)', () => {
  it('sets case aside with every character where it was', () => {
    expect(foldCase('The Tide')).toBe('the tide');
    // İ in lower case is two characters (i and a combining dot): kept as it is.
    expect('İ'.toLowerCase()).toHaveLength(2);
    expect(foldCase('İzmir Tide')).toBe('İzmir tide');
    expect(foldCase('İİ İ TIDE')).toHaveLength('İİ İ TIDE'.length);
    // Characters outside the first plane keep their two halves.
    expect(foldCase('𝒜 İ Tide')).toBe('𝒜 İ tide');
  });
});

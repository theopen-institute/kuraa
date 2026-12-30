// A column's edge dragged (1115): what each column's width is then.
import { describe, expect, it } from 'vitest';
import { edgeMoved } from '../src/editor/tableWidths.js';

describe('edgeMoved', () => {
  it('moves an edge between two columns, the table as wide as it was', () => {
    expect(edgeMoved([10, 10, 10], [5, 5, 5], 0, 3)).toEqual([13, 7, 10]);
    expect(edgeMoved([10, 10, 10], [5, 5, 5], 0, -3)).toEqual([7, 13, 10]);
  });
  it('makes the table wider past what the next column can give', () => {
    expect(edgeMoved([10, 10], [5, 8], 0, 6)).toEqual([16, 8]);
  });
  it('makes no column narrower than its words need', () => {
    expect(edgeMoved([10, 10], [8, 5], 0, -6)).toEqual([8, 12]);
  });
  it("moves the table's own edge", () => {
    expect(edgeMoved([10, 10], [5, 5], 1, 4)).toEqual([10, 14]);
    expect(edgeMoved([10, 10], [5, 5], 1, -9)).toEqual([10, 5]);
  });
});

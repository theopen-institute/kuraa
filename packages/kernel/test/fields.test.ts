import { describe, expect, it } from 'vitest';
import { fieldIn, fieldNames, formerFieldName, kuraaField, writingFields } from '../src/index.js';

describe("Kuraa's own header fields (0207)", () => {
  it('are named with kuraa-, and know their names before', () => {
    expect(kuraaField('document-id')).toBe('kuraa-document-id');
    expect(formerFieldName('kuraa-document-id')).toBe('document-id');
    expect(formerFieldName('title')).toBeNull();
    expect(formerFieldName('kuraa-')).toBeNull();
    expect(fieldNames('kuraa-linked-by')).toEqual(['kuraa-linked-by', 'linked-by']);
    expect(fieldNames('status')).toEqual(['status']);
  });

  it('are read by their name now, else by their name before', () => {
    expect(fieldIn({ 'kuraa-document-id': 'a1', 'document-id': 'b2' }, 'kuraa-document-id')).toBe('a1');
    expect(fieldIn({ 'document-id': 'b2' }, 'kuraa-document-id')).toBe('b2');
    expect(fieldIn({ 'kuraa-document-id': null, 'document-id': 'b2' }, 'kuraa-document-id')).toBe('b2');
    expect(fieldIn({ 'document-id': 'b2' }, 'document-id')).toBe('b2');
    expect(fieldIn({ status: 'x' }, 'kuraa-status-x')).toBeUndefined();
    expect(fieldIn(null, 'kuraa-document-id')).toBeUndefined();
  });

  it('are written by their name now, the name before taken away', () => {
    expect(writingFields({ 'kuraa-document-id': 'a1', title: 'T' })).toEqual({ 'document-id': null, 'kuraa-document-id': 'a1', title: 'T' });
    expect(writingFields({ 'kuraa-linked-by': null })).toEqual({ 'linked-by': null, 'kuraa-linked-by': null });
    // One given by both names is written as given.
    expect(writingFields({ 'kuraa-a': 1, a: 2 })).toEqual({ 'kuraa-a': 1, a: 2 });
  });
});

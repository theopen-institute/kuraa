// A note's name in a notes workspace (0878): its title is its file's name, and its file is named by its title as typed,
// as the notes app has them (0601), not by a slug (0022).
import { describe, expect, it } from 'vitest';
import { noteFileName, noteTitle } from '../src/filenames.js';

describe('a note', () => {
  it('is titled by its file, without its extension, wherever it is', () => {
    expect(noteTitle('Field notes.md')).toBe('Field notes');
    expect(noteTitle('notes/Café, 2026: plans.md')).toBe('Café, 2026: plans');
    expect(noteTitle('untitled')).toBe('untitled');
    expect(noteTitle('.hidden')).toBe('.hidden');
  });

  it('is named by its title as typed, less what a file name cannot hold', () => {
    expect(noteFileName('Field notes', '.md')).toBe('Field notes.md');
    expect(noteFileName('  Two   words  ', '.md')).toBe('Two words.md');
    expect(noteFileName('Café: a/b', '.md')).toBe('Café- a-b.md');
    expect(noteTitle(noteFileName('Ünïcode kept', '.md'))).toBe('Ünïcode kept');
  });
});

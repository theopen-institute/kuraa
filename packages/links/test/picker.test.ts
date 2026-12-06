// The `[[` list (0182): the workspace's documents by title, narrowed by what is typed, the best first.
import { describe, expect, it } from 'vitest';
import type { NavigationFile } from '@kuraa-writer/feature-kit/client';
import { matching } from '../src/picker.js';

const doc = (path: string, title: string | null): NavigationFile => ({ path, type: 'pandoc-markdown', title });
const files: NavigationFile[] = [
  doc('storm.md', 'The Great Storm'),
  doc('drafts/storms-after.md', 'Storms After'),
  doc('notes.md', 'Notes'),
  doc('untitled-ab12c.md', null),
  { path: 'data.csv', type: 'text' },
  { path: 'figure.png', type: null, cannotOpen: 'an image' },
  doc('harbour/brainstorm.md', 'Brainstorm'),
];
const titles = (q: string, here = 'notes.md') => matching(files, q, here).map((f) => f.title ?? f.path);

describe('the documents [[ offers', () => {
  it('are the workspace’s documents, not this one, nor files that are not documents', () => {
    expect(titles('')).toEqual(['Brainstorm', 'Storms After', 'The Great Storm', 'untitled-ab12c.md']);
  });

  it('are those whose title begins with what is typed, then a word of it, then any that hold it', () => {
    expect(titles('storm')).toEqual(['Storms After', 'The Great Storm', 'Brainstorm']);
    expect(titles('STORMS')).toEqual(['Storms After']);
    expect(titles('great')).toEqual(['The Great Storm']);
  });

  it('are found by their path too, and by their filename where they have no title', () => {
    expect(titles('drafts/')).toEqual(['Storms After']);
    expect(titles('untitled')).toEqual(['untitled-ab12c.md']);
    expect(titles('nothing like it')).toEqual([]);
  });
});

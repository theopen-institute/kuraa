// The kind of a folder's new documents as the page has it (1142): its template's, or the nearest above it that names one.
import { afterEach, describe, expect, it } from 'vitest';
import type { PageContext } from '@kuraa-writer/page-kit';
import { forget, load, newExtension } from '../src/store.js';

describe('the kind of a folder’s new documents', () => {
  afterEach(forget);

  it('is its template’s, or that of the nearest folder above it with a choice; none under a shape, blank, or in a templates folder', async () => {
    const reply = {
      folders: ['T'], templates: [], shapes: [], above: null,
      defaults: { '': 'T/note.md', lab: 'T/run.Rmd' }, shapeDefaults: { survey: 'survey.visit' }, blanks: ['lab/loose'],
    };
    await load({ route: async () => reply, files: { marksChanged: () => undefined } } as unknown as PageContext);
    expect(['', 'novel/one', 'lab', 'lab/day one', 'lab/loose/a', 'survey', 'T', 'T/people'].map(newExtension)).toEqual(['.md', '.md', '.Rmd', '.Rmd', null, null, null, null]);
  });
});

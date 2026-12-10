// Templates and shapes joined (0589): what a new document begins with from a shape, named or applying to it where it
// is, as Pandoc's Markdown writes it; and the documents in a folder set aside (a templates folder) left out of those a
// link may name.
import { describe, expect, it } from 'vitest';
import { pandocMarkdown as md } from '@kuraa-writer/format-pandoc';
import type { IndexedDocument } from '@kuraa-writer/host-kit';
import { documentsOf, inFolders, readShapes, starterFor } from '../src/index.js';

const interview = {
  id: 'interview',
  name: 'Interview',
  version: 2,
  'record-version': true,
  applies: { field: 'shape', is: 'interview' },
  body: 'section(questions) section(answers) any*',
  parts: {
    questions: { heading: { words: ['Questions'], id: 'questions' }, content: 'any*' },
    answers: { heading: { words: ['Answers'], id: 'answers' }, content: 'any*' },
  },
};
const visit = {
  id: 'visit',
  name: 'Visit',
  applies: { folder: 'Visits' },
  body: 'section(notes) any*',
  parts: { notes: { heading: { words: ['Notes'], id: 'notes' }, content: 'any*' } },
};
const loose = { id: 'loose', name: 'Loose', applies: { folder: 'Visits' }, body: 'any*' };

const { shapes } = readShapes([{ from: 'workspace', file: '.kuraa/shapes/loose.yml', value: loose }, { from: 'workspace', file: '.kuraa/shapes/interview.yml', value: interview }, { from: 'workspace', file: '.kuraa/shapes/visit.yml', value: visit }]);

describe('a new document begun from a shape', () => {
  it('named, has the field it applies by, its version where it records one, and its sections with their ids', () => {
    const text = starterFor(shapes, 'Talks/new.md', md, 'interview')!;
    expect(md.header!.read(text)).toEqual({ shape: 'interview', 'shape-version': 2 });
    expect(md.header!.body(text)).toBe('## Questions {#questions}\n\n## Answers {#answers}\n');
  });

  it('none named, from the first shape applying where it is that asks anything (a folder’s), with no field', () => {
    const text = starterFor(shapes, 'Visits/new.md', md)!;
    expect(md.header!.read(text)).toEqual({});
    expect(text).toBe('## Notes {#notes}\n');
  });

  it('nothing where no shape applies there, a field’s shape is not named, or the one named is not known', () => {
    expect(starterFor(shapes, 'Talks/new.md', md)).toBeNull();
    expect(starterFor(shapes, 'Talks/new.md', md, 'gone')).toBeNull();
  });
});

describe('a folder set aside', () => {
  const indexed = (path: string, fields: Record<string, string> = {}): IndexedDocument => ({ path, title: path, id: null, fields, headings: [], links: [] });

  it('holds what is inside it, not itself nor a folder of a like name', () => {
    expect(inFolders('Templates/a.md', ['Templates'])).toBe(true);
    expect(inFolders('Templates/kit/a.md', ['Templates'])).toBe(true);
    expect(inFolders('Templates', ['Templates'])).toBe(false);
    expect(inFolders('Templates-old/a.md', ['Templates'])).toBe(false);
    expect(inFolders('a.md', [''])).toBe(false);
  });

  it('leaves its documents out of those a link may name', () => {
    const docs = documentsOf(shapes, [indexed('Talks/one.md', { shape: 'interview' }), indexed('Templates/interview.md', { shape: 'interview' })], () => 'pandoc-markdown', ['Templates']);
    expect(docs.map((d) => d.path)).toEqual(['Talks/one.md']);
  });
});

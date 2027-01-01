// A template brought up to its shape (1156), as Pandoc's Markdown has it: the parts the shape asks for now and the
// template lacks put where they belong, its version said; what is written in it, and what needs a choice, as they were.
import { describe, expect, it } from 'vitest';
import { pandocMarkdown as md } from '@kuraa-writer/format-pandoc';
import { readShapes } from '../src/index.js';
import { upToShape } from '../src/refresh.js';

const interview = (version: number, parts: Record<string, string>) => ({
  id: 'interview',
  name: 'Interview',
  version,
  applies: { field: 'shape', is: 'interview' },
  fields: [{ id: 'who', label: 'Who', type: 'text', required: true }],
  body: `${Object.keys(parts).map((p) => `section(${p})`).join(' ')} any*`,
  parts: Object.fromEntries(Object.entries(parts).map(([id, words]) => [id, { heading: { words: [words], id }, content: 'any*' }])),
});
const known = (shape: unknown) => readShapes([{ from: 'workspace', file: '.kuraa/shapes/interview.yml', value: shape }]).shapes;
const head = (version: number) => `---\nshape: interview\nshape-version: ${version}\n---\n\n`;

describe('a template brought up to its shape', () => {
  const now = known(interview(2, { questions: 'Questions', consent: 'Consent', answers: 'Answers' }));

  it('gets the parts it lacks where they belong, and its version, what is written in it kept', () => {
    const before = `${head(1)}## Questions {#questions}\n\nAsk {{name}} about the harbour.\n\n## Answers {#answers}\n\n*In their words.*\n`;
    const after = upToShape(md, now, 'Templates/interview.md', before)!;
    expect(md.header!.read(after)).toEqual({ shape: 'interview', 'shape-version': 2 });
    expect(md.header!.body(after)).toBe('## Questions {#questions}\n\nAsk {{name}} about the harbour.\n\n## Consent {#consent}\n\n## Answers {#answers}\n\n*In their words.*\n');
    // Done: nothing more to do, though its field (a choice) is still missing.
    expect(upToShape(md, now, 'Templates/interview.md', after)).toBeNull();
  });

  it('is left as it is where no shape applies to it', () => {
    expect(upToShape(md, now, 'Templates/letter.md', '---\ntitle: Letter\n---\n\nDear\n')).toBeNull();
  });
});

// The document's bibliography is read again when what of the header bears on it changes, not at each change of the
// header: the title is in it, and typing one read every bibliography file again at each key.
import { describe, expect, it } from 'vitest';
import { pandocMarkdown as md } from '../src/index.js';
import { Bibliography } from '../src/editor/index.js';

const doc = (header: string) => md.parse(`---\n${header}\n---\n\nText.\n`).doc;

function counted() {
  const asked: string[] = [];
  const ctx = { path: 'notes.md', files: { text: async (p: string) => { asked.push(p); return null; } } };
  return { bib: new Bibliography(ctx as never), asked };
}

describe('the document’s bibliography', () => {
  it('is not read again as the title is typed, only when the files named or the references in the header change', async () => {
    const { bib, asked } = counted();
    await bib.refresh(doc('title: N'));
    const first = asked.length;
    expect(first).toBeGreaterThan(0);
    for (const title of ['No', 'Not', 'Note', 'Notes']) await bib.refresh(doc(`title: ${title}`));
    expect(asked.length).toBe(first);
    await bib.refresh(doc('title: Notes\nbibliography: refs.bib'));
    expect(asked.length).toBeGreaterThan(first);
    expect(asked).toContain('refs.bib');
  });

  it('is read again when asked to, however recently it was read', async () => {
    const { bib, asked } = counted();
    await bib.refresh(doc('title: A'));
    const first = asked.length;
    await bib.refresh(doc('title: A'), 0);
    expect(asked.length).toBeGreaterThan(first);
  });
});

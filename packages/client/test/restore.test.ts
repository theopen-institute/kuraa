// A past version restored keeps what components say it keeps as the document has it now (0182: its id, which
// links name it by), and is otherwise the version as it was.
import { describe, expect, it } from 'vitest';
import { pandocMarkdown as md } from '@kuraa-writer/format-pandoc';
import { keepingFields } from '../src/docActions.js';

const NOW = '---\ntitle: The Storm\nkuraa-document-id: k7f3q2ab\n---\n\nRain, then sun.\n';
const keep = ['kuraa-document-id', 'document-id'];

describe('a past version restored', () => {
  it('keeps the id the document has now, where the version had none', () => {
    expect(keepingFields(md, '---\ntitle: Storm\n---\n\nRain.\n', NOW, keep)).toBe('---\ntitle: Storm\nkuraa-document-id: k7f3q2ab\n---\n\nRain.\n');
  });

  it('keeps it where the version had another (a copy’s, before it was given its own)', () => {
    expect(keepingFields(md, '---\ntitle: Storm\nkuraa-document-id: zz99yy88\n---\n\nRain.\n', NOW, keep)).toBe('---\ntitle: Storm\nkuraa-document-id: k7f3q2ab\n---\n\nRain.\n');
  });

  it('keeps it in a version from before the document had a header', () => {
    const restored = keepingFields(md, 'Rain.\n', NOW, keep);
    expect(md.header!.read(restored)).toEqual({ 'kuraa-document-id': 'k7f3q2ab' });
    expect(restored).toContain('Rain.\n');
  });

  it('reads the id by its name before 0207 too, and keeps it by its name now', () => {
    const old = (id: string) => `---\ntitle: Storm\ndocument-id: ${id}\n---\n\nRain.\n`;
    // The version's, by the name before, another: the document's now, by the name now, in its place.
    expect(keepingFields(md, old('zz99yy88'), NOW, keep)).toBe('---\ntitle: Storm\nkuraa-document-id: k7f3q2ab\n---\n\nRain.\n');
    // The same id by either name: the version as it was.
    expect(keepingFields(md, old('k7f3q2ab'), NOW, keep)).toBe(old('k7f3q2ab'));
    // The document's by the name before, the version's by the name now: the document's, by the name now.
    const now = '---\ntitle: The Storm\ndocument-id: k7f3q2ab\n---\n';
    expect(keepingFields(md, '---\nkuraa-document-id: zz99yy88\n---\n\nRain.\n', now, keep)).toBe('---\nkuraa-document-id: k7f3q2ab\n---\n\nRain.\n');
  });

  it('is the version as it was otherwise: the same id, nothing kept, none now, or a header that cannot be read', () => {
    const same = '---\ntitle: Storm\nkuraa-document-id: k7f3q2ab\n---\n\nRain.\n';
    expect(keepingFields(md, same, NOW, keep)).toBe(same);
    expect(keepingFields(md, '---\ntitle: Storm\n---\n\nRain.\n', NOW, [])).toBe('---\ntitle: Storm\n---\n\nRain.\n');
    expect(keepingFields(md, '---\ntitle: Storm\n---\n\nRain.\n', '---\ntitle: The Storm\n---\n', keep)).toBe('---\ntitle: Storm\n---\n\nRain.\n');
    const broken = '---\ntitle: [unclosed\n---\n\nRain.\n';
    expect(keepingFields(md, broken, NOW, keep)).toBe(broken);
    // Its other fields as the version had them: its title, here.
    expect(md.header!.title!.read(keepingFields(md, '---\ntitle: Storm\n---\n', NOW, keep))).toBe('Storm');
  });
});

import { describe, expect, it } from 'vitest';
import { charWidth, displayWidth } from '../src/index.js';

// Each as pandoc 3.14 read a two-column grid table drawn with it (0355).
describe('the columns a character takes, as pandoc counts them', () => {
  it('two for what Unicode calls wide or fullwidth, some of which the hand-made table had missed', () => {
    for (const ch of ['\u{4E00}', '\u{4DC0}', '\u{2630}', '\u{17000}', '\u{1B000}', '\u{1F7E0}', '\u{1F600}']) expect(charWidth(ch)).toBe(2);
  });
  it('one for a pictograph shown as text by default, and for one of ambiguous width', () => {
    for (const ch of ['\u{1F321}', '\u{1F5A5}', '\u{3248}', '\u{3A9}', '\u{2460}', 'A']) expect(charWidth(ch)).toBe(1);
  });
  it('none for a combining mark or a zero-width space', () => {
    expect(displayWidth('e\u{301}')).toBe(1);
    expect(displayWidth('a\u{200B}b')).toBe(2);
  });
});

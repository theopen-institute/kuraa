// Callouts in renders (0498, 0906), on pandoc's tree before it is written: Quarto's, those the workspace's components
// add (format-pandoc's `readCallouts`, the editor's reading), and one no component here adds, as a box of its own.
import { describe, expect, it } from 'vitest';
import { TEXT_COLOURS } from '@kuraa-writer/theme-kit';
import { CALLOUT_THEME_COLOURS, readCallouts } from '@kuraa-writer/format-pandoc/contract';
import { shapeBlocks } from '../src/blocks.js';

type Attr = [string, string[], [string, string][]];
interface El { t: string; c?: unknown }

const div = (classes: string[], text: string): El => ({ t: 'Div', c: [['', classes, []], [{ t: 'Para', c: [{ t: 'Str', c: text }] }]] });
const shaped = (format: 'html' | 'pdf' | 'docx', block: El, callouts = readCallouts([])) => {
  const tree = { blocks: [block] };
  shapeBlocks(tree, format, callouts);
  return tree.blocks;
};
/** A callout's head: its title's span's attributes and words. */
const headOf = (blocks: El[]) => {
  const inner = (blocks[0]!.c as [Attr, El[]])[1];
  const head = inner.find((b) => b.t === 'Para')!;
  const span = (head.c as El[])[0]!.c as [Attr, El[]];
  const words = ((span[1][0]!.c as El[]).map((w) => (w.t === 'Space' ? ' ' : (w.c as string)))).join('');
  return { attr: span[0], words };
};
const styleOf = (blocks: El[]) => (blocks[0]!.c as [Attr, El[]])[0][2].find(([k]) => k === 'style')?.[1] ?? '';

describe('callouts in renders', () => {
  const callouts = readCallouts([{ from: 'acme.assistant', value: { kinds: [{ name: 'claude', label: 'Claude', colour: '#c15f3c' }, { name: 'aside', label: 'An aside', colour: 'pink' }] } }]);

  it('takes the theme’s colours a callout may, as theme-kit has them', () => {
    expect([...CALLOUT_THEME_COLOURS]).toEqual([...TEXT_COLOURS]);
  });

  it('draws a component’s kind as the editor does: its label, its colour (a hex one’s tint behind it)', () => {
    const html = shaped('html', div(['callout-claude'], 'Asked.'), callouts);
    expect(headOf(html)).toEqual({ attr: ['', [], [['style', 'color:#c15f3c']]], words: 'Claude' });
    expect(styleOf(html)).toMatch(/^border-left:3px solid #c15f3c;background:#f8ece8;/);
    // A theme's colour by its class, as Quarto's own.
    expect(headOf(shaped('html', div(['callout-aside'], 'By the way.'), callouts))).toEqual({ attr: ['', ['pink'], []], words: 'An aside' });
    // A PDF's box in its colours; its title's hex colour not said, where only the theme's are.
    const pdf = shaped('pdf', div(['callout-claude'], 'Asked.'), callouts);
    const raw = ((pdf[0]!.c as [Attr, El[]])[1][0]!.c as [string, string])[1];
    expect(raw).toContain('fill: rgb("#f8ece8"), stroke: (left: 3pt + rgb("#c15f3c"))');
    expect(headOf(pdf).attr).toEqual(['', [], []]);
  });

  it('draws a kind no component here adds as a box of its own, named by its class, in grey, its text kept', () => {
    for (const given of [readCallouts([]), callouts]) {
      const html = shaped('html', div(['callout-mystery-box'], 'Still here.'), given);
      expect(headOf(html)).toEqual({ attr: ['', ['gray'], []], words: 'Mystery box' });
      expect(JSON.stringify(html)).toContain('Still here.');
    }
    // Quarto's own, as before, whatever components add.
    expect(headOf(shaped('docx', div(['callout-tip'], 'Try.'), callouts))).toEqual({ attr: ['', ['green'], []], words: 'Tip' });
  });
});

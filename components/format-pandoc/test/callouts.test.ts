// The callout kinds components add (0906, `format-pandoc.callouts`): each checked as it is given, one that will not do
// left out saying why, Quarto's five never changed; and a kind no component here adds, drawn as a box of its own.
import { describe, expect, it } from 'vitest';
import { BUILT_IN_CALLOUTS, CALLOUT_KINDS, CALLOUTS, WORDS_TAKEN, calloutClass, isCalloutColour, readCallouts, type CalloutKind } from '../src/callouts.js';
import { DIV_WORDS } from '../src/divs.js';

const CIRCLE = [['circle', { cx: 12, cy: 12, r: 10 }], ['path', { d: 'M12 8v4m0 4h.01' }]] as const;
const kinds = (from: string, ...list: unknown[]) => ({ from, value: { kinds: list } });
const claude: CalloutKind = { name: 'claude', label: 'Claude', colour: '#c15f3c', icon: CIRCLE };

describe('callout kinds components add', () => {
  it('is a point of format-pandoc’s, 1.x', () => {
    expect(CALLOUT_KINDS).toEqual({ id: 'format-pandoc.callouts', version: 1 });
  });

  it('adds each after Quarto’s five, by its name, with its label, colour and icon', () => {
    const c = readCallouts([kinds('acme.assistant', claude, { name: 'aside', label: 'Aside', colour: 'pink' })]);
    expect(c.problems).toEqual([]);
    expect(c.kinds.map((k) => k.name)).toEqual(['note', 'tip', 'warning', 'caution', 'important', 'claude', 'aside']);
    expect(c.of('claude')).toEqual({ name: 'claude', label: 'Claude', colour: '#c15f3c', icon: CIRCLE, from: 'acme.assistant' });
    expect(c.of('aside')).toEqual({ name: 'aside', label: 'Aside', colour: 'pink', from: 'acme.assistant' });
    expect(c.of('note')).toEqual({ name: 'note', label: 'Note', colour: 'blue', from: null });
  });

  it('calls a kind by its name in the document’s language, where it gives one (1156)', () => {
    const given = [kinds('acme.assistant', { name: 'keep', label: 'Keep', colour: 'green', labels: { fr: 'À retenir', 'pt-BR': 'Guarde', pt: 'Reter', de: 7, es: 'x'.repeat(61) } })];
    const called = (language?: string | null) => readCallouts(given, language).of('keep').label;
    expect(['fr', 'fr-CA', 'PT-br', 'pt-PT', 'de', 'es', 'it', null, undefined].map(called)).toEqual(['À retenir', 'À retenir', 'Guarde', 'Reter', 'Keep', 'Keep', 'Keep', 'Keep', 'Keep']);
  });

  it('draws a kind no component here adds as a box of its own: named by its class, in grey', () => {
    expect(BUILT_IN_CALLOUTS.of('claude')).toEqual({ name: 'claude', label: 'Claude', colour: 'gray', from: null, unknown: true });
    expect(BUILT_IN_CALLOUTS.of('to-do')).toMatchObject({ label: 'To do', unknown: true });
    expect(BUILT_IN_CALLOUTS.kinds.map((k) => k.name)).toEqual(Object.keys(CALLOUTS));
  });

  it('leaves out a kind that will not do, saying why; Quarto’s cannot be changed', () => {
    const c = readCallouts([
      kinds('acme.one',
        { name: 'note', label: 'Mine', colour: 'red' },
        { name: 'Claude', label: 'Claude', colour: 'red' },
        { name: '-x', label: 'X', colour: 'red' },
        { name: 'proof', label: 'Proof', colour: 'red' },
        { name: 'quiet', label: '  ', colour: 'red' },
        { name: 'loud', label: 'Loud', colour: 'teal' },
        { name: 'styled', label: 'Styled', colour: 'red;background:url(x)' },
        { name: 'short', label: 'Short', colour: '#12345' },
        claude,
        'not a kind'),
      kinds('acme.two', { ...claude, label: 'Another' }),
      { from: 'acme.three', value: { kind: [] } },
    ]);
    expect(c.kinds.map((k) => k.name)).toEqual([...Object.keys(CALLOUTS), 'claude']);
    expect(c.of('note').label).toBe('Note');
    expect(c.of('claude').from).toBe('acme.one');
    expect(c.problems.map((p) => [p.from, p.name])).toEqual([
      ['acme.one', 'note'], ['acme.one', 'Claude'], ['acme.one', '-x'], ['acme.one', 'proof'], ['acme.one', 'quiet'],
      ['acme.one', 'loud'], ['acme.one', 'styled'], ['acme.one', 'short'], ['acme.one', null], ['acme.two', 'claude'], ['acme.three', null],
    ]);
    expect(c.problems[0]!.says).toMatch(/Quarto’s own callouts/);
    expect(c.problems[5]!.says).toMatch(/colour/);
    expect(c.problems[9]!.says).toMatch(/acme\.one/);
  });

  it('takes an icon of shapes and their geometry alone; else the kind is kept, its icon left out', () => {
    const bad = [
      [['script', { d: 'M0 0' }]],
      [['path', { d: 'M0 0', onload: 'alert(1)' }]],
      [['path', { d: 'javascript:alert(1)' }]],
      [['path', { href: 'x' }]],
      [],
      'M0 0',
    ];
    for (const icon of bad) {
      const c = readCallouts([kinds('acme.one', { ...claude, icon })]);
      expect(c.of('claude').icon, JSON.stringify(icon)).toBeUndefined();
      expect(c.of('claude').label).toBe('Claude');
      expect(c.problems).toHaveLength(1);
    }
    // Lucide's `key`s are taken and dropped.
    expect(readCallouts([kinds('acme.one', { ...claude, icon: [['path', { d: 'M1 1', key: 'a1' }]] })]).of('claude').icon).toEqual([['path', { d: 'M1 1' }]]);
  });

  it('takes a theme’s colour by name, or a hex colour; nothing else', () => {
    for (const ok of ['gray', 'blue', 'red', '#abc', '#C15F3C']) expect(isCalloutColour(ok), ok).toBe(true);
    for (const no of ['teal', 'var(--accent)', 'rgb(0,0,0)', '#abcd', '', 3, null]) expect(isCalloutColour(no), String(no)).toBe(false);
  });

  it('reads a div’s kind from its classes: Quarto’s first, then any other of a name a kind may have', () => {
    expect(calloutClass(['callout-claude', 'callout-tip'])).toBe('tip');
    expect(calloutClass(['text-center', 'callout-claude'])).toBe('claude');
    expect(calloutClass(['callout', 'callout-', 'callout-X', 'callouts-note'])).toBeNull();
  });

  it('keeps the words a kind may not take as `:::` has them', () => {
    expect([...WORDS_TAKEN].sort()).toEqual(Object.keys(DIV_WORDS).filter((w) => !(w in CALLOUTS)).sort());
  });
});

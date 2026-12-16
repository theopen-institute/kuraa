// What is said when a document is read aloud (0254): its prose as speech, each place in it mapped to the document
// and back, through edits; its sentences, with the false breaks the spike found taken back; the passages.
import { describe, expect, it } from 'vitest';
import { Schema, type Node as PMNode } from 'prosemirror-model';
import { EditorState } from 'prosemirror-state';
import { mapRuns, passages, sentences, speechText, toDoc, toSpeech, wordAt, type SpokenType } from '../src/text.js';
import { pickVoice } from '../src/reader.js';
import { voiceGroups } from '../src/voices.js';

const schema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    front_matter: { content: 'text*', group: 'block', code: true },
    paragraph: { content: 'inline*', group: 'block' },
    heading: { content: 'inline*', group: 'block' },
    code_block: { content: 'text*', group: 'block', code: true },
    citation: { inline: true, group: 'inline', atom: true, attrs: { text: { default: '' } } },
    image: { inline: true, group: 'inline', attrs: { alt: { default: '' } } },
    hard_break: { inline: true, group: 'inline' },
    text: { group: 'inline' },
  },
  marks: { code: { code: true } },
});
const p = (...c: PMNode[]) => schema.node('paragraph', null, c);
const t = (s: string) => schema.text(s);

describe('speechText', () => {
  const doc = schema.node('doc', null, [
    schema.node('front_matter', null, [t('title: X')]),
    schema.node('heading', null, [t('The quay')]),
    p(t('Dr. Smith came '), schema.node('citation', { text: '[@a]' }), t(' late.'), schema.node('hard_break'), t('He left.')),
    schema.node('code_block', null, [t('x = 1')]),
    p(t('See '), schema.node('image', { alt: 'the map' }), t('.')),
    p(),
  ]);
  // What the test schema's nodes mean, as a format would say (0428 §3).
  const type: SpokenType = {
    semantics: {
      code: (n) => (n.type.name === 'code_block' ? { language: null } : null),
      image: (n) => (n.type.name === 'image' ? { src: '', alt: String(n.attrs.alt) } : null),
      lineBreak: (n) => n.type.name === 'hard_break',
    },
    header: { read: () => null, write: (text) => text, body: (text) => text, withBody: (_text, body) => body, block: { is: (n) => n.type.name === 'front_matter', read: () => null, write: () => null, make: () => schema.node('front_matter') } },
  };
  const st = speechText(doc, type);

  it('says the prose, each block ending in a line break; code, the header and atoms left out', () => {
    expect(st.text).toBe('The quay\nDr. Smith came  late. He left.\nSee the map .\n');
  });

  it('maps every character said back to its own place in the document', () => {
    for (const word of ['quay', 'Smith', 'late', 'left']) {
      const at = st.text.indexOf(word);
      const r = toDoc(st, at, at + word.length)!;
      expect(doc.textBetween(r.from, r.to)).toBe(word);
      expect(toSpeech(st, r.from)).toBe(at);
    }
  });

  it('maps an image’s description to the image', () => {
    const at = st.text.indexOf('the map');
    const r = toDoc(st, at, at + 3)!;
    expect(doc.nodeAt(r.from)?.type.name).toBe('image');
    expect(r.to - r.from).toBe(1);
  });

  it('takes a place where nothing is said to the next thing said', () => {
    // Inside the code block: the next said is "See".
    let code = -1;
    doc.descendants((n, pos) => {
      if (n.type.name === 'code_block') code = pos + 2;
    });
    expect(st.text.slice(toSpeech(st, code), toSpeech(st, code) + 3)).toBe('See');
  });

  it('keeps the map through an edit: what moved still found, what was changed found whole', () => {
    const state = EditorState.create({ doc });
    const at = st.text.indexOf('Smith');
    const before = toDoc(st, at, at + 5)!;
    // "Th|e quay": a letter typed inside the heading's word (its text starts after the header, at 11).
    const heading = toDoc(st, 0, 1)!.from;
    expect(heading).toBe(11);
    const tr = state.tr.insertText('Q', heading + 2);
    const mapped = mapRuns(st, tr.mapping);
    const after = toDoc(mapped, at, at + 5)!;
    expect(tr.doc.textBetween(after.from, after.to)).toBe('Smith');
    expect(after.from).toBe(before.from + 1);
    // The heading, edited: its run stands for the whole heading now.
    const q = toDoc(mapped, 0, 3)!;
    expect(tr.doc.textBetween(q.from, q.to)).toBe('ThQe quay');
    // Typed before a run's first letter: the run moves with it, still exact.
    const typed = state.tr.insertText('Q', heading);
    const the = toDoc(mapRuns(st, typed.mapping), 0, 3)!;
    expect(typed.doc.textBetween(the.from, the.to)).toBe('The');
  });
});

describe('sentences', () => {
  const said = (text: string) => sentences(text, 'en').map((s) => text.slice(s.from, s.to));

  it('takes back false breaks after abbreviations and initials', () => {
    expect(said('Mr. Smith saw it, e.g. at night. Then J. M. Keynes wrote. It ended.')).toEqual(['Mr. Smith saw it, e.g. at night.', 'Then J. M. Keynes wrote.', 'It ended.']);
  });

  it('ends one at a line break', () => {
    expect(said('A heading\nA sentence. Another.\n')).toEqual(['A heading', 'A sentence.', 'Another.']);
  });
});

describe('passages', () => {
  it('starts with one sentence, then groups sentences within a block', () => {
    const text = 'One. Two. Three.\nFour. Five.\n';
    const ps = passages(text, sentences(text, 'en'));
    expect(ps.map((s) => text.slice(s.from, s.to))).toEqual(['One.', 'Two. Three.', 'Four. Five.']);
  });

  it('starts at a place inside a sentence', () => {
    const text = 'One two three. Four.';
    const ps = passages(text, sentences(text, 'en'), 4);
    expect(text.slice(ps[0]!.from, ps[0]!.to)).toBe('two three.');
  });
});

describe('wordAt', () => {
  it('finds the word at or after a place', () => {
    const text = 'Hello, world';
    const w = wordAt(text, 5)!;
    expect(text.slice(w.from, w.to)).toBe('world');
  });
});

describe('pickVoice', () => {
  const v = (id: string, language: string, quality: 'default' | 'enhanced' | 'premium' = 'default') => ({ id, name: id, language, quality });
  const voices = [v('a', 'en-GB'), v('b', 'en-US', 'premium'), v('c', 'de-DE', 'enhanced'), v('d', 'en-US')];

  it('chooses the best voice of the document’s language', () => {
    expect(pickVoice(voices, 'en-US', {})?.id).toBe('b');
    expect(pickVoice(voices, 'de', {})?.id).toBe('c');
  });

  it('keeps the voice chosen for the language before', () => {
    expect(pickVoice(voices, 'en-US', { en: 'a' })?.id).toBe('a');
  });

  it('never chooses a voice its account cannot use now, even one chosen before', () => {
    const paid = { ...v('p', 'en-US', 'premium'), needs: 'a paid plan' };
    expect(pickVoice([...voices, paid], 'en-US', {})?.id).toBe('b');
    expect(pickVoice([...voices, paid], 'en-US', { en: 'p' })?.id).toBe('b');
  });
});

describe('voiceGroups', () => {
  const own = { system: 'System', browser: 'Browser' };
  const v = (id: string, name: string, language: string, from?: string) => ({ id, name, language, quality: 'default' as const, ...(from ? { from } : {}) });
  const voices = [
    v('host:kokoro:af', 'Heart', 'en-US', 'Kokoro'),
    v('host:acme:x', 'Xaver', 'de-DE', 'Acme Voices'),
    v('host:kokoro:ff', 'Siwis', 'fr-FR', 'Kokoro'),
    v('system:2', 'Zoe', 'en-US'),
    v('system:1', 'Anna', 'de-DE'),
    v('system:3', 'Daniel', 'en-GB'),
  ];
  const shown = (language: string) => voiceGroups(voices, language, own).map((g) => [g.provider, g.voices.map((x) => x.name)]);

  it('lists each provider’s voices under it, the providers and voices of the document’s language first', () => {
    expect(shown('en-US')).toEqual([
      ['Kokoro', ['Heart', 'Siwis']],
      ['System', ['Daniel', 'Zoe', 'Anna']],
      ['Acme Voices', ['Xaver']],
    ]);
    expect(shown('de')).toEqual([
      ['Acme Voices', ['Xaver']],
      ['System', ['Anna', 'Daniel', 'Zoe']],
      ['Kokoro', ['Heart', 'Siwis']],
    ]);
  });

  it('names the browser’s voices as the browser’s', () => {
    expect(voiceGroups([v('browser:x', 'Stand-in', 'en-US')], 'en', own).map((g) => g.provider)).toEqual(['Browser']);
  });
});

// The voices in the list (0721): the two rules (your languages, a provider's better voices), the person's choices over
// them, the voice read with always listed, and the setting kept as only what differs from the rules.
import { describe, expect, it } from 'vitest';
import type { FeatureSettings, PageYou } from '@kuraa-writer/page-kit';
import { choose, keepListing, listedVoices, readListing, RULES, yourLanguages } from '../src/listing.js';
import type { Voice } from '../src/voices.js';

const voice = (id: string, language: string, quality: Voice['quality'], more: Partial<Voice> = {}): Voice => ({ id, name: id, language, quality, ...more });

const VOICES: Voice[] = [
  voice('system:ava', 'en-US', 'premium'),
  voice('system:eddy-en', 'en-US', 'default'),
  voice('system:eddy-de', 'de-DE', 'default'),
  voice('system:anna', 'de-DE', 'enhanced'),
  voice('system:kyoko', 'ja-JP', 'default'),
  voice('host:kokoro:af_heart', 'en-US', 'premium', { from: 'Kokoro' }),
  voice('host:kokoro:ff_siwis', 'fr-FR', 'premium', { from: 'Kokoro' }),
  voice('host:elevenlabs:rachel', 'en', 'premium', { from: 'ElevenLabs', languages: ['en', 'de', 'ja'] }),
];
const ids = (vs: Voice[]) => vs.map((v) => v.id);

describe('the voices listed', () => {
  it('by the rules: your languages, and a provider’s better voices of a language where it has any', () => {
    const listed = listedVoices(VOICES, RULES, yourLanguages({ browser: ['en-GB'] }));
    // Eddy's English left out beside Ava; German and Japanese voices not of your languages; ElevenLabs' speaks English.
    expect(ids(listed)).toEqual(['system:ava', 'host:kokoro:af_heart', 'host:elevenlabs:rachel']);
  });

  it('keeps a language’s plain voices where its provider has no better one', () => {
    const listed = listedVoices(VOICES, RULES, yourLanguages({ browser: ['ja'] }));
    expect(ids(listed)).toEqual(['system:kyoko', 'host:elevenlabs:rachel']);
  });

  it('counts the document’s language and the languages a voice was chosen for as yours', () => {
    const languages = yourLanguages({ browser: ['en-US'], chosen: { fr: 'host:kokoro:ff_siwis' }, document: 'de-AT' });
    expect([...languages].sort()).toEqual(['de', 'en', 'fr']);
    expect(ids(listedVoices(VOICES, RULES, languages))).toEqual(['system:ava', 'system:anna', 'host:kokoro:af_heart', 'host:kokoro:ff_siwis', 'host:elevenlabs:rachel']);
  });

  it('lists every voice with both rules off', () => {
    expect(listedVoices(VOICES, { ...RULES, yourLanguages: false, better: false }, new Set())).toHaveLength(VOICES.length);
  });

  it('takes the person’s choices over the rules', () => {
    const listing = choose(choose(RULES, ['system:kyoko'], true), ['host:elevenlabs:rachel'], false);
    expect(ids(listedVoices(VOICES, listing, yourLanguages({ browser: ['en'] })))).toEqual(['system:ava', 'system:kyoko', 'host:kokoro:af_heart']);
    // Chosen again the other way: the earlier choice undone.
    expect(choose(listing, ['system:kyoko'], false)).toMatchObject({ shown: [], hidden: ['host:elevenlabs:rachel', 'system:kyoko'] });
  });

  it('lists the voice read with whatever was chosen, and a language’s voice chosen before unless left out since', () => {
    const languages = yourLanguages({ browser: ['en'] });
    const hidden = choose(RULES, ['system:ava', 'system:kyoko'], false);
    expect(ids(listedVoices(VOICES, hidden, languages, { always: 'system:ava' }))).toContain('system:ava');
    expect(ids(listedVoices(VOICES, RULES, languages, { chosen: ['system:kyoko'] }))).toContain('system:kyoko');
    expect(ids(listedVoices(VOICES, hidden, languages, { chosen: ['system:kyoko'] }))).not.toContain('system:kyoko');
  });
});

describe('the setting kept', () => {
  const you = (start: FeatureSettings | null = null) => {
    let now: FeatureSettings = start ?? {};
    const y: PageYou = { get: () => now, set: (s) => void (now = s ?? {}), onChanged: () => () => undefined };
    return { y, now: () => now };
  };

  it('reads the rules where nothing is kept', () => {
    expect(readListing(null)).toEqual(RULES);
    expect(readListing({ shownVoices: ['a', 3], hiddenVoices: 'b' })).toEqual({ ...RULES, shown: ['a'], hidden: [] });
  });

  it('keeps only what differs from the rules, beside the rest of its settings', () => {
    const s = you({ other: 1, hiddenVoices: ['x'] });
    keepListing(s.y, { ...RULES, better: false, shown: ['a', 'a'] });
    expect(s.now()).toEqual({ other: 1, betterOnly: false, shownVoices: ['a'] });
    keepListing(s.y, RULES);
    expect(s.now()).toEqual({ other: 1 });
    expect(readListing(s.now())).toEqual(RULES);
  });
});

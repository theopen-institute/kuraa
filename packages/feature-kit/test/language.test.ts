// Languages (docs/decisions/0269-languages-as-components.md): a pack checked before it is used, each translation
// checked against the English, and the English shown wherever a pack gives nothing usable.
import { afterEach, describe, expect, it } from 'vitest';
import { canonicalLocale, coverage, directionOf, languagePackProblem, message, messageProblem, messages, refusedMessages, sourcePack, useLanguage, type LanguagePack } from '../src/language.js';

const fr = (messagesBy: LanguagePack['messages'], more: Partial<LanguagePack> = {}): LanguagePack => ({ locale: 'fr', label: 'Français', messages: messagesBy, ...more });

afterEach(() => useLanguage(null));

describe('language packs', () => {
  it('take a locale, a name and messages that are text, by component and key', () => {
    expect(languagePackProblem(fr({ words: { panel: 'Mots' }, core: { 'theme.legend': 'Thème' }, 'acme.cloud': { title: 'Nuage' } }))).toBeNull();
    expect(languagePackProblem({ locale: 'pt-BR', label: 'Português (Brasil)', direction: 'ltr', messages: {} })).toBeNull();
  });

  it('refuse what is not a pack, saying why', () => {
    expect(languagePackProblem([])).toMatch(/not a language pack/);
    expect(languagePackProblem({ locale: 'not a tag!', label: 'X', messages: {} })).toMatch(/a language tag/);
    expect(languagePackProblem({ locale: 'pt-br', label: 'X', messages: {} })).toMatch(/written "pt-BR"/);
    expect(languagePackProblem({ locale: 'fr', label: '', messages: {} })).toMatch(/"label"/);
    expect(languagePackProblem({ locale: 'fr', label: 'X', direction: 'up', messages: {} })).toMatch(/"ltr" or "rtl"/);
    expect(languagePackProblem(fr({ 'Not An Id': { a: 'b' } }))).toMatch(/named by its id/);
    expect(languagePackProblem(fr({ words: { 'a key with spaces': 'b' } }))).toMatch(/a key is words/);
    expect(languagePackProblem(fr({ words: { panel: 3 as unknown as string } }))).toMatch(/not text/);
    expect(languagePackProblem(fr({ words: { panel: 'x'.repeat(5000) } }))).toMatch(/longer than a message may be/);
  });

  it('know which way a language runs', () => {
    expect(directionOf('ar')).toBe('rtl');
    expect(directionOf('he')).toBe('rtl');
    expect(directionOf('fr')).toBe('ltr');
    expect(directionOf('fr', 'rtl')).toBe('rtl');
    expect(canonicalLocale('EN-gb')).toBe('en-GB');
    expect(canonicalLocale('')).toBeNull();
  });
});

describe('a translation', () => {
  const del = message('Delete {name}?', 'name');
  const files = message('{count, plural, one {# file} other {# files}}', 'count');

  it('of plain words is plain text, not empty', () => {
    expect(messageProblem('Cancel', 'Annuler', 'fr')).toBeNull();
    // Braces in plain text are only text.
    expect(messageProblem('Cancel', 'Annuler {x}', 'fr')).toBeNull();
    expect(messageProblem('Cancel', '  ', 'fr')).toBe('it is empty');
  });

  it('of a message with values keeps every value, and names no other', () => {
    expect(messageProblem(del, 'Supprimer {name} ?', 'fr')).toBeNull();
    expect(messageProblem(del, 'Supprimer ?', 'fr')).toBe('it leaves out {name}');
    expect(messageProblem(del, 'Supprimer {nom} ?', 'fr')).toBe('it names {nom}, which it is not given');
    expect(messageProblem(del, 'Supprimer {name', 'fr')).toMatch(/not a message that can be read/);
    // A value used in one branch of a plural is kept.
    expect(messageProblem(files, '{count, plural, one {un fichier} other {# fichiers}}', 'fr')).toBeNull();
  });
});

describe('messages', () => {
  // Made once, as a component's strings.ts makes them: the language installed after, as the page does.
  const S = messages('test-words', {
    panel: 'Words',
    footer: message('Word count: {words, number} (Total today: {today, number, ::sign-except-zero})', 'words', 'today'),
    files: message('{count, plural, one {# file} other {# files}}', 'count'),
    italic: message('{family}{italic, select, true { italic} other {}}', 'family', 'italic'),
    nested: { title: 'Nested' },
    code: (n: number) => `${n}!`,
  });

  it('are the English where no language is chosen', () => {
    expect(S.panel).toBe('Words');
    expect(S.footer(1234, 5)).toBe('Word count: 1,234 (Total today: +5)');
    expect(S.footer(10, 0)).toBe('Word count: 10 (Total today: 0)');
    expect(S.files(1)).toBe('1 file');
    expect(S.files(2)).toBe('2 files');
    expect(S.italic('Literata', true)).toBe('Literata italic');
    expect(S.italic('Literata', false)).toBe('Literata');
    expect(S.nested.title).toBe('Nested');
    expect(S.code(3)).toBe('3!');
  });

  it('are the chosen language’s where a pack gives them, with its numbers and plurals, else the English', () => {
    useLanguage('fr', [fr({ 'test-words': { panel: 'Mots', footer: 'Mots : {words, number} (aujourd’hui : {today, number, ::sign-except-zero})', files: '{count, plural, one {# fichier} other {# fichiers}}', 'nested.title': 'Imbriqué' } })]);
    expect(S.panel).toBe('Mots');
    expect(S.footer(1234, 5)).toBe('Mots : 1 234 (aujourd’hui : +5)');
    // French counts 0 as one.
    expect(S.files(0)).toBe('0 fichier');
    expect(S.nested.title).toBe('Imbriqué');
    // Not given: the English.
    expect(S.italic('Literata', true)).toBe('Literata italic');
  });

  it('show the English for a translation that is not usable, and say why', () => {
    useLanguage('fr', [fr({ 'test-words': { panel: '', footer: 'Mots !', files: '{count, plural, one {# fichier} other {# fichiers}}' } })]);
    expect(S.panel).toBe('Words');
    expect(S.footer(3, 1)).toBe('Word count: 3 (Total today: +1)');
    expect(S.files(2)).toBe('2 fichiers');
    // In the table's own order.
    expect(refusedMessages().filter((r) => r.component === 'test-words')).toEqual([
      { component: 'test-words', key: 'panel', problem: 'it is empty' },
      { component: 'test-words', key: 'footer', problem: 'it leaves out {words}, {today}' },
    ]);
  });

  it('take a regional pack before its language’s, and leave out a pack that is not one', () => {
    useLanguage('pt-BR', [
      { locale: 'pt-BR', label: 'Português (Brasil)', messages: { 'test-words': { panel: 'Palavras (BR)' } } },
      { locale: 'pt', label: 'Português', messages: { 'test-words': { panel: 'Palavras', 'nested.title': 'Aninhado' } } },
      { locale: 'pt', label: '', messages: { 'test-words': { code: 'never' } } } as LanguagePack,
    ]);
    expect(S.panel).toBe('Palavras (BR)');
    expect(S.nested.title).toBe('Aninhado');
  });

  it('say how much of what is registered a language gives', () => {
    useLanguage('fr', [fr({ 'test-words': { panel: 'Mots' } })]);
    const { translated, total } = coverage();
    expect(translated).toBeGreaterThanOrEqual(1);
    expect(total).toBeGreaterThanOrEqual(6);
  });

  it('are written out as the English pack, keys in order, code left out', () => {
    const pack = sourcePack((c) => c === 'test-words');
    expect(pack.locale).toBe('en');
    expect(languagePackProblem(pack)).toBeNull();
    expect(pack.messages['test-words']).toEqual({
      files: '{count, plural, one {# file} other {# files}}',
      footer: 'Word count: {words, number} (Total today: {today, number, ::sign-except-zero})',
      italic: '{family}{italic, select, true { italic} other {}}',
      'nested.title': 'Nested',
      panel: 'Words',
    });
    expect(Object.keys(pack.messages['test-words']!)).toEqual(['files', 'footer', 'italic', 'nested.title', 'panel']);
  });

  it('of a part of a table are kept under its name', () => {
    const T = messages('test-core', { legend: 'Theme', yours: message('{label} (yours)', 'label') }, 'theme');
    useLanguage('fr', [fr({ 'test-core': { 'theme.legend': 'Thème', 'theme.yours': '{label} (le vôtre)' } })]);
    expect(T.legend).toBe('Thème');
    expect(T.yours('Sépia')).toBe('Sépia (le vôtre)');
  });
});

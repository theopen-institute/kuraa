import { beforeAll, describe, expect, it } from 'vitest';
import manifest from '../package.json' with { type: 'json' };
import { S } from '../src/strings.js';
import { badQuery, linesOf, MAX_LINES, occurrences, searchable, textOf, type Mark } from '../src/search.js';
import type { WorkspaceContext } from '@kuraa-writer/host-kit';
import { analyze, declaredLanguage, detectLanguage, fold, loadDetector, loadStemmer, useWordBreaker } from '../src/analyze.js';
import { parseQuery } from '../src/query.js';
import { WordIndex } from '../src/words.js';

const terms = (text: string, lang: string | null = null, query = false) => analyze(text, lang, query).map((t) => t.term);

describe('search, as a component (0089)', () => {
  it('says its counts with the plural rules', () => {
    expect(S.summary(1, 1, false)).toBe('1 match in 1 file.');
    expect(S.summary(3, 2, true)).toBe('3 matches in 2 files (first shown).');
    expect(S.found(1, false)).toBe('Found in 1 file.');
    expect(S.found(2, false)).toBe('Found in 2 files.');
    expect(S.found(30, true)).toBe('Found in more than 30 files.');
  });

  it('is on by default', () => {
    expect(manifest.kuraa.onByDefault).toBe(true);
  });
});

describe('words, in any language (0154)', () => {
  beforeAll(async () => {
    for (const l of ['en', 'de', 'fr', 'ru', 'tr']) await loadStemmer(l);
    await loadDetector();
  });

  it('cuts words as the system’s word breaker does, and keeps where each is', () => {
    const text = 'The tide—at 6:40, in Ålesund.';
    const tokens = analyze(text, null);
    expect(tokens.map((t) => t.term)).toEqual(['the', 'tide', 'at', '6', '40', 'in', 'alesund']);
    expect(tokens.map((t) => text.slice(t.start, t.end))).toEqual(['The', 'tide', 'at', '6', '40', 'in', 'Ålesund']);
  });

  it('takes accents off where they are accents, never where marks are letters', () => {
    expect(fold('café')).toBe('cafe');
    expect(fold('straße')).toBe('strasse');
    expect(fold('ελληνικά')).toBe('ελληνικα');
    expect(fold('йогурт')).toBe('иогурт');
    // Devanagari's vowel signs are letters: kept.
    expect(fold('किनारे')).toBe('किनारे');
    // Width and compatibility forms made one (NFKC), and Turkish's dotted capital İ found as i.
    expect(terms('ＫＥＬＰ ﬁsh İzmir')).toEqual(['kelp', 'fish', 'izmir']);
  });

  it('stems in a document’s language, keeping words with digits whole', () => {
    expect(terms('Tides running', 'en')).toEqual(['tide', 'run']);
    expect(terms('Häuser', 'de')).toEqual(['haus']);
    expect(terms('maisons', 'fr')).toEqual(['maison']);
    expect(terms('домами', 'ru')).toEqual(['дом']);
    expect(terms('evlerden', 'tr')).toEqual(['ev']);
    expect(terms('covid19 tides', 'en')).toEqual(['covid19', 'tide']);
    // A language without a stemmer: words as they are.
    expect(terms('Przypływy', 'pol')).toEqual(['przyplywy']);
  });

  it('indexes Chinese and Japanese by pairs of characters, and Thai by the system’s words', () => {
    expect(terms('北京大学')).toEqual(['北京', '京大', '大学', '学']);
    // In a query, a run is its pairs alone; one character is itself.
    expect(terms('北京大学', null, true)).toEqual(['北京', '京大', '大学']);
    expect(terms('学', null, true)).toEqual(['学']);
    expect(terms('カニを探す')).toEqual(['カニ', 'ニを', 'を探', '探す', 'す']);
    const thai = analyze('ทะเลสาบ', null);
    expect(thai.length).toBeGreaterThanOrEqual(1);
    expect(thai.map((t) => 'ทะเลสาบ'.slice(t.start, t.end)).join('')).toBe('ทะเลสาบ');
    // Scripts mixed in one run: each as its own is cut.
    expect(terms('kelp北京')).toEqual(['kelp', '北京', '京']);
  });

  it('cuts words the word breaker keeps whole at what is not a letter or digit', () => {
    const text = "l’eau don't 13.45 U.S.";
    const tokens = analyze(text, null);
    expect(tokens.map((t) => t.term)).toEqual(['l', 'eau', 'don', 't', '13', '45', 'u', 's']);
    expect(tokens.map((t) => text.slice(t.start, t.end))).toEqual(['l', 'eau', 'don', 't', '13', '45', 'U', 'S']);
  });

  it('cuts the same words where there is no word breaker (a Node with English ICU data alone: the desktop app’s, 0135)', () => {
    const texts = ['The tide—at 6:40, in Ålesund.', "l’eau don't 13.45 U.S.", '北京大学', 'カニを探す', 'kelp北京', 'Ébauche: Straße 12'];
    const withBreaker = texts.map((t) => analyze(t, null));
    useWordBreaker(false);
    try {
      expect(texts.map((t) => analyze(t, null))).toEqual(withBreaker);
      // Thai has no spaces between words: without the word breaker's dictionary, a run between spaces is one word.
      const thai = 'ทะเลสาบ น้ำ';
      expect(analyze(thai, null).map((t) => thai.slice(t.start, t.end))).toEqual(['ทะเลสาบ', 'น้ำ']);
    } finally {
      useWordBreaker(null);
    }
  });

  it('takes a header’s language, or tells it from the words', () => {
    expect(declaredLanguage('en-GB')).toBe('en');
    expect(declaredLanguage('nb')).toBe('no');
    expect(declaredLanguage('')).toBeUndefined();
    expect(declaredLanguage(3)).toBeUndefined();
    expect(detectLanguage('The tide came back in the evening and we walked along the shore looking for crabs.')).toBe('en');
    expect(detectLanguage('Tidevandet kom tilbage om aftenen, og vi gik langs stranden for at lede efter krabber.')).toBe('da');
    expect(detectLanguage('Vuorovesi palasi illalla ja kävelimme rantaa pitkin etsimässä rapuja.')).toBe('fi');
    expect(detectLanguage('Too short.')).toBeNull();
  });
});

describe('a query (0154)', () => {
  beforeAll(async () => {
    for (const l of ['en', 'de']) await loadStemmer(l);
  });

  it('searches for each word in every form: as it is, and stemmed in each language searched', () => {
    const q = parseQuery('Tides ', ['en', 'de', 'pol']);
    expect(q.phrases).toEqual([]);
    expect(q.clauses).toEqual([{ terms: ['tides', 'tide', 'tid'], prefix: false, typos: 1 }]);
  });

  it('takes the last word as still being typed, and allows a typo in longer words', () => {
    expect(parseQuery('kelp surv', ['en']).clauses.map((c) => c.prefix)).toEqual([false, true]);
    expect(parseQuery('kelp surv ', ['en']).clauses.map((c) => c.prefix)).toEqual([false, false]);
    expect(parseQuery('survey', []).clauses[0]!.typos).toBe(1);
    expect(parseQuery('temperatures', []).clauses[0]!.typos).toBe(2);
    expect(parseQuery('b12x', []).clauses[0]!.typos).toBe(0);
  });

  it('finds phrases in quotes as written, typed or typographic, closed or not', () => {
    expect(parseQuery('"kelp forest" urchins', ['en'])).toMatchObject({ phrases: ['kelp forest'], clauses: [{ terms: ['kelp'] }, { terms: ['forest'] }, { terms: ['urchins', 'urchin'], prefix: true }] });
    expect(parseQuery('“kelp forest”', []).phrases).toEqual(['kelp forest']);
    expect(parseQuery('"kelp fo', []).phrases).toEqual(['kelp fo']);
    expect(parseQuery('"kelp fo', []).clauses.every((c) => !c.prefix)).toBe(true);
  });

  it('takes a query of no words as a phrase', () => {
    expect(parseQuery('->', [])).toEqual({ clauses: [], phrases: ['->'], patterns: [] });
  });
});

describe('the index of words (0154)', () => {
  const index = () => {
    const w = new WordIndex();
    w.add(1, ['tide', 'came', 'back', 'tide'], ['field', 'note']);
    w.add(2, ['kelp', 'forest', 'tide', ...Array(40).fill('filler')], ['kelp', 'survey']);
    w.add(3, ['kelp', 'survey', 'count'], ['count']);
    return w;
  };

  it('finds documents with every clause, rarer and title words weighing more', () => {
    const w = index();
    expect(w.search([{ terms: ['tide'] }]).map((h) => h.id)).toEqual([1, 2]);
    expect(w.search([{ terms: ['tide'] }, { terms: ['kelp'] }]).map((h) => h.id)).toEqual([2]);
    // In the title, and in a short text: above a long one.
    expect(w.search([{ terms: ['kelp'] }]).map((h) => h.id)).toEqual([2, 3]);
    expect(w.search([{ terms: ['survey'] }]).map((h) => h.id)).toEqual([2, 3]);
    expect(w.search([{ terms: ['nothing'] }])).toEqual([]);
  });

  it('finds terms by their start and with typos, below the term itself, and says which matched', () => {
    const w = index();
    const hits = w.search([{ terms: ['for'], prefix: true }]);
    expect(hits.map((h) => h.id)).toEqual([2]);
    expect([...hits[0]!.matched[0]!]).toEqual(['forest']);
    expect(w.search([{ terms: ['survay'], typos: 1 }]).map((h) => h.id).sort()).toEqual([2, 3]);
    expect(w.search([{ terms: ['survay'], typos: 0 }])).toEqual([]);
  });

  it('forgets a document taken away', () => {
    const w = index();
    w.remove(2);
    expect(w.search([{ terms: ['kelp'] }]).map((h) => h.id)).toEqual([3]);
    expect(w.search([{ terms: ['forest'], prefix: true }])).toEqual([]);
    w.add(4, ['forest'], []);
    expect(w.search([{ terms: ['forest'] }]).map((h) => h.id)).toEqual([4]);
  });

  it('is kept as a plain object and taken back as it was', () => {
    const w = index();
    const back = new WordIndex(JSON.parse(JSON.stringify(w.save())));
    expect(back.size).toBe(3);
    expect(back.search([{ terms: ['kelp'] }])).toEqual(w.search([{ terms: ['kelp'] }]));
  });

  it('cleans out what was taken away while more is added, with nothing thrown, and is found right after (1124)', async () => {
    const thrown: unknown[] = [];
    const heard = (e: unknown) => void thrown.push(e);
    process.on('unhandledRejection', heard);
    try {
      const w = new WordIndex();
      // Thousands of terms, that begin alike: the index is a tree of beginnings, split as terms are added.
      const words = (doc: number) => Array.from({ length: 60 }, (_, i) => `t${((doc * 7919 + i * 104_729) % 99_991).toString(5)}`);
      for (let d = 0; d < 100; d++) w.add(d, [...words(d), 'tide'], []);
      for (let d = 0; d < 50; d++) w.remove(d);
      for (let d = 100; d < 160; d++) {
        w.add(d, [...words(d), 'tide'], []);
        w.remove(d - 50);
        await new Promise((r) => setTimeout(r, 2));
      }
      await new Promise((r) => setTimeout(r, 50));
      expect(thrown).toEqual([]);
      expect(w.search([{ terms: ['tide'] }])).toHaveLength(50);
    } finally {
      process.off('unhandledRejection', heard);
    }
  });

  it('puts each term found with the word of the query it answers', () => {
    const w = index();
    const [hit] = w.search([{ terms: ['kelp'] }, { terms: ['forst'], typos: 1 }]);
    expect(hit!.matched.map((m) => [...m])).toEqual([['kelp'], ['forest']]);
  });
});

describe('the files searched', () => {
  it('leaves out the app’s own: .kuraa (its bibliography among them, 0195), a folder’s order, tables, what is beside a document', async () => {
    const files = ['.kuraa/references.json', '.kuraa/run.json', 'notes/.kuraa-order', 'data.csv', 'paper.md', 'paper.md.annotations/@ana.json', 'references.json', 'notes/a.md'];
    const ctx = { list: async () => files, belongsTo: (p: string) => (p.startsWith('paper.md.') ? 'paper.md' : null) } as unknown as WorkspaceContext;
    expect(await searchable(ctx)).toEqual(['notes/a.md', 'paper.md', 'references.json']);
  });
});

describe('a file’s text (0213)', () => {
  const ctx = (shown: (p: string) => Promise<{ text: string; pages?: number[] } | null>) => ({
    live: async () => null,
    read: async (p: string) => (p.endsWith('.md') ? 'Kelp\n' : null),
    shownText: shown,
  }) as unknown as WorkspaceContext;

  it('is a text file’s, else the text a shown file’s format reads, with its pages', async () => {
    const c = ctx(async (p) => (p.endsWith('.pdf') ? { text: 'Kelp in a PDF', pages: [0] } : null));
    expect(await textOf(c, 'a.md')).toEqual({ text: 'Kelp\n', live: false });
    expect(await textOf(c, 'a.pdf')).toEqual({ text: 'Kelp in a PDF', live: false, pages: [0] });
    expect(await textOf(c, 'a.png')).toBeNull();
    // Not asked for (the index reads those in the background).
    expect(await textOf(c, 'a.pdf', true, false)).toBeNull();
  });

  it('is none where it cannot be read', async () => {
    expect(await textOf(ctx(async () => Promise.reject(new Error('broken'))), 'a.pdf')).toBeNull();
  });
});

describe('lines with what was found', () => {
  it('lists each line once with all it found, the lines with most of the words first', () => {
    const text = 'a tide\nno\nTide and kelp, tide\n';
    const marks: Mark[] = [[2, 6, 0], [10, 14, 0], [19, 23, 1], [25, 29, 0]];
    const { lines, more } = linesOf(text, marks, true);
    expect(more).toBe(false);
    expect(lines).toEqual([
      { line: 3, text: 'Tide and kelp, tide', marks: [[0, 4], [9, 13], [15, 19]], at: 0, found: 'Tide' },
      { line: 1, text: 'a tide', marks: [[2, 6]], at: 2, found: 'tide' },
    ]);
    expect(linesOf(text, marks, false).lines.map((l) => l.line)).toEqual([1, 3]);
  });

  it('joins marks that overlap, and cuts a long line around its first', () => {
    expect(linesOf('北京大学', [[0, 2, 0], [1, 3, 0], [2, 4, 0]], true).lines[0]!.marks).toEqual([[0, 4]]);
    const long = `${'x'.repeat(500)} tide ${'y'.repeat(500)}`;
    const [l] = linesOf(long, [[501, 505, 0]], true).lines;
    expect(l!.text.startsWith('…') && l!.text.endsWith('…')).toBe(true);
    expect(l!.text.slice(l!.marks[0]![0], l!.marks[0]![1])).toBe('tide');
    expect(l!.at).toBe(501);
  });

  it('says the page each line of a file with pages is on (0213: a PDF’s text)', () => {
    const text = 'Kelp\nshallows\n\nkelp beds';
    const marks: Mark[] = [[0, 4, 0], [15, 19, 0]];
    expect(linesOf(text, marks, false, MAX_LINES, [0, 15]).lines.map((l) => [l.line, l.page])).toEqual([[1, 1], [4, 2]]);
    expect(linesOf(text, marks, false).lines[0]).not.toHaveProperty('page');
  });

  it('lists at most a number of lines, and says there were more', () => {
    const text = 'x\n'.repeat(MAX_LINES + 5);
    const marks = occurrences(text, 'x', false).map(([s, e]) => [s, e, 0] as Mark);
    const { lines, more } = linesOf(text, marks, false);
    expect(lines).toHaveLength(MAX_LINES);
    expect(more).toBe(true);
  });

  it('finds a phrase whatever its case, its columns as in the text after a character whose lower case is longer (0136)', () => {
    const line = 'İzmir’de İyi bir Gelgit, gelgit';
    expect(occurrences(line, 'gelgit', false).map(([s]) => s)).toEqual([line.indexOf('Gelgit'), line.indexOf('gelgit')]);
    expect(occurrences(line, 'İYI', false).map(([s]) => s)).toEqual([line.indexOf('İyi')]);
    expect(occurrences('Straße und STRASSE', 'strasse', false).map(([s]) => s)).toEqual([11]);
    expect(occurrences('Tide, tide', 'Tide', true)).toEqual([[0, 4]]);
  });

  it('refuses an empty query, a long one, or one of more than a line', () => {
    expect(badQuery('tide')).toBeNull();
    expect(badQuery('  ')).not.toBeNull();
    expect(badQuery('x'.repeat(501))).not.toBeNull();
    expect(badQuery('a\nb')).not.toBeNull();
  });
});

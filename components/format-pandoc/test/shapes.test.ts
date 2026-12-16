// Shapes (0586) read over Pandoc's Markdown: format-kit's checker (`@kuraa-writer/format-kit/shapes`) given Pandoc's
// trees and semantics. A concept map's three sections and its locations; a field memo's Observation; a questionnaire's
// fixed words and typed answers; and the alignment's one finding for one thing out of place.
import { describe, expect, it } from 'vitest';
import { appliesTo, checkShape, dateIn, guardRefuses, matchesOf, readExpr, readShape, SHAPE_VERSION_FIELD, starterBlocks, starterFields, versionWritten, type Shape, type ShapeResult } from '@kuraa-writer/format-kit/shapes';
import { pandocMarkdown as md } from '../src/index.js';

const shapeOf = (value: unknown): Shape => {
  const { shape, problems } = readShape(value);
  expect(problems).toEqual([]);
  return shape!;
};

const CONCEPT_MAP = shapeOf({
  id: 'khaani.concept-map',
  name: 'Concept map',
  applies: { field: 'khaani-type', is: 'concept-map' },
  guard: 'headings',
  body: 'any* section(observations) any* section(arguments) any* section(next-steps) any*',
  parts: {
    observations: { heading: { words: ['Observations'], id: 'observations' }, content: '(list(location*) | category | any)*' },
    category: { heading: {}, content: '(list(location*) | any)*' },
    location: { item: { starts: 'doclink(khaani.observation | khaani.field-memo | khaani.literature-memo)' } },
    arguments: { heading: { words: ['Arguments'], id: 'arguments' }, content: '(list(claim*) | any)*' },
    claim: { item: {} },
    'next-steps': { heading: { words: ['Next steps', 'Next-steps'], id: 'next-steps' }, content: '(list(plan*) | any)*' },
    plan: { item: {} },
  },
});

const FIELD_MEMO = shapeOf({
  id: 'khaani.field-memo',
  name: 'Field memo',
  applies: { field: 'khaani-type', is: 'field-memo' },
  fields: { from: { type: 'doclinks(khaani.observation)', min: 1, under: true, label: 'Observation' } },
});

const NAMES: Record<string, string> = { 'khaani.observation': 'Observation', 'khaani.field-memo': 'Field memo', 'khaani.literature-memo': 'Literature memo', 'khaani.reading-response': 'Reading response' };
const KINDS: Record<string, string> = { 'doc:obs1': 'khaani.observation', 'doc:fm1': 'khaani.field-memo', 'doc:rr1': 'khaani.reading-response' };

function check(shape: Shape, text: string): ShapeResult {
  const parsed = md.parse(text);
  return checkShape(shape, {
    doc: parsed.doc,
    semantics: md.semantics!,
    isHeader: md.header?.block?.is,
    fields: md.header!.read(text) ?? {},
    lookup: (t) => (KINDS[t] ? { shapes: [KINDS[t]!] } : null),
    shapeName: (id) => NAMES[id],
  });
}

const says = (r: ShapeResult) => r.findings.map((f) => `${f.code}: ${f.says}`);

const MAP = `---
title: Bargaining
khaani-type: concept-map
---

## Observations {#observations}

- [doc:obs1](doc:obs1): prices named only after tea is offered

### At dawn

- [doc:fm1](doc:fm1): the same, retold
  - and more comment

## Arguments {#arguments}

- Bargaining is a ritual of trust.
- Prices follow the tea.

## Next steps {#next-steps}

- [ ] Ask the tea sellers who pays.
- [x] Visit the afternoon stalls.
`;

describe('content expressions', () => {
  it('reads parts, lists, repeats and choices', () => {
    expect(readExpr('section(a) any*')).toEqual({ t: 'seq', items: [{ t: 'el', el: { t: 'part', name: 'a' } }, { t: 'rep', e: { t: 'el', el: { t: 'any' } }, min: 0, max: Infinity }] });
    expect(readExpr('list(claim+)')).toEqual({ t: 'el', el: { t: 'list', task: false, items: { t: 'rep', e: { t: 'el', el: { t: 'part', name: 'claim' } }, min: 1, max: Infinity } } });
    expect(readExpr('(a | b){2,3}')).toMatchObject({ t: 'rep', min: 2, max: 3, e: { t: 'alt' } });
    expect(readExpr('code(R)')).toEqual({ t: 'el', el: { t: 'code', language: 'r' } });
  });

  it('says what it cannot read', () => {
    expect(() => readExpr('section(a')).toThrow('“)” expected');
    expect(() => readExpr('a |')).toThrow();
    expect(() => readExpr('doclink(x)')).toThrow('doclink(…)');
    expect(() => readExpr('a{3,1}')).toThrow('fewer');
  });
});

describe('a shape, read', () => {
  it('says what will not do, and still gives what it could read', () => {
    const { shape, problems } = readShape({ id: 'x', colour: 'red', body: 'intro missing', parts: { intro: { fixed: true, text: 'Hello' }, spare: { heading: 'Spare' }, any: { heading: 'Any' } } });
    expect(shape?.id).toBe('x');
    expect(problems).toEqual([
      '“colour” is not something a shape says',
      'part “any” has the name of something Kuraa reads itself (any)',
      '“missing” is used and is no part',
      'Part “spare” is used nowhere',
    ]);
  });

  it('needs an id, and knows the field types', () => {
    expect(readShape({ name: 'No id' }).shape).toBeNull();
    expect(readShape({ id: 'x', fields: { a: { type: 'colour' } } }).problems[0]).toContain('type “colour”');
    expect(readShape({ id: 'x', fields: { a: { type: 'select' } } }).problems).toEqual(['field “a” is a select with no values']);
  });

  it('applies by a header field, a folder or a type', () => {
    expect(appliesTo(CONCEPT_MAP, { path: 'p/a.md', fields: { 'khaani-type': 'concept-map' } })).toBe(true);
    expect(appliesTo(CONCEPT_MAP, { path: 'p/a.md', fields: { 'khaani-type': 'field-memo' } })).toBe(false);
    const visits = shapeOf({ id: 'v', applies: [{ folder: 'Visits' }, { type: 'r-markdown' }] });
    expect(appliesTo(visits, { path: 'Visits/one.md', fields: {} })).toBe(true);
    expect(appliesTo(visits, { path: 'Other/one.md', fields: {} })).toBe(false);
    expect(appliesTo(visits, { path: 'one.Rmd', fields: {}, type: 'r-markdown' })).toBe(true);
  });
});

describe('a concept map', () => {
  it('fits, and says what each part matched', () => {
    const r = check(CONCEPT_MAP, MAP);
    expect(says(r)).toEqual([]);
    expect(matchesOf(r.matches, 'location').map((m) => m.links)).toEqual([['doc:obs1'], ['doc:fm1']]);
    expect(matchesOf(r.matches, 'category').map((c) => [c.words, matchesOf(c.children, 'location').length])).toEqual([['At dawn', 1]]);
    expect(matchesOf(r.matches, 'claim').map((m) => m.words)).toEqual(['Bargaining is a ritual of trust.', 'Prices follow the tea.']);
    expect(matchesOf(r.matches, 'plan').map((m) => [m.words, m.checked])).toEqual([['Ask the tea sellers who pays.', false], ['Visit the afternoon stalls.', true]]);
  });

  it('finds a section by its words without its id, whatever its case, and at any level', () => {
    expect(says(check(CONCEPT_MAP, MAP.replace('## Arguments {#arguments}', '## arguments:')))).toEqual([]);
    // Every section a level higher, its categories with it.
    expect(says(check(CONCEPT_MAP, MAP.replace(/^## /gm, '# ').replace(/^### /gm, '## ')))).toEqual([]);
  });

  it('says a section missing once, where it goes, with its repair', () => {
    const text = MAP.replace(/## Arguments[\s\S]*?(?=## Next steps)/, '');
    const r = check(CONCEPT_MAP, text);
    expect(says(r)).toEqual(['part-missing: Arguments is missing']);
    const next = md.parse(text).doc.textContent.indexOf('Next steps');
    expect(next).toBeGreaterThan(0);
    expect(r.findings[0]!.repair).toMatchObject({ t: 'add-section', heading: 'Arguments', level: 2 });
  });

  it('says two sections swapped once, as one out of its place', () => {
    // Arguments moved before Observations, or Observations after Arguments: as many findings either way.
    const args = /## Arguments[\s\S]*?(?=## Next steps)/.exec(MAP)![0];
    const r = check(CONCEPT_MAP, MAP.replace(args, '').replace('## Observations', `${args}## Observations`));
    expect(r.findings.map((f) => f.code)).toEqual(['part-out-of-order']);
    expect(r.findings[0]!.says).toMatch(/^(Arguments|Observations) is out of its place$/);
    expect(matchesOf(r.matches, 'claim')).toHaveLength(2);
    expect(matchesOf(r.matches, 'location')).toHaveLength(2);
  });

  it('says a location that links nowhere, or to a document of another kind', () => {
    const r = check(CONCEPT_MAP, MAP.replace('[doc:obs1](doc:obs1): prices', 'prices').replace('[doc:fm1](doc:fm1)', '[doc:rr1](doc:rr1)'));
    expect(says(r)).toEqual([
      'item-start: This item does not start with a link to an Observation or a Field memo or a Literature memo, nor is its list under one',
      'link-shape: This item links to a document that is not an Observation or a Field memo or a Literature memo',
    ]);
  });

  it('takes a link said once for a list: the nearest paragraph before it starting with one, or its category’s heading (0612)', () => {
    const before = MAP.replace('- [doc:obs1](doc:obs1): prices named only after tea is offered', '[Tea first](doc:obs1)\n\n- prices named only after tea is offered\n- and again at noon');
    const r = check(CONCEPT_MAP, before);
    expect(says(r)).toEqual([]);
    expect(matchesOf(r.matches, 'location').map((m) => m.links)).toEqual([['doc:obs1'], ['doc:obs1'], ['doc:fm1']]);
    const between = MAP.replace('- [doc:obs1](doc:obs1): prices named only after tea is offered', '[Tea first](doc:obs1) :\n\nThe sellers wait.\n\n- prices named only after tea is offered\n\nAnd later:\n\n- again at noon');
    expect(says(check(CONCEPT_MAP, between))).toEqual([]);
    const heading = MAP.replace('### At dawn\n\n- [doc:fm1](doc:fm1): the same, retold', '### [At dawn](doc:fm1)\n\n- the same, retold');
    expect(says(check(CONCEPT_MAP, heading))).toEqual([]);
  });

  it('still says a list under words that are no link, or under a link to another kind', () => {
    const words = MAP.replace('- [doc:obs1](doc:obs1): prices', 'Tea first\n\n- prices');
    expect(says(check(CONCEPT_MAP, words))).toEqual(['item-start: This item does not start with a link to an Observation or a Field memo or a Literature memo, nor is its list under one']);
    const other = MAP.replace('- [doc:obs1](doc:obs1): prices', '[Tea first](doc:rr1)\n\n- prices');
    expect(says(check(CONCEPT_MAP, other))).toEqual(['link-shape: The link this list is under links to a document that is not an Observation or a Field memo or a Literature memo']);
  });

  it('says a second Observations, not expected', () => {
    const r = check(CONCEPT_MAP, `${MAP}\n## Observations\n\n- more\n`);
    expect(says(r)).toEqual(['part-unexpected: The section “Observations” is not expected in a Concept map here']);
  });
});

describe('a field memo', () => {
  const memo = (from: string) => `---\ntitle: Dawn, retold\nkhaani-type: field-memo\n${from}---\n\nIt was early.\n`;

  it('fits with an Observation linked', () => {
    expect(says(check(FIELD_MEMO, memo('from: [doc:obs1]\n')))).toEqual([]);
    expect(says(check(FIELD_MEMO, memo('from: "[doc:obs1](doc:obs1)"\n')))).toEqual([]);
  });

  it('says its Observation missing, not found, or not an Observation', () => {
    const r = check(FIELD_MEMO, memo(''));
    expect(says(r)).toEqual(['field-missing: Observation is missing']);
    expect(r.findings[0]!.repair).toEqual({ t: 'set-field', field: 'from' });
    expect(says(check(FIELD_MEMO, memo('from: [doc:gone]\n')))).toEqual(['link-missing: Observation links to a document that is not found']);
    expect(says(check(FIELD_MEMO, memo('from: [doc:rr1]\n')))).toEqual(['link-shape: Observation links to a document that is not an Observation']);
  });
});

describe('a questionnaire', () => {
  const VISIT = shapeOf({
    id: 'survey.visit',
    name: 'Visit questionnaire',
    guard: 'content',
    body: 'intro q-age q-sex q-story q-consent',
    parts: {
      intro: { fixed: true, text: 'Answer every question marked *.' },
      'q-age': { 'fixed-label': 'How old are you? *', field: { id: 'age', type: 'number', min: 0, max: 120, required: true, label: 'Age' } },
      'q-sex': { 'fixed-label': 'Sex (one letter, or blank)', field: { id: 'sex', type: 'text', length: { max: 1 }, label: 'Sex' } },
      'q-story': { field: { id: 'story', type: 'text', lines: 'many', required: true, label: 'The visit' } },
      'q-consent': { 'fixed-label': 'I agree to be quoted', field: { id: 'consent', type: 'checkbox', label: 'Consent' } },
    },
  });
  const FORM = `Answer every question marked \\*.

How old are you? \\* [42]{#age .field}

Sex (one letter, or blank) [F]{#sex .field}

::: {#story .field}
We arrived at dawn.
:::

I agree to be quoted [x]{#consent .field}
`;

  it('fits, and reads its answers by their ids', () => {
    const r = check(VISIT, FORM);
    expect(says(r)).toEqual([]);
    expect(r.values).toEqual({ age: '42', sex: 'F', story: 'We arrived at dawn.', consent: true });
  });

  it('says answers of the wrong kind, fixed words changed, and a required answer missing', () => {
    const r = check(VISIT, FORM.replace('[42]', '[forty]').replace('[F]', '[FM]').replace('Answer every', 'Answer some').replace(/::: \{#story[\s\S]*?:::\n/, ''));
    expect(says(r)).toEqual([
      'part-changed: These words are not the shape’s: “Answer every question marked *.”',
      'field-value: Age is not a number',
      'field-value: Sex takes one character',
      'field-missing: The visit is missing',
    ]);
    expect(r.findings[0]!.repair).toMatchObject({ t: 'restore-text', text: 'Answer every question marked *.' });
  });

  it('says one paragraph added, not every part after it', () => {
    const r = check(VISIT, FORM.replace('Sex (one', 'Something else.\n\nSex (one'));
    expect(says(r)).toEqual(['part-unexpected: This is not expected in a Visit questionnaire here']);
  });
});

describe('a new document of a shape', () => {
  const written = (shape: Shape) => md.serialize(md.schema.topNodeType.create(null, starterBlocks(shape, md.semantics!.make!)));

  it('begins with its required sections, their ids kept, and its fixed words, as Pandoc writes them', () => {
    expect(written(CONCEPT_MAP)).toBe('## Observations {#observations}\n\n## Arguments {#arguments}\n\n## Next steps {#next-steps}\n');
    const nested = shapeOf({ id: 'q', body: 'intro section(part) any*', parts: { intro: { fixed: true, text: 'Answer each.' }, part: { heading: { words: ['Part one'], level: 1 }, content: 'section(inner)' }, inner: { heading: 'Inner' } } });
    expect(written(nested)).toBe('Answer each.\n\n# Part one\n\n## Inner\n');
  });

  it('fits its shape as made', () => {
    expect(says(check(CONCEPT_MAP, written(CONCEPT_MAP)))).toEqual([]);
  });
});

describe('a form to fill in (step 3)', () => {
  // The record's questionnaire (0586 §3): a long answer's words before it a paragraph of their own.
  const FORM_SHAPE = shapeOf({
    id: 'survey.visit',
    name: 'Visit questionnaire',
    guard: 'parts',
    body: 'intro q-age q-sex q-story q-consent any*',
    parts: {
      intro: { fixed: true, text: 'Answer every question marked *.' },
      'q-age': { 'fixed-label': 'How old are you? *', field: { id: 'age', type: 'number', min: 0, max: 120, required: true, label: 'Age' } },
      'q-sex': { 'fixed-label': 'Sex (one letter, or blank)', field: { id: 'sex', type: 'text', length: { max: 1 }, label: 'Sex' } },
      'q-story': { 'fixed-label': 'Tell us about the visit *', field: { id: 'story', type: 'text', lines: 'many', required: true, label: 'The visit' } },
      'q-consent': { 'fixed-label': 'I agree to be quoted', field: { id: 'consent', type: 'checkbox', label: 'Consent' } },
    },
  });
  const written = (shape: Shape) => md.serialize(md.schema.topNodeType.create(null, starterBlocks(shape, md.semantics!.make!)));
  const FILLED = `Answer every question marked \\*.

How old are you? \\* [42]{#age .field}

Sex (one letter, or blank) [F]{#sex .field}

Tell us about the visit \\*

::: {#story .field}
We arrived at dawn.
:::

I agree to be quoted [x]{#consent .field}
`;

  it('reads a long answer with its words before it, as the record writes it', () => {
    const r = check(FORM_SHAPE, FILLED);
    expect(says(r)).toEqual([]);
    expect(r.values).toEqual({ age: '42', sex: 'F', story: 'We arrived at dawn.', consent: true });
  });

  it('begins empty, each answer in its place, and says only what is required and not yet given', () => {
    const text = written(FORM_SHAPE);
    expect(text).toBe(`Answer every question marked \\*.

How old are you? \\* []{#age .field}

Sex (one letter, or blank) []{#sex .field}

Tell us about the visit \\*

::: {#story .field}

:::

I agree to be quoted []{#consent .field}
`);
    const r = check(FORM_SHAPE, text);
    expect(says(r)).toEqual(['field-missing: Age is missing', 'field-missing: The visit is missing']);
    expect(r.values).toMatchObject({ age: '', sex: '', consent: false });
    // An empty answer's place is the empty span itself.
    const age = r.findings[0]!;
    expect(md.parse(text).doc.textBetween(age.from, age.to, '', (n) => String(n.attrs.text ?? ''))).toBe('[]{#age .field}');
  });

  describe('guarded', () => {
    const doc = (text: string) => md.parse(text);
    const refuses = (shape: Shape, before: string, after: string) => {
      const r = guardRefuses(shape, check(shape, before), check(shape, after));
      return r ? `${r.code}: ${r.says}` : null;
    };

    it('under headings, keeps a concept map’s headings and nothing else', () => {
      expect(refuses(CONCEPT_MAP, MAP, MAP.replace('## Arguments {#arguments}\n\n', ''))).toBe('part-missing: Arguments is missing');
      expect(refuses(CONCEPT_MAP, MAP, MAP.replace('Prices follow the tea.', 'Prices follow.'))).toBeNull();
      expect(refuses(CONCEPT_MAP, MAP, MAP.replace('- Prices follow the tea.\n', ''))).toBeNull();
      expect(refuses(CONCEPT_MAP, MAP, MAP.replace('### At dawn\n\n', ''))).toBeNull();
    });

    it('lets a document that came in not fitting be edited, keeping only what holds', () => {
      const lacking = MAP.replace('## Arguments {#arguments}\n\n', '');
      expect(refuses(CONCEPT_MAP, lacking, lacking.replace('Prices follow the tea.', 'Prices follow.'))).toBeNull();
      expect(refuses(CONCEPT_MAP, lacking, lacking.replace('## Next steps {#next-steps}\n\n', ''))).toBe('part-missing: Next steps is missing');
    });

    it('under parts, keeps fixed words and required answers; under content, refuses blocks no part takes', () => {
      expect(refuses(FORM_SHAPE, FILLED, FILLED.replace('Answer every', 'Answer some'))).toMatch(/^part-changed/);
      expect(refuses(FORM_SHAPE, FILLED, FILLED.replace('[42]', '[]'))).toBe('field-missing: Age is missing');
      expect(refuses(FORM_SHAPE, FILLED, FILLED.replace('[42]', '[43]'))).toBeNull();
      expect(refuses(FORM_SHAPE, FILLED, FILLED.replace('[F]', '[]'))).toBeNull();
      expect(refuses(FORM_SHAPE, FILLED, `${FILLED}\nA note.\n`)).toBeNull();
      const strict = { ...FORM_SHAPE, guard: 'content' as const };
      expect(refuses(strict, FILLED, FILLED.replace('Sex (one', 'A note.\n\nSex (one'))).toMatch(/^part-unexpected/);
      expect(refuses({ ...FORM_SHAPE, guard: 'none' }, FILLED, FILLED.replace('Answer every', 'Answer some'))).toBeNull();
      expect(doc(FILLED).doc.childCount).toBeGreaterThan(0);
    });
  });
});

describe('the version a document was written to (optional)', () => {
  const V3 = { ...CONCEPT_MAP, version: 3 };
  const withVersion = (v: string) => MAP.replace('khaani-type: concept-map\n', `khaani-type: concept-map\nshape-version: ${v}\n`);

  it('is recorded only where the shape says so', () => {
    expect(readShape({ id: 'a', body: 'any*' }).shape!.recordVersion).toBeUndefined();
    const { shape, problems } = readShape({ id: 'a', version: 2, 'record-version': true, body: 'any*' });
    expect(problems).toEqual([]);
    expect(starterFields(shape!)).toEqual({ [SHAPE_VERSION_FIELD]: 2 });
    expect(starterFields(V3)).toEqual({});
    expect(readShape({ id: 'a', 'record-version': 'yes' }).problems).toEqual(['Its record-version is neither true nor false']);
  });

  it('is read as a number, or by id for a document of several shapes', () => {
    expect(versionWritten({}, 'a')).toBeNull();
    expect(versionWritten({ 'shape-version': 2 }, 'a')).toBe(2);
    expect(versionWritten({ 'shape-version': '2' }, 'a')).toBe(2);
    expect(versionWritten({ 'shape-version': { a: 2, b: 5 } }, 'b')).toBe(5);
    expect(versionWritten({ 'shape-version': { a: 2 } }, 'b')).toBeNull();
    expect(versionWritten({ 'shape-version': 'two' }, 'a')).toBeNaN();
  });

  it('says nothing where it says none, or the shape’s own', () => {
    expect(says(check(V3, MAP))).toEqual([]);
    expect(check(V3, MAP).written).toBeNull();
    expect(says(check(V3, withVersion('3')))).toEqual([]);
  });

  it('says an older or newer one, checking against the shape as it is now, with a repair to bring it up', () => {
    const older = check(V3, withVersion('1'));
    expect(older.written).toBe(1);
    expect(says(older)).toEqual(['shape-version: Written to version 1 of Concept map, which is at version 3 now']);
    expect(older.findings[0]!.repair).toEqual({ t: 'set-version', version: 3 });
    expect(says(check(V3, withVersion('4')))).toEqual(['shape-version: Written to version 4 of Concept map, newer than its version 3 here']);
    expect(says(check(V3, withVersion('soon')))[0]).toMatch(/^field-value: /);
    // Still checked as it is: a section missing is said too.
    expect(says(check(V3, withVersion('1').replace('## Arguments {#arguments}', 'Arguments')))).toContain('shape-version: Written to version 1 of Concept map, which is at version 3 now');
  });

  it('is never kept by the guard: a number changed or taken away is let through', () => {
    const before = check(V3, withVersion('3'));
    expect(guardRefuses({ ...V3, guard: 'content' }, before, check(V3, withVersion('1')))).toBeNull();
    expect(guardRefuses({ ...V3, guard: 'content' }, check(V3, withVersion('1')), check(V3, MAP))).toBeNull();
  });
});

describe('a date that may take a time (an observation’s)', () => {
  const OBS = shapeOf({ id: 'obs', name: 'Observation', fields: { when: { type: 'date', time: 'optional', label: 'Date' }, day: { type: 'date', label: 'Day' } }, body: 'any*' });
  const doc = (when: string) => `---\nwhen: ${when}\nday: 2026-12-09\n---\n\nAt the gate.\n`;

  it('is read so, and said wrong where its time is neither optional nor said', () => {
    expect(OBS.fields[0]!.type).toEqual({ kind: 'date', time: true });
    expect(OBS.fields[1]!.type).toEqual({ kind: 'date' });
    expect(readShape({ id: 'a', fields: { d: { type: 'date', time: 'always' } } }).problems.join()).toMatch(/says time other than optional/);
  });

  it('takes a day, or a day and a time of day', () => {
    for (const ok of ['2026-12-09', '2026-12-09 14:30', '2026-12-09T14:30', '2026-12-09 14:30:15', "'2026-12-09 09:05'"]) expect(says(check(OBS, doc(ok)))).toEqual([]);
    for (const bad of ['2026-12-09 25:00', '2026-12-09 at noon', 'yesterday']) expect(says(check(OBS, doc(bad)))).toEqual(['field-value: Date is not a date (2026-12-09), or a date and a time (2026-12-09 14:30)']);
  });

  it('is not needed where the shape does not say so', () => {
    expect(says(check(OBS, `---\ntitle: At the gate\n---\n\nAt the gate.\n`))).toEqual([]);
  });
});

describe('a date said otherwise (0602: taken into a date field)', () => {
  it('reads ISO’s, a range’s first, and a month by name, a time where the field takes one', () => {
    const cases: [unknown, string | null, string | null][] = [
      ['2025-12-13', '2025-12-13', '2025-12-13'],
      ['2025-12-13 14:30', '2025-12-13', '2025-12-13 14:30'],
      ['2025-12-13T14:30:15', '2025-12-13', '2025-12-13 14:30'],
      ['2024-01-05 → 2024-01-08', '2024-01-05', '2024-01-05'],
      ['2025/12/13', '2025-12-13', '2025-12-13'],
      ['@December 13, 2025 3:45 PM', '2025-12-13', '2025-12-13 15:45'],
      ['13 Dec 2025', '2025-12-13', '2025-12-13'],
      ['Saturday, 13th December 2025 at 09:05', '2025-12-13', '2025-12-13 09:05'],
      [['', 'none', '2025-12-01'], '2025-12-01', '2025-12-01'],
    ];
    for (const [v, day, time] of cases) {
      expect(dateIn(v), JSON.stringify(v)).toBe(day);
      expect(dateIn(v, true), JSON.stringify(v)).toBe(time);
    }
  });

  it('reads a moment with its zone in this computer’s time', () => {
    const at = new Date('2025-12-13T10:20:00.000Z');
    const pad = (n: number) => String(n).padStart(2, '0');
    expect(dateIn('2025-12-13T10:20:00.000Z', true)).toBe(`${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())} ${pad(at.getHours())}:${pad(at.getMinutes())}`);
  });

  it('reads nothing where the value is not a date, or words are around one', () => {
    for (const v of ['hello', '2025-02-30', 'December 32, 2025', 'Visit December 13, 2025', 'Decimal 13, 2025', '13/12/2025', 42, null, true]) expect(dateIn(v), JSON.stringify(v)).toBeNull();
  });
});

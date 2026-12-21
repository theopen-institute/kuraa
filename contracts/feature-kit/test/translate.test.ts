// A point's majors side by side, and older majors served through translations (0434 §2, §4): which version serves one
// asked for, the steps composed in each direction, a contribution wrapped into the newest's contract, and what is wrong
// with a kit's tables. Over a test point, `test.example`, at three majors.
import { describe, expect, it } from 'vitest';
import { contribute, contributeOpened, contributionAsNewest, contributionsAsNewest, contributionPoint, givenAs, namedAs, pointsServed, retiredInto, retirement, servedBy, servedHere, servedProblems, translation, type Contribution, type PointsServed } from '../src/index.js';

// What the host gives at each major (a service), and what a provider gives (its contract).
interface Given1 { greet(name: string): string }
interface Given2 { hello(who: { name: string }): string }
interface Given3 { hello(who: { name: string }, o: { formal: boolean }): string }
interface Provider1 { id: string; say(): string }
interface Provider2 { id: string; say(o: { loud: boolean }): string; icon: string }
interface Provider3 { id: string; say(o: { loud: boolean }): string; icon: string; order: number }

const ONE_TWO = translation<Given2, Given1>('test.example', 1, { given: (g) => ({ greet: (name) => g.hello({ name }) }) });
const ONE_TWO_PROVIDED = translation<Provider2, Provider1>('test.example', 1, { contributed: (p) => ({ id: p.id, say: () => p.say(), icon: 'default' }) });
const TWO_THREE = translation<Given3 & Provider3, Given2 & Provider2>('test.example', 2, {
  given: (g) => ({ hello: (who) => g.hello(who, { formal: false }), id: g.id, say: g.say, icon: g.icon }),
  contributed: (p) => ({ ...p, hello: (who) => p.hello(who), order: 0 }),
});

/** The test point at 3.1, serving 2.4 and 1.2 through the steps 1 → 2 → 3. */
const served: PointsServed = pointsServed([{ POINTS: { 'test.example': '3.1' }, SERVED: { 'test.example': ['2.4', '1.2'] }, TRANSLATIONS: [ONE_TWO, ONE_TWO_PROVIDED, TWO_THREE] }]);

describe('which version serves one asked for (0434 §2)', () => {
  it('is the newest where it serves it, else the older major served at a minor no older', () => {
    expect(servedBy('3.1', ['2.4', '1.2'], '3.0')).toBe('3.1');
    expect(servedBy('3.1', ['2.4', '1.2'], '2.3')).toBe('2.4');
    expect(servedBy('3.1', ['2.4', '1.2'], '1.2')).toBe('1.2');
    expect(servedBy('3.1', ['2.4', '1.2'], '1.3')).toBeNull();
    expect(servedBy('3.1', ['2.4', '1.2'], '3.2')).toBeNull();
    expect(servedBy('3.1', undefined, '2.0')).toBeNull();
    expect(servedBy(undefined, ['1.0'], '1.0')).toBe('1.0');
    expect(servedBy('3.1', ['2.4'], 'two')).toBeNull();
  });
});

describe('whether what a manifest names is served here (1000 K6)', () => {
  it('is the version serving it, or none: a newer major, an older one no longer served, none named', () => {
    expect(servedHere(served, 'test.example', '3.0')).toBe('3.1');
    expect(servedHere(served, 'test.example', '2.1')).toBe('2.4');
    expect(servedHere(served, 'test.example', '4.0')).toBeNull();
    expect(servedHere(served, 'test.example', '0.9')).toBeNull();
    expect(servedHere(served, 'test.example', undefined)).toBeNull();
  });

  it('takes a newer minor of a major served where its newer members are looked for, not a newer major', () => {
    expect(servedHere(served, 'test.example', '3.4')).toBeNull();
    expect(servedHere(served, 'test.example', '3.4', { newerMinor: true })).toBe('3.1');
    expect(servedHere(served, 'test.example', '2.9', { newerMinor: true })).toBe('2.4');
    expect(servedHere(served, 'test.example', '4.0', { newerMinor: true })).toBeNull();
  });

  it('does not judge a point its table does not hold: served as asked', () => {
    expect(servedHere(served, 'acme.other', '7.0')).toBe('7.0');
  });
});

describe('what the host gives, in the major a manifest names (0434 §4)', () => {
  const newest: Given3 & Provider3 = { hello: (who, o) => `${o.formal ? 'Good day' : 'Hello'}, ${who.name}`, id: 'core', say: () => 'core', icon: 'star', order: 1 };

  it('is the newest’s object itself where the newest is named, or nothing is, or the point is not one served here', () => {
    expect(givenAs(served, 'test.example', '3.0', newest)).toBe(newest);
    expect(givenAs(served, 'test.example', undefined, newest)).toBe(newest);
    expect(givenAs(served, 'acme.other', '1.0', newest)).toBe(newest);
  });

  it('goes down through each step from the newest: 3 → 2, and 3 → 2 → 1', () => {
    expect(givenAs<Given2>(served, 'test.example', '2.1', newest).hello({ name: 'Ada' })).toBe('Hello, Ada');
    expect(givenAs<Given1>(served, 'test.example', '1.0', newest).greet('Ada')).toBe('Hello, Ada');
  });

  it('says which step is missing, where one is', () => {
    const gap: PointsServed = { ...served, translations: [TWO_THREE] };
    expect(() => givenAs(gap, 'test.example', '1.0', newest)).toThrow('test.example 1 is served, but no translation says what is given in its shape from 2 (test.example, from 1, "given")');
  });
});

describe('what a component gives, wrapped into the newest’s contract (0434 §4)', () => {
  const P1 = contributionPoint<Provider1>('test.example', 1);
  const P3 = contributionPoint<Provider3>('test.example', 3);

  it('goes up through each step, with the defaults the newer majors want, its token the newest’s', () => {
    const old = contribute(P1, { id: 'acme', say: () => 'from 1' });
    const up = contributionAsNewest(served, old);
    expect(up.point).toEqual({ id: 'test.example', version: 3 });
    const v = up.contribution as unknown as Provider3;
    expect([v.id, v.say({ loud: true }), v.icon, v.order]).toEqual(['acme', 'from 1', 'default', 0]);
    // The same object each time: what is made from it is made once.
    expect(contributionAsNewest(served, old)).toBe(up);
  });

  it('wraps one made from its component’s context, as it is made', () => {
    const old = contributeOpened(P1, (ctx: { name: string }) => ({ id: ctx.name, say: () => 'opened' }));
    const up = contributionAsNewest(served, old);
    expect(up.point.version).toBe(3);
    expect(up.opened!({ name: 'acme' } as never) as unknown as Provider3).toMatchObject({ id: 'acme', icon: 'default', order: 0 });
  });

  it('leaves the newest’s, a component’s own point’s, and a major not served as they are', () => {
    const newest = contribute(P3, { id: 'n', say: () => '', icon: '', order: 2 });
    const own = contribute(contributionPoint<string>('files.rows', 1), 'row');
    const unserved = contribute(contributionPoint<Provider1>('test.example', 1), { id: 'x', say: () => '' });
    const onlyTwo: PointsServed = { ...served, served: { 'test.example': ['2.4'] } };
    expect(contributionsAsNewest(served, [newest, own])).toEqual([newest, own]);
    expect(contributionAsNewest(onlyTwo, unserved)).toBe(unserved);
  });
});

describe('what a manifest names, as the newest reads it (0434 §5, a point split)', () => {
  // test.page 3 left members to test.drag (at 2 → 3) and test.files (at 1 → 2): a component naming test.page 1 is taken
  // to name both, one naming 2 test.drag alone, one naming 3 neither.
  const split: PointsServed = pointsServed([{
    POINTS: { 'test.page': '3.0', 'test.drag': '1.2', 'test.files': '1.0' },
    SERVED: { 'test.page': ['2.1', '1.0'] },
    TRANSLATIONS: [
      translation<object, object>('test.page', 1, { given: (x) => x, names: { 'test.files': '1.0' } }),
      translation<object, object>('test.page', 2, { given: (x) => x, names: { 'test.drag': '1.0' } }),
    ],
  }]);

  it('adds the points each step from the major named up says its members left for, where it does not name them', () => {
    expect(namedAs(split, { 'test.page': '1.0', 'acme.other': '1.0' })).toEqual({ 'test.page': '1.0', 'acme.other': '1.0', 'test.files': '1.0', 'test.drag': '1.0' });
    expect(namedAs(split, { 'test.page': '2.1' })).toEqual({ 'test.page': '2.1', 'test.drag': '1.0' });
    expect(namedAs(split, { 'test.page': '3.0' })).toEqual({ 'test.page': '3.0' });
    expect(namedAs(split, { 'test.page': '2.0', 'test.drag': '1.2' })).toEqual({ 'test.page': '2.0', 'test.drag': '1.2' });
  });

  it('is a problem where a step names a point no kit offers', () => {
    expect(servedProblems(split)).toEqual([]);
    const gone = pointsServed([{ POINTS: { 'test.page': '2.0' }, SERVED: { 'test.page': ['1.0'] }, TRANSLATIONS: [translation<object, object>('test.page', 1, { given: (x) => x, names: { 'test.gone': '1.0' } })] }]);
    expect(servedProblems(gone)).toEqual(['a translation of test.page (from 1) names test.gone, which no kit offers (POINTS)']);
  });
});

describe('what is wrong with a kit’s tables (0434 §2)', () => {
  it('is nothing where each older major has its steps to the newest', () => {
    expect(servedProblems(served)).toEqual([]);
    expect(servedProblems(pointsServed([{ POINTS: { 'kuraa.page': '5.0' } }]))).toEqual([]);
  });

  it('names a major served at or above the newest, twice, without its steps, or of no point; and a step nothing needs', () => {
    const bad = pointsServed([{
      POINTS: { 'test.example': '3.1', 'test.lone': '2.0' },
      SERVED: { 'test.example': ['3.0', '1.2', '1.4'], 'test.lone': ['1.0'], 'test.gone': ['1.0'] },
      TRANSLATIONS: [ONE_TWO, translation('test.unknown', 1, { given: (x) => x }), translation('test.example', 4, { given: (x) => x })],
    }]);
    expect(servedProblems(bad)).toEqual([
      "test.example 3.0 is served (SERVED), but test.example's newest is 3.1: SERVED holds older majors alone",
      "test.example 1.2 is served, but there is no translation from test.example 2 to 3 (its kit's TRANSLATIONS)",
      'test.example is served twice at major 1 (SERVED holds each major once, at its last minor)',
      "test.example 1.4 is served, but there is no translation from test.example 2 to 3 (its kit's TRANSLATIONS)",
      "test.lone 1.0 is served, but there is no translation from test.lone 1 to 2 (its kit's TRANSLATIONS)",
      "test.gone is served at 1.0, but no kit offers it (POINTS), and no retirement says which points it went into (its kit's TRANSLATIONS)",
      'a translation of test.unknown (from 1) is of no point a kit offers',
      'a translation of test.example goes from 4, which is not older than its newest, 3.1',
    ]);
  });

  it('refuses a step that says neither direction, or goes from no major', () => {
    expect(() => translation('test.example', 1, {})).toThrow('says neither what is given (given) nor what is contributed (contributed)');
    expect(() => translation('test.example', 0, { given: (x) => x })).toThrow('goes from a major, a whole number from 1');
  });
});

describe('a retired point, split into points of its own (0434 §5)', () => {
  // test.bundle 2 gave two answers in one contribution; each is now a point of its own, test.words and test.count 1.
  interface Bundle1 { word?: string; count?(): number }
  interface Bundle2 { words?: string[]; count?(): number }
  const BUNDLE_1 = contributionPoint<Bundle1>('test.bundle', 1);
  const BUNDLE_2 = contributionPoint<Bundle2>('test.bundle', 2);
  const WORDS = contributionPoint<{ words: string[] }>('test.words', 1);
  const COUNT = contributionPoint<{ count(): number }>('test.count', 1);
  const RETIRED = retirement<Bundle2>('test.bundle', 2, [WORDS, COUNT], (old) => {
    const out: Contribution[] = [];
    if (old.words) out.push(contribute(WORDS, { words: old.words }));
    if (old.count) out.push(contribute(COUNT, { count: () => old.count!() }));
    return out;
  });
  const UP = translation<Bundle2, Bundle1>('test.bundle', 1, { contributed: (o) => ({ ...(o.word ? { words: [o.word] } : {}), ...(o.count ? { count: o.count } : {}) }) });
  const tables: PointsServed = pointsServed([{ POINTS: { 'test.words': '1.0', 'test.count': '1.2' }, SERVED: { 'test.bundle': ['2.1', '1.0'] }, TRANSLATIONS: [UP, RETIRED] }]);

  it('is served, offered by no kit, and says the points it went into', () => {
    expect(servedProblems(tables)).toEqual([]);
    expect(servedBy(tables.offered['test.bundle'], tables.served['test.bundle'], '2.0')).toBe('2.1');
    expect(servedBy(tables.offered['test.bundle'], tables.served['test.bundle'], '3.0')).toBeNull();
    expect(retiredInto(tables, 'test.bundle')).toEqual(['test.words', 'test.count']);
    expect(retiredInto(tables, 'test.words')).toBeNull();
    // A manifest naming it, at a major served, names those too (namedAs), as a split's step does.
    expect(namedAs(tables, { 'test.bundle': '1.0' })).toEqual({ 'test.bundle': '1.0', 'test.words': '1.0', 'test.count': '1.0' });
    expect(namedAs(tables, { 'test.bundle': '2.0', 'test.count': '1.2' })).toEqual({ 'test.bundle': '2.0', 'test.count': '1.2', 'test.words': '1.0' });
  });

  it('has a contribution to it read as contributions to each point it gives to, the same list each time', () => {
    const own = contribute(contributionPoint<string>('files.rows', 1), 'row');
    const old = contribute(BUNDLE_2, { words: ['a'], count: () => 3 });
    const read = contributionsAsNewest(tables, [old, own]);
    expect(read.map((c) => c.point)).toEqual([{ id: 'test.words', version: 1 }, { id: 'test.count', version: 1 }, own.point]);
    expect((read[0]!.contribution as { words: string[] }).words).toEqual(['a']);
    expect((read[1]!.contribution as { count(): number }).count()).toBe(3);
    expect(contributionsAsNewest(tables, [old])[0]).toBe(read[0]);
    // Only what it gives.
    expect(contributionsAsNewest(tables, [contribute(BUNDLE_2, { count: () => 1 })]).map((c) => c.point.id)).toEqual(['test.count']);
  });

  it('steps an older major of it up to its last first, and passes over one made from a context or of a major not served', () => {
    expect(contributionsAsNewest(tables, [contribute(BUNDLE_1, { word: 'b' })]).map((c) => [c.point.id, c.contribution])).toEqual([['test.words', { words: ['b'] }]]);
    expect(contributionsAsNewest(tables, [contributeOpened(BUNDLE_2, () => ({ words: ['c'] }))])).toEqual([]);
    expect(contributionsAsNewest(tables, [contribute(contributionPoint<Bundle2>('test.bundle', 3), { words: ['d'] })])).toEqual([]);
  });

  it('names what is wrong: a point it went into no kit offers, a retirement from no major served, one of a point still offered', () => {
    const bad = pointsServed([{ POINTS: { 'test.words': '1.0', 'test.lone': '1.0' }, SERVED: { 'test.bundle': ['1.0'] }, TRANSLATIONS: [RETIRED, retirement('test.lone', 1, [WORDS], () => [])] }]);
    expect(servedProblems(bad)).toEqual([
      'test.bundle retires from 2, which is not a major served (SERVED: 1.0)',
      "test.bundle 1.0 is served, but there is no translation from test.bundle 1 to 2 (its kit's TRANSLATIONS)",
      'a translation of test.bundle (from 2) names test.count, which no kit offers (POINTS)',
      'test.lone is retired (from 1), but a kit still offers it (POINTS)',
    ]);
    expect(() => retirement('test.bundle', 1, [], () => [])).toThrow('names no point its members went into');
  });
});

describe('a point split in part (0434 §5: shell.tabs 2 without a document’s surface)', () => {
  // 1 takes folders' views and documents' surfaces; 2 folders' views alone (with an order, a default from 1), 3 the same;
  // a surface is now test.surface's.
  type View1 = { shows: 'folder' | 'document'; id: string };
  type View2 = { shows: 'folder'; id: string; order: number };
  type Surface = { id: string };
  const TABS_1 = contributionPoint<View1>('test.tabs', 1);
  const TABS_2 = contributionPoint<View2>('test.tabs', 2);
  const TABS_3 = contributionPoint<View2>('test.tabs', 3);
  const SURFACE = contributionPoint<Surface>('test.surface', 1);
  const SPLIT = translation<View2, View1>('test.tabs', 1, {
    contributed: (o) => ({ shows: 'folder', id: o.id, order: 0 }),
    split: (o) => (o.shows === 'document' ? [contribute(SURFACE, { id: o.id })] : []),
    names: { 'test.surface': '1.0' },
  });
  const UP = translation<View2, View2>('test.tabs', 2, { contributed: (o) => ({ ...o, order: o.order + 1 }) });
  const tables: PointsServed = pointsServed([{ POINTS: { 'test.tabs': '3.0', 'test.surface': '1.0' }, SERVED: { 'test.tabs': ['2.0', '1.0'] }, TRANSLATIONS: [SPLIT, UP] }]);

  it('is no fault, and a manifest naming the older major names the point the rest went into', () => {
    expect(servedProblems(tables)).toEqual([]);
    expect(namedAs(tables, { 'test.tabs': '1.0' })).toEqual({ 'test.tabs': '1.0', 'test.surface': '1.0' });
    expect(namedAs(tables, { 'test.tabs': '2.0' })).toEqual({ 'test.tabs': '2.0' });
  });

  it('moves a contribution the newer major no longer takes to the point it went into, and steps up the rest', () => {
    const doc = contribute(TABS_1, { shows: 'document', id: 'd' });
    const folder = contribute(TABS_1, { shows: 'folder', id: 'f' });
    const read = contributionsAsNewest(tables, [doc, folder, contribute(TABS_2, { shows: 'folder', id: 'g', order: 5 }), contribute(TABS_3, { shows: 'folder', id: 'h', order: 9 })]);
    expect(read.map((c) => [c.point, c.contribution])).toEqual([
      [SURFACE, { id: 'd' }],
      [{ id: 'test.tabs', version: 3 }, { shows: 'folder', id: 'f', order: 1 }],
      [{ id: 'test.tabs', version: 3 }, { shows: 'folder', id: 'g', order: 6 }],
      [TABS_3, { shows: 'folder', id: 'h', order: 9 }],
    ]);
    // The same each time, so that what is made from it is made once.
    expect(contributionsAsNewest(tables, [doc])[0]).toBe(read[0]);
    expect(contributionsAsNewest(tables, [folder])[0]).toBe(read[1]);
  });

  it('leaves one made from a context to be stepped up, as what it is is known only once made', () => {
    const opened = contributeOpened(TABS_1, () => ({ shows: 'folder', id: 'o' }));
    const [read] = contributionsAsNewest(tables, [opened]);
    expect(read!.point).toEqual({ id: 'test.tabs', version: 3 });
    expect(read!.opened!({} as never)).toEqual({ shows: 'folder', id: 'o', order: 1 });
  });

  it('says how the rest are wrapped and where the moved went, or is refused', () => {
    expect(() => translation<View2, View1>('test.tabs', 1, { given: (n) => n as never, split: () => [] })).toThrow('does not say how those that stay are wrapped');
    expect(() => translation<View2, View1>('test.tabs', 1, { contributed: (o) => o as never, split: () => [] })).toThrow('which points the rest went into');
  });
});

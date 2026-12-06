// Old majors served through translations, on the page (0434 §2, §4): a page half whose manifest names an older major is
// given its context and the core's services in that major's shape, and its contributions are read in the newest; one
// naming only the newest is run as it is. Over a test point, `test.example`, at 2.0 serving 1.3, and `kuraa.page` made
// 6.0 serving 5.0 for the test.
import { describe, expect, it } from 'vitest';
import { contribute, extensionPoint, pointsServed, translation, type PointsServed } from '@kuraa-writer/feature-kit';
import { definePage, type PageContext } from '@kuraa-writer/page-kit';
import { PAGE_SERVED, pageAsServed, unservedOnPage } from '../src/pointsServed.js';

interface Example1 { greet(name: string): string }
interface Example2 { hello(who: { name: string }): string }
interface Provider1 { id: string }
interface Provider2 { id: string; icon: string }

const TABLES: PointsServed = pointsServed([
  { POINTS: PAGE_SERVED.offered, SERVED: PAGE_SERVED.served, TRANSLATIONS: PAGE_SERVED.translations },
  {
    POINTS: { 'test.example': '2.0', 'kuraa.page': '6.0' },
    SERVED: { 'test.example': ['1.3'], 'kuraa.page': ['5.0'] },
    TRANSLATIONS: [
      translation<Example2, Example1>('test.example', 1, { given: (s) => ({ greet: (name) => s.hello({ name }) }) }),
      translation<Provider2, Provider1>('test.example', 1, { contributed: (p) => ({ ...p, icon: 'default' }) }),
      translation<PageContext, PageContext & { given: string }>('kuraa.page', 5, { given: (ctx) => Object.assign(Object.create(ctx) as PageContext, { given: 'kuraa.page 5' }) }),
    ],
  },
]);

/** The newest's context, as the page makes it, its one service test.example 2's. */
const newest = { id: 'acme.old', service: (name: string) => (name === 'test.example' ? ({ hello: (who) => `Hello, ${who.name}` } satisfies Example2) : null) } as unknown as PageContext;

describe('a page half in an older major (0434 §4)', () => {
  let seen: (PageContext & { given?: string }) | null = null;
  const old = definePage('acme.old', (ctx) => {
    seen = ctx;
    return { contributes: [contribute(extensionPoint<Provider1>('test.example', 1), { id: 'acme.old' })] };
  });

  it('is given its context and the core’s service in the major it names, and read in the newest', () => {
    const page = pageAsServed(old, { requires: { 'kuraa.page': '5.0', 'test.example': '1.0' } }, TABLES);
    const part = page.page(newest)!;
    expect(seen!.given).toBe('kuraa.page 5');
    expect(seen!.service<Example1>('test.example' as never)!.greet('Ada')).toBe('Hello, Ada');
    expect(part.contributes!.map((c) => [c.point.id, c.point.version, c.contribution])).toEqual([['test.example', 2, { id: 'acme.old', icon: 'default' }]]);
  });

  it('is run as it is where its manifest names only the newest', () => {
    expect(pageAsServed(old, { requires: { 'kuraa.page': '6.0', 'test.example': '2.0' } }, TABLES)).toBe(old);
  });

  it('is refused by the loader only where neither the newest nor an older major serves what it names', () => {
    expect(unservedOnPage({ 'kuraa.page': '5.0', 'test.example': '1.2' }, TABLES)).toEqual([]);
    expect(unservedOnPage({ 'kuraa.page': '4.0', 'test.example': '1.4' }, TABLES)).toEqual([['kuraa.page', '4.0'], ['test.example', '1.4']]);
  });
});

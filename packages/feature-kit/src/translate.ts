// A point's majors side by side, and old majors served through translations (0434 §2, §4). What every kit's table and
// the harnesses of the host and the page share: plain data and pure functions, no Node, no DOM.
//
// Each kit keeps, beside its newest versions (`POINTS`), the older majors it still serves (`SERVED`, each at its last
// minor: `{ 'shell.tabs': ['1.3'] }`), and the translations that serve them (`TRANSLATIONS`, its src/translate/): one
// step from each served major to the next, written against the two majors' declarations alone. The host and the page
// speak only the newest major inside; a component whose manifest names an older one is given, and read, through the
// steps from it to the newest, composed here:
//
//   what the host gives (a context, a service)   newest → … → the major asked: each step's `given`
//   what a component gives (a contribution)       the major it was written for → … → newest: each step's `contributed`
//   what a manifest names (a point split)         the major it names → … → newest: each step's `names`, as if named too
import type { Contribution } from './extensions.js';
import { serves, versionParts, type PointVersion } from './points.js';

/** The older majors a kit still serves of its points, each at its last minor (0434 §2): `{ 'shell.tabs': ['1.3'] }`. */
export type ServedPoints = { readonly [point: string]: readonly PointVersion[] };

/**
 * One step of a point's translation (0434 §4), from a major (`from`) to the next: what the host gives, offered in the
 * old shape over the new (`given`: a function of the new major's object), and an old provider's contribution wrapped
 * into the new contract, with defaults where the new one wants what the old cannot give (`contributed`). A point that
 * only gives has the first; a provider contract the second; one that is both, both.
 */
export interface PointTranslation<New = unknown, Old = unknown> {
  readonly point: string;
  /** The older major; the step goes to `from + 1`. */
  readonly from: number;
  readonly given?: (newer: New) => Old;
  readonly contributed?: (older: Old) => New;
  /**
   * Where the next major left members to points of their own (a point split, 0434 §5: `kuraa.page` 6 without `ctx.drag`,
   * now `kuraa.drag`'s): those points, each at its version, which a component naming the older major is taken to name
   * as well, so that the host and the page give it those members as before (namedAs).
   */
  readonly names?: { readonly [point: string]: PointVersion };
}

/** Any step, whatever its types: what a kit's list (`TRANSLATIONS`) holds. */
export type AnyTranslation = {
  readonly point: string;
  readonly from: number;
  readonly given?: (newer: never) => unknown;
  readonly contributed?: (older: never) => unknown;
  readonly names?: { readonly [point: string]: PointVersion };
};

/**
 * A step of a point's translation, its types checked against its two majors' declarations:
 * `translation<Tab2, Tab>('shell.tabs', 1, { given: (t) => ({ … }), contributed: (old) => ({ …old, frame: 'plain' }) })`.
 */
export function translation<New, Old>(point: string, from: number, o: { given?: (newer: New) => Old; contributed?: (older: Old) => New; names?: { readonly [point: string]: PointVersion } }): PointTranslation<New, Old> {
  if (!Number.isInteger(from) || from < 1) throw new Error(`A translation of ${point} goes from a major, a whole number from 1 (not ${from}).`);
  if (!o.given && !o.contributed) throw new Error(`The translation of ${point} ${from} → ${from + 1} says neither what is given (given) nor what is contributed (contributed).`);
  return Object.freeze({ point, from, ...o });
}

/** What the host and the page serve of the kits' points: their newest versions, the older majors, the translations. */
export interface PointsServed {
  readonly offered: { readonly [point: string]: PointVersion };
  readonly served: ServedPoints;
  readonly translations: readonly AnyTranslation[];
}

/** The kits' tables merged into what is served: each kit's `POINTS`, `SERVED` and `TRANSLATIONS`. */
export function pointsServed(kits: readonly { POINTS: { readonly [point: string]: string }; SERVED?: ServedPoints; TRANSLATIONS?: readonly AnyTranslation[] }[]): PointsServed {
  return Object.freeze({
    offered: Object.freeze(Object.assign({}, ...kits.map((k) => k.POINTS)) as { [point: string]: PointVersion }),
    served: Object.freeze(Object.assign({}, ...kits.map((k) => k.SERVED ?? {})) as { [point: string]: PointVersion[] }),
    translations: Object.freeze(kits.flatMap((k) => k.TRANSLATIONS ?? [])),
  });
}

/**
 * The version of a point that serves one asked for (0434 §2), or null: the newest (`offered`) where it serves it, else
 * the older major served (`served`) that does. One asked for that is not a version (`major.minor`) is served by none.
 */
export function servedBy(offered: PointVersion | undefined, served: readonly PointVersion[] | undefined, asked: string): PointVersion | null {
  if (offered !== undefined && serves(offered, asked)) return offered;
  return (served ?? []).find((v) => serves(v, asked)) ?? null;
}

/** The major of a version written `major.minor` (as a manifest says it), or null. */
const majorOf = (version: string): number | null => {
  const at = /^(\d+)\.\d+$/.exec(version);
  return at ? Number(at[1]) : null;
};

/** The steps of a point from one major up to another, in order; throws, naming the first missing, where one is. */
function stepsOf(translations: readonly AnyTranslation[], point: string, from: number, to: number, kind: 'given' | 'contributed'): ((x: never) => unknown)[] {
  const out: ((x: never) => unknown)[] = [];
  for (let m = from; m < to; m++) {
    // A step of the kind asked: a point's step may be written as one, or as one for each kind.
    const fn = translations.find((t) => t.point === point && t.from === m && t[kind])?.[kind];
    if (!fn) throw new Error(`${point} ${m} is served, but no translation says what ${kind === 'given' ? `is given in its shape from ${m + 1}` : `a contribution to it is in ${m + 1}`} (${point}, from ${m}, "${kind}")`);
    out.push(fn);
  }
  return out;
}

/**
 * What the host gives a component of a point (its context, a service), in the major its manifest names (`asked`,
 * `major.minor`): the newest's object as it is where that is the major asked (or the point is not one served here),
 * else through each step's `given`, from the newest down (0434 §4).
 */
export function givenAs<T = unknown>(ps: PointsServed, point: string, asked: string | undefined, value: unknown): T {
  const offered = ps.offered[point];
  const major = asked === undefined ? null : majorOf(asked);
  if (offered === undefined || major === null) return value as T;
  const newest = versionParts(offered).major;
  if (major >= newest) return value as T;
  const steps = stepsOf(ps.translations, point, major, newest, 'given').reverse();
  return steps.reduce<unknown>((v, fn) => fn(v as never), value) as T;
}

/**
 * The points a manifest names as the newest reads them (0434 §5, a point split): those it names, and, for each point it
 * names in an older major, the points each step from that major up to the newest says its members left for (`names`),
 * at the versions the steps say, where it does not name them itself. What the host and the page gate a member by, so
 * that a component built against the older major is given what it was given then.
 */
export function namedAs(ps: PointsServed, named: { readonly [point: string]: string }): { [point: string]: string } {
  const out: { [point: string]: string } = { ...named };
  for (const [point, asked] of Object.entries(named)) {
    const offered = ps.offered[point];
    const major = majorOf(asked);
    if (offered === undefined || major === null) continue;
    for (let m = major; m < versionParts(offered).major; m++) {
      for (const t of ps.translations) {
        if (t.point !== point || t.from !== m || !t.names) continue;
        for (const [p, v] of Object.entries(t.names)) if (!(p in out)) out[p] = v;
      }
    }
  }
  return out;
}

/** A value in a point's older major, wrapped into the newest's contract through each step's `contributed`. */
function contributedUp(ps: PointsServed, point: string, from: number, value: unknown): unknown {
  const newest = versionParts(ps.offered[point]!).major;
  return stepsOf(ps.translations, point, from, newest, 'contributed').reduce<unknown>((v, fn) => fn(v as never), value);
}

const upgraded = new WeakMap<Contribution, Contribution>();

/**
 * A component's contribution as the broker reads it (0434 §4): one written for an older major of a point served here
 * is wrapped into the newest's contract, its token the newest's (one made from its component's context, `opened`, made
 * so and then wrapped); any other as it is (the newest's, a component's own point's, or a major not served, which its
 * reader passes over as before). The same object for the same contribution, so that what is made from it is made once.
 */
export function contributionAsNewest<T = unknown>(ps: PointsServed, c: Contribution<T>): Contribution<T> {
  const offered = ps.offered[c.point.id];
  if (offered === undefined) return c;
  const newest = versionParts(offered).major;
  if (c.point.version >= newest || !(ps.served[c.point.id] ?? []).some((v) => versionParts(v).major === c.point.version)) return c;
  const had = upgraded.get(c as Contribution);
  if (had) return had as Contribution<T>;
  const from = c.point.version;
  const point = Object.freeze({ id: c.point.id, version: newest });
  const made: Contribution<T> = c.opened
    ? { point, contribution: undefined as T, opened: (ctx: never) => contributedUp(ps, c.point.id, from, c.opened!(ctx)) as T }
    : { point, contribution: contributedUp(ps, c.point.id, from, c.contribution) as T };
  upgraded.set(c as Contribution, made as Contribution);
  return made;
}

/** A half's contributions as the broker reads them (contributionAsNewest, each). */
export const contributionsAsNewest = (ps: PointsServed, list: readonly Contribution[] | undefined): Contribution[] => (list ?? []).map((c) => contributionAsNewest(ps, c));

/**
 * What is wrong with what is served (0434 §2, §4), each in words; none where every older major served is one below its
 * point's newest, at a version, and has its steps up to the newest, and every step is of a point and major served.
 */
export function servedProblems(ps: PointsServed): string[] {
  const problems: string[] = [];
  for (const [point, versions] of Object.entries(ps.served)) {
    const offered = ps.offered[point];
    if (offered === undefined) {
      problems.push(`${point} is served at ${versions.join(', ')}, but no kit offers it (POINTS)`);
      continue;
    }
    const newest = versionParts(offered).major;
    const majors = new Set<number>();
    for (const v of versions) {
      const m = majorOf(v);
      if (m === null) {
        problems.push(`${point} is served at "${v}", which is not a version (major.minor)`);
        continue;
      }
      if (m >= newest) problems.push(`${point} ${v} is served (SERVED), but ${point}'s newest is ${offered}: SERVED holds older majors alone`);
      if (majors.has(m)) problems.push(`${point} is served twice at major ${m} (SERVED holds each major once, at its last minor)`);
      majors.add(m);
      // A step of the kind its point is (given, contributed, or both) for each major up to the newest: what kind is
      // asked is known only as the host gives or reads it, which says what is missing then.
      for (let k = m; k < newest; k++) {
        if (!ps.translations.some((t) => t.point === point && t.from === k)) problems.push(`${point} ${v} is served, but there is no translation from ${point} ${k} to ${k + 1} (its kit's TRANSLATIONS)`);
      }
    }
  }
  for (const t of ps.translations) {
    const offered = ps.offered[t.point];
    if (offered === undefined) problems.push(`a translation of ${t.point} (from ${t.from}) is of no point a kit offers`);
    else if (t.from >= versionParts(offered).major) problems.push(`a translation of ${t.point} goes from ${t.from}, which is not older than its newest, ${offered}`);
    else if (!Object.entries(ps.served).some(([p, vs]) => p === t.point && vs.some((v) => (majorOf(v) ?? Infinity) <= t.from))) problems.push(`a translation of ${t.point} goes from ${t.from}, which no major served (SERVED) needs`);
    // The points a split left members to: each one a kit offers.
    for (const p of Object.keys(t.names ?? {})) if (!(p in ps.offered)) problems.push(`a translation of ${t.point} (from ${t.from}) names ${p}, which no kit offers (POINTS)`);
  }
  return [...new Set(problems)];
}

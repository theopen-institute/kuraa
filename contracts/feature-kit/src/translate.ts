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
//
// A point split into points of its own whole (0434 §5: `shell.providers` into one point per provider) is *retired*: no
// kit offers it (`POINTS`), its last major is still served (`SERVED`), and its last step (`retirement`) names the points
// its members went into (`names`, as a split's step does) and makes an old contribution to it into contributions to
// those (`split`), each then read as any contribution to them is. A point split in part (0434 §5: `shell.tabs` 2 without
// a document's surface, now `shell.document-surface`'s) has an ordinary step that does the same for the contributions
// that left (`split` beside `contributed`): an old contribution either moves whole to the points it names, or stays and
// is wrapped up as any other.
import type { Contribution, ContributionPoint } from './extensions.js';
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
  /**
   * A retired point's last step (`retirement`): a contribution to its last major made into contributions to the points
   * it went into (`names`). On an ordinary step (a point split in part, 0434 §5): the contributions to the older major
   * that the next one no longer takes, each made into contributions to the points they went into, in its place (none:
   * it stays, and goes on through `contributed`).
   */
  readonly split?: (older: Old) => readonly Contribution[];
}

/** Any step, whatever its types: what a kit's list (`TRANSLATIONS`) holds. */
export type AnyTranslation = {
  readonly point: string;
  readonly from: number;
  readonly given?: (newer: never) => unknown;
  readonly contributed?: (older: never) => unknown;
  readonly names?: { readonly [point: string]: PointVersion };
  readonly split?: (older: never) => readonly Contribution[];
};

/**
 * A step of a point's translation, its types checked against its two majors' declarations:
 * `translation<Tab2, Tab>('shell.tabs', 1, { given: (t) => ({ … }), contributed: (old) => ({ …old, frame: 'plain' }) })`.
 */
export function translation<New, Old>(point: string, from: number, o: { given?: (newer: New) => Old; contributed?: (older: Old) => New; names?: { readonly [point: string]: PointVersion }; split?: (older: Old) => readonly Contribution[] }): PointTranslation<New, Old> {
  if (!Number.isInteger(from) || from < 1) throw new Error(`A translation of ${point} goes from a major, a whole number from 1 (not ${from}).`);
  if (!o.given && !o.contributed) throw new Error(`The translation of ${point} ${from} → ${from + 1} says neither what is given (given) nor what is contributed (contributed).`);
  // A point split in part (0434 §5): what stays is wrapped up (contributed), what left goes to the points it names.
  if (o.split && (!o.contributed || !o.names)) throw new Error(`The translation of ${point} ${from} → ${from + 1} moves contributions to other points (split), but does not say how those that stay are wrapped (contributed) or which points the rest went into (names).`);
  return Object.freeze({ point, from, ...o });
}

/**
 * The last step of a retired point (0434 §5): a point split into points of its own, which no kit offers any more, its
 * last major (`from`) still served. `into`, the points its members went into (the step's `names`, each at its token's
 * major, `.0`: a manifest naming the retired point is taken to name them, namedAs); `split`, an old provider's
 * contribution made into contributions to them, each written for the major of its token (the newest's now; wrapped up through their
 * own steps once they have newer ones), none for what it does not give:
 * `retirement<ShellProviders>('shell.providers', 1, [SHELL_CITING, …], (old) => old.citing ? [contribute(SHELL_CITING, …)] : [])`.
 * A provider contract alone: a retired point gives nothing (a context, a service) to translate down to.
 */
export function retirement<Old>(point: string, from: number, into: readonly ContributionPoint[], split: (older: Old) => readonly Contribution[]): PointTranslation<never, Old> {
  if (!Number.isInteger(from) || from < 1) throw new Error(`A translation of ${point} goes from a major, a whole number from 1 (not ${from}).`);
  if (!into.length) throw new Error(`The retirement of ${point} ${from} names no point its members went into (into).`);
  const names = Object.freeze(Object.fromEntries(into.map((p) => [p.id, `${p.version}.0` as PointVersion])));
  return Object.freeze({ point, from, names, split });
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

/**
 * Whether what a manifest names of a point (`asked`, `major.minor`; undefined: it names none) is served here (1000 K6):
 * the version serving it (`servedBy`), or null. The one question asked wherever the host gives a point (a core service)
 * or takes one (the contributions to the core's points, a run provider, a notice listener). A point the table does not
 * hold is not one it judges: served as asked, as `givenAs` gives it as it is. `newerMinor`: a newer minor of a major
 * served is taken as served, as a service's members added within a major are looked for by their `@since`; a newer
 * major, or an older one no longer served, is not.
 */
export function servedHere(ps: PointsServed, point: string, asked: string | undefined, o: { newerMinor?: boolean } = {}): string | null {
  if (asked === undefined) return null;
  const offered = ps.offered[point];
  const served = ps.served[point];
  if (offered === undefined && served === undefined) return asked;
  const found = servedBy(offered, served, asked);
  if (found || !o.newerMinor) return found;
  const major = majorOf(asked);
  return major === null ? null : servedBy(offered, served, `${major}.0`);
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
 * that a component built against the older major is given what it was given then. A retired point's manifest names, the same way, the
 * points its retirement names (0434 §5: `shell.providers` 1.0 names `shell.citing`, …).
 */
export function namedAs(ps: PointsServed, named: { readonly [point: string]: string }): { [point: string]: string } {
  const out: { [point: string]: string } = { ...named };
  for (const [point, asked] of Object.entries(named)) {
    const offered = ps.offered[point];
    const major = majorOf(asked);
    // A retired point (0434 §5): its steps up to its last, whose `names` are the points it went into.
    const last = offered === undefined ? retiredStep(ps, point)?.from : versionParts(offered).major - 1;
    if (last === undefined || major === null) continue;
    for (let m = major; m <= last; m++) {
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
const splitUp = new WeakMap<Contribution, readonly Contribution[]>();
const movedUp = new WeakMap<Contribution, readonly Contribution[] | null>();

/** A retirement (`retirement`): a step that splits and wraps nothing up (an ordinary step that splits wraps up the rest). */
const isRetirement = (t: AnyTranslation): boolean => t.split !== undefined && !t.contributed && !t.given;

/** A retired point's last step (0434 §5): one served (`SERVED`) that no kit offers, its step a `retirement`. */
const retiredStep = (ps: PointsServed, point: string): AnyTranslation | undefined =>
  ps.offered[point] === undefined && point in ps.served ? ps.translations.find((t) => t.point === point && isRetirement(t)) : undefined;

/**
 * The points a retired point went into (0434 §5), or null where it is not one: a manifest naming it (`shell.providers`
 * 1.0) names these too, so that its contributions, read as theirs, are used.
 */
export function retiredInto(ps: PointsServed, point: string): readonly string[] | null {
  const names = retiredStep(ps, point)?.names;
  return names ? Object.keys(names) : null;
}

/**
 * A contribution to a retired point, as the brokers of the points it went into read it (0434 §5): wrapped up to its
 * last major through each `contributed`, then `split` into contributions to those points, each as `contributionAsNewest`
 * makes it; the same list for the same contribution. One made from its component's context (`opened`) is passed over,
 * as one to a point no kit offers was: a retired point's members were the page's, which takes none.
 */
function splitAsNewest(ps: PointsServed, step: AnyTranslation, c: Contribution): readonly Contribution[] {
  const had = splitUp.get(c);
  if (had) return had;
  const majors = (ps.served[c.point.id] ?? []).map((v) => versionParts(v).major);
  let made: readonly Contribution[] = [];
  if (!c.opened && c.point.version <= step.from && majors.includes(c.point.version)) {
    const last = stepsOf(ps.translations, c.point.id, c.point.version, step.from, 'contributed').reduce<unknown>((v, fn) => fn(v as never), c.contribution);
    made = Object.freeze(step.split!(last as never).map((x) => contributionAsNewest(ps, x)));
  }
  splitUp.set(c, made);
  return made;
}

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

/**
 * A contribution to an older major of a point split in part (0434 §5: `shell.tabs` 1's document surfaces), as the
 * brokers of the points it went into read it: wrapped up step by step, and at the first step whose `split` takes it,
 * made into contributions to those points, each as `contributionAsNewest` makes it; null where no step takes it (it
 * stays the point's, contributionAsNewest's). The same list for the same contribution. One made from its component's
 * context (`opened`) is not looked into, as what it is is known only once made: it stays.
 */
function movedAsNewest(ps: PointsServed, c: Contribution): readonly Contribution[] | null {
  if (movedUp.has(c)) return movedUp.get(c)!;
  const offered = ps.offered[c.point.id];
  let made: readonly Contribution[] | null = null;
  const from = c.point.version;
  if (offered !== undefined && !c.opened && (ps.served[c.point.id] ?? []).some((v) => versionParts(v).major === from)) {
    const newest = versionParts(offered).major;
    // Only where a step on the way splits: else no step is asked twice.
    if (ps.translations.some((t) => t.point === c.point.id && t.split && t.from >= from && t.from < newest)) {
      let value: unknown = c.contribution;
      for (let m = from; m < newest && made === null; m++) {
        const step = ps.translations.find((t) => t.point === c.point.id && t.from === m && t.contributed);
        const moved = step?.split?.(value as never) ?? [];
        if (moved.length) made = Object.freeze(moved.map((x) => contributionAsNewest(ps, x)));
        else value = stepsOf(ps.translations, c.point.id, m, m + 1, 'contributed')[0]!(value as never);
      }
    }
  }
  movedUp.set(c, made);
  return made;
}

/**
 * A half's contributions as the brokers read them: each as contributionAsNewest makes it, one to a retired point
 * (0434 §5) as the contributions to the points it went into, and one to an older major of a point split in part that
 * the newest no longer takes as the contributions to the points it went into (movedAsNewest).
 */
export const contributionsAsNewest = (ps: PointsServed, list: readonly Contribution[] | undefined): Contribution[] =>
  (list ?? []).flatMap((c) => {
    const step = retiredStep(ps, c.point.id);
    return step ? splitAsNewest(ps, step, c) : (movedAsNewest(ps, c) ?? [contributionAsNewest(ps, c)]);
  });

/**
 * What is wrong with what is served (0434 §2, §4), each in words; none where every older major served is one below its
 * point's newest, at a version, and has its steps up to the newest, and every step is of a point and major served.
 */
export function servedProblems(ps: PointsServed): string[] {
  const problems: string[] = [];
  for (const [point, versions] of Object.entries(ps.served)) {
    const offered = ps.offered[point];
    const retired = retiredStep(ps, point);
    if (offered === undefined && !retired) {
      problems.push(`${point} is served at ${versions.join(', ')}, but no kit offers it (POINTS), and no retirement says which points it went into (its kit's TRANSLATIONS)`);
      continue;
    }
    if (retired) {
      // A retired point (0434 §5): its last step from its last major served, each older one stepped up to it (each
      // point it went into one a kit offers: its `names`, below).
      if (!versions.some((v) => majorOf(v) === retired.from)) problems.push(`${point} retires from ${retired.from}, which is not a major served (SERVED: ${versions.join(', ')})`);
      for (const v of versions) {
        const m = majorOf(v);
        if (m === null) problems.push(`${point} is served at "${v}", which is not a version (major.minor)`);
        else if (m > retired.from) problems.push(`${point} ${v} is served, but ${point} retires from ${retired.from}`);
        else for (let k = m; k < retired.from; k++) if (!ps.translations.some((t) => t.point === point && t.from === k && t.contributed)) problems.push(`${point} ${v} is served, but there is no translation from ${point} ${k} to ${k + 1} (its kit's TRANSLATIONS)`);
      }
      continue;
    }
    const newest = versionParts(offered!).major;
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
    if (offered !== undefined && isRetirement(t)) problems.push(`${t.point} is retired (from ${t.from}), but a kit still offers it (POINTS)`);
    else if (offered === undefined && retiredStep(ps, t.point)) {
      if (isRetirement(t) && retiredStep(ps, t.point) !== t) problems.push(`${t.point} is retired twice (its kit's TRANSLATIONS)`);
    } else if (offered === undefined) problems.push(`a translation of ${t.point} (from ${t.from}) is of no point a kit offers`);
    else if (t.from >= versionParts(offered).major) problems.push(`a translation of ${t.point} goes from ${t.from}, which is not older than its newest, ${offered}`);
    else if (!Object.entries(ps.served).some(([p, vs]) => p === t.point && vs.some((v) => (majorOf(v) ?? Infinity) <= t.from))) problems.push(`a translation of ${t.point} goes from ${t.from}, which no major served (SERVED) needs`);
    // The points a split left members to: each one a kit offers.
    for (const p of Object.keys(t.names ?? {})) if (!(p in ps.offered)) problems.push(`a translation of ${t.point} (from ${t.from}) names ${p}, which no kit offers (POINTS)`);
  }
  return [...new Set(problems)];
}

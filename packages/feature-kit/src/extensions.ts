// Components' own extension points (docs/decisions/0146-components-own-extension-points.md):
// a component offers points of its own, which other components contribute to,
// as the core offers hooks. What both halves share: the tokens, the checks, and
// how the contributions to a point are found and guarded. Plain data and
// functions: no Node, no DOM.
//
//   the component that offers a point    makes its token (extensionPoint), in its
//                                        package's /contract entry, and its manifest
//                                        says it in `provides` (0403); reads
//                                        `contributions(point)`
//   a component that builds on it         lists `contribute(point, …)` in `contributes`,
//                                        and its manifest names the point in `uses`
//
// A contribution is used only while both components are in use. Building on is
// soft: with the offering component off, a contribution is simply not asked for.
// A manifest's `requires` is for a component that is nothing without another's point.

/**
 * An extension point: its id (the offering component's id, a dot, a name:
 * `files.rows`) and its version, carrying the type of what is contributed to
 * it. Made with extensionPoint(); compared by id and version, never by identity.
 */
export interface ExtensionPoint<T = unknown> {
  readonly id: string;
  readonly version: number;
  /** Never set: it carries the contributions' type. */
  readonly contribution?: T;
}

/**
 * A point's id: the offering component's id (FEATURE_ID: 'files', or one from elsewhere, 'acme.wordcloud'), a dot,
 * and a name of letters, digits and dashes: 'files.rows', 'acme.wordcloud.shapes'. Its component's is all before the
 * last dot.
 */
export const POINT_ID = /^([a-z][a-z0-9-]{0,40}(?:\.[a-z][a-z0-9-]{0,40})?)\.([a-z][a-zA-Z0-9-]{0,40})$/;

/** A point's token, for its /contract entry: `extensionPoint<RowExtension>('files.rows', 1)`. */
export function extensionPoint<T>(id: string, version: number): ExtensionPoint<T> {
  if (!POINT_ID.test(id)) throw new Error(`"${id}" is not an extension point's id: its component's id, a dot, and a name (files.rows).`);
  if (!Number.isInteger(version) || version < 1) throw new Error(`The extension point ${id} needs a version, a whole number from 1.`);
  return Object.freeze({ id, version });
}

/** What a component brings to another's point: the point it was written for, and what it gives. */
export interface Contribution<T = unknown> {
  readonly point: ExtensionPoint<T>;
  /** What it gives (absent for one made from its component's context: `opened`). */
  readonly contribution: T;
  /**
   * What it gives, made from its own component's context where that is open (contributeOpened): a host half's, made
   * once for each workspace it is open for. @since 2.12
   */
  readonly opened?: (ctx: never) => T;
}

/** A contribution, its type checked against the point's: `contribute(ROWS, { drop })`. */
export function contribute<T>(point: ExtensionPoint<T>, contribution: T): Contribution<T> {
  return { point, contribution };
}

/**
 * A host half's contribution made from its own context (`WorkspaceContext`), for what it gives that reads the workspace
 * as the component does (its files, its companions, its settings): `contributeOpened(PROPERTIES, (ctx) => ({ … }))`.
 * Made once for each workspace the component is open for, when first asked for, and given up when it closes; not
 * asked for while it is not open. A page's halves have one context each and need none of this: on the page, such a
 * contribution is passed over. @since 2.12
 */
export function contributeOpened<T, C>(point: ExtensionPoint<T>, make: (ctx: C) => T): Contribution<T> {
  return { point, contribution: undefined as T, opened: make as (ctx: never) => T };
}

/** A contribution as its point's component is given it: from which component, and what it gives. */
export interface Contributed<T> {
  /** The id of the component it is from. */
  from: string;
  value: T;
}

/** How a point is written down where only its name is wanted (Settings, FeatureStatus): `files.rows@1`. */
export const pointKey = (p: { id: string; version: number }): string => `${p.id}@${p.version}`;

/** The component a point's id names (`files` of `files.rows`, `acme.wordcloud` of `acme.wordcloud.shapes`). */
export const pointOwner = (id: string): string => id.slice(0, id.lastIndexOf('.'));

/** What a half of a component says of extension points. */
export interface Extending {
  id: string;
  provides?: readonly ExtensionPoint[];
  contributes?: readonly Contribution[];
}

const isPoint = (p: unknown): p is ExtensionPoint =>
  !!p && typeof p === 'object' && typeof (p as ExtensionPoint).id === 'string' && POINT_ID.test((p as ExtensionPoint).id) && Number.isInteger((p as ExtensionPoint).version) && (p as ExtensionPoint).version >= 1;

/** What is wrong with what a half says of extension points, in words; null if nothing. */
export function extendingProblem(f: Extending): string | null {
  if (f.provides !== undefined && !Array.isArray(f.provides)) return 'its `provides` is a list of extension points';
  const seen = new Set<string>();
  for (const p of f.provides ?? []) {
    if (!isPoint(p)) return 'it provides something that is not an extension point (make one with extensionPoint())';
    if (pointOwner(p.id) !== f.id) return `it provides ${p.id}, which is not under its own id (${f.id}.…)`;
    if (seen.has(pointKey(p))) return `it provides ${pointKey(p)} twice`;
    seen.add(pointKey(p));
  }
  if (f.contributes !== undefined && !Array.isArray(f.contributes)) return 'its `contributes` is a list of contributions';
  for (const c of f.contributes ?? []) {
    if (!c || typeof c !== 'object' || !isPoint(c.point)) return 'it contributes to something that is not an extension point (contribute(point, …))';
  }
  return null;
}

/** A loop among the components' `requires` (`a`, `b`, `a`), or null. A required component not here is no loop. */
export function requiresLoop(list: readonly { id: string; requires?: readonly string[] }[]): string[] | null {
  const by = new Map(list.map((f) => [f.id, f.requires ?? []]));
  const done = new Set<string>();
  const visit = (id: string, path: string[]): string[] | null => {
    if (path.includes(id)) return [...path.slice(path.indexOf(id)), id];
    if (done.has(id)) return null;
    for (const r of by.get(id) ?? []) {
      const loop = visit(r, [...path, id]);
      if (loop) return loop;
    }
    done.add(id);
    return null;
  };
  for (const f of list) {
    const loop = visit(f.id, []);
    if (loop) return loop;
  }
  return null;
}

/**
 * Whether a component is in use, given whether each is on by itself
 * (`onAlone`) and what each requires: on, and every component it requires in
 * use, all the way down. A required component that is not here is not in use.
 */
export function inUseWith(id: string, onAlone: (id: string) => boolean, requiresOf: (id: string) => readonly string[] | undefined, seen: ReadonlySet<string> = new Set()): boolean {
  if (seen.has(id) || !onAlone(id)) return false;
  const next = new Set(seen).add(id);
  return (requiresOf(id) ?? []).every((r) => inUseWith(r, onAlone, requiresOf, next));
}

/**
 * A contribution made safe for its point's component: each function in it
 * (itself, or one of its own fields) wrapped, so that one that throws or
 * rejects is reported (`failed`) and taken as having said nothing
 * (undefined). A component built on another cannot break it.
 */
export function guarded<T>(value: T, failed: (e: unknown) => void): T {
  const wrap = (fn: (...a: unknown[]) => unknown, self: unknown) => (...args: unknown[]) => {
    try {
      const r = fn.apply(self, args);
      return r instanceof Promise ? r.catch((e: unknown) => (failed(e), undefined)) : r;
    } catch (e) {
      failed(e);
      return undefined;
    }
  };
  if (typeof value === 'function') return wrap(value as (...a: unknown[]) => unknown, undefined) as T;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = typeof v === 'function' ? wrap(v as (...a: unknown[]) => unknown, value) : v;
  return out as T;
}

/**
 * The contributions to a point, for the component asking (`asker`, which must
 * offer it): those of the components in use (`inUse`, in their order) written
 * for this point and version, each guarded, its failures reported with the id
 * of the component it is from.
 */
export function contributionsTo<T>(
  asker: Extending,
  point: ExtensionPoint<T>,
  inUse: readonly Extending[],
  failed: (from: string, e: unknown) => void,
  /** One made from its component's context (contributeOpened): made, or as made before; undefined where it is not open. Unsaid: passed over. */
  opened?: (from: string, make: (ctx: never) => unknown) => unknown,
): Contributed<T>[] {
  if (!(asker.provides ?? []).some((p) => p.id === point.id && p.version === point.version)) {
    throw new Error(`${asker.id} asks for the contributions to ${pointKey(point)}, which it does not offer (provides).`);
  }
  const out: Contributed<T>[] = [];
  for (const f of inUse) {
    for (const c of f.contributes ?? []) {
      if (c.point.id !== point.id || c.point.version !== point.version) continue;
      let value: T | undefined = c.contribution as T;
      if (c.opened) {
        try {
          value = opened ? (opened(f.id, c.opened) as T | undefined) : undefined;
        } catch (e) {
          failed(f.id, e);
          value = undefined;
        }
        if (value === undefined) continue;
      }
      out.push({ from: f.id, value: guarded(value, (e) => failed(f.id, e)) });
    }
  }
  return out;
}

/** Why a contribution is not used, whichever components are on: its point is offered by none here, or not in its version. */
export interface PassedOver {
  /** The component whose contribution it is. */
  from: string;
  point: string;
  version: number;
  /** The versions of the point the component offering it has; none: no component here offers it. */
  offered: number[];
}

/** The contributions no component here could use (Settings says why), from every half loaded, on or off. */
export function passedOver(halves: readonly Extending[]): PassedOver[] {
  const offered = new Map<string, number[]>();
  for (const f of halves) for (const p of f.provides ?? []) offered.set(p.id, [...(offered.get(p.id) ?? []), p.version]);
  const out: PassedOver[] = [];
  for (const f of halves) {
    for (const c of f.contributes ?? []) {
      const versions = offered.get(c.point.id) ?? [];
      if (!versions.includes(c.point.version)) out.push({ from: f.id, point: c.point.id, version: c.point.version, offered: [...new Set(versions)].sort((a, b) => a - b) });
    }
  }
  return out;
}

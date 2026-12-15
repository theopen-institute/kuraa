// A core route's definition (0831 R10e): a workspace's host answers it and its page asks it from the one object, as a
// feature's routes are (feature-kit's `RouteDef`, 0417 §8); a hub's own (/hub/api/: its list, its people, its device,
// your servers) the same way, by the hub and its page. Its method and its path (under /api/ or /hub/api/, some segments
// `:params`, each with the pattern the host takes for it); what its query and its body are, and what it answers, said
// by their types (`wire<T>()`): the host checks what it is sent by schemas of its own, which the typechecker holds to
// take what the definition says is sent; or bytes, as they are (`BYTES`), which the page reads from the response.
import { BYTES, pathWith, type InputOptional, type Method, type ParamsOf, type RouteDef, type RouteInput, type RouteReply, type Shape, type StandardSchemaV1 } from '@kuraa-writer/feature-kit';

export { BYTES };

/** What passes on the wire, said by its type alone: the host checks it as it reads it, the page takes it as it is. */
export type Wire<T> = StandardSchemaV1<T, T>;

const AS_IT_IS: StandardSchemaV1 = Object.freeze({
  '~standard': Object.freeze({ version: 1 as const, vendor: 'kuraa-core', validate: (value: unknown) => ({ value }) }),
});

/** A query, a body or a reply of type T (0831 R10e). */
export function wire<T>(): Wire<T> {
  return AS_IT_IS as Wire<T>;
}

/** What a core route is asked by: a feature's route's methods, and PUT, by which a hub's settings are given whole (0831 L8). */
export type CoreMethod = Method | 'PUT';

/** A core route, defined once: the host serves it, the page asks it. As a feature's route is (`RouteDef`), its method aside. */
export interface CoreRoute<
  M extends CoreMethod = CoreMethod,
  P extends string = string,
  Q extends StandardSchemaV1 | undefined = StandardSchemaV1 | undefined,
  B extends Shape | undefined = Shape | undefined,
  R extends Shape | undefined = Shape | undefined,
> {
  readonly method: M;
  /** Under /api/ or /hub/api/: words joined by `/`, some of them `:params`. */
  readonly path: P;
  /** What its query says, each value text. */
  readonly query?: Q;
  /** Its body: JSON of a type (`wire`), or BYTES. None for GET. */
  readonly body?: B;
  /** Its reply: JSON of a type, or BYTES. None: it answers with nothing. */
  readonly reply?: R;
  /** The pattern of one segment each `:param` is, as the host takes it (a regular expression's source); none, any segment. */
  readonly params?: { readonly [K in keyof ParamsOf<P>]?: string };
}

/** A core route as feature-kit's types read a route's (they read no method): what the page gives it and has back. */
type AsRoute<D extends CoreRoute> =
  D extends CoreRoute<CoreMethod, infer P, infer Q extends StandardSchemaV1 | undefined, infer B extends Shape | undefined, infer R extends Shape | undefined> ? RouteDef<Method, P, Q, B, R> : never;
/** What the page gives a core route: its params, query and body where it has them, and a signal. */
export type CoreInput<D extends CoreRoute> = RouteInput<AsRoute<D>>;
/** Whether a core route may be asked with nothing given. */
export type CoreInputOptional<D extends CoreRoute> = InputOptional<AsRoute<D>>;
/** What the page has back from a core route. */
export type CoreReply<D extends CoreRoute> = RouteReply<AsRoute<D>>;

/** Where a core route's path begins: a workspace's host's API, or a hub's own. */
const ROOT = /^\/(?:hub\/)?api\//;

/** A segment of a core route's path: a word, or a `:param`. */
const SEGMENT = /^(?::[A-Za-z_][A-Za-z0-9_]*|[A-Za-z0-9][A-Za-z0-9._~-]*)$/;

/** A core route's definition, as it is given: its types go with it to the host and the page. */
export function coreRoute<
  const M extends CoreMethod,
  const P extends string,
  Q extends StandardSchemaV1 | undefined = undefined,
  B extends Shape | undefined = undefined,
  R extends Shape | undefined = undefined,
>(d: { method: M; path: P; params?: { [K in keyof ParamsOf<P>]?: string }; query?: Q; body?: B; reply?: R }): CoreRoute<M, P, Q, B, R> {
  const root = ROOT.exec(d.path)?.[0];
  if (!root || !d.path.slice(root.length).split('/').every((s) => SEGMENT.test(s))) throw new Error(`A core route's path is /api/ or /hub/api/ and words and :params joined by /, not "${d.path}"`);
  if (d.method === 'GET' && d.body) throw new Error(`GET ${d.path} takes no body`);
  return Object.freeze({ ...d }) as CoreRoute<M, P, Q, B, R>;
}

/** A path's `:params` in the order they come. */
export function paramNames(path: string): string[] {
  return path.split('/').filter((s) => s.startsWith(':')).map((s) => s.slice(1));
}

/**
 * The path a host matches a route by: the path itself where it has no `:params`; else a pattern, each param a group
 * of its pattern (any segment where it says none), in the order they come.
 */
export function matcherOf(def: Pick<CoreRoute, 'path' | 'params'>): string | RegExp {
  if (!def.path.includes('/:')) return def.path;
  const patterns = (def.params ?? {}) as Record<string, string | undefined>;
  const source = def.path
    .split('/')
    .map((s) => (s.startsWith(':') ? `(${patterns[s.slice(1)] ?? '[^/]+'})` : s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    .join('\\/');
  return new RegExp(`^${source}$`);
}

/** A query as the page sends a core route's: each value as text, encoded as a URI's component; none for undefined. */
export function coreQuery(query: unknown): string {
  if (!query || typeof query !== 'object') return '';
  const parts: string[] = [];
  for (const [k, v] of Object.entries(query as Record<string, unknown>)) {
    if (v === undefined || v === null) continue;
    parts.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  }
  return parts.length ? `?${parts.join('&')}` : '';
}

/** Where a page asks a core route: its path, its params filled in, and its query. */
export function addressOf(def: Pick<CoreRoute, 'path'>, input: { params?: Readonly<Record<string, string>> | undefined; query?: unknown }): string {
  return pathWith(def.path, input.params) + coreQuery(input.query);
}

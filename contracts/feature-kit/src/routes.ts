// A feature's routes, typed from one definition (0417 §8): what its host part serves and its page asks, the same
// object on both sides. A query, a body and a reply are each a schema in any validator that speaks Standard Schema
// (zod, valibot, arktype: https://standardschema.dev), or bytes; a reply may stream too, chunk by chunk, each as its
// schema says (`streamOf`, 0907); a path may have `:params`; every handler has a `signal`; and a route fails one way,
// thrown as `routeError(code, message)`, sent as the core's routes send theirs, `{ error, code, kind? }` (1000 K7), and
// caught on the page as a RouteError.

// -------------------------------------------------------------------------------------------------------------------
// Standard Schema, v1: its interface as the spec gives it, copied (as the spec asks of libraries that accept schemas)
// so that no validator is a dependency of the contract.

/** A validator that speaks Standard Schema (zod 4, valibot, arktype). */
export interface StandardSchemaV1<Input = unknown, Output = Input> {
  readonly '~standard': StandardSchemaV1.Props<Input, Output>;
}

// eslint-disable-next-line @typescript-eslint/no-namespace
export declare namespace StandardSchemaV1 {
  export interface Props<Input = unknown, Output = Input> {
    readonly version: 1;
    readonly vendor: string;
    readonly validate: (value: unknown) => Result<Output> | Promise<Result<Output>>;
    readonly types?: Types<Input, Output> | undefined;
  }
  export type Result<Output> = SuccessResult<Output> | FailureResult;
  export interface SuccessResult<Output> {
    readonly value: Output;
    readonly issues?: undefined;
  }
  export interface FailureResult {
    readonly issues: ReadonlyArray<Issue>;
  }
  export interface Issue {
    readonly message: string;
    readonly path?: ReadonlyArray<PropertyKey | PathSegment> | undefined;
  }
  export interface PathSegment {
    readonly key: PropertyKey;
  }
  export interface Types<Input = unknown, Output = Input> {
    readonly input: Input;
    readonly output: Output;
  }
  export type InferInput<S extends StandardSchemaV1> = NonNullable<S['~standard']['types']>['input'];
  export type InferOutput<S extends StandardSchemaV1> = NonNullable<S['~standard']['types']>['output'];
}

// -------------------------------------------------------------------------------------------------------------------
// One error shape.

/** What a route's failure is, by code, and the status it is sent with. */
export const ROUTE_ERRORS = {
  /** What was sent is not what the route takes. */
  'bad-request': 400,
  /** The person may not. */
  forbidden: 403,
  /** No such thing, or no such route. */
  'not-found': 404,
  /** Not now: it is off, it changed meanwhile, or it is under way. */
  conflict: 409,
  /** Too large to take. */
  'too-large': 413,
  /** It cannot be done as asked (a voice that will not say it). */
  unprocessable: 422,
  /** It went wrong. */
  failed: 500,
  /** What it needs is not here or not reached (a key not set, a device away). */
  unavailable: 503,
} as const;
export type RouteErrorCode = keyof typeof ROUTE_ERRORS;

/**
 * How a route's failure is sent (1000 K7): as the core's routes send theirs, its words (`error`), its code, and the kind
 * of what failed where the host knows one (`disk-full`, `permission`: the page has plain words for it). What else the host
 * says of it (`needIdentity`, an act needing your identity's key) beside them.
 */
export interface RouteFailure {
  error: string;
  code: RouteErrorCode;
  kind?: string;
}

/** A route's failure: thrown by a handler (`routeError`), and what the page catches. */
export class RouteError extends Error {
  override readonly name = 'RouteError';
  /** The status it was sent with. */
  readonly status: number;
  constructor(
    readonly code: RouteErrorCode,
    message: string,
    status?: number,
  ) {
    super(message);
    this.status = status ?? ROUTE_ERRORS[code] ?? 500;
  }
}

/** A failure to throw from a route's handler: sent as `{ error: message, code }`. */
export function routeError(code: RouteErrorCode, message: string): RouteError {
  return new RouteError(code, message);
}

/** The code of a status, for a failure that came without one (a host's own refusal). */
export function codeOfStatus(status: number): RouteErrorCode {
  for (const [code, s] of Object.entries(ROUTE_ERRORS)) if (s === status) return code as RouteErrorCode;
  return status >= 500 ? 'failed' : 'bad-request';
}

/** A code as sent, where it is one; else the status's. */
const codeOr = (code: unknown, status: number): RouteErrorCode => (typeof code === 'string' && code in ROUTE_ERRORS ? (code as RouteErrorCode) : codeOfStatus(status));

/**
 * A failure as the page has it, from a status and what came with it: the one shape (`{ error, code, kind? }`, 1000 K7),
 * a core route's (`{ error, kind? }`, its code the status's), or the body's `message`, else `fallback`.
 */
export function failureOf(status: number, body: unknown, fallback: string): RouteError {
  const b = body as { error?: unknown; code?: unknown; message?: unknown } | null;
  const e = b?.error;
  // TRANSITION(1000, until 0.39): a component's route's failure as hosts before 1000 K7 sent it, `{ error: { code,
  // message } }`, and as the server's web side still does (core/server's serverWeb.ts, to be moved to the one shape first).
  if (e && typeof e === 'object' && typeof (e as { message?: unknown }).message === 'string') {
    return new RouteError(codeOr((e as { code?: unknown }).code, status), (e as { message: string }).message, status);
  }
  const said = typeof e === 'string' ? e : typeof b?.message === 'string' ? b.message : fallback;
  return new RouteError(typeof e === 'string' ? codeOr(b?.code, status) : codeOfStatus(status), said, status);
}

// -------------------------------------------------------------------------------------------------------------------
// A route's definition.

/** Bytes, as a body or a reply: sent as they are, not as JSON. */
export const BYTES: { readonly bytes: true } = Object.freeze({ bytes: true });
export type Bytes = typeof BYTES;

/** What a body or a reply is: JSON, as a schema says, or bytes; a reply a stream of JSON chunks too (`streamOf`, 0907). */
export type Shape = StandardSchemaV1 | Bytes;

/** Whether a shape is BYTES. */
export const isBytes = (s: Shape | undefined): s is Bytes => !!s && (s as Partial<Bytes>).bytes === true;

/**
 * A reply that streams (0907): chunks of JSON, each as its schema says, sent as the handler gives them (an
 * `AsyncIterable`) and read on the page as they come (`for await (const c of await ctx.route(ASK, …))`). For what is
 * made bit by bit and read as it is made: a reply written as it is thought, a long task's progress.
 * @since kuraa.host 6.5
 */
export interface Stream<S extends StandardSchemaV1 = StandardSchemaV1> extends StandardSchemaV1<AsyncIterable<StandardSchemaV1.InferInput<S>>, AsyncIterable<StandardSchemaV1.InferOutput<S>>> {
  /** The schema each chunk is checked by, as it is sent. */
  readonly stream: S;
}

/**
 * A route's reply as a stream of chunks, each as `chunk` says (0907): `defineRoute({ …, reply: streamOf(z.object(…)) })`.
 * @since kuraa.host 6.5
 */
export function streamOf<S extends StandardSchemaV1>(chunk: S): Stream<S> {
  if (!isStandardSchema(chunk)) throw new Error('A stream\'s chunks are a schema that speaks Standard Schema');
  // A schema itself, of the whole reply: an AsyncIterable, each of its chunks checked by `chunk` as it comes. So a
  // route's definition takes it where it takes any reply's schema, and what a handler gives and the page has follow
  // from its types as for any other (`ReplyOut`, `ReplyIn`), the shape of every route unchanged.
  const standard: StandardSchemaV1.Props<AsyncIterable<StandardSchemaV1.InferInput<S>>, AsyncIterable<StandardSchemaV1.InferOutput<S>>> = {
    version: 1,
    vendor: 'kuraa',
    validate: (value) =>
      isAsyncIterable(value) ? { value: checkedEach(chunk, value) as AsyncIterable<StandardSchemaV1.InferOutput<S>> } : { issues: [{ message: 'A stream is an AsyncIterable of its chunks' }] },
  };
  return Object.freeze({ '~standard': Object.freeze(standard), stream: chunk });
}

/** Whether a value is an AsyncIterable. */
const isAsyncIterable = (v: unknown): v is AsyncIterable<unknown> => !!v && typeof (v as AsyncIterable<unknown>)[Symbol.asyncIterator] === 'function';

/** Each chunk checked by its schema as it comes; one not as it says fails the stream (`failed`, the feature's fault). */
async function* checkedEach(chunk: StandardSchemaV1, chunks: AsyncIterable<unknown>): AsyncGenerator<unknown> {
  for await (const c of chunks) yield await checked(chunk, c, 'reply');
}

/** Whether a reply is a stream (`streamOf`). @since kuraa.host 6.5 */
export const isStream = (s: Shape | undefined): s is Stream => !!s && isStandardSchema((s as Partial<Stream>).stream);

/**
 * How a stream is sent (0907): a line of JSON for each chunk (`{ chunk }`), then `{ end: true }`, or, where it fails on
 * the way, its failure in the one shape (`RouteFailure`). A stream that stops with neither was cut short.
 * @since kuraa.host 6.5
 */
export type StreamLine = { chunk: unknown } | { end: true } | RouteFailure;

/** A stream's media type: newline-delimited JSON, a `StreamLine` a line. @since kuraa.host 6.5 */
export const STREAM_TYPE = 'application/x-ndjson';

/** A reply of bytes, as a handler gives it: the data, its media type, the name it is saved by. */
export interface BytesReply {
  data: Uint8Array | AsyncIterable<Uint8Array>;
  /** Its media type (`application/pdf`). */
  type: string;
  /** The name it is saved by, if it has one. */
  name?: string;
  /** Only saved, never shown (a type the page does not show), by its name. */
  download?: boolean;
  /** Its size in bytes, where it is known before it is sent. */
  size?: number;
}

export type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

/** The `:params` of a path, by name. */
export type ParamsOf<P extends string> = P extends `${string}:${infer Name}/${infer Rest}`
  ? { [K in Name | keyof ParamsOf<Rest>]: string }
  : P extends `${string}:${infer Name}`
    ? { [K in Name]: string }
    : Record<never, never>;

/** A route, defined once: its host part serves it, its page asks it. */
export interface RouteDef<
  M extends Method = Method,
  P extends string = string,
  Q extends StandardSchemaV1 | undefined = StandardSchemaV1 | undefined,
  B extends Shape | undefined = Shape | undefined,
  R extends Shape | undefined = Shape | undefined,
> {
  readonly method: M;
  /** What follows /api/features/<id>/: words joined by `/`, some of them `:params` (`shapes/:name`). */
  readonly path: P;
  /** What its query says, each value text, checked as it comes. */
  readonly query?: Q;
  /** Its body, checked as it comes: a schema of JSON, or BYTES. None for GET. */
  readonly body?: B;
  /** Its reply: a schema of JSON, checked as it is sent; BYTES; or a stream of chunks (`streamOf`, 0907). None: it answers with nothing. */
  readonly reply?: R;
}

/** A segment of a route's path: a word, or a `:param`. */
const SEGMENT = /^(?::[A-Za-z_][A-Za-z0-9_]*|[A-Za-z0-9][A-Za-z0-9._~-]*)$/;

/** A route's definition, as it is given: its types go with it to both halves. */
export function defineRoute<
  const M extends Method,
  const P extends string,
  Q extends StandardSchemaV1 | undefined = undefined,
  B extends Shape | undefined = undefined,
  R extends Shape | undefined = undefined,
>(d: { method: M; path: P; query?: Q; body?: B; reply?: R }): RouteDef<M, P, Q, B, R> {
  if (!d.path.split('/').every((s) => SEGMENT.test(s))) throw new Error(`A route's path is words and :params joined by /, not "${d.path}"`);
  if (d.method === 'GET' && d.body) throw new Error(`GET ${d.path} takes no body`);
  if (isStream(d.body)) throw new Error(`${d.method} ${d.path}: a body is not a stream, only a reply`);
  return Object.freeze({ ...d }) as RouteDef<M, P, Q, B, R>;
}

/** What a query or a body is, once checked, as a handler has it. */
export type In<S> = S extends Bytes ? Uint8Array : S extends StandardSchemaV1 ? StandardSchemaV1.InferOutput<S> : undefined;
/** What a query or a body is, as the page gives it. */
export type Given<S> = S extends Bytes ? Uint8Array | Blob : S extends StandardSchemaV1 ? StandardSchemaV1.InferInput<S> : undefined;
/** What a reply is, as a handler gives it (for a stream, its schema's input: an AsyncIterable of chunks, 0907). */
export type ReplyOut<S> = S extends Bytes ? BytesReply : S extends StandardSchemaV1 ? StandardSchemaV1.InferInput<S> : void;
/**
 * What a reply is, as the page has it: for bytes, the response itself, to read as it comes; for a stream, its chunks as
 * they come (0907), the iteration failing with a RouteError where the stream does.
 */
export type ReplyIn<S> = S extends Bytes ? Response : S extends StandardSchemaV1 ? StandardSchemaV1.InferOutput<S> : void;

type ParamsOfDef<D> = D extends RouteDef<Method, infer P> ? ParamsOf<P> : never;
type QueryOfDef<D> = D extends RouteDef<Method, string, infer Q> ? Q : never;
type BodyOfDef<D> = D extends RouteDef<Method, string, StandardSchemaV1 | undefined, infer B> ? B : never;
type ReplyOfDef<D> = D extends RouteDef<Method, string, StandardSchemaV1 | undefined, Shape | undefined, infer R> ? R : never;

/** What the page gives `ctx.route` for a route: its params, query and body where it has them, and a signal. */
export type RouteInput<D extends RouteDef> = (keyof ParamsOfDef<D> extends never ? { params?: undefined } : { params: ParamsOfDef<D> }) &
  (QueryOfDef<D> extends StandardSchemaV1 ? { query: Given<QueryOfDef<D>> } : { query?: undefined }) &
  (BodyOfDef<D> extends Shape ? { body: Given<BodyOfDef<D>> } : { body?: undefined }) & { signal?: AbortSignal };

/** Whether `ctx.route` may be called with no input for a route (none of params, query or body). */
export type InputOptional<D extends RouteDef> = keyof ParamsOfDef<D> extends never ? (QueryOfDef<D> extends StandardSchemaV1 ? false : BodyOfDef<D> extends Shape ? false : true) : false;

/** What the page has back from `ctx.route` for a route. */
export type RouteReply<D extends RouteDef> = ReplyIn<ReplyOfDef<D>>;

/** What a handler gives back for a route. */
export type RouteAnswer<D extends RouteDef> = ReplyOut<ReplyOfDef<D>>;

/** What a handler is given for a route: its params, query and body, checked. */
export interface RouteArgs<D extends RouteDef> {
  params: ParamsOfDef<D>;
  query: In<QueryOfDef<D>>;
  body: In<BodyOfDef<D>>;
}

// -------------------------------------------------------------------------------------------------------------------
// What both halves do with a definition.

/** A value checked by a schema: its output, or a RouteError saying what is wrong (`what`: query, body, reply). */
export async function checked<S extends StandardSchemaV1>(schema: S, value: unknown, what: 'query' | 'body' | 'reply'): Promise<StandardSchemaV1.InferOutput<S>> {
  const r = await schema['~standard'].validate(value);
  if (!r.issues) return r.value as StandardSchemaV1.InferOutput<S>;
  // A reply not as its route says is the feature's fault, not the page's.
  throw new RouteError(what === 'reply' ? 'failed' : 'bad-request', `The ${what} is not as the route says (${issuesSaid(r.issues)})`);
}

/** A schema's issues in words, the first three, each with where it is (`codebook: Expected string`). */
export function issuesSaid(issues: ReadonlyArray<StandardSchemaV1.Issue>): string {
  return issues.slice(0, 3).map((i) => {
    const at = (i.path ?? []).map((k) => (typeof k === 'object' && k !== null ? String((k as StandardSchemaV1.PathSegment).key) : String(k))).join('.');
    return at ? `${at}: ${i.message}` : i.message;
  }).join('; ');
}

/** Whether a value is a schema that speaks Standard Schema (v1). */
export function isStandardSchema(v: unknown): v is StandardSchemaV1 {
  const s = (v as { '~standard'?: { version?: unknown; validate?: unknown } } | null)?.['~standard'];
  return !!s && s.version === 1 && typeof s.validate === 'function';
}

/** A path's `:params` filled in, each encoded. */
export function pathWith(path: string, params: Readonly<Record<string, string>> | undefined): string {
  return path
    .split('/')
    .map((s) => {
      if (!s.startsWith(':')) return s;
      const v = params?.[s.slice(1)];
      if (typeof v !== 'string' || !v) throw new Error(`${path} needs its ${s}`);
      return encodeURIComponent(v);
    })
    .join('/');
}

/** A path asked for, matched against a route's: its params, decoded; null where it is not that route's. */
export function matchPath(pattern: string, path: string): Record<string, string> | null {
  const want = pattern.split('/');
  const got = path.split('/');
  if (want.length !== got.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < want.length; i++) {
    const w = want[i]!;
    const g = got[i]!;
    if (!w.startsWith(':')) {
      if (w !== g) return null;
      continue;
    }
    if (!g) return null;
    try {
      params[w.slice(1)] = decodeURIComponent(g);
    } catch {
      return null;
    }
  }
  return params;
}

/** Whether two routes' paths could be the same path (a person part's and a workspace part's, on one method). */
export function pathsOverlap(a: string, b: string): boolean {
  const x = a.split('/');
  const y = b.split('/');
  return x.length === y.length && x.every((s, i) => s.startsWith(':') || y[i]!.startsWith(':') || s === y[i]);
}

/** A query as the page gives it, as the URL's: each value as text, none for undefined. */
export function queryString(query: unknown): string {
  if (!query || typeof query !== 'object') return '';
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(query as Record<string, unknown>)) {
    if (v === undefined || v === null) continue;
    for (const one of Array.isArray(v) ? v : [v]) q.append(k, String(one));
  }
  const s = q.toString();
  return s ? `?${s}` : '';
}

/** A query as the host reads it for a schema: each name's value, or its values where it is given more than once. */
export function queryObject(q: URLSearchParams): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  // Its names by iterating it, not keys(): Bare's URLSearchParams (bare-url, a phone's host) has no keys().
  for (const k of new Set(Array.from(q, ([name]) => name))) {
    const all = q.getAll(k);
    out[k] = all.length > 1 ? all : all[0]!;
  }
  return out;
}

/** The header a page says who asks in (`Person`, as JSON, URI-encoded): a body of bytes has no room for it. */
export const ASKED_BY = 'x-kuraa-by';

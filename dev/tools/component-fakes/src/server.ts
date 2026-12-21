// A server's part, faked (1001): its context as a server gives it (its folder, its options, the network as the test
// answers it, clocks on the test's time, where the web side is), its part made from it as a server makes one
// (`feature.server(ctx)`), and asked by its routes (`route`) and requests (`ask`) as a server would ask them: each body,
// query and reply checked by its schemas, who may ask a request checked first. What a server does beyond (its paths, its
// counts of tries, how many at once, the manifest's words for each point) is not done here: `startServer` in Kuraa's own
// tests does that.
import { matchPath, RouteError, SPEND, type Budget, type FeatureSettings, type StandardSchemaV1 } from '@kuraa-writer/feature-kit';
import { SERVER_WHO, type HostFeature, type ServerAsker, type ServerContext, type ServerPart, type ServerRoute } from '@kuraa-writer/host-kit';
import { budgetOf, clockOf, EVERY_MAY, refusal } from './base.js';

export interface FakeServerOptions {
  /** The folder it keeps its own in (`ctx.kept`): a test's own, made by it. Unsaid, the part may not ask for one. */
  kept?: string;
  /** Its options as whoever runs the server set them, its defaults among them (the fake reads no manifest). */
  options?: FeatureSettings;
  /** What its manifest's `may` says: every entry where unsaid. */
  may?: readonly string[];
  /** The network, as the test answers it: each request `fetch` lets through (none given: refused, as offline). */
  network?(url: URL, init?: RequestInit): Response | Promise<Response>;
  /** Where the server's web side is: none where unsaid. */
  address?: string | null;
  budget?: Budget;
}

/** What a test reads of, and does to, a fake server part. */
export interface FakeServer {
  /** The part as made (once it has been: `fakeServer` waits for one made later). */
  readonly part: ServerPart;
  readonly ctx: ServerContext;
  /** What it logged. */
  readonly logs: string[];
  /** The requests `fetch` let through to the test's network, in order. */
  readonly fetched: { url: string; init?: RequestInit }[];
  /** Its options changed by whoever runs the server: read as the part next reads them. */
  setOptions(options: FeatureSettings): void;
  /**
   * One of its routes asked, by its method and its path as the route names it (`hello/Ada`, under `/c/<id>/` on a
   * server): its answer, checked by its reply's schema, or the RouteError it threw (a body or query its schemas refuse
   * thrown as `bad-request`). `stream`: the body as it comes, for a route that takes it so.
   */
  route(method: string, path: string, o?: { query?: Record<string, string>; body?: unknown; stream?: AsyncIterable<Uint8Array> }): Promise<unknown>;
  /** One of its requests asked by `from` (anyone with no role and no account, where unsaid): its answer, or the refusal. */
  ask(kind: string, body?: unknown, from?: Partial<ServerAsker>): Promise<unknown>;
  /** The time moved on by `ms`: each round whose time comes run. */
  advance(ms: number): Promise<void>;
  /** Every clock struck now. */
  tick(): Promise<void>;
  /** The part closed, as the server stops: its clocks stopped, its context refusing after. */
  close(): Promise<void>;
}

/** A value checked by a Standard Schema, as a server checks a body, a query or a reply: its value, or `bad-request`. */
async function checked(schema: StandardSchemaV1 | undefined, value: unknown, what: string): Promise<unknown> {
  if (!schema) return value;
  const r = await schema['~standard'].validate(value);
  if (r.issues) throw new RouteError(what === 'reply' ? 'failed' : 'bad-request', `Not ${what === 'reply' ? 'a reply' : `a ${what}`} it takes: ${r.issues.map((i) => i.message).join('; ')}`);
  return r.value;
}

/** Whether someone may ask what `who` says (owner, admin, account, anyone), each taking in those before it. */
const mayAsk = (who: string, from: ServerAsker): boolean =>
  who === 'anyone' || from.role === 'owner' || (who === 'admin' && from.role === 'admin') || (who === 'account' && (from.account || from.role !== null));

/** A server's part of `feature`, made from a fake server context. */
export async function fakeServer(feature: HostFeature, o: FakeServerOptions = {}): Promise<FakeServer> {
  if (!feature.server) throw new Error(`${feature.id} has no part for a server ("server")`);
  const id = feature.id;
  const may = o.may ?? EVERY_MAY;
  const logs: string[] = [];
  const fetched: { url: string; init?: RequestInit }[] = [];
  const budget = budgetOf(o.budget ?? SPEND);
  const clock = clockOf(budget.budget, (m) => logs.push(m));
  let options = { ...o.options };
  let closed = false;
  const live = () => {
    if (closed) throw new Error('closed: no more work is taken');
  };
  const ctx: ServerContext = {
    id,
    log: (m) => void logs.push(m),
    get kept(): string {
      if (o.kept === undefined) throw new Error('the fake server was given no folder for it (kept)');
      return o.kept;
    },
    options: () => ({ ...options }),
    every: (r) => {
      live();
      return clock.every(r);
    },
    fetch: async (input, init) => {
      live();
      if (!may.includes('network')) throw refusal(id, 'network', 'reaches the network');
      const url = new URL(String(input));
      if (!o.network) throw new Error(`${url.host} not reached: the fake server is offline (give it a network)`);
      fetched.push({ url: url.href, ...(init ? { init } : {}) });
      return o.network(url, init);
    },
    address: o.address ?? null,
  };
  const part = (await feature.server(ctx)) ?? {};
  const routes: ServerRoute[] = part.routes ?? [];
  return {
    part,
    ctx,
    logs,
    fetched,
    setOptions: (next) => void (options = { ...next }),
    async route(method, path, a = {}) {
      live();
      const found = routes.map((r) => ({ r, params: r.def.method === method ? matchPath(r.def.path, path) : null })).find((x) => x.params);
      if (!found) throw new RouteError('not-found', `No route ${method} ${path}`);
      const { r, params } = found;
      if (r.stream && !a.stream) throw new RouteError('bad-request', 'A body taken as it comes is given as one (stream)');
      const query = await checked(r.def.query as StandardSchemaV1 | undefined, a.query ?? {}, 'query');
      const body = r.stream ? undefined : await checked(r.def.body as StandardSchemaV1 | undefined, a.body, 'body');
      const answer = await r.handle({ params: params as never, query: query as never, body: body as never, signal: new AbortController().signal, stream: a.stream ?? null } as never);
      return checked(r.def.reply as StandardSchemaV1 | undefined, answer, 'reply');
    },
    async ask(kind, body, from = {}) {
      live();
      const r = (part.requests ?? []).find((x) => x.kind === kind);
      if (!r) throw new Error(`no-such-request: ${id} answers no ${kind}`);
      if (!SERVER_WHO.includes(r.who)) throw new Error(`${kind} says no one who may ask it`);
      const asker: ServerAsker = { id: from.id ?? '0'.repeat(64), name: from.name ?? 'Test', role: from.role ?? null, account: from.account ?? false };
      if (!mayAsk(r.who, asker)) throw new Error(`${r.who === 'owner' ? 'not-owner' : r.who === 'admin' ? 'no-role' : 'no-account'}: ${kind} is for ${r.who === 'account' ? 'anyone with an account here' : `its ${r.who}`}`);
      const given = await checked(r.body, body, 'body');
      return checked(r.reply, await r.answer({ body: given, from: asker }), 'reply');
    },
    advance: (ms) => clock.advance(ms),
    tick: () => clock.tick(),
    async close() {
      if (closed) return;
      await part.close?.();
      clock.close();
      closed = true;
    },
  };
}

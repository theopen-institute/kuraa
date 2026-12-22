// `kuraa.server` (1001): a feature's part for a server, made once in a server's own process as it starts where whoever
// runs it has the feature on, and closed as it stops; the context it is given, which holds nothing of a workspace or a
// person. The host gives it only to a feature whose manifest names the point and says `"scope": "server"`; a person's
// server device, and every other host, makes none.
import type { FeatureSettings, RouteAnswer, RouteArgs, RouteDef, StandardSchemaV1 } from '@kuraa-writer/feature-kit';
import type { Round, RoundOptions } from './host.js';

/**
 * What a feature's server part is given (1001 §1): its folder, its log, the network as its manifest says, its options,
 * clocks, and where the server is. Nothing of a workspace, no person's keys and no one's copy.
 *
 * Its part's own, until the part has closed (its `close()` has returned, or is no longer waited for; or it could not
 * open): then what would change something or reach beyond the part refuses (throws, or rejects, "closed: no more work
 * is taken"), as a workspace part's context does (1000 K5).
 * @since kuraa.server 1.0
 */
export interface ServerContext {
  /**
   * Its feature's id.
   * @since kuraa.server 1.0
   */
  readonly id: string;
  /**
   * Said in the server's log, after its feature's id.
   * @since kuraa.server 1.0
   */
  log(message: string): void;
  /**
   * Its own folder under the server's data (`components/<its id>/`), made as the part opens, readable by whoever runs
   * the server alone: what it keeps, as files of its own. Never synced, and kept while the component is taken out.
   * @since kuraa.server 1.0
   */
  readonly kept: string;
  /**
   * Its options as whoever runs the server set them (1001 §4), as its manifest's `options` declares them (a JSON Schema of
   * an object, each a string, number, integer or boolean): set by `kuraa server components <id> <option>=<value>` and
   * kept with the server's settings, or given on its command line, their defaults where nothing set them; what does not
   * fit left out. Read as it works: they may change while it runs. A part one of whose `required` options nothing set is
   * not made. A secret is the path of a file holding it (`"secret": "file"`), never its value: the part reads the file.
   * @since kuraa.server 1.0
   */
  options(): FeatureSettings;
  /**
   * A round on a clock, kept by the server, as a workspace part's `every` is: never two at once, a round that throws
   * logged, stopped as the part closes or by its `stop()`. A server spends what it has: rounds keep their pace.
   * @since kuraa.server 1.0
   */
  every(o: RoundOptions): Round;
  /**
   * The network, as a workspace part's `fetch` is (0417 §9): to a host its manifest's `hosts` names, over https (or http
   * to this computer), only with `network` in its manifest's `may`. Rejects, saying why, otherwise.
   * @may network
   * @since kuraa.server 1.0
   */
  fetch(input: string | URL, init?: RequestInit): Promise<Response>;
  /**
   * Where the server's web side is, as a browser sees it (`https://docs.example.org`); null where it has none.
   * @since kuraa.server 1.0
   */
  readonly address: string | null;
}

/**
 * A feature's server part, as made (1001 §1).
 * @since kuraa.server 1.0
 */
export interface ServerPart {
  /**
   * What the server's web side answers with no one signed in (1001 §3: `server.web`), each at `/c/<its id>/<its path>`;
   * one of Kuraa's own may be at the top (`top`). Answered only with `server.web` in its manifest's `requires` (or
   * `uses`) and its `may`; a route of another's path, or the core's, is refused as the part opens, said in the log.
   * @since server.web 1.0
   */
  routes?: ServerRoute[];
  /**
   * What it answers a person's computer over the server's own channel (1001 §3: `server.requests`), each by its kind,
   * asked as `{ t: 'component', feature, kind, body }`; the core refuses whoever may not ask before the part hears of
   * it. Answered only with `server.requests` in its manifest's `requires` (or `uses`) and its `may`.
   * @since server.requests 1.0
   */
  requests?: ServerRequest[];
  /**
   * Called as the server stops, or the part is let go of: waited for no longer than the host waits for any part's.
   * @since kuraa.server 1.0
   */
  close?(): void | Promise<void>;
}

/**
 * How a server's web side counts the tries at a route (1001 §3), each from one address (an IPv6 one by its network), for
 * each component apart: a page's (sixty a minute, as pages published are), a device's (sixty a minute, as a phone's
 * wake relay is), an upload's (twenty an hour, as reports are). Past it, refused (429) before the part hears of it.
 * @since server.web 1.0
 */
export type ServerPace = 'page' | 'device' | 'upload';

/** The paces a route may name. */
export const SERVER_PACES: readonly ServerPace[] = ['page', 'device', 'upload'];

/**
 * What a server route's handler is given: its params, query and body, checked, as a feature's route's are; a signal,
 * aborted when the asker goes; and, for a route that takes its body as it comes (`stream`), the body's bytes as they
 * arrive, refused past the most the route takes. Never who asked: no one is signed in, and no cookie is read.
 * @since server.web 1.0
 */
export interface ServerRouteCall<D extends RouteDef = RouteDef> extends RouteArgs<D> {
  /** @since server.web 1.0 */
  signal: AbortSignal;
  /** Its body as it comes, for a route that says `stream`; null for any other. @since server.web 1.0 */
  stream: AsyncIterable<Uint8Array> | null;
}

/**
 * What a server route says beside its definition (1001 §3): why it may be answered with no one signed in, how its tries
 * are counted, whether it is asked before the checks of where a request comes from, where it is, and how much it takes.
 * @since server.web 1.0
 */
export interface ServerRouteSaid {
  /** Why it may be answered with no one signed in, in words for whoever runs the server (0792 A5). @since server.web 1.0 */
  why: string;
  /** How its tries are counted. @since server.web 1.0 */
  pace: ServerPace;
  /**
   * Asked before the checks of where a request comes from (another site's page, a phone, a device): it reads no cookie,
   * and a page elsewhere gains nothing by asking it. Else only from the server's own pages, as the sign-in page's calls.
   * @since server.web 1.0
   */
  anyOrigin?: boolean;
  /**
   * At the top of the server's paths (`/<path>`), not under `/c/<its id>/`: Kuraa's own alone (an id with no publisher),
   * where phones and devices already out ask (`/push/`, `/reports`). Refused for a component from elsewhere.
   * @since server.web 1.0
   */
  top?: boolean;
  /** The most its body may be, in bytes: 256 KiB where unsaid. More is refused (413) as it comes. @since server.web 1.0 */
  maxBytes?: number;
  /**
   * How many of its requests are answered at once: from one network (an IPv4 address, an IPv6 /48), and from all.
   * Past either, refused (503, try again in a minute) before anything is read or counted: an upload taken as it comes
   * holds a file and a connection open while it does. Where unsaid, as many as come.
   * @since server.web 1.1
   */
  atOnce?: { each: number; all: number };
  /**
   * Its body taken as it comes (`ServerRouteCall.stream`, as `application/octet-stream`), never held whole by the core:
   * an upload kept as it arrives. Its definition then names no body.
   * @since server.web 1.0
   */
  stream?: boolean;
}

/**
 * A route of a server's web side (1001 §3: `server.web`): its definition (`defineRoute`: its method, its path under
 * `/c/<its id>/`, its query, body and reply), what it says beside, and its handler. Made by `serverRoute`.
 * @since server.web 1.0
 */
export interface ServerRoute<D extends RouteDef = RouteDef> extends ServerRouteSaid {
  /** @since server.web 1.0 */
  readonly def: D;
  /** @since server.web 1.0 */
  handle(call: ServerRouteCall<D>): unknown;
}

/**
 * A server route (1001 §3): what it gives back is checked against its definition's reply and sent; throw
 * `routeError(code, message)` to fail, as a feature's route does.
 * @since server.web 1.0
 * @may server.web
 */
export function serverRoute<D extends RouteDef>(def: D, said: ServerRouteSaid, handle: (call: ServerRouteCall<D>) => RouteAnswer<D> | Promise<RouteAnswer<D>>): ServerRoute<D> {
  return { ...said, def, handle };
}

/**
 * Who may ask a server component's request (1001 §3), each taking in those above it: the server's owner; an admin (or
 * its owner); anyone with an account here (or an admin, or its owner); anyone at all, as the identity they ask as.
 * @since server.requests 1.0
 */
export type ServerWho = 'owner' | 'admin' | 'account' | 'anyone';

/** Who may ask, in the order each takes in those before it. */
export const SERVER_WHO: readonly ServerWho[] = ['owner', 'admin', 'account', 'anyone'];

/** A request's kind (`ServerRequest.kind`): lowercase words, digits and dashes. */
export const SERVER_REQUEST_KIND = /^[a-z][a-z0-9-]{0,62}$/;

/**
 * Who asks a request (1001 §3), as the core checked them over the connection (their identity's log, as the server keeps
 * it; a device of theirs removed refused): their identity ID, the name they go by, their role here, and whether they have
 * an account here.
 * @since server.requests 1.0
 */
export interface ServerAsker {
  /** @since server.requests 1.0 */
  id: string;
  /** @since server.requests 1.0 */
  name: string;
  /** @since server.requests 1.0 */
  role: 'owner' | 'admin' | null;
  /** @since server.requests 1.0 */
  account: boolean;
}

/**
 * What a request's answer is given: its body, checked by its schema where it declares one, and who asks.
 * @since server.requests 1.0
 */
export interface ServerRequestCall<B = unknown> {
  /** @since server.requests 1.0 */
  body: B;
  /** @since server.requests 1.0 */
  from: ServerAsker;
}

/**
 * A request a server's component answers a person's computer (1001 §3: `server.requests`): its kind, who may ask, its
 * body's and its answer's schemas (any validator that speaks Standard Schema), and its answer: JSON, sent back as
 * `{ t: 'component', body }`. A throw is a refusal, its message said to the asker. Made by `serverRequest`.
 * @since server.requests 1.0
 */
export interface ServerRequest<B = unknown, R = unknown> {
  /** @since server.requests 1.0 */
  kind: string;
  /** @since server.requests 1.0 */
  who: ServerWho;
  /** @since server.requests 1.0 */
  body?: StandardSchemaV1<unknown, B>;
  /** @since server.requests 1.0 */
  reply?: StandardSchemaV1<R>;
  /** @since server.requests 1.0 */
  answer(call: ServerRequestCall<B>): R | Promise<R>;
}

/**
 * A request a server's component answers (1001 §3), its types from its schemas.
 * @since server.requests 1.0
 * @may server.requests
 */
export function serverRequest<B = unknown, R = unknown>(request: ServerRequest<B, R>): ServerRequest {
  return request as unknown as ServerRequest;
}

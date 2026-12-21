// What a server's components answer on its web side with no one signed in (1001 §3: `server.web`): each route at
// `/c/<its id>/<its path>`, or at the top for one of Kuraa's own, served as a feature's typed route is (its query and
// body checked, its reply checked as it is sent, every failure in one shape) by the core's serveTyped, with what the
// core does for every open path: its tries counted by the pace it names (web.ts), the headers every answer has, no
// cookie read and no word of who asks given, and its body bounded by what it says, read whole or given as it comes.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { RouteError, matchPath, pathsOverlap, type Method } from '@kuraa-writer/feature-kit';
import { SERVER_PACES, type ServerRoute } from '@kuraa-writer/host-kit';
import { sendFeatureFile, serveTyped } from '@kuraa-writer/host';

/** A route a component on gives the web side: whose it is, the route, and where it is (no leading slash). */
export interface ContributedRoute {
  feature: string;
  route: ServerRoute;
  /** Its path as the web side matches it: `c/<id>/<its path>`, or its own path at the top. */
  place: string;
}

/** The most a route's body may be where it says none. */
export const ROUTE_BODY_MAX = 256 * 1024;

const METHODS: readonly Method[] = ['GET', 'POST', 'PATCH', 'DELETE'];

/**
 * The first words of a path the core keeps for itself, never a component's at the top: its own open paths and
 * every one it passes to a signed-in person's server device (the app's API and pages), and a component's (`c`).
 */
const KEPT_AT_TOP = new Set(['', 'c', 'auth', 'assets', 'shared', 'components', 'hub', 'w', 'p', 'api', 'index.html', 'robots.txt', 'favicon.ico', 'apple-touch-icon.png']);

/** Where a route of a component is: under `/c/<its id>/`, or at the top (Kuraa's own alone: checked by routeProblem). */
export const placeOf = (feature: string, route: ServerRoute): string => (route.top ? route.def.path : `c/${feature}/${route.def.path}`);

/**
 * What is wrong with a route a component gives, in words for the log, or null: its definition, what it says beside,
 * and its place, given the routes taken before it (`taken`) and whether the component is one of Kuraa's own (`own`,
 * which alone may be at the top).
 */
export function routeProblem(feature: string, route: ServerRoute, own: boolean, taken: readonly ContributedRoute[]): string | null {
  const def = (route as Partial<ServerRoute> | null)?.def;
  if (!def || !METHODS.includes(def.method) || typeof def.path !== 'string' || !def.path) return 'it is not a route (serverRoute(defineRoute({ method, path }), …))';
  const at = `${def.method} ${def.path}`;
  if (typeof route.handle !== 'function') return `${at} has no handler`;
  if (typeof route.why !== 'string' || route.why.trim().length < 10) return `${at} does not say why it may be answered with no one signed in ("why")`;
  if (!SERVER_PACES.includes(route.pace)) return `${at} names no pace its tries are counted by ("pace": ${SERVER_PACES.map((p) => `"${p}"`).join(', ')})`;
  if (route.maxBytes !== undefined && !(Number.isSafeInteger(route.maxBytes) && route.maxBytes > 0)) return `${at}: the most its body may be ("maxBytes") is a whole number of bytes above 0`;
  const whole = (n: unknown) => Number.isSafeInteger(n) && (n as number) > 0;
  if (route.atOnce !== undefined && !(whole(route.atOnce?.each) && whole(route.atOnce?.all) && route.atOnce.each <= route.atOnce.all)) return `${at}: how many of its requests are answered at once ("atOnce") is { each, all }, whole numbers above 0, each no more than all`;
  if (route.stream && (def.body !== undefined || def.method === 'GET')) return `${at} takes its body as it comes ("stream"), so its definition names no body, and it is not a GET`;
  if (route.top) {
    if (!own) return `${at} is at the top of the server's paths, which Kuraa's own components alone may be: a component from elsewhere answers under /c/${feature}/`;
    const first = def.path.split('/')[0]!;
    if (first === 'c') return `${at} is under /c/, where each component's are under its own id: not another's`;
    if (first.startsWith(':') || KEPT_AT_TOP.has(first)) return `${at} is at a path the server keeps for itself (/${first})`;
  }
  const place = placeOf(feature, route);
  const clash = taken.find((t) => t.route.def.method === def.method && pathsOverlap(t.place, place));
  if (clash) return `${at} could be the same path as ${clash.feature}'s ${clash.route.def.method} /${clash.place}`;
  return null;
}

/** A sample of a route's place, each param a word: for asking whether the core answers it already. */
export const sampleOf = (place: string) => `/${place.split('/').map((s) => (s.startsWith(':') ? 'x' : s)).join('/')}`;

/** Whether a request is a route's: its method, and its path (as the URL reads it) matched against its place. */
export const isRoute = (c: ContributedRoute, path: string, method: string): boolean => method === c.route.def.method && matchPath(c.place, path.slice(1)) !== null;

/** A request's body as it comes, as bytes, refused (too-large) past `max`. */
async function* comingBody(req: IncomingMessage, max: number): AsyncIterable<Uint8Array> {
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > max) throw new RouteError('too-large', 'That is more than this route takes.');
    yield new Uint8Array(chunk as Buffer);
  }
}

/**
 * A component's route answered (its tries counted already, and where it comes from checked as its `anyOrigin` says):
 * a body said to be larger than it takes refused before anything is read; one taken as it comes, given as it comes
 * (`application/octet-stream` alone, as a page elsewhere cannot send that unasked); its handler given no cookie and no
 * word of who asks.
 */
export async function answerRoute(c: ContributedRoute, req: IncomingMessage, res: ServerResponse, url: URL, log: (m: string) => void): Promise<void> {
  const { route } = c;
  const max = route.maxBytes ?? ROUTE_BODY_MAX;
  const params = matchPath(c.place, url.pathname.slice(1)) ?? {};
  const said = Number(req.headers['content-length'] ?? 0);
  const type = (req.headers['content-type'] ?? '').split(';')[0]!.trim().toLowerCase();
  const stream = route.stream ? comingBody(req, max) : null;
  await serveTyped({
    route: {
      def: route.stream ? { ...route.def, body: undefined } : route.def,
      handle: (call) => {
        if (said > max) throw new RouteError('too-large', 'That is more than this route takes.');
        if (stream && type !== 'application/octet-stream') throw new RouteError('bad-request', 'A body taken as it comes says so (content-type: application/octet-stream).');
        return route.handle({ params: call.params, query: call.query, body: call.body, signal: call.signal, stream } as never);
      },
    },
    params, req, res, query: url.searchParams, sendFile: sendFeatureFile, maxBody: max,
    log: (m) => log(`${c.feature}: ${m}`),
  });
}

// What a page asks of a workspace still opening, sent so that what can be answered already is (1097). While a workspace on
// this device opens, its hub answers its name, its file list and a file's text from disk (0741: EARLY, hub-pass.ts) and
// holds everything else until it has opened. A browser has six connections to one address and no more: a page asking for
// some twenty things at once had them all taken by what was held, and its file list waited behind them for the very
// thing it need not wait for. So until the workspace has first answered something it holds, no more than two of those
// are on their way at once, the rest in turn after them: they would have waited all the same, and go together once it has.
import { hostOnThisDevice } from '@kuraa-writer/session/client';

/** What a workspace answers as it opens, before it has: its hub's EARLY. */
const EARLY = new Set(['/api/workspace', '/api/tree', '/api/files']);
/** How many of the rest are on their way at once until then: the hub's own that wait (your settings') take some too. */
const MOST = 2;

interface Lane {
  opened: boolean;
  out: number;
  waiting: (() => void)[];
}
/** One for each workspace's address asked of in this page. */
const lanes = new Map<string, Lane>();

/** Whether it is a workspace's own address at a hub on this device: elsewhere it is open already, or behind a line as slow. */
const held = (baseUrl: string, method: string, path: string): boolean =>
  /\/w\/[^/]+\/?$/.test(baseUrl) && hostOnThisDevice(baseUrl) && !(method === 'GET' && EARLY.has(path.split('?')[0]!));

/** `ask`, a request of `path` (from the workspace's address) at `baseUrl`, sent when it may be. */
export async function inLane(baseUrl: string, method: string, path: string, ask: () => Promise<Response>): Promise<Response> {
  if (!held(baseUrl, method, path)) return ask();
  let lane = lanes.get(baseUrl);
  if (!lane) lanes.set(baseUrl, (lane = { opened: false, out: 0, waiting: [] }));
  const { waiting } = lane;
  if (lane.opened) return ask();
  // Its place given on by the one before, still counted as on its way.
  if (lane.out < MOST) lane.out++;
  else await new Promise<void>((go) => waiting.push(go));
  if (lane.opened) return ask();
  try {
    const res = await ask();
    // Opened, or not to be (its hub says why): nothing is held any longer.
    lane.opened = true;
    for (const go of waiting.splice(0)) go();
    return res;
  } finally {
    const next = lane.opened ? undefined : waiting.shift();
    if (next) next();
    else lane.out--;
  }
}

/** Every workspace taken as not asked anything yet (tests). */
export function forgetLanes(): void {
  lanes.clear();
}

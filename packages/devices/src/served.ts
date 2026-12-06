// How the Devices feature's host parts serve their routes (./routes.ts): each failure said as feature 4's routes said
// theirs, so that what people saw stays what they see.
import { codeOfStatus, routeError, RouteError, type RouteAnswer, type RouteDef } from '@kuraa-writer/feature-kit';
import { route, type HostRoute, type RouteCall } from '@kuraa-writer/feature-kit/host';

/**
 * A handler's failure as a route says it: one already a route's as it is; one carrying a status (the host's refusals:
 * not there, not allowed) by it; one the host would not allow (`NotAllowed`) as forbidden; anything else, in words, as
 * one that cannot be done as asked (422).
 */
export function saidAs(e: unknown): RouteError {
  if (e instanceof RouteError) return e;
  const message = e instanceof Error ? e.message : String(e);
  const status = (e as { status?: unknown } | null)?.status;
  if (typeof status === 'number') return new RouteError(codeOfStatus(status), message, status);
  return routeError((e as Error | null)?.name === 'NotAllowed' ? 'forbidden' : 'unprocessable', message);
}

/** A route served, its failure said as a route's (`saidAs`). */
export function served<D extends RouteDef>(def: D, handle: (call: RouteCall<D>) => RouteAnswer<D> | Promise<RouteAnswer<D>>): HostRoute<D> {
  return route(def, async (call) => {
    try {
      return await handle(call);
    } catch (e) {
      throw saidAs(e);
    }
  });
}

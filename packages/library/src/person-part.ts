// The Library's part for the person (0298): their reference libraries as their settings have them, the core's routes
// until 0298 (`/api/references`). The key itself is a credential, kept by the core (Settings › Components › Reference
// libraries); which libraries it reaches are searched, whose notes may be edited from Kuraa (0191) and where their
// devices' marks may be written (0251) are the Library's settings, kept with the key. Its routes:
//
//   GET    sources           each source, whose account the key reaches (never the key), its libraries as switched,
//                             and each switched on's copy on this computer
//   POST   sources/library   { source, library, on?, edits?, marks? }: a library switched
//   POST   sources/update    { source? }: the libraries switched on brought up to date now
import { route, routeError, RouteError, type PersonContext, type PersonPart, type RouteCall } from '@kuraa-writer/feature-kit/host';
import type { RouteDef } from '@kuraa-writer/feature-kit';
import { REFERENCES_SERVICE, type ReferencesService } from '@kuraa-writer/run-kit';
import { SWITCH_LIBRARY, UPDATE_SOURCES, YOUR_SOURCES } from './routes.js';

/** A handler whose failure, in words, is said as one (422). */
const inWords = <D extends RouteDef, R>(handle: (call: RouteCall<D>) => Promise<R>) => async (call: RouteCall<D>): Promise<R> => {
  try {
    return await handle(call);
  } catch (e) {
    throw e instanceof RouteError ? e : routeError('unprocessable', (e as Error).message);
  }
};

/** The part, as the person's Kuraa starts it. */
export function libraryPart(ctx: PersonContext): PersonPart {
  const refs = ctx.service<ReferencesService>(REFERENCES_SERVICE);
  if (!refs) return {};
  return {
    routes: [
      route(YOUR_SOURCES, inWords(async () => {
        // The libraries switched on, opened (a copy never made is not waited for: it is shown as it comes).
        const opened = await refs.opened();
        const sources = await Promise.all(refs.sources().map(async (s) => {
          const account = await refs.account(s.id);
          if (!account) return { id: s.id, label: s.label, account: null };
          const libraries = account.libraries.map((l) => {
            const o = l.on ? opened.find((x) => x.source.id === s.id && x.info.id === l.id) : undefined;
            // Looked at: brought up to date in the background, if it has never been or is stale.
            if (o) void refs.refresh(o);
            const copy = o ? { updated: o.library.updated(), size: o.library.size(), problem: refs.problem(o) } : null;
            return { ...l, copy };
          });
          return { id: s.id, label: s.label, account: { name: account.name, libraries } };
        }));
        return { sources };
      })),

      route(SWITCH_LIBRARY, inWords(async ({ body: { source, library, on, edits, marks } }) => {
        try {
          await refs.setLibrary(source, library, { on, edits, marks });
        } catch (e) {
          // No such source or library: the request's fault.
          throw routeError('bad-request', (e as Error).message);
        }
      })),

      route(UPDATE_SOURCES, inWords(async ({ body: { source } }) => {
        const libs = (await refs.opened()).filter((l) => !source || l.source.id === source);
        if (!libs.length) throw routeError('conflict', await refs.whyNone());
        await Promise.all(libs.map((l) => refs.refresh(l, { now: true })));
        const problems = libs.map((l) => refs.problem(l)).filter((p): p is string => !!p);
        // The library not reached, or refusing: said as its words.
        if (problems.length) throw routeError('unavailable', [...new Set(problems)].join(' '));
        return { libraries: libs.map((l) => ({ source: l.source.id, library: l.info.id, updated: l.library.updated(), size: l.library.size() })) };
      })),
    ],
  };
}

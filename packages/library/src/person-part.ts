// The Library's part for the person (0298): their reference libraries as their settings have them, the core's routes
// until 0298 (`/api/references`). The key itself is a credential, kept by the core (Settings › Components › Reference
// libraries); which libraries it reaches are searched, whose notes may be edited from Kuraa (0191) and where their
// devices' marks may be written (0251) are the Library's settings, kept with the key. Its routes:
//
//   GET    sources           each source, whose account the key reaches (never the key), its libraries as switched,
//                             and each switched on's copy on this computer
//   POST   sources/library   { source, library, on?, edits?, marks? }: a library switched
//   POST   sources/update    { source? }: the libraries switched on brought up to date now
import type { FeatureResponse, FeatureRoute, Json, PersonContext, PersonSession } from '@kuraa/feature-kit/host';
import { REFERENCES_SERVICE, type ReferencesService } from '@kuraa/run-kit';

const fail = (status: number, error: string): FeatureResponse => ({ status, body: { error } });
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const flag = (v: unknown) => (typeof v === 'boolean' ? v : undefined);

/** A route whose failure, in words, is said as one (422). */
const route = (method: FeatureRoute['method'], path: string, handle: FeatureRoute['handle']): FeatureRoute => ({
  method, path,
  handle: async (req) => {
    try {
      return await handle(req);
    } catch (e) {
      return fail(422, (e as Error).message);
    }
  },
});

/** The part, as the person's Kuraa starts it. */
export function libraryPart(ctx: PersonContext): PersonSession {
  const refs = ctx.service<ReferencesService>(REFERENCES_SERVICE);
  if (!refs) return {};
  return {
    routes: [
      route('GET', 'sources', async () => {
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
        return { body: { sources } as unknown as Json };
      }),

      route('POST', 'sources/library', async ({ body }) => {
        const b = (body ?? {}) as Record<string, unknown>;
        const [source, library] = [str(b.source), str(b.library)];
        if (!source || !library) return fail(400, 'Missing source or library');
        try {
          await refs.setLibrary(source, library, { on: flag(b.on), edits: flag(b.edits), marks: flag(b.marks) });
        } catch (e) {
          // No such source or library: the request's fault.
          return fail(400, (e as Error).message);
        }
        return { body: { ok: true } };
      }),

      route('POST', 'sources/update', async ({ body }) => {
        const source = str((body as Record<string, unknown> | undefined)?.source);
        const libs = (await refs.opened()).filter((l) => !source || l.source.id === source);
        if (!libs.length) return fail(409, await refs.whyNone());
        await Promise.all(libs.map((l) => refs.refresh(l, { now: true })));
        const problems = libs.map((l) => refs.problem(l)).filter((p): p is string => !!p);
        if (problems.length) return fail(502, [...new Set(problems)].join(' '));
        return { body: { libraries: libs.map((l) => ({ source: l.source.id, library: l.info.id, updated: l.library.updated(), size: l.library.size() })) } };
      }),
    ],
  };
}

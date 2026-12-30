// Sites (docs/decisions/0873): a site of the person's (a Ghost blog) linked to a place of the workspace, a folder or the
// whole workspace, which then holds the site whole: its posts and pages as documents, their images and the site's
// record of each beside them, its own files (settings, tags, people) in a folder of their own. The site is canonical;
// the place follows it, kept in step by the linker's Kuraa alone (0191), as a tablet's folder link is (0465).
//
// Sites is the broker of kinds of site (its person part, person-part.ts and broker.ts: `sites.kinds`, contributed by a
// provider such as site-ghost with its own credential), as Devices is of kinds of device. This workspace part keeps
// the places linked here in step (links.ts) on its own clock, every fifteen minutes and a moment after a place is
// linked, sooner while one is still filling. Its routes, defined once in ./routes.ts:
//
//   GET  links    the places linked here, as they stand; and whether the workspace is empty, so that all of it may be
//   POST link     { kind, path }: the person's site of that kind linked to a folder ('' the whole workspace, an empty one: 1085)
//   POST unlink   { path, documents? }: a place's link undone, its documents the workspace's own from now, or deleted with it (1086)
//   POST drafts   { path, drafts }: whether the site's drafts come to a place linked here too (1108)
//   POST keep     every place linked here kept in step now: how they stand after
import { contribute, defineHost, OUTSIDE_LINKS } from '@kuraa-writer/host-kit';
import { SITE_CONNECTIONS } from './contract.js';
import { siteLinks } from './links.js';
import { sitesPart } from './person-part.js';
import { DRAFTS, KEEP, LINK, LINKS, UNLINK } from './routes.js';
import { served } from './served.js';

/** How often the places linked here are kept in step, unless one is still filling. */
export const SITES_ROUND_MS = 15 * 60_000;

export const sitesFeature = defineHost({
  id: 'sites',
  person: sitesPart,
  workspace(ctx) {
    const links = siteLinks(ctx, () => ctx.service(SITE_CONNECTIONS));
    // A round's failure is said in the place's status and logged once; one still filling asks for the next at once.
    const clock = ctx.every({
      ms: SITES_ROUND_MS,
      first: 15_000,
      due: async () => {
        const { more } = await links.round().catch(() => ({ more: false }));
        if (more) clock.nudge();
      },
    });
    return {
      contributes: [contribute(OUTSIDE_LINKS, links.outside)],
      close: () => clock.stop(),
      routes: [
        served(LINKS, async () => ({ links: await links.views(), empty: await links.empty() })),
        served(LINK, async ({ body, person }) => {
          const made = await links.link(body.kind, body.path, person);
          clock.nudge();
          return made;
        }),
        served(UNLINK, async ({ body, person }) => {
          await links.unlink(body.path, person, { documents: body.documents === 'delete' });
          return { ok: true as const };
        }),
        served(DRAFTS, async ({ body, person }) => {
          await links.drafts(body.path, body.drafts, person);
          clock.nudge();
          return { ok: true as const };
        }),
        served(KEEP, async () => {
          await links.round().catch(() => undefined);
          return { links: await links.views() };
        }),
      ],
    };
  },
});

// Its manifest's host module (0333): the feature, as a component from elsewhere gives one.
export default sitesFeature;

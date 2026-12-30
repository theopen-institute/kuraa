// A workspace of its own for a site (1086): made in the app's own dialog, the site's name suggested, the site linked to
// all of it, and opened. Where it cannot be linked, the workspace made is left as it is, unopened, and why is said.
import type { PageContext, RouteReply } from '@kuraa-writer/page-kit';
import { LINK, type SITES } from './routes.js';
import { S } from './strings.js';

/** A site of the person's, as the person part says it. */
export type Site = RouteReply<typeof SITES>['sites'][number];

export async function ownWorkspace(ctx: PageContext, site: Site): Promise<void> {
  const made = await ctx.window.newWorkspace(site.account?.name ?? site.label);
  if (!made) return;
  try {
    await made.route(LINK, { body: { kind: site.id, path: '' } });
  } catch (e) {
    throw new Error(S.notLinked(made.name, e instanceof Error ? e.message : String(e)), { cause: e });
  }
  made.open();
}

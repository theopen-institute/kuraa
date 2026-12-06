// What this page serves of the core's points (0403; 0434 §2, §4): each kit's newest versions, the older majors it still
// serves, and the translations that serve them. The page speaks the newest inside; a page half whose manifest names an
// older major is given its context and the services it asks for in that major's shape, and its contributions are
// wrapped into the newest's contracts, as the host does for host halves (packages/host/src/features.ts).
import { contributionsAsNewest, givenAs, pointsServed, retiredInto, servedBy, versionParts, type FeaturePoints, type PointsServed } from '@kuraa-writer/feature-kit';
import * as formatKit from '@kuraa-writer/format-kit';
import * as languageKit from '@kuraa-writer/language-kit';
import * as pageKit from '@kuraa-writer/page-kit';
import type { Page, PageContext, PagePart } from '@kuraa-writer/page-kit';
import * as prosemirrorKit from '@kuraa-writer/prosemirror-kit';
import * as themeKit from '@kuraa-writer/theme-kit';

/**
 * The core's points this page offers, the device's apart (the app says those, each service at its version): what a
 * component's page half may require, each kit's table.
 */
export const PAGE_SERVED: PointsServed = pointsServed([pageKit, themeKit, languageKit, formatKit, prosemirrorKit]);

/** The points a page half's manifest names of the core's that this page serves in neither the newest nor an older major. */
export function unservedOnPage(requires: { readonly [point: string]: string } | undefined, served: PointsServed = PAGE_SERVED): [string, string][] {
  return Object.entries(requires ?? {}).filter(([p, v]) => (p in served.offered || p in served.served) && !servedBy(served.offered[p], served.served[p], v));
}

/**
 * Whether a manifest names any of the core's points in an older major than the newest (one served through translations),
 * or a retired point (0434 §5: `shell.providers`, served alone).
 */
const namesOlder = (named: { readonly [point: string]: string }, served: PointsServed) =>
  Object.entries(named).some(([p, v]) => {
    const newest = served.offered[p];
    const at = /^(\d+)\.\d+$/.exec(v);
    if (newest === undefined) return p in served.served;
    return !!at && Number(at[1]) < versionParts(newest).major;
  });

/**
 * Whether a manifest names a point through a retired one (0434 §5): one naming `shell.providers` 1.0 names each point its
 * slots went into (`shell.citing`, …), so that what it gave, read as given to them, is used.
 */
export function namedThrough(points: FeaturePoints, point: string, served: PointsServed = PAGE_SERVED): boolean {
  return [...Object.keys(points.requires), ...Object.keys(points.uses)].some((p) => retiredInto(served, p)?.includes(point));
}

/**
 * A page half as this page runs it (0434 §4): as it is where its manifest names only the newest majors; else its context
 * given in the major of `kuraa.page` it names (and each core service it asks for in the major it names), and its
 * contributions wrapped into the newest's contracts.
 */
export function pageAsServed(page: Page, named: { requires?: { readonly [point: string]: string }; uses?: { readonly [point: string]: string } }, served: PointsServed = PAGE_SERVED): Page {
  const all = { ...named.uses, ...named.requires };
  if (!namesOlder(all, served)) return page;
  const point = (name: string) => (name.includes('.') ? name : `kuraa.${name}`);
  return Object.freeze({
    ...page,
    page: (newest: PageContext) => {
      // The newest's context, its own `service` giving each core service in the major named; the rest as it is.
      const services: PageContext = Object.assign(Object.create(newest) as PageContext, { service: ((name: string) => givenAs(served, point(name), all[point(name)], newest.service(name as never))) as PageContext['service'] });
      const part: PagePart = page.page(givenAs<PageContext>(served, 'kuraa.page', all['kuraa.page'], services)) ?? {};
      return part.contributes ? { ...part, contributes: contributionsAsNewest(served, part.contributes) } : part;
    },
  });
}

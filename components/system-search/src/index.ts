// System search (0391, step 3; a component since 0629): the person's documents on this device given to the system's own
// search (Spotlight on a Mac and an iPhone), a click opening them in Kuraa. A person's feature (on for them, in Settings ›
// Components, the You tab), a part for its person over the core's `kuraa.workspaces` (their workspaces here, read as
// their own hosts read them) and the platform's `searchIndex` (given to the host's side by the device's app; none on a
// server, nor where the device has no such search). Kept in step on its own clock: first a minute after it starts, then
// every five minutes, hourly while the device saves its battery (online or not: nothing here needs the network); a
// workspace taken off the list taken out at once; everything taken out of its keeping as its person leaves the device,
// and out of the system's search as they switch it off (1000 R7), but not as Kuraa only stops or is updated.
//
// Sealed (0426 §3): it imports only what the host shares (host-kit, platform-kit's types) and its own files.
import { defineHost, servicePoint, WORKSPACES_SERVICE, type PersonContext, type PersonPart } from '@kuraa-writer/host-kit';
import type { SearchIndexService } from '@kuraa-writer/platform-kit';
import { SystemSearch, takeOut } from './system-search.js';

/** The system's search, as the platform's service for the host's side (platform-kit's `searchIndex`). */
const SEARCH_INDEX = servicePoint<SearchIndexService>('platform.searchIndex', 1);

/** How often a round, and how often while the device saves its battery. */
const EVERY_MS = 5 * 60_000;
const SAVING_MS = 60 * 60_000;
/** The first, this long after it starts. */
const FIRST_MS = 60_000;

/** Its part for the person: the system's search kept in step with their workspaces here. */
export function systemSearchPart(ctx: PersonContext): PersonPart {
  const workspaces = ctx.service(WORKSPACES_SERVICE);
  if (!workspaces) return {};
  // Asked as it is used: none while the device offers none.
  const search = new SystemSearch({ index: () => ctx.service(SEARCH_INDEX), workspaces, kept: ctx.kept('given'), log: (m) => ctx.log(m) });
  let last = 0;
  const round = ctx.every({
    ms: EVERY_MS,
    first: FIRST_MS,
    // Not offline alone: the system's search is the device's own.
    paced: false,
    due: async () => {
      if (ctx.budget().battery === 'save' && Date.now() - last < SAVING_MS) return;
      last = Date.now();
      await search.keep();
    },
  });
  workspaces.on(async (change) => {
    if (change.kind === 'removed') await search.forget(change.workspace);
    else if (change.kind === 'left') {
      round.stop();
      await search.end();
    }
  });
  // A round under way gives and keeps nothing more; what was given stays, as the app may only be stopping.
  return { close: () => search.stop() };
}

export const systemSearchFeature = defineHost({
  id: 'system-search',
  person: systemSearchPart,
  // Switched off for its person (1000 R7): what was given of theirs taken out.
  offForPerson: (ctx) => takeOut(ctx.service(SEARCH_INDEX), ctx.kept('given')),
});

export default systemSearchFeature;

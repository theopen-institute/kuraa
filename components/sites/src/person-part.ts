// The Sites feature's part for the person (0873): the sites its providers give (broker.ts), offered as its service
// (`sites.connections`) to its own workspace part. Each site's address and key are its provider's credential, entered on
// the provider's page in Settings › Components. Its route (./routes.ts):
//
//   GET  sites   each kind of site, whose site of it the person's credential reaches and where (never the key)
import { offer, type PersonContext, type PersonPart } from '@kuraa-writer/host-kit';
import { siteBroker } from './broker.js';
import { SITE_CONNECTIONS } from './contract.js';
import { SITES } from './routes.js';
import { served } from './served.js';

/** The part, as the person's Kuraa starts it. */
export function sitesPart(ctx: PersonContext): PersonPart {
  const sites = siteBroker(ctx);
  return {
    services: [offer(SITE_CONNECTIONS, sites)],
    routes: [
      served(SITES, async () => ({
        sites: await Promise.all(sites.kinds().map(async (k) => {
          const a = await sites.account(k.id);
          return { id: k.id, label: k.label, feature: k.feature, account: a ? { name: a.name, address: a.address } : null };
        })),
      })),
    ],
    close: () => sites.close(),
  };
}

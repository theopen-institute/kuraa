// Ghost (decision 0871): a provider of Sites, as reMarkable is of Devices. Its person part contributes Ghost as a kind
// of site (`sites.kinds`), opened with its own credential: the address Ghost Admin opens at and the Admin API key of a
// custom integration, entered on its page in Settings › Components (kuraa.host.credentials 1.2's `user.address`: the
// address is read and kept by the host, and its host is the one this feature may reach). Sites never holds the key.
//
// A Ghost site's layout in a place linked to it, the same on every computer: its posts in Posts, each in the folder of
// the year it was published (its drafts in Posts/Drafts), its pages in Pages, its own files in Site. Only read (step 1).
import { contribute, defineHost, type PersonContext } from '@kuraa-writer/host-kit';
import { SITE_KINDS, type SiteKind } from '@kuraa-writer/sites/contract';
import { checkKey, ghostSite } from './ghost.js';

export { ACCEPT_VERSION, adminBase, adminToken, checkKey, documentOf, ghostApi, ghostSite, GhostError, isAdminKey, placeOf } from './ghost.js';

/** Ghost, as a kind of site, for one person's part. */
export function ghostKind(ctx: PersonContext): SiteKind {
  const given = async () => {
    const c = await ctx.credential('site');
    return c?.account.address ? { key: c.secret, name: c.account.name, address: c.account.address } : null;
  };
  return {
    id: 'ghost',
    label: 'Ghost',
    collections: [{ id: 'posts', folder: 'Posts', one: 'post' }, { id: 'pages', folder: 'Pages', one: 'page' }],
    siteFolder: 'Site',
    account: async () => {
      const g = await given();
      return g ? { name: g.name, address: g.address } : null;
    },
    onAccount: (fn) => ctx.onCredentialsChange(fn),
    open: async () => {
      const g = await given();
      return g ? ghostSite(g.address, g.key, (input, init) => ctx.fetch(input, init)) : null;
    },
  };
}

export const ghost = defineHost({
  id: 'site-ghost',
  credentials: [
    {
      name: 'site',
      label: 'Admin API key',
      placeholder: '6489…:a1b2…',
      user: { label: 'Site address', placeholder: 'https://example.com', address: true },
      help: 'In Ghost Admin, open Settings › Integrations, add a custom integration (call it Kuraa), and copy its Admin API key. The address is the one Ghost Admin opens at, without /ghost.',
      reach: 'An Admin API key reads and changes your site’s posts, pages, tags and settings: Ghost offers nothing narrower. Kuraa only reads them, and changes nothing on the site. Nothing goes into a workspace unless you link the site to it.',
      revoke: 'In Ghost Admin, Settings › Integrations, open the integration Kuraa uses and regenerate its Admin API key, then enter the new one here.',
      // The site's key, the same on every computer of yours.
      travels: true,
      check: async ({ secret, user }, c) => {
        if (!user) throw new Error('Enter the site’s address too: the one Ghost Admin opens at.');
        if (!c.fetch) throw new Error('This Kuraa cannot reach the network to check the key.');
        const { name } = await checkKey(user, secret, c.fetch);
        return { credential: secret, account: { name } };
      },
    },
  ],
  person: (ctx) => ({ contributes: [contribute(SITE_KINDS, ghostKind(ctx))] }),
});

export default ghost;

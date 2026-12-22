// A kind of backup with a token for its site, as sync-git's: its credential written where `GitSite.credential` asks
// for one, with no name of `kuraa.host.credentials`' in its code, yet a `CredentialDeclaration`, that point's, which its
// manifest names.
import { GIT_SITES, contribute, defineHost } from '@kuraa-writer/host-kit';

const backup = contribute(GIT_SITES, {
  id: 'acme',
  label: 'Acme backup',
  credential: {
    label: 'Token',
    async check({ secret }) {
      return { credential: secret, account: { name: 'ana' } };
    },
  },
});

export default defineHost({ id: 'acme.backup', contributes: [backup] });

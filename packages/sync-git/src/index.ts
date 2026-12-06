// A personal backup, as a feature (0422; before it a run component, 0059, 0115): one person's copy of each of their
// workspaces on a git server (GitHub, GitLab, any) or in a folder. The core does the copying: each save pushed, what is
// there fetched and merged every few minutes and on Sync, never forced, and what comes from it counted as the person's
// own work. This feature describes the kind (`kuraa.backups`): what people call it, how to get an address, and the
// token it signs in to a site with. Which backups there are is the person's settings, by workspace, kept on each of
// their computers; it is a person's feature (`"scope": "person"`), on for them everywhere unless they turn it off.
import { BACKUPS, contribute, defineHost } from '@kuraa-writer/feature-kit/host';

/**
 * The user name a site takes with a token where none is given: most hosts take any name with a token, and some (GitLab)
 * ask for this one; GitHub takes any.
 */
export const TOKEN_USER = 'oauth2';

export const gitBackup = contribute(BACKUPS, {
  id: 'git',
  label: 'Personal backup',
  description: 'Your own copy of this workspace on GitHub, GitLab or any git server. Each save goes there, and what is there comes back every few minutes, so your computers stay in step through it. It is yours alone: what comes from it counts as your work, and each of your computers keeps it. To meet other people whose computers cannot reach yours, add a server to the workspace.',
  placeholder: 'https://github.com/you/notes-backup.git',
  help: 'Make an empty repository on GitHub or GitLab, private and shared with no one, and paste its https address; then give Kuraa a token for the site, which it asks for once the address is added. Each of your computers keeps the backup from then on. Anyone who can read it reads all of this workspace’s files except those in spaces, and anyone who can push to it can change whatever you may change, as you. On a computer of yours, an SSH address works too, with your own SSH key, as does your own git sign-in for https.',
  // A token for an https address's site (0285), one for each site, given to every backup there; kept by the core as
  // every credential is (0298). Over SSH, the person's SSH key is used.
  credential: {
    label: 'Token',
    placeholder: 'ghp_…',
    help: 'A personal access token from the site, allowed to read and write its repositories (GitHub: Settings › Developer settings › Personal access tokens; GitLab: Preferences › Access tokens, with read_repository and write_repository).',
    user: { label: 'User name', placeholder: TOKEN_USER },
    travels: true,
    perSite: true,
    async check({ secret, user }) {
      const token = secret.trim();
      if (!token || /\s/.test(token)) throw new Error('A token is one word, as the site gave it.');
      return { credential: token, account: { name: user?.trim() || TOKEN_USER } };
    },
  },
});

export default defineHost({ id: 'sync-git', contributes: [gitBackup] });

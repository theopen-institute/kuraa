// A personal backup, as a component (decisions 0059, 0115): a git server (GitHub,
// GitLab, any) or a folder where one person keeps a copy of this workspace,
// pushed to after each save and fetched and merged from on Sync and every few
// minutes (decision 0039). It is its person's: what comes in from it is judged
// as work from one of their own devices. The host knows it only through the
// Sync contract in @kuraa-writer/run-kit; whoever starts the host passes it (with
// @kuraa-writer/run-components), and without it a host has no backup.
import { defineRunComponent, type Sync } from '@kuraa-writer/run-kit';
import { OnlineCopies } from './online.js';

export { OnlineCopies, copyName, shownUrl, type OnlineCopyStatus } from './online.js';

/**
 * The user name a site takes with a token where none is given: most hosts take any name with a token, and some (GitLab)
 * ask for this one; GitHub takes any.
 */
export const TOKEN_USER = 'oauth2';

export const onlineCopy: Sync = {
  id: 'online',
  label: 'Personal backup',
  description: 'Your own copy of this workspace on GitHub, GitLab or any git server. Each save goes there, and what is there comes back every few minutes, so your computers stay in step through it. It is yours alone: what comes from it counts as your work. To meet other people whose computers cannot reach yours, add a server to the workspace.',
  placeholder: 'https://github.com/you/notes-backup.git',
  help: 'Make an empty repository on GitHub or GitLab, private and shared with no one, and paste its https address; then give Kuraa a token for the site, which it asks for once the address is added. Anyone who can read it reads all of this workspace’s files except those in spaces, and anyone who can push to it can change whatever you may change, as you. On a computer of yours, an SSH address works too, with your own SSH key, as does your own git sign-in for https.',
  // A token for an https address's site (0285), one for each site, given to every copy there (0298: declared here, kept
  // by the core as every credential is). Over SSH, the person's SSH key is used.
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
  open: (ctx) => new OnlineCopies(ctx),
};

export default defineRunComponent({ name: '@kuraa-writer/sync-git', syncs: [onlineCopy] });

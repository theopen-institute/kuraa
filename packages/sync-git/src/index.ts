// A personal backup, as a feature (0422; before it a run component, 0059, 0115): one person's copy of each of their
// workspaces on a git server (GitHub, GitLab, any) or in a folder. The core does the copying: each save pushed, what is
// there fetched and merged every few minutes and on Sync, never forced, and what comes from it counted as the person's
// own work. This feature describes the kind (`kuraa.backup-kinds`): what people call it, how to get an address, and the
// token it signs in to a site with. Which backups there are is the person's settings, by workspace, kept on each of
// their computers; it is a person's feature (`"scope": "person"`), on for them everywhere unless they turn it off. On
// GitHub it makes the repository for a new workspace too, where the person ticks it (0466, github.ts), and deletes one
// it made as its backup is removed, where they tick that (0544).
import { BACKUPS, contribute, defineHost } from '@kuraa-writer/host-kit';
import { githubMaker } from './github.js';

/**
 * The user name a site takes with a token where none is given: most hosts take any name with a token, and some (GitLab)
 * ask for this one; GitHub takes any.
 */
export const TOKEN_USER = 'oauth2';

export const gitBackup = contribute(BACKUPS, {
  id: 'git',
  label: 'Personal backup',
  description: 'Your own copy of this workspace on GitHub, GitLab or any git server. Your computers stay in step through it. To share with other people, add a server instead.',
  placeholder: 'https://github.com/you/notes-backup.git',
  help: 'Make an empty private repository, shared with no one, and paste its https address; Kuraa then asks for a token. Anyone who can read the repository reads this workspace, and anyone who can push to it can change it as you. On a computer, an SSH address works too, with your own key.',
  // A token for an https address's site (0285), one for each site, given to every backup there; kept by the core as
  // every credential is (0298). Over SSH, the person's SSH key is used.
  credential: {
    label: 'Token',
    placeholder: 'ghp_…',
    help: 'A personal access token that can read and write repositories. GitHub: Settings › Developer settings › Personal access tokens; for Kuraa to make a repository for each new workspace, a classic token with the repo scope, or a fine-grained one for all repositories with Administration and Contents: read and write; to delete one it made as you remove its backup, the delete_repo scope too on a classic token. GitLab: Preferences › Access tokens, with read_repository and write_repository.',
    user: { label: 'User name', placeholder: TOKEN_USER },
    travels: true,
    perSite: true,
    revoke: 'Revoke the token you gave Kuraa there, and give a new one.',
    async check({ secret, user }) {
      const token = secret.trim();
      if (!token || /\s/.test(token)) throw new Error('A token is one word, as the site gave it.');
      return { credential: token, account: { name: user?.trim() || TOKEN_USER } };
    },
  },
  // A repository made on GitHub as a workspace is made, where a token for github.com is kept (0466).
  make: githubMaker,
});

export default defineHost({ id: 'sync-git', contributes: [gitBackup] });

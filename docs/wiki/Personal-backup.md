# A personal backup

You can keep your own copy of a workspace on a git server: GitHub, GitLab, any git host, or a
folder. It is a component (`@kuraa-writer/sync-git`, loaded with the others;
[decision 0059](../decisions/0059-online-copy-is-a-component.md)). In **Settings › Components**,
the personal backup's **Settings…**, in its Workspace column (for the open workspace), add the
address of an empty repository, such as `https://github.com/you/notes-backup.git`, then give the
token it asks for: a personal access token from the site, kept by Kuraa for that site and, if you
tick **On all your computers**, shared with your other computers. From the command line:
`pnpm host backup add <address> --dir <workspace>` (or the name of a remote already there, such as
`origin`). You can do this:

- **On a computer of yours** (the desktop app, `pnpm dev`, `pnpm host`, wherever the host listens
  only on that computer). An SSH address (`git@github.com:you/notes-backup.git`) works here too,
  with your own SSH key, as does your own git sign-in for https.
- **On a phone** ([decision 0383](../decisions/0383-a-phone-keeps-a-personal-backup.md)): an https
  address with a token. A phone has no SSH key.
- **In a browser signed in to a server**, from your seat there
  ([decision 0382](../decisions/0382-a-seat-keeps-its-persons-backup.md)): an https address on the
  internet with a token, which is kept on the server, in your seat's folder. None of the server's own
  git sign-in or settings is used. The seat syncs while you use it; your other computers sync
  when they run. A server's operator can turn this off (`--no-seat-backups`). The server itself
  keeps no backup.

Each save is pushed to it. Every few minutes it is fetched from and its work merged in, so your own
computers that cannot reach each other directly still meet through it: add the same address on
each. If one of them pushed first, this one fetches, merges and pushes again; it never force-pushes
([decision 0039](../decisions/0039-online-copy.md)).

**It is yours alone** ([decision 0115](../decisions/0115-a-personal-backup.md)). What comes in
from it is taken as your work, as if from another of your computers: judged by what you may change,
and by everyone else's devices the same way once it reaches them. It is not a way to work with other
people: a backup two people share lets each act as the other. To meet people whose computers cannot
reach yours, give the workspace a server ([Running a server](../running-a-server.md)).

**Keep it private.** On GitHub or GitLab, make the repository private and add no collaborators.
Whoever can read it reads every file in the workspace but those in spaces (which never go there),
whatever the workspace lets them read; whoever can push to it can change whatever you may change,
as you. A public repository publishes the workspace.

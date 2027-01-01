# A personal backup

You can keep your own copy of a workspace on a git server: GitHub, GitLab, any git host, or a
folder. It is a feature of yours, **Personal backup** (`@kuraa-writer/sync-git`, on unless you turn it
off; [decision 0422](../decisions/0422-the-personal-backup-a-persons-feature.md)). In **Settings ›
Workspace**, under **Personal backup**, for the open workspace, add the address
of an empty repository, such as `https://github.com/you/notes-backup.git`, then give the token it
asks for: a personal access token from the site, kept by Kuraa for that site and shared with your
other computers, unless you untick **Use on all my computers** beside it
([decision 0440](../decisions/0440-credentials-on-all-your-computers-by-default.md)).

**Made with the workspace, on GitHub** ([decision 0466](../decisions/0466-a-backup-made-with-the-workspace.md)).
Once a token for github.com is kept, **Add a workspace** offers **Back up to GitHub** under the new
workspace's name, ticked: Kuraa makes a private, empty repository in the token's account, named after
the workspace (`My-novel`, or `My-novel-2` where that is taken), keeps it as the workspace's backup
and pushes to it, with nothing to paste. Untick it for a workspace you do not want there. The token
must be allowed to make repositories: a classic token with the `repo` scope, or a fine-grained one
with access to all repositories and *Administration* and *Contents* set to read and write. Where it
cannot be made, the workspace is made all the same, and the dialog says why before it opens. For a
workspace you already have, make the repository on GitHub and paste its address as above.

**Deleted with its backup, where you tick it** ([decision 0544](../decisions/0544-a-repository-kuraa-made-deleted-with-its-backup.md)).
**Remove** on a backup whose repository Kuraa made asks first, with **Also delete its repository on
github.com**, unticked. Ticked, Kuraa deletes that repository, found by the id GitHub gave it, and no
other: it leaves one that is no longer yours, has been made public, has forks, or is shared with or
offered to anyone else, saying why, and keeps the backup. It is left too while another workspace
of yours is backed up there. A classic token needs the `delete_repo` scope
for this, beside `repo`; a fine-grained one, *Administration* read and write. GitHub keeps a deleted
repository for 90 days, to restore from your account's Settings › Repositories. A repository whose
address you pasted, or one made before Kuraa kept which it made, is never deleted from Kuraa, and
removing a workspace from your list deletes nothing. Only on a computer of yours, not from a browser
signed in to a server.

The address and the token are kept with your settings, so your other computers back the workspace up
to it too as they open it, with nothing to add there: a workspace you copy onto another computer
from your list of workspaces backs up from the start. Where a computer has no token for the site (you
unticked it, or it cannot open what your other computers sealed: sign it in again from the device keeping your identity), the backup
says so, and is tried again as soon as you give one.

**A workspace comes back from its backup** ([decision 0445](../decisions/0445-a-workspace-copied-from-its-backup.md)).
Copying one of your workspaces onto a computer (the workspace menu's *Open … here…*, or the welcome on a
new computer) tries your computers that hold it first; where none answers within 15 seconds (5, where none of them
has been seen in the last minute: [0782](../decisions/0782-what-a-copy-and-a-backup-say-of-how-they-stand.md)), or none
holds it any longer (a lost laptop), it is copied from a server that holds the workspace, where one answers and it
is not sealed to it ([0789](../decisions/0789-one-of-your-workspaces-from-its-server.md)), else from its backup, and the menu and the notice
say so (*looking for Mateo's Mac, else your backup at github.com/you/notes-backup*). What makes it that workspace (its id,
secret and who is in it) comes from your settings, and its history from the backup; files only some
people may read (spaces) are not in a backup, and arrive once a device of the workspace is met. A workspace that does not sync yet starts to as you add a
backup, so your computers know it as the same one. Your backups are kept only where your settings
are: not on a computer with no identity yet, not in `pnpm dev` (it only reads your settings, unless `KURAA_YOU=on`), and not from the
command line; there the panel says so and offers no address. You can add one:

- **On a computer of yours** (the desktop app, `pnpm dev`, `pnpm host`, wherever the host listens
  only on that computer). An SSH address (`git@github.com:you/notes-backup.git`) works here too,
  with your own SSH key, as does your own git sign-in for https. Where your git settings send the address
  elsewhere (`url.….insteadOf`), the backup says where it goes ([1157](../decisions/1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md)).
- **On a phone** ([decision 0383](../decisions/0383-a-phone-keeps-a-personal-backup.md)): an https
  address with a token. A phone has no SSH key.
- **In a browser signed in to a server** that you made one of your devices
  ([0702](../decisions/0702-one-holder-and-devices.md)), from your server device there
  ([decision 0382](../decisions/0382-a-seat-keeps-its-persons-backup.md)): an https address on the
  internet with a token, which is kept on the server, in your server device's folder. None of the server's own
  git sign-in or settings is used. The server device syncs while you use it; your other computers sync
  when they run. A server's owner can turn this off, by setting Personal backup **Always off** for the people using it ([0950](../decisions/0950-who-uses-a-server-from-a-browser.md)). The server itself
  keeps no backup.

Each save is pushed to it. Every few minutes it is fetched from and its work merged in, so your own
computers that cannot reach each other directly still meet through it. (A server device backs up only to an
https address among yours: a folder or an SSH address is left to your own computers.) If one of them pushed first, this one fetches, merges and pushes again; it never force-pushes
([decision 0039](../decisions/0039-online-copy.md)).

**It is yours alone** ([decision 0115](../decisions/0115-a-personal-backup.md)). What comes in
from it is taken as your work, as if from another of your computers: judged by what you may change,
and by everyone else's devices the same way once it reaches them. It is not a way to work with other
people: a backup two people share lets each act as the other. To meet people whose computers cannot
reach yours, give the workspace a server ([Running a server](Running-a-server.md)).

**One address, one workspace** ([decision 1077](../decisions/1077-a-backup-of-its-own-for-each-copy.md)). Give each
workspace a new, empty repository. An address another workspace of yours is backed up at is refused, as what is there is
merged in. A copy of a workspace that is backed up (one you duplicate, or a separate copy you move to or join beside
yours) gets a repository of its own where Kuraa made the original's. Otherwise the copy says it has no backup (**No backup**, among what waits for you in the window's row, on each of your devices that has the copy), with **Add
a backup…** to give it an address; where the original has several, each one missing is asked for in turn. The original's
backup stays as it is.

**Keep it private.** A backup is a copy of your computer's, as a backup of a folder on your disk is: everything you
read in the workspace is kept there as it is, plain, even where the workspace is sealed, files only some people read
included where you are among them, colleagues' work among it; what you do not read is not there
([0757](../decisions/0757-the-workspaces-own-history-sealed.md)). Restoring from it needs no key, and keeping it safe is
yours. On GitHub or GitLab, make the repository private and add no collaborators: whoever can read it reads all that,
whatever the workspace lets them read, and whoever can push to it can change whatever you may change, as you. A public
repository publishes the workspace.

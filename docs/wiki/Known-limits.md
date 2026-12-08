# Known limits

- Two people typing at exactly the same caret position interleave their keystrokes. Text still
  converges; typing anywhere else in the same paragraph does not interleave.
- Conflicts are kept a block at a time (a whole paragraph), not marked within a sentence.
- The Windows and Linux packages have not yet been run on Windows or Linux; only the macOS one has
  been tested. On Windows the desktop app cannot serve its workspaces' git over HTTP (`git clone` from
  a host's `/git`): the git it ships has no `git-http-backend`.
- Edits made while disconnected are kept and sent on reconnect; if the room's session ended
  meanwhile, they are carried into the new one, but only while the page stays open: edits not sent
  before the page was closed are not carried across a reload.
- Edits not yet committed when the network parts are in both sides' rooms; where both sides then
  edit the same paragraph beside them, the merge keeps a conflict block
  ([0077](../decisions/0077-one-leader-per-room.md)). A device that does not lead a room renders
  the file as last committed.
- The corpus does not yet include real working files from the project's first users.
- A repository with sha256 ids cannot be a workspace: libgit2, the host's git, reads only sha1 repositories as
  Kuraa carries it ([0346](../decisions/0346-libgit2-the-hosts-only-git.md)).
- Symbolic links in a workspace are listed but never opened or followed, and files not saved as
  UTF-8 (a Latin-1 `.bib`) are not opened for editing ([decision 0037](../decisions/0037-host-safety.md)).
- While git is in the middle of an operation in the folder (a rebase, a merge with conflicts), or no
  branch is checked out, nothing is saved: edits wait in the app until it is done. A branch switched
  outside the app moves open files to that branch's version, saving their edits on the old branch.
- A change to who is in, made on a device long offline (or backdated on purpose), can still undo one
  settled long ago: nothing yet bounds how far back "at the same time" reaches. [The policy](Policy.md)
  says what will change that ([0504](../decisions/0504-the-policy-settled.md)).

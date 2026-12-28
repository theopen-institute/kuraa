# Known limits

- Two people typing at exactly the same caret position interleave their keystrokes. Text still
  converges; typing anywhere else in the same paragraph does not interleave.
- Conflicts are kept a block at a time (a whole paragraph), not marked within a sentence.
- Kuraa's pages need Safari 16.4 or later (or Chrome 98, Firefox 94): the desktop app on a Mac shows them in the
  system's Safari engine, so a Mac not kept up to date (macOS 12.0.1 came with Safari 15.1) needs Software Update's
  latest macOS update first. Where the engine is older, the page says so in place of opening
  ([0845](../decisions/0845-a-browser-too-old-says-so.md)), and the desktop app offers **Open Kuraa in Your Browser**:
  Chrome, Firefox or another browser on the Mac, never Safari, with the app kept open, as it runs the workspaces
  ([0848](../decisions/0848-open-kuraa-in-your-browser-when-the-engine-is-too-old.md)).
- The Windows and Linux packages have not yet been run on Windows or Linux; only the macOS one has
  been tested. On Windows the desktop app cannot serve its workspaces' git over HTTP (`git clone` from
  a host's `/git`): the git it ships has no `git-http-backend`.
- Edits made while disconnected are kept and sent on reconnect; if the room's session ended
  meanwhile, they are carried into the new one, but only while the page stays open: edits not sent
  before the page was closed are not carried across a reload.
- Edits not yet committed when the network parts are in both sides' rooms, and committed on both.
  Where one side then types on beside or among them, they come in once
  ([0851](../decisions/0851-what-a-busy-device-typed-comes-in-once.md),
  [0892](../decisions/0892-merge-version-12-fewer-conflicts-kept.md)); paragraphs or other blocks both sides then
  add at one place are both kept (0892); where both sides type words beside them at the same place, the merge keeps a
  conflict block ([0077](../decisions/0077-one-leader-per-room.md)).
  A device that does not lead a room renders the file as last committed.
- The corpus does not yet include real working files from the project's first users.
- A repository with sha256 ids cannot be a workspace: libgit2, the host's git, reads only sha1 repositories as
  Kuraa carries it ([0346](../decisions/0346-libgit2-the-hosts-only-git.md)).
- Symbolic links in a workspace are listed but never opened or followed, nor committed (one the history already has
  stays as it has it), and files not saved as UTF-8 (a Latin-1 `.bib`) are not opened for editing
  ([decision 0037](../decisions/0037-host-safety.md), [0618](../decisions/0618-one-process-to-a-folder-and-no-link-committed.md)).
- A workspace's folder is open in one Kuraa at a time on a computer: another (the desktop app, a `pnpm dev`, the
  command line's host, the notes app) refuses it while it is, saying so
  ([0618](../decisions/0618-one-process-to-a-folder-and-no-link-committed.md)).
- While git is in the middle of an operation in the folder (a rebase, a merge with conflicts), or no
  branch is checked out, nothing is saved: edits wait in the app until it is done. Meanwhile that device
  leads no shared document: others go on without waiting for it, and its own edits join theirs once it is
  done ([0865](../decisions/0865-a-device-whose-git-is-busy-leads-no-session.md)). A branch switched
  outside the app moves open files to that branch's version, saving their edits on the old branch; the
  files fewer people read become that branch's too, which git alone does not switch (their changes not
  yet saved are saved on the old branch), also where the branch was switched while the app was closed.
- A change to who is in, or to who may do what, counts as soon as it arrives, but is settled only once the
  workspace's primary device, one of its owner's, has placed it in a checkpoint: until then, a change made elsewhere at the same time
  may still come before it. While that device is away, nothing settles (the changes count all the same); if it is lost, its owner signs it out in Settings › You (their identity's word: a device that cannot reach their identity removes it from the workspace and no more, which makes no other the primary one) and another of their devices takes over (where they have several left, the one they choose under People); to move it off a device seldom open, the owner chooses **Change the primary device…** under How it is kept (Settings › Workspace) on that device
  ([0903](../decisions/0903-the-policy-settled-by-checkpoints.md); [The policy](Policy.md)). Someone let in by a
  link that was cancelled just after may, where a stranger's device has meddled, be read as not let in: they are
  let in again ([1020](../decisions/1020-the-log-begun-again-in-place.md), *The third full audit*). A workspace
  whose owner's device has not opened it since it was updated has no checkpoint yet: there, as before, a
  change made on a device long offline can still undo one made long ago.
- A workspace's owner, and the servers they or an admin give it to, read everything in it, files only you read
  among them; a server one of its members made their device holds it too. And all that changes your identity rests
  on the one device or server that keeps it: while a server keeps it, its admins can act as you (your recovery key
  lets you leave, it does not prevent that), and *confirm it is you* asks nothing on Linux, on a Mac without a
  password, or without Windows Hello ([0702](../decisions/0702-one-holder-and-devices.md)).
- A computer removed while offline (stolen, say) that has not heard of its removal still lets in whoever opens a link
  it made and meets no other device of the workspace, and takes what they write, until they meet one. Many identities
  made at once to flood a workspace's policy can still fill it, as one member no longer can
  ([0702](../decisions/0702-one-holder-and-devices.md)).
- Someone removed from a workspace, or holding a device of it that was lost, still knows its secret, which stays
  ([1056](../decisions/1056-a-workspaces-secret-that-stays.md)). They are let in nowhere and read nothing, and can still find the workspace's devices on the network, those
  added since too, be told by one whose device it is (its name, its person's name), and ask a device whether it
  holds the workspace still. To be rid of them wholly, the workspace is begun anew as a copy of its own.
- A device of yours that you removed keeps its copy of your own key and of your settings key as of its removal: no
  removal makes either anew ([1058](../decisions/1058-what-only-fraud-asked-for-taken-out.md)). It is turned away by your
  devices and servers, so it is given nothing new. If whoever holds it gets hold of what is sealed for you some other
  way (a copy of a workspace's folder, of your settings), it opens it, also what was sealed after the removal. If
  that matters, change the credentials your devices share where each was made, and begin the workspace anew.
- Whoever runs part of the public directory devices meet through (the DHT), or watches it, sees a workspace's devices
  under a name made from its secret that changes each week, each under its own key, which stays
  ([1040](../decisions/1040-joining-leaving-and-coming-back-on-one-set-of-rules.md)), and their internet addresses. They learn nothing of what is in a workspace, what it is called, or who the people are, nor its ID, which a
  device tells only its own ([0050](../decisions/0050-networking-review.md), [0136](../decisions/0136-what-a-review-of-the-whole-application-found.md),
  [0674](../decisions/0674-a-hello-names-its-workspace-only-to-its-own.md), [0677](../decisions/0677-a-device-key-of-the-week.md)).

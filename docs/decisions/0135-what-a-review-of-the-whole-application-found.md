# 0135 · What a review of the whole application found, and the first of what changed

> Changes which requests the host takes and how it calls git ([0037](0037-host-safety.md),
> [0075](0075-review-fixes.md)), how saves are committed ([0026](0026-commit-messages-and-history.md)),
> how what is refused is judged ([0066](0066-permissions-without-a-centre.md) step 4,
> [0072](0072-ranks-devices-and-changes-not-kept.md)), what a client keeps of a room
> ([0027](0027-room-seeds.md), [0057](0057-opening-files-quickly.md)), how display math is read
> ([0008](0008-markdown-cues.md), [0004](0004-oracle-known-differences.md)), how a server's launcher
> counts starts ([0052](0052-the-server-updates-itself.md), [0099](0099-servers.md)) and how a Word
> document is split ([0116](0116-importing.md)).
> `PROTOCOL` is now 14 and the Pandoc type's version 5: devices and clients running an older kuraa
> do not sync or share rooms of Markdown documents with these until updated.

**Status: built, in part.** The owner asked for a review of the whole application (bugs, risks,
areas for improvement), then to start fixing what it found. Seven reviews, one to an area (the
host, the network of devices, running code, the client, the formats, the components, the shells
and releases), found some eighty things. These are the first fifteen fixed, the worst first; each
has a test, and what is not done yet is at the end.

## The host

- **A repository inside a workspace is never looked into.** A folder with a `.git` of its own (a
  project someone was sent, unpacked into a workspace) was staged as a link to its commit, and from
  then on the host's `git status`, before every run and render, ran git inside it, with that
  repository's settings: `core.fsmonitor` there names a program, which ran as the person, outside
  Podman. Now status and diff pass over every such folder (`diff.ignoreSubmodules=all` on every
  git the host runs), and nothing the host stages takes one in (`Git.stage`, `nestedRepos`:
  left out of `git add` by name, since `git add -A` looks into one already in the index whatever
  the setting). `initWorkspace` stages the same way. No path through any `.git`, at any depth,
  is read or written through the API (before: only the workspace's own).
  A real submodule is passed over likewise: the host never showed what was in one, and a folder
  holding one that is renamed in the app loses its link (git, by hand, for those).
- **The workspace's own folder is never deleted or moved.** `DELETE /api/files?path=.` (or `/`,
  or `a/..`) resolved to the workspace itself and removed it, `.git` and all. A path that names
  the workspace is refused wherever a file or folder is named (`relPath`).
- **Saves are committed from the index, as a tree** (`commitFromIndex`, as syncing workspaces
  always were, unsigned): `git commit` ran this computer's hooks and signed with its key, so a
  hook that failed, or a key that asked for its passphrase, stopped every save of a workspace not
  shared with a device.
- **A request whose address cannot be read is answered.** `GET //` threw before the hub's own
  handling and before its checks; each was an error nobody caught, and past twenty a minute the
  hub stops (lastresort.ts): twenty-one requests, from any page open in a browser, stopped the
  app. Now 400 (`requestUrl`), from the hub and a workspace's host, and an upgrade so addressed
  is closed.
- **A file hidden from a document's readers is hidden however its name is written.** A render
  without Podman (0107) compared the name asked for with the hidden names exactly: on macOS and
  Windows `PRIVATE/pay.csv` is `private/pay.csv`, and an export to HTML could embed it.
  `isHiddenPath` asks the file system whether the two names are one file. Not done: Podman's
  mounts hide by name too, and on a Mac or Windows host the same spelling probably reaches the
  file inside a session; that needs a view of the workspace made for the session, not a mount
  over each name.

## The network

- **A device's name is always one git takes as a remote's.** Every device makes a remote of each
  other device's own name for itself. `a..b` and `laptop.lock` passed `remoteName` and failed
  `git remote add`; after that no record was taken, no policy operation could be made (the
  device could not be removed), and syncing did not start again. `remoteName` lets none through,
  and a remote that cannot be added by its name is added as `device`: one device's name stops
  nothing.
- **A refused change stays refused merged beside an allowed one.** The gate judged commits in
  the order git lists them, a change by someone who may taking up whatever was refused before it.
  Of two changes to one file made side by side, the one listed last decided, and the merge's
  maker chooses that by the order of its parents: Bo, who may not change `notes.md`, changed it,
  merged it with Ada's change with his first, and devices that had neither took it. What is
  refused now follows the history: a change takes a refused one up only made on top of it; at a
  merge it stands unless the merge has the file as it is on a side where nothing is refused.
  Devices judge alike only on the same rule, so `PROTOCOL` is 14.

- **A history of permissions far larger than people make no longer holds or stops the program.**
  Anyone in a workspace may make `admit` operations, as many as they like; every device keeps
  them and passes them on. Working the policy out kept, for each operation, the whole policy
  before it and the names of all in its past: 1.1 GB for 4,000 made one after another, and out of
  memory at 8,000, on every device, at every start. Now a past is bits by place in the order
  (`Past`), what is kept of the policy before each is the little later asked of it (`Before`),
  and the line is applied in place: 39 MB for the 4,000, and 8,000 in under three seconds.
  That leaves operations made side by side, each judged by its own past put together afresh:
  the cube of their number (36 seconds for 1,000 in two lines), which someone can make by design.
  So the working out counts what it does (`WORK_MOST`, the same count on every device for the
  same operations) and stops past it, as it does past `OPERATIONS_MOST` operations, saying so
  (`PolicyTooLarge`); and records that would make it so are not kept (`Identity.takeRecords`
  sets the records back as they were, and remembers those refused, so they are not worked out
  again each time a device passes them on). The device goes on with the policy it had, says why
  in its log and under **This device** (`tooLarge`), and takes what people do make as ever.
  Not a rule of the policy: nothing changes in what counts, and `PROTOCOL` is not changed for it.
  What it does not do: a device that took such records before this, or made them itself, cannot
  work its policy out, and says so instead of syncing; and the devices that refuse them wait for
  ever for work that names them. A workspace so filled has no way back yet (see below).

## The client

- **Edits made offline reach the host when the page is next opened.** They were kept in the
  browser's cache of the room. Fifteen minutes after its last connection closes the host lets a
  room go, and the next is another; a page loaded again (or closed, and opened the next day) then
  deleted the old room's cache, and what was typed offline with it, under a banner that had said
  *Your changes are kept*. While edits are on their way, the room as the host last had them all
  is kept with the cache; an earlier room's cache stays until what it holds that the host never
  had is carried into the new room (`RoomConnection.left`, `settle`), merged as when a room is
  replaced under an open page (0075).
- **A link clicked in a document that may not be changed is not the browser's to follow.** In a
  past version, a copy kept from an outside edit, a document someone may only read, a plain click
  left the app for the link's page, or for an address of the host's that is no page. It opens
  the link as ⌘-click does: a web address beside the app, a file of the workspace here.

## The formats

- **Display math that is not a block of its own no longer takes in the rest of the file.**
  micromark takes any line starting `$$` for the start of a block of math, ended only by a line
  of `$$` alone. `$$\begin{aligned}` … `\end{aligned}$$`, as people who write LaTeX type it, and
  a block closed by `$$ {#eq:one}` (pandoc-crossref), became one block to the end of the file;
  an edit in it took the opening line out and added a `$$` at the end. Read as Pandoc reads
  them, math within a paragraph, and what follows read afresh (`unfenceMath`). `$$ x $$`, spaces
  inside, is math (Pandoc's rule about spaces is for `$…$`). Not inside a list item or a quote,
  where the block still ends at the item's end. The Pandoc type's version is 5.
- **A file that begins with a byte order mark** (saved on Windows) **is read as one without.**
  micromark passes over the mark and counts from after it, so every place it named in the source
  was one short: a code block lost its language (an R chunk could not be run), citations, spans
  and heading attributes were plain text, escaped on the next edit, and a move found no link to
  follow. The file keeps its mark.
- **Constructs by name, written again and compared with Pandoc's reading**
  (`regenerated.test.ts`): the corpus compares what is read, and the fuzz inserts words; neither
  wrote a named construct again from the document. New cases go there.

## The components

- **An annotation file that is no page as it stands is never taken for an empty one.** Cut
  short, or left with a conflict by another program, it read as holding nothing: merged, every
  comment in it went, on every device; saved, it was written over with what was changed there
  alone. Such a file is merged as text, by line, and left as it is by a save (`isPage`), as the
  codebook already was.
- **One workspace's codes are not another's.** The annotations feature kept one codebook for
  the life of the page, so a workspace opened after another was offered the first one's codes,
  and coded with them. Read afresh as each workspace is opened (`activate`).
- **A Word document split into chapters gives each the notes it marks.** Pandoc writes every
  footnote at the end of the file: split, they were all the last document's.

## The server

- **Its launcher counts only a start that updates itself.** Every command run through it
  (`--version`, `update`, `server status`) counted as a start of a newly placed version that had
  not run well: four of them marked a good release failed, never to be taken again. Only a start
  with `--auto-update` ever says a version ran well, so only those count.

## Not done yet

Each of these is the owner's to decide before it is built.

- **Linux updates of the desktop app are checked by a checksum from the same release, not a
  signature** (0051 says trust is the signature; that holds on macOS and signed Windows), and a
  `.deb` or `.rpm` installs as root. It needs a key and a signing step in the release workflow,
  as the server has, or no self-update of packages until the Tauri app ships.
- **Nothing in the policy bounds the operations one person adds.** A device now refuses a history
  it cannot work out (above), which keeps it running; the workspace is still spoilt for those who
  took it. A cap in the rules themselves (so many operations a person, an `admit` already made
  counting for nothing, neither to be named as a parent) is a change to the policy every device
  must apply alike, by the owner's `rules` (0121); and a workspace so filled needs a way to be
  founded again, which only workspaces from before 0066 have.
- **What a session may not see is fixed when it starts; R's package cache is written by any
  workspace's installs; `.kuraa/run.json` builds images where installs are off; sessions are
  not capped.** The running-code review, findings 3 to 6.
- **Incoming work stops at a file changed on disk with no room open; a conflict with what is
  being typed sets the other side's whole file aside; a file renamed while someone types in it
  loses the keystrokes of that moment.** The host review, findings 3 to 5.
- **A figure's caption loses its citations and emphasis when its paragraph is written again; a
  `|` in code breaks a pipe table; CRLF files; a line break at a paragraph's end.** The formats
  review, findings 4 to 15.
- **No warning on closing a browser tab with edits not yet sent** (they are now kept for the
  next visit); the desktop apps must not ask it of their own window.
- The rest: comment authors shown by a name they chose, what a device says before it knows who
  asks, the Tauri updater for packages, a release never started before it is published, and what
  is slow on large documents and workspaces.

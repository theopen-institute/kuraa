---
status: in progress
area: process
changes: [0037, 0075]
---
# 0136 · What a review of the whole application found, and what changed

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0479](0479-several-people-signed-in-at-once.md), [0517](0517-the-secret-by-the-order.md), [0531](0531-a-tab-asks-while-a-workspace-opens.md), [0615](0615-frames-under-the-connections-limit-and-before-hello.md), [0653](0653-typed-in-as-it-opens.md), [0654](0654-a-link-shown-from-the-device-that-holds-it.md), [0674](0674-a-hello-names-its-workspace-only-to-its-own.md), [0793](0793-each-makers-share-of-records-of-who-people-are.md), [0804](0804-git-audited.md), [0807](0807-edits-signed-by-their-device-and-what-links-hold.md), [0809](0809-edits-kept-on-the-disk-as-they-come.md), [0901](0901-a-fetch-waits-to-be-let-in-and-a-refusal-says-why.md), [0916](0916-the-removal-carries-the-secret.md), [0941](0941-junk-kept-out-of-the-heads-and-the-members-share.md), [0966](0966-names-from-other-devices-taken-one-way.md), [0968](0968-the-git-program-runs-nothing-a-repository-names.md), [1020](1020-the-log-begun-again-in-place.md), [1107](1107-the-app-built-while-ci-runs.md) and [1137](1137-what-was-not-sent-is-what-was-typed-here.md).
<!-- /made -->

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
areas for improvement), then to fix what it found. Seven reviews, one to an area (the host, the
network of devices, running code, the client, the formats, the components, the shells and
releases), found some eighty things. The first fifteen, the worst, come first in each area; the
rest follow. Each has a test where one could be written; what is not done is at the end.
Also changed by what follows: what is hidden from a session and what it may install
([0014](0014-packages.md)), what is kept beside a file ([0037](0037-host-safety.md)), where
the secret is kept and which counts ([0050](0050-networking-review.md),
[0071](0071-network-review.md)), what releases are ([0051](0051-the-app-updates-itself.md)),
rooms ([0077](0077-one-leader-per-room.md)), the corkboard's keys
([0096](0096-corkboard-and-outline.md)), the workflows' token ([0112](0112-server-hardening.md)),
a link's proof ([0121](0121-server-review.md)) and the Tauri app ([0127](0127-a-tauri-shell.md)).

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
  `isHiddenPath` asks the file system whether the two names are one file. Not done, and seen in
  Podman on a Mac (6.2, libkrun, the workspace shared over virtiofs): a file hidden on its own is
  masked in a session only under the name it was given, so `private/PAY.CSV`, or the name in
  another Unicode form, reads it (on Windows too, probably; not tried). A folder hidden whole is
  safe under any spelling: Linux keeps one entry for a folder, and a mount covers it. And on every
  platform a hidden file replaced on disk (each save in the app writes a new file and renames it
  over the old; a checkout removes and makes it again) is no longer masked in a session already
  running, nor a hidden folder moved away and made again. A mount over a single name cannot be
  made sound; see [0137](0137-before-a-public-release.md).
- **Incoming work no longer stops at a file changed on disk with no room open.** A file changed
  or made outside the app, never opened, and changed too by the commits coming in, stopped every
  merge until someone opened it. `integrate` now commits such a file as it is first ("Edit …",
  "Create …", no autosave trailer; `commitInTheWay`), then merges. Files the incoming commits do
  not touch are left alone, as are links, what is no plain file, and a file deleted here. Not
  yet: `bringSpace` and a push to `/git` do not do the same.
- **What a room wrote and did not commit before the host stopped is committed at its next start.**
  A note (`.git/kuraa/rooms/<sha1>.written`) is made before a room's file is written and removed
  when it is committed; a file so noted that differs from what is committed is committed at start
  as an autosave (without its co-authors, who are not noted). Older versions pass the notes over.
- **A conflict that came in a commit stays in the document.** A change that arrived by a merge, a
  push or a `git pull` outside the app, conflicting with what is being typed, set the other
  side's whole file aside as `<name>.outside-<time>`. Where the file on disk is the committed one,
  the two are merged as 0025 merges, the type's `merge` (`mergeLines` for a type without one), and
  the conflict is in the document; the page is told `outside-change` with `merged`. A version in
  no commit, another program's save, is kept beside the file as 0037 says.
- **A file renamed or moved while someone types in it keeps what they typed.** `dropRoom` writes
  and commits until the file holds all the room does; past three rounds of someone still typing
  it tells the room `gone`, closes its connections and writes once more, and a room so closed
  never writes its old path again (`rec.gone`). The page carries what it had not sent into the
  room at the new path (`carry`, `carryTaken`), where the file keeps its type.
- **The file list is given whatever the size of one file.** Every file a type claims was read
  whole for its title and conflicts; one past what a string holds (some 512 MB) failed the list.
  A file over 8 MB is listed without either, and one that cannot be read as text, plainly.
- **Git over HTTP stops when whoever asked has gone**, a backend that answers and leaves early is
  an answer, a request ends after five minutes with nothing passing or two hours in all, and a
  push tells the host its refs changed.
- **The token is a password only to git, and a body is read only when it says it is JSON.** A
  browser keeps a name and password once given and sends them itself, with requests a page
  elsewhere makes; and a page may send a form's body, or plain text, anywhere without the browser
  asking first. Basic auth now opens `/git` alone, and a body that is not `application/json` is
  refused (415). Every caller of the app's own sets both already.
- **A file's name names that file alone to git.** `[`, `*` and `?` were a pattern: staging
  `notes[1].md` staged `notes1.md` too. Paths are literal for stage, rm, diff, checkout and log.
- **Nobody's name or message adds a trailer to a commit the host makes.** A name with a line
  break (as a page gives it on connecting) could write a `Kuraa-*` line of its choosing. Names are
  one line, and no line of a message can begin as a trailer.
- **A room nobody is in is closed once its edits are committed**, not left open for an autosave
  that failed; facts kept of files gone are let go.
- **A new file or folder is written whole and committed, or not left there**, through the writer
  that writes to a file of its own and renames it; and settings are written so too, each write
  through a file of its own (two at once shared one, and a crash between left half a file).

## Running code

- **`.kuraa/run.json` installs nothing where installs are off.** `r.packages`, `r.system` and
  `r.renv` were installed whatever `--allow-installs` said; a workspace asking for them is now
  refused, saying which setting to turn on (the desktop app's is on, the command line's off).
  The system libraries in `.kuraa/r-packages.json` are left out of an image where installs are
  off, which changes its tag: such hosts build once more.
- **A `renv.lock` is never given to a build as it is.** One with a package from an address, a
  file of its own or another host could fetch from anywhere. A lockfile is written from it with
  names, versions and sources from CRAN, Bioconductor and GitHub alone (any other refuses it),
  and restored with the image's own repositories, so a dated snapshot named in it is not used.
  This extends 0014's "only plain refs" to renv.
- **A build has bounds.** `podman build` takes the policy's memory and CPU, stops after an hour
  (`buildTimeoutMs`, an option of the Podman environment alone), and is stopped when nobody waits
  for it, the host closes or its process ends.
- **A session is shown the workspace as its document's readers may read it now.** What was hidden
  was worked out once, when the session opened. It is asked again before each run, and a session
  whose list changed is started again, saying so; a folder hidden whole is one mount, and a name
  not on disk is passed over.
- **Code runs only for a document that is there, and in so many sessions at once.** `POST
  /api/runs` took any path, and each new one opened a session; now 404, and at most eight
  (`--max-sessions`), the idle one used longest ago stopped for a new one. No run has a longest
  time yet.
- **What code leaves in scratch never stops the next session or render** (a folder it closed to
  everyone is opened and emptied, or a scratch folder afresh used); **a session dropped while it
  opens starts no process**; **Stop pressed as a chunk finishes no longer ends R** (the driver
  takes an interrupt through its whole answer); **`install.packages()` takes only the answer to
  its own asking** (each asking numbered); **two chunks with the same code each keep their
  output** (a run is matched by label, then place, then code); and **only a package's name and a
  version's shape are recorded as used**, at most a thousand a run.
- **What is built on is what was chosen.** The default images, `rocker/tidyverse:4.5` and
  `ubuntu:24.04` for TinyTeX's installer, were named by tag, and pak came from an address that
  gives whatever is newest: whatever was published under those names next was taken. Now the
  images are named by their index's digest, for every processor, the tag kept for reading
  (`pins.json` in engine-r and tool-tinytex), and a workspace naming the default by its tag gets
  the pinned one (any other `r.image` or `--r-image` is taken as given). pak is a release
  (`pins.json`), each file checked against its SHA-256 before it is used: pak's own build for the
  image's R and processor, else CRAN's source, compiled (some seventy seconds more, when an image
  is built). Updating is a step taken on purpose: `node scripts/pin-images.mjs` says what would
  change, `--write` changes it. The images' tags change with this, so each host builds the R
  image once more, and TinyTeX's installer image when next needed.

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
- **A stream between devices is opened only for a device let in.** A git or tunnel channel was
  opened for whoever asked and took up to 2 MiB before any request was refused, 32 at once.
  It is closed at the other end until the device has been let in.
- **The rooms one device is counted as having open have a most** (1,024, `ROOMS_MOST`), and a
  room's key or a session's id longer than any made is not kept (0077).
- **The config that holds a workspace's secret is this user's alone.** `.git/config` holds
  `kuraa.secret`; git makes it readable by everyone on the computer. It is set to 0600 before
  the secret is written and when a device starts (not on Windows); git keeps the mode.
- **A secret made by a device since removed does not count.** The latest secret on record counted
  whoever made it, so one a member made while still in, dated after the remover's and shown to
  some devices only, kept those apart from the rest. The latest of a device not out counts
  (`applySecret`), worked out again when who is out changes. Devices on an older version keep the
  old rule until updated. Not done: where every secret on record is by devices now out and none
  was made since (someone removing themselves), what counts depends on what arrived first.
- **A device that joined by a link is let in by members that have not heard of it.** Since 0121 a
  link is let in only with the key's word for its holder's signing key, sent only while joining,
  so a device whose way in went offline first was turned away by the rest. Joined, it shows a
  member that word with the link (`signer`, `linkProof`) until that member has acknowledged its
  join (`Identity.holdsJoin`). One join may then have two `admit`s.
- **A device tells whoever connects nothing of who it is.** Its first hello goes before it has
  heard anything, and anyone who knows a device's key may connect (by the DHT, or the TCP port):
  keys go in clear on the local network, DHT nodes see them, and those once in know them. The
  hello carried the device's name and version, and to any device it did not know, its proof: its
  person's name and identity, their key events, and every policy operation its key had signed
  (for someone who runs the workspace: other people's ids, groups, paths, links). Now each hello
  carries `belongs`, an HMAC of the two keys by the workspace's current secret
  (`belongsFor`); the name and version go only to a device paired, one that has shown it belongs,
  or from a device joining; and the proof only in a second hello, once, to a device that has
  shown it belongs and says it does not know this one. The proof carries only what puts a
  device in: the key, its vouch, the key events and its `join`s (0072). A device that shows it
  belongs and sends no proof is waited for (the hello's time limit), not turned away; and one not
  known to an older-built device of the same workspace now proves itself when asked, where it was
  turned away. Not done: the workspace's id and the commit it was forked from still go to
  anyone; two devices on different secrets (one missed a renewal) no longer let each other in by
  proof, meeting as before where each already knows the other; and someone out who still holds
  the current secret (no renewal followed) can still ask for proofs.
- **What a fetch from a device brings is checked as git checks what it is handed**
  (`fetch.fsckObjects`, `transfer.fsckObjects`; `FSCK`, `fetchWithin`). A tree with an entry
  named `.git`, a `.gitmodules` naming a command, an object that is not what it says were kept as
  sent; now none of such a fetch is kept, and the log says which object and why. What old
  histories made by other programs hold, and hosting sites take, still passes: file modes written
  with a leading zero, and time zones and dates written oddly. The owner chose it knowing that a
  workspace whose history holds anything else git's checks object to stops syncing to updated
  devices (older ones still fetch it); and a first copy of a large workspace is somewhat slower.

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
- **A browser tab asks before it is closed with edits not yet sent.** They are kept for the next
  visit, but someone closing the tab takes them to be saved, and may next open the document on
  another computer. Only the page in a browser asks (`leaveGuard`); a desktop app's window is never
  kept from closing.
- **A document opened again under someone writing leaves them where they were.** A feature turned
  on or off, one seeded, or the room replaced rebuilt the editor and lost the selection, the focus
  and the place scrolled to; they are put back where the document is the same, and nothing is
  rebuilt when the set of features did not change.
- **A document that may not be changed offers nothing that would change it**, and what may be
  changed is not carried over from the document open before it: until it is known, a document is
  read only. A chunk's header and its code, a click below the last block and Insert table follow.
- **AltGr types its character and is no shortcut.** Windows tells AltGr as Ctrl and Alt, so a
  Polish keyboard's ó opened the Outline.
- **Find marks and replaces the words it found** after a character whose lower case is longer
  (İ), and marks nothing once its bar is gone.
- **A notice with the words of an earlier one is shown again**, and **one not about the open
  document stays when another is opened** ("an update is ready: Restart now").
- **A remembered open file that is no longer there opens a blank document**, not an empty pane.
- **A name in a request's path is one part of it** (`team#1` was `team`).
- **A keystroke in a long source file highlights only what changed.**

## The formats

- **Display math that is not a block of its own no longer takes in the rest of the file.**
  micromark takes any line starting `$$` for the start of a block of math, ended only by a line
  of `$$` alone. `$$\begin{aligned}` … `\end{aligned}$$`, as people who write LaTeX type it, and
  a block closed by `$$ {#eq:one}` (pandoc-crossref), became one block to the end of the file;
  an edit in it took the opening line out and added a `$$` at the end. A block of math now
  starts only where Pandoc sees one: `$$` alone on its line, closed by `$$` alone within the same
  list item, quote or note, and no line between that starts `$$` with more after it; anything
  else is math within a paragraph (`blockOfMath`, a check within micromark's own reading, at the
  top level and in every container alike, each line read once: 20,000 such blocks in a second
  or so). A label after the closing `$$` gives math in a paragraph, then the label. `$$ x $$`,
  spaces inside, is math (Pandoc's rule about spaces is for `$…$`). The Pandoc type's version
  is 5.
- **A file that begins with a byte order mark** (saved on Windows) **is read as one without.**
  micromark passes over the mark and counts from after it, so every place it named in the source
  was one short: a code block lost its language (an R chunk could not be run), citations, spans
  and heading attributes were plain text, escaped on the next edit, and a move found no link to
  follow. The file keeps its mark.
- **Constructs by name, written again and compared with Pandoc's reading**
  (`regenerated.test.ts`): the corpus compares what is read, and the fuzz inserts words; neither
  wrote a named construct again from the document. New cases go there.
- **A figure's caption keeps its citations, math, emphasis and links** when its paragraph is
  written again: the image keeps its description as written (`altSource`) until it is described
  anew in the dialog.
- **A bar in a pipe table's cell never divides the row.** Every `|` in a cell is escaped
  (`\vert{}` in math); a table Pandoc and GFM split differently (a bar in code) stays raw.
- **A file whose lines end CR LF** is read as LF, with every place counted in the file, and what
  is written again ends its lines as most of the file does (`windows-line-endings.md`).
- **A line break at a block's end, and spaces before a paragraph's first word, are not written**:
  Markdown has no form for either (the break was written as a backslash).
- **Lists:** a fenced div or a definition list in an item stays in it; in a tight list only a
  nested list or code follows a paragraph on the next line, the reader counting alike
  (`followsClosely`).
- **A header closed with `...` is the document's header** (`front_matter`, `close`), and code,
  chunks, math and the header keep the blank lines they end with.
- **Written back as they were:** `\ `, a TeX command of one letter, `#.` (a list Pandoc numbers),
  a span within a link, a grid table holding `\[1\]`, a space within super- or subscript (`\ `),
  a heading of attributes alone (`## {#id}`); a footnote's label and an inline note typed in
  their dialogs are made ones a file can hold (`noteLabel`, `noteText`), and a backtick fence's
  language holds no backtick; an autolink's address is written as it is, while it is one (a
  scheme or an address of mail, no space or angle bracket, no `|` in a table's cell), else as
  `[…](…)`, and nothing within it is read as script, citation or TeX; math followed straight by a
  digit is written `$x$&#50;`, which Pandoc reads as the math, then the digit.
- **`x~~(a)~~b` is struck out**, as Pandoc reads it, where micromark leaves the tildes as text
  (not beside a third `~`, escaped, or opening before a space). Where micromark pairs them
  otherwise (two such in a line), it goes with emphasis beside punctuation, below.
- **A table keeps its columns when a link in it is rewritten** on a move or rename
  (`Reference.column`, with `room`; `displayWidth` is now the kernel's): a grid table by its
  edges, a simple or multiline one by widening each line just before the next column, its rule
  with it (`positionalTables`); a row whose later cells are empty is left as it is. Not done:
  tables the reader does not find (headerless ones, or in a list item or a quote), a line with a
  tab or a wide character at the column's edge (the target is rewritten as before), and a
  header's alignment where a link in it grows past its dashes.
- **A range of prices typed is not math**: a digit typed straight after `$…$` turns it back into
  the text typed, as Pandoc reads it (`from $5-$10`); Backspace undoes it.
- **Blocks nested without end, and long files of rules or unclosed fences, are read and
  written**: past 100 deep a block is kept raw (`NESTING_MOST`), and the two scans that were
  quadratic remember what they learnt.
- These change what some files read as, and add `image.altSource` and `front_matter.close`; they
  are under the same Pandoc type version, 5.
- Not done: emphasis beside punctuation (`x*(a)*b`, `**a.**b`), which Pandoc reads as emphasis
  and micromark does not, with no way of writing it both read alike. It needs micromark's rule
  for emphasis replaced by Pandoc's, which changes how every file is read: a decision of its own.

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
- **What annotations draw never stops the editor**, and where they are in the text is found once
  for a document and a state of the room, not by every reader at every keystroke.
- **A reply box open in the Comments panel no longer takes what is typed in the text**; the panel
  is drawn again only when what it shows changed.
- **With coding on, `##` still begins a heading**, and **a tag's menu does not outlast its
  document**.
- **Compile writes into a folder's `.kuraa-compile.yml` as it is**, keeping keys and comments
  written by hand, and its panel follows what is kept for the folder rather than putting back
  what it showed before.
- **What is typed in the Details panel is kept** when the panel closes or another document opens.
- **Details and the corkboard pass over files kept beside a document** (`belongsTo`).
- **Less of the workspace is read at common events**: details follows the files a rename, delete
  or merge names; Compile reads the compiled folder alone; Words keeps its counts by day (its
  cache's version 4, counted again once); a row of the file tree asks for its marks once.
- **A search's match is shown where it is**, after İ.
- **The sidebar's header takes only a drag that began in this page.**
- **Alt+↑ and Alt+↓ move a card or an outline row one place** in its folder's order, as in the
  file tree (0096).
- **A comment is shown as by whose own file it is in, not by the name it gives.** Each person's
  comments, replies and codings are in a file of their own (`@<identity ID>.jsonld`, 0082), which
  every device's gate keeps theirs: a change to it not signed by them is refused. But the name
  shown was the one written inside (`creator.name`), which the writer's app fills in as it likes:
  Bo could write, in his own file, a comment that said it was Ada's. Now the name is the one the
  workspace knows the file's owner by (the policy's people, by their identities: the feature
  context's new, optional `people`), wherever a name is shown (`authorOf`); the name inside only
  where nobody with that id is known (a workspace copied by hand, someone who has left), and a
  quiet note where it names someone else. `creator` is still written for other tools, its id
  made the writer's own when a room writes their file (`ownedBy`); `recent` rows carry `person`.
  In an inline thread, a colour taken earlier in it is not given again (0129, 0133). Not done: a
  margin bubble is drawn in the colour its comment kept, which says nothing of who wrote it, and
  the note shows too where someone's name in Settings differs from the one their identity gives.

## The server

- **Its launcher counts only a start that updates itself.** Every command run through it
  (`--version`, `update`, `server status`) counted as a start of a newly placed version that had
  not run well: four of them marked a good release failed, never to be taken again. Only a start
  with `--auto-update` ever says a version ran well, so only those count.

## The shells and releases

- **A release is signed, or not built.** With a signing secret not set, the Windows build went on
  unsigned and the Mac's without notarizing. With `KURAA_UPDATES` set, the Electron and Tauri
  builds now stop when what signs is missing, unless `KURAA_UNSIGNED` names the platform. Windows
  is not signed yet, so the `release` environment's `RELEASE_UNSIGNED` must be `win` (0051).
- **Each build is started once before it is published.** The release workflow starts the app it
  built (`smoke.mjs`), waits for its hub to answer, and a failure keeps the release a draft. Only
  the runner's own architecture is started; the Intel Mac and Linux arm64 builds are not.
- **`pnpm release` makes nothing origin would refuse**: it fetches first, and goes on only where
  origin's `main` is in what it releases and the tag is not there already.
- **`GH_TOKEN` is given only to the steps that build and publish** (0112); it is still there for
  the whole of each `release:*` script, which uploads too.
- **A download with the wrong checksum fails `pnpm install`**, not taken for being offline.
- **One desktop app on one data folder.** Started again, either app ran a second hub on the same
  `workspaces.json`. A second launch hands the folder it was to open to the first and ends.
- **The Electron app's pages are given only what the app uses**: writing to the clipboard and full
  screen; no camera, microphone, place, notifications or devices.
- **The Tauri app** (0127): one installed from a `.deb` or an `.rpm` updates (`latest.json` names
  `linux-<arch>-deb` and `-rpm`); one installed from a package asks for a password only on
  **Restart now**, not at every quit; its own pages are its whole origin, scheme, host and port;
  and the tests' `test_result` command is in the tests' build alone. The shell has tests of its
  own in Rust, run by the Tauri workflow.
- **`y-prosemirror` is asked for at exactly the version its patch is for.**
- **A published release does not change.** The owner keeps the repository's releases immutable
  (GitHub's setting), signing or not: a signature says who made an update, immutability that a
  release's files, its checksums and its tag stay what they were when published, whoever holds a
  token. The release workflow already builds into a draft and publishes it last. The Node workflow
  added to its release after publishing it; now it publishes once every platform is in, and a
  Node built again after is a release of its own (`rebuild`, `SLIM.rebuild` in `fetch-node.mjs`).

## Not done yet

Each of these is the owner's to decide before it is built.

- **Linux updates of the Electron app are checked by a checksum from the same release, not a
  signature** (0051 says trust is the signature; that holds on macOS and signed Windows), and a
  `.deb` or `.rpm` installs as root. Left for the Tauri app, whose updater checks a signature on
  every platform; the hand-over to it is the last download so checked. *Dropped: the Electron app is gone; the Tauri updater checks a signature (0140).*
- **To be decided before a public release** ([0137](0137-before-a-public-release.md)): nothing
  in the policy bounds the operations one person adds; R's package cache is one for every
  workspace; a file hidden from a document's readers can be read by code in a session (above,
  under the host); a run has no longest time. *Done in [0368](0368-work-sent-to-a-device-that-can-do-it.md#step-2-as-built-0137s-run-items) and [0702](0702-one-holder-and-devices.md): what is left, hidden files spelt otherwise, is in [0137](0137-before-a-public-release.md#not-done).*
- **Emphasis beside punctuation** (above, under the formats): left, by the owner's choice. *Decided against: left, by the owner's choice.*
- `--max-sessions` and a build's time limit are not in Settings; a room's `base` message keeps a
  state vector of any size; where every secret on record is by devices now out, what counts
  depends on what arrived first; the workspace's id and the commit it was forked from go to
  whoever connects, and a device's key in clear on the local network; tables the reader does not
  find keep no columns on a move. *A `base`'s state vector: bounded in [0807](0807-edits-signed-by-their-device-and-what-links-hold.md).*

---
status: in progress
area: people
changes: [0073, 0110, 0914]
---
# 0938 · Private files sealed in an unsealed workspace: sealing a space's, not the workspace's

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0960](0960-links-to-private-files.md) and [1039](1039-a-persons-key-and-three-acts.md).
<!-- /made -->

> Changes [0073](0073-encrypted-spaces.md), where a workspace is sealed or not as a whole;
> [0110](0110-the-owner-reads-everything.md), where an unsealed workspace's servers read every space; and
> [0914](0914-a-workspace-unsealed-by-its-owners-choice.md), whose unsealed workspace would keep its private files
> sealed.

**Status: steps 1 to 3 built (2026-12-19), step 4 (2026-12-22); 5 proposed.** The owner, the same day: *"yes, merge it, and begin working on the remaining parts of this feature"*. Asked by the owner, on 0914's step 2 leaving the spaces no reader
unsealed still sealed in an unsealed workspace: *"Is it possible to give users the ability to seal just some of their
spaces on otherwise unsealed workspaces? Could mixed sealed/unsealed spaces be the default, and is this a reasonable
idea? I'd want to think about the UI, but from a technical standpoint what costs does this come with?"* Then: *"This
could, for example, be a general setting: base workspace unsealed, but private documents/spaces sealed by default."*

## Why

- **It is sealing's own grain.** 0073 seals space by space: a key for each space by epoch, lockboxes for its readers'
  devices, a pack log or a sealed chain (0868) for each space. A sealed workspace is every space sealed, its own
  branches among them, as the space whose audience is everyone (0073, *The workspace's own history, sealed*). What is
  the workspace's alone is the switch: some 200 places in the host ask whether the workspace is sealed (`Policy.sealed`,
  `Policy.unsealed`), most in `core/host/src/peers/`.
- **0914 makes the state anyway.** Unseal…, as settled there, goes on without the readers who do not answer, and
  leaves their spaces sealed in a workspace judged unsealed. This record makes that state a choice too, reached from
  the other side.
- **What people mean by private.** In an unsealed workspace a file for some people is kept from the other members,
  not from its owner or its servers (0914, Privacy says so). Sealing the files for some people keeps them from the
  servers too, which is what the word leads people to expect, while the shared bulk of the workspace keeps the plain
  path: a newcomer's copy from a server, no pack logs, the server reading what it serves.
- **The reason against an option, weighed again.** 0073 kept sealing universal so that no path would be the one used
  less, where bugs hide. In a workspace partly sealed both paths run every day, side by side, on every device and
  server. That answers the bugs hiding; it does not answer the cost of the two paths, and adds the seam between them
  (below).

## What is proposed

1. **Sealed is a space's, not the workspace's.** Each space is sealed or not; the base (the workspace's own branches)
   is a space like the others. A *sealed workspace* (0073, 0778) is one whose base is sealed, and every space in it
   with it; an *unsealed workspace* (0914) one whose base is not. Whether the servers read a space, and whether the
   owner does, is judged for the space: a sealed space by its agreed audience (0073, step 5a), the servers never; an
   unsealed one as 0110 has it.
2. **A setting of the workspace's, the owner's: private files sealed.** In an unsealed workspace, a space whose audience
   is narrower than everyone in it is sealed from its making. On by default for a workspace founded after this is
   built (the owner's proposal; see *Not decided*). Turned on in a workspace already there, each private space there
   is sealed by its readers' devices as they next sync, from then on (below, 4). Turned off, the spaces already sealed
   stay so, and new private spaces are made unsealed: unsealing one is its readers' (0914, step 2).
3. **A file's own choice.** Where the setting is off, or for a file shared with everyone in an unsealed workspace,
   whether one space is sealed may be chosen in its Permissions…, by a reader of it. A space sealed this way is
   unsealed only by one of its readers (0914). Whether this is offered at all is the UI's question (*Not decided*).
4. **Sealing protects from then on.** A space sealed after it was plain starts a new epoch; what its servers already
   hold of it, plain, stays theirs. So the setting's best moment is the space's making: **New private file** (0687)
   puts nothing of the file on the base, not even its name, and with the setting on it is sealed from its first
   commit. A file narrowed from everyone by Permissions… leaves its name and its versions before on the base, plain on
   the servers, as 0687 found: Permissions… says so as it narrows.
5. **The owner.** In an unsealed workspace the owner reads everything (0110), and wanted it so (0687: *"I still think
   that owners should see everything"*). A private space sealed keeps the servers out; whether it keeps the owner out
   is the workspace's *The owner reads everything* rule (0073, step 5a), on by default in an unsealed workspace so that
   nothing the owner reads today is taken from them. Off, the owner reads a private space only where its audience
   names them.
6. **A protocol of its own.** A device that does not know a space is sealed would judge it as an unsealed workspace's,
   read by its servers, and send it to them plain. So a workspace with any space sealed syncs only with devices on the
   release that knows it, as a sealed workspace does (0073, *Decided* 15), and an older one is told a newer Kuraa is
   out. Every member's devices update before the setting is turned on in a workspace already there.

## What it costs

- **Two paths in one workspace.** Plain branches for the base and its plain spaces, sealed chains (0868) for the
  sealed ones, on each device and server, at once. The server fetches and merges the plain branches and carries the
  sealed refs as it carries a sealed workspace's; a device writes sealed refs only for its sealed spaces. Each of the
  200 places that ask about the workspace asks about a space instead.
- **The seam.** What crosses from a sealed space to a plain one is plain on the servers from then on: a file moved or
  copied out of it, and whatever the base keeps of a sealed file (links between documents, quotations, codings,
  comments, the details and shapes indexes, the links index). In a sealed workspace such things reach only the
  members; in a workspace partly sealed they reach its servers and its owner. Which features write of a file into the
  base, and which keep it in the file's own space, is not yet looked at: step 1 below.
- **What a server does, file by file.** Search, previews, publishing, running work, reports and the web app a server
  serves stop at a sealed space, unless the server is a device of a reader's (0170), and then while they are there.
  In a sealed workspace that is so of everything; here it is so of some files, and the page says why for each.
- **Joining.** A newcomer's copy of the base comes from the server, plain: the simple path. The sealed path (0757,
  step 4), not yet tried on a real second person's device, is needed only for the private spaces they are added to,
  and a failure there costs that space, not the workspace.
- **Storage and recovery.** Sealed chains are kept for the sealed spaces only, as large as their history. A sealed
  space comes back by its readers' backup keys (0073, *Keys*) and no other way; a plain one is on the server.
- **The trust, the other way.** An unsealed workspace's owner and servers read everything (0110): one rule, said
  once. Here who reads a file depends on the file, and is said for each.

## Steps

1. **What the base keeps of a file**: every feature that writes of a file outside its own space (links, quotations,
   codings, comments, indexes), listed, and each either kept in the file's space or said in Permissions…. *Looked
   at (2026-12-19)*; what it found is below (*What the base keeps of a private file*), and mending it is step 1b.
   - **1b. Made beside a file, into its space.** One way for what is made for a file to go where the file is
     (`spaceOf(doc) ?? spaceForNew(path)`, as pasted pictures already do), used by `create`, `write`, `placeNew` and
     a document's own files; a folder's order, where the folder is everyone's, leaving out the names of files in a space;
     commit messages on the base naming no path in a space. *Built (2026-12-19), but the messages*, as:
     - **A document's own files** (`<doc>.files/…`) new in no history are in their document's space, where it is in one
       (`Spaces.historyOf`): whatever commits them, a notebook's drawings among them. And what is made new asks
       `Host.spaceForNewFile`, the document's space first, then its folder's: files made (`createFiles`, an edit that
       makes a file, a file left uncommitted at a restart) and a component's `write` of a new file that is no
       document's companion, which went onto the workspace's own branch whoever read its folder.
     - **A folder's order** names no file in a space other than the order's own (`writeOrders`), and is not written
       where that leaves it as it was: a private file made in an arranged folder everyone reads changes nothing there,
       and shows at its top, as what an order does not name does (0306). Arranged by its maker, it stays there: its
       place among the others is not kept (*Later*).
     - **Commit messages on the base** that name a path in a space (a rename's references rewritten in base documents)
       name none since [0960](0960-links-to-private-files.md); a narrowing's names only what the base showed already.
2. **Sealing per space in the rules**: a space's mark, the base a space, `Policy.sealed` and `Policy.unsealed` read for
   a space; judging the servers and the owner per space; the protocol. *Built*, as:
   - **`private-sealed`** (`on`), the owner's operation, in a workspace not sealed (`ownersOnly`, `other` in a sealed
     one, `alreadyDone` where it changes nothing). On, every space there is marked `sealed` in the policy, and each made
     after it from its making; off, the marks stay, and a space made after it has none. A mark stays for good: an
     audience said again keeps it. The workspace sealed after it (`sealed`), the marks and the setting go, every space
     sealed as the workspace's. A genesis says both (`privateSealed`, a space's `sealed`), never in a sealed workspace.
   - **`Policy.spaceSealed(space)`**: every space where the workspace is sealed, else a space marked so; and
     `someSealed`, anything sealed, or the setting on. A server reads no space marked sealed, nor reads everything
     (`readAll`) where anything is; the owner reads every space still (5), and is among whom its key is sealed for
     (`audienceReaders`).
   - **Protocol 32** (`SPACES_SEALED_PROTOCOL`): the oldest synced in where `someSealed` and the workspace is not sealed;
     a device linked as the setting comes is let go, as for the marker (`turnAwayOlder`). PROTOCOL is 32.
   - `PolicyMaking.privateSealed(on)`; nothing in the app calls it yet (step 4). Tested in `policy-private-sealed.test.ts`.
3. **Both paths in one workspace**: carrying, the server's merging beside its sealed refs, the devices' sealed refs
   per space, the carries that seal a space later; tests of a workspace partly sealed. *Built (2026-12-19)*, as:
   - **By pack logs, as a sealed workspace not on sealed refs is.** Devices write a sealed pack log of every space
     they read already, sealed or not (0073, step 3a); what was missing was a carrier. Sealed refs (0868) are chosen
     by a sealed workspace as it is founded, while they are tried; a workspace partly sealed moves to them when 0868's
     step 7 makes them the one way, with every other.
   - **A server is a carrier where anything is sealed** (`someSealed`), of the sealed spaces' logs alone: a device
     says it those (`SealedPacks.say`), and it takes in no other (`takeCarried`); and of their keys' records that
     carriers keep (`SpaceKeyring`, by `sealedSpace`), as in a sealed workspace. A person's device carries nothing
     for others there: that is a sealed workspace's (0073, step 6).
   - **The plain copy let go of, space by space** (`Peers.dropSealedSpaces`): a server that held a space plain lets
     go of its refs, what it fetched of it and its files once it is sealed, and only once the logs it carries hold
     every commit it would let go of (0832, as `dropSpaces`), asked again as they grow; the workspace's own branches
     and its other spaces kept, read and merged as ever. It fetches no more of it: a device serves its refs only to
     whoever may read it.
   - Tested end to end in `servers-network.test.ts`: a space held plain by the server let go of as private files are
     sealed, the workspace's own change still reaching it plain, a reader's change carried sealed while the other
     reader is away, and read by them from the server alone.
4. **The setting and what is said**: *Private files sealed* in Privacy (0914), the owner's; New private file sealed
   from its first commit; Permissions… saying a file is sealed and what narrowing leaves behind; Privacy saying how
   many files are sealed. *Built (2026-12-22), untried on two people's real devices*, in the app's words (0954), as:
   - **Encrypt private files end to end (experimental)**, a box in Privacy, off, the owner's
     (`POST /api/workspace/private-sealed`), asked about as it is turned on: what is sealed stays so when it is off again,
     and what a server read before is read. Everyone sees how it stands: *Only private files are end-to-end encrypted.
     The servers can read everything else.* (*Only some private files*, where the setting is off and some still are), and
     how many of them they can read, as their device holds them (`PeopleInfo.privateSealed`), what is kept beside a
     document not counted apart.
   - **Permissions…** says a file or folder is, or as chosen would be, end-to-end encrypted; and, of one everyone read
     until now, that its name and earlier versions stay where everyone and the servers read them. A document's
     settings say it is encrypted (`PermissionsInfo.sealed`).
   - **New private file**'s notice says whether the servers can read it, which it never had.
   - **A server's own line** (adding one, and its page in People) says it reads everything but encrypted private files.
   - No mark in the file list: the lock says it is read by fewer, and Permissions… the rest.
5. **0914's step 2 on this**: Unseal… unseals the base and the spaces the owner reads, and leaves the workspace with
   private files sealed; asking each private space's readers is then theirs to take up or not. *Not built.*

## What the base keeps of a private file (step 1, 2026-12-19)

What follows a file into its space already: its comments, highlights and codings (`<doc>.annotations/`, written into
the document's space), pictures pasted into it, and what its header holds (synopsis, status, keywords, shapes, targets).
Links' indexes, search's and word counts are kept on each device, never synced; work run is filtered (runs-service);
live rooms and work sent elsewhere go only to whoever may read the space (`mayReadSpace`).

What lands on the base, which a server reads in a workspace not sealed, though the file is in a space:

- **Its name in its folder's order** (`.kuraa-order`, order.ts `writeOrders`): placed by the folder's readers, not the
  file's, so a file made by New private file in a folder everyone reads is named in a file everyone reads, with a commit
  saying *Order after adding …*. That is so today in every workspace, to every member, against 0687's *nothing of it,
  not even its name*.
- **What is made for it by folder** (`spaceForNew` looks at the nearest folder read by fewer, and a space of one file
  sets none): the inspector's notes (`<doc>.files/notes.md`), a document's own files (`replaceOwnFiles`: a notebook's
  drawings, uncertain), and anything a component writes with `ctx.write` that is not a companion (it never asks).
- **Commit messages and trailers on the base** naming its path: a rename's references rewritten in base documents
  (*Rename … to …*), an order changed, a narrowing (*Move … to a narrower audience*).
- **What the workspace keeps in one file**: the library's PDFs and their references (`.kuraa/sources.json`), what is
  cited (`.kuraa/references.json`), the codebook's codes, bookmarks (`.kuraa-bookmarks.yml`), a folder's Compile
  settings naming files it leaves out, saved searches.
- **What others wrote on it before it was narrowed**: Permissions… moves its mover's comments and pages, not others'
  (space-moves.ts), which stay on the base with their quotations.
- **Links to it from base documents**, and what they quote: the writer's own words, in a file everyone reads.
- **The policy**: a file in a space is named by a hash of the workspace and its path, which confirms a guess; a `rule`
  names its path in the clear.

## Not decided

- **The UI**, which the owner would think about: where the setting is, what it is called, whether a file's own choice
  (3) is offered beside it, and how a sealed file is shown in the tree and in Permissions…. *Settled (owner,
  2026-12-22): as step 4 is built; a file's own choice (3) is left out for now, as it needs a rule of its own.*
- **When it is the default.** On for new workspaces at once, as the owner proposes, or offered as experimental first
  and made the default once sealing's ways have been used by a second person's devices for a while: the caution 0914
  gave for making unsealed the default. *Settled (owner, 2026-12-22): experimental and off first; on for new workspaces
  once a second person's devices have used it for a while.*
- **Files for some people only, or for one person too.** Whether *private* means every audience narrower than
  everyone, or only files for their maker alone. *Settled (owner, 2026-12-22): every audience narrower than everyone, as
  the rule is built.*
- **The owner's reading**, (5): on by default in an unsealed workspace, as proposed, or off, so that private means
  private from the owner as well. *Settled (owner, 2026-12-22): the owner reads them, as built.*
- **Sealed workspaces after this.** Whether a workspace sealed as a whole (0073, 0778) stays a choice of its own, or
  becomes this setting with the base sealed too.

## Later

- **On for new workspaces**, once it has been used by a second person's devices, with a server, for a while.
- **An invite link saying it**: pasted, a link for such a workspace still says its owner and its servers can read
  everything in it, which says more than they can, as the link has no word for it. *Dropped: the dialog no longer says
  how a link's workspace is read (0073, step 5).*
- **A private file's place in an arranged folder everyone reads**, kept where only its readers read it (1b: it shows
  at the folder's top).
- **Commit messages on the workspace's own branch naming a path in a space**: a rename's references rewritten in base
  documents (*Rename … to …*), a narrowing (*Move … to a narrower audience*). *Done in [0960](0960-links-to-private-files.md).*

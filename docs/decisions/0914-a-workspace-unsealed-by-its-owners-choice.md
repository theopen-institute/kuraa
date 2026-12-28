---
status: in progress
area: people
changes: [0073, 0778]
---
# 0914 · A workspace unsealed: founded so unless its owner chose sealed, unsealed by their word later

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0938](0938-private-files-sealed-in-an-unsealed-workspace.md), [0953](0953-a-testers-reports-of-20-december.md), [0954](0954-end-to-end-encrypted-said-not-sealed.md), [1014](1014-a-line-earns-its-place.md), [1071](1071-a-copy-made-with-its-whole-history.md), [1074](1074-a-workspaces-separate-copies-shown.md) and [1077](1077-a-backup-of-its-own-for-each-copy.md).
<!-- /made -->

> Changes [0073](0073-encrypted-spaces.md)'s *Universal, not an option*, and
> [0778](0778-every-workspace-sealed-without-asking.md)'s step 4, the unsealed way's removal at 0.33: the way stays,
> as a state of the workspace its owner chooses, until the owner says sealing's ways are trusted on real devices.

**Status: step 1 built (2026-12-19); steps 2 and 3 proposed, for later.** Asked by the owner after two days in which a second person could not
join the Aging Project, a sealed workspace with a server: *"I'm hoping to make this workspace unencrypted for now, to
simplify pairing and storage"*; then *"Draft the record for unsealing a workspace, but we'll do it later. For now, we
should have an option for duplicating a workspace in unsealed-mode."* Step 1 is the option for now; steps 2 and 3 are
the unsealing, for later. On 2026-12-19: *"Begin 0914, step 1. It should be possible to create a new workspace
without encryption: There should be a ui pathway for duplicating an existing workspace into an unsealed one as well."*

## Why

What sealing costs was seen on the Aging Project, 2026-12-16 to 18:

- **A newcomer's copy.** Let in by a link, a joiner gets the workspace's history from a member's device, or from the
  server's sealed packs by the key in the link (0757, step 4); the server holds none of it in the clear. Two copies on
  the newcomer's computer were let in and never got the history, began histories of their own, and were refused by
  everyone from then on ([0846](0846-a-copy-holds-the-workspaces-history.md) was written the same day). Unsealed, a
  server hands a joiner the history as it did from the first server on ([0099](0099-servers.md),
  [0112](0112-server-hardening.md)): the oldest join path there is, and the one every server test tried until 0778.
- **Storage.** A sealed workspace keeps pack logs about as large as its history on every device and every server
  ([0868](0868-sealed-packs-on-refs-of-their-own.md), step 1). Unsealed, there are none.
- **What has been tried where.** Every path from a server to a joiner in a sealed workspace is tried in tests, and not
  yet on a real second person's device. The plain path has been in use since the first server.

0073 made sealing universal so that there would be one way to sync and keep (*Universal, not an option*): an option
makes every feature work, and be tested, both ways, and the bugs hide in whichever is used less. That reason stands.
Against it, for now: the unsealed way is still in the code, with the tests that try it (0778, *Tests*), since 0778's
step 4 is not done; and the owner wants a workspace that pairs and stores the simple way while sealing's ways are
tried on real devices. So the way stays, as a state the owner chooses for a workspace, said plainly where it is chosen
and to whoever joins, and the owner ends it again by 0778's step 4 when they say so.

**What this does not change: who lets people in.** 0711 holds sealed or not: a link for anyone needs an admin's device
online, a link for one person a server's. Unsealed, what changes is where the joiner's copy comes from: the server, in
the clear.

## What is decided (proposed)

1. **A workspace founded unsealed, by its owner's choice.** `NodeOptions.unsealed`, which the tests use (0778), is
   offered where a workspace is made: under **New workspace…**, and under **Make a copy…**, where a duplicate of a
   folder is opened as a workspace of your own ([0696](0696-a-copied-folder-is-not-that-device.md), hub-folders
   `own`). A box, off by default: *Unsealed: its owner and its servers read everything in it. Not recommended.*
   - **In the start, not on a device.** The choice is written in the start the workspace is founded with
     ([0712](0712-the-break-one-set-of-rules-from-a-fresh-start.md), `found`): `sealed: false`, said, where a sealed
     one says `sealed: true` and one from before 0778 says nothing. Judged as a workspace before 0778 was: the owner
     and the servers read everything ([0110](0110-the-owner-reads-everything.md)), spaces reach servers plain, no space
     keys, no pack logs, no sealed refs. The carry that seals old workspaces (`workspace-sealed`) is needed only where
     the start says nothing, so no device of the owner's seals one chosen unsealed. Until the workspace is founded (its
     first sharing), the choice is kept on the hub's entry, as `sealedRefs` is (0868), and passed as the peer option.
   - **Duplicate…** under Workspace settings, which copies the folder beside the workspace's and opens the copy as
     above, with the same box, so that a workspace need not be duplicated in Finder first.
   - **Said.** Permissions: *Unsealed: its owner and its servers read everything in it.* A link to it says, as it does
     now for a workspace not yet sealed, *Its owner, and its servers, read everything in it* (0073, step 5; *no longer
     said since 2026-12-23*). The server page says it reads it, as before 0757.
   - **Sealing it later: Seal…**, the button 0778's step 3 removed, back for a workspace founded unsealed alone, the
     owner's word (`Peers.seal`, kept for the tests). Sealed, it stays so, as any sealed workspace, unless step 2.
2. **Unseal…, the owner's word on a sealed workspace.** A policy operation `unsealed`, the owner's alone, in a sealed
   workspace, judged like `sealed` in reverse: from it on, the workspace is judged as in (1), but for the spaces still
   sealed (below); `sealedRefs` falls with it, and the owner-reads rule with the last space sealed. A rule set and a
   protocol of their own, as 0073's *Decided* 15 had for sealing: a device
   that does not know the operation would drop it as unreadable, go on judging the workspace sealed, send its servers
   sealed packs and no branches, and refuse theirs; so it is not synced with in that workspace until it updates, and
   is told a newer Kuraa is out.
   - **Each space unsealed by one of its readers.** Only a device that holds a space's key can send its branches
     plain, so a space is unsealed by a reader of it, not by the owner's word: a space the owner does not read, the
     owner cannot unseal. The owner's word unseals the base (the workspace's own branches, whose audience is everyone,
     the owner among them: 0073, *The workspace's own history, sealed*) and every space the owner reads. Each other
     space, read by people beyond the owner, is unsealed when one of its readers says yes, as one reader's yes widens
     its audience (0073, steps 2b and 5a): their device signs it, and sends the space plain as it sends its branches.
     The unsealing does not wait for them: it counts, in the one order, as the owner says it, and a space none of
     whose readers has said yes stays sealed: its servers carry its sealed packs and chains, and its readers' devices
     seal it for each other, as before. A reader who comes back later, or answers later, unseals it then; there is no
     time after which it is no longer asked. Permissions shows each reader the question for each sealed space of
     theirs (*Peter unsealed the workspace: its servers, and the owner, would read these files of yours: …*), with
     *Unseal* and *Keep sealed*; kept sealed, it is asked again only if the owner asks again. Asked by the owner
     (2026-12-19): *"Yes, each space has to be unsealed by one of the readers, by technical constraint. If possible,
     allow the unsealing to proceed and keep spaces that can't be unsealed still sealed, but allow them to be unsealed
     at a later date if/when readers come back."*
   - **Readers who would rather not.** A reader who does not want their files read by the owner and the servers keeps
     their space sealed and may fork the workspace: a copy of their own (Make a copy…, 0696), which holds what their
     device reads, sealed or not as they choose it. To the original, a space its readers keep sealed is then lost in
     effect: still carried, sealed, but read by no one who stays. The owner (2026-12-19): *"If readers don't like the
     decision to unseal, they can keep their spaces sealed and fork the repo. To the original, their sealed spaces
     would effectively be lost then."* The question to readers says so (*Keep sealed: the owner and its servers won't
     read them. You can make a copy of the workspace of your own.*).
   - **Servers readers again.** A member's device, the first to meet a server after the unsealing counts, sends it the
     plain branches of what it reads that is unsealed, as 0112 had; the server fetches and merges again (0121, 0243),
     and makes its server devices' copies from its plain copy. It lets go of a space's pack logs and sealed chains once
     that space is unsealed and its plain copy holds every tip they held, by a carry of its own (0754: scope
     workspace; needed while any is left), and keeps those of the spaces still sealed.
   - **Devices.** Each stops writing pack logs and sealed refs for each space as it judges it unsealed, and sends its
     branches plain to carriers again. It keeps a space's key and sealed logs while the space is sealed, and after,
     while any holds a commit its plain history lacks (a reader catching up from them), then lets them go
     (`space-keys.json`, `pack-logs/`, `sealed.git` for the workspace, when the last space is unsealed), by a carry.
   - **Links** made while it was sealed keep working; the key in them (0757, step 4) goes unused. A personal backup
     (0757, item 7) is plain where you read, as before.
   - **Said.** Privacy: *Unseal…*, with the question: that its owner and its servers will read everything in it that
     is unsealed; that everyone in it needs the release that knows it; and that *N* files the owner does not read stay
     sealed until one of their readers unseals them, naming them. Afterwards Privacy says *Unsealed*, and while any
     space is still sealed, *N files are still sealed, until one of their readers unseals them.* Health (0744) shows
     the carries as it shows the others.
   - **With 0868.** Sealed refs are a sealed workspace's. If step 7 has made them the one way by then, the server's and
     the devices' carries let go of chains, not logs; if not, both.
3. **Seal… after Unseal…**: (1)'s button, for an unsealed workspace whatever made it so, so that the markers alternate
   and each is judged in its order. Sealing again seals every space for its readers from then on, as 0778's carry did.

## What it costs

- **Two ways to sync and keep**, each to be tested, for as long as both exist: 0073's reason against an option. The
  tests of the unsealed way (0778, *Tests*) stay instead of being written again for a sealed workspace, and every
  change to carrying is made, and tried, twice. 0778's step 4 waits on the owner's word, and is then this record's
  (1) and (3) going too, with (2) kept or not as the owner says.
- **A workspace partly sealed.** After Unseal…, the spaces no reader has unsealed are sealed in a workspace judged
  unsealed, for as long as their readers keep them so: both ways at once in one workspace (space keys, pack logs or
  sealed chains for those spaces, plain branches for the rest), on its devices and its servers, and tried so.
- **The trust.** An unsealed workspace is 0110 again: its owner and its servers read everything, chosen by one person
  for everyone in it. That is why the box says *not recommended*, why a link to it says who reads it, and why (2) asks
  the readers.
- **A device of the owner's on an older release** does not know `sealed: false` in a start, so its carry would seal a
  workspace chosen unsealed as the owner opens it there. Every device of the owner's updates before they choose it;
  the box says so.

## Steps

1. **Founded unsealed by choice**: the box under New workspace… and Make a copy…, the entry's flag, `sealed: false` in
   the start, the carry leaving it, Permissions and the link saying it; Duplicate… under Workspace settings; Seal… back
   for an unsealed workspace. *Built.* As built:
   - **Turned round the same day** (below, *Unsealed the default*): the box is *Sealed (experimental)*, and a
     workspace is unsealed unless it is ticked.
   - **Told apart in the policy**: `Policy.unsealed`, true where the start says `sealed: false` and no `sealed`
     operation counts since. The carry's question (`maySeal`) is no where it is true; a checkpoint's genesis and a
     workspace founded again (0688, 0740) say `sealed: false` again. No protocol of its own: 0915 reserved the field,
     so every device on 0.34 reads such a start.
   - **Duplicate…** is the hub's (`POST /hub/api/workspaces/:id/duplicate`, the owner's): the open workspace's edits
     written and committed, its folder copied beside it in the host's turn (*name* copy), opened as 0696's `own` (a
     history of its own, nothing of the workspace's sync), and renamed *name* copy; a copy that could not be made a
     workspace is removed again. A duplicate of a sealed workspace holds what this device reads of it: a space this
     person does not read is not in the folder, and so not in the copy.
   - **Seal…** is Privacy's (below), the owner's (`POST /api/workspace/seal`).
2. **Unseal…**: the operation, its rules and protocol, the readers' agreement, the servers' and devices' carries, and
   what Permissions says. *Not built; later.*
3. **Seal… after Unseal…**: the markers alternating. *Not built; later.*

## Unsealed the default, sealed experimental (2026-12-19)

The owner, the day step 1 was built: *"Don't mark unsealed as unrecommended. In fact, I think we want unsealed to be
the default with sealed as an experimental feature."* And: *"Create a new section in workspace settings called
privacy, where sealing status and owner read-all status are indicated. When it's possible to change these options,
we'll do it there."* So step 1's choice is turned round, which changes 0073's *Universal, not an option* and 0778
further: sealing is a choice, and not the usual one, while its ways are tried. Built.

- **A workspace founded on a person's device is unsealed unless made sealed.** The hub's entry says `sealedRefs`
  where the person chose sealed: a workspace made sealed is on sealed refs (0868), and pack logs are not offered for a
  new one. Without it, the hub passes `unsealed` as its peers are started, and the start says `sealed: false`. So with a new workspace, a folder opened,
  a copy and a duplicate. The routes take `sealed` (`POST /hub/api/workspaces`, `…/open`, `…/:id/duplicate`). A host
  started by itself (`startHost`, the tests') founds sealed as before, unless `unsealed`; your settings' store stays
  sealed (0830).
- **The words**, with no *not recommended*. Under New workspace…: *Sealed (experimental)*, off, and beneath it *Each
  file is read only by the people chosen for it, and servers can't read it. Can't be undone. Without it, the owner and
  the servers can read everything.* Under Make a
  copy… and Duplicate…, one line: *Sealed (experimental): servers can't read it. Without it, the owner and the servers
  can read everything.*
- **No workspace is sealed by its owner's device by itself any more** on a hub: the carry of 0778 (`workspace-sealed`)
  asks `Peers.maySeal`, which is no wherever the hub passed `unsealed`, that is every workspace not made sealed. One
  from before 0778 never sealed stays as it is, its owner's to seal.
- **Privacy**, a part of Workspace settings after Permissions (`PrivacySection`), for everyone, changed by the owner:
  - *Unsealed. The servers can read everything.* and *The owner can read everything.* (*As owner, you can…*), with
    **Seal (experimental)…** for the owner, for good, onto sealed refs at once (`Peers.sealOnRefs`); or
  - *Sealed. Servers know who is in the workspace, not what is in it. A file for some people is read by them alone.*,
    with the owner's box *Owner can read everything* (0073, step 5; moved from Permissions, 0876), and for everyone
    else whether the owner does.
  Unseal… (step 2) goes there when it is built. Permissions keeps what readers are asked (0073, step 2b).
- **What it costs.** A device of an owner's on a release before this one does not know the choice and still has the
  carry: it seals a new workspace as its owner opens it there. Every owner updates all their devices first. And a
  file *for some people* in an unsealed workspace is kept from the other members, not from its owner or its servers:
  Privacy says so.

## Not decided

- **Readers who never answer.** Whether the owner may unseal over the readers of a space who never agree (a reader
  gone for good would otherwise keep the workspace sealed), or must remove them first, as removal is asked of each
  item (0723). Neither could unseal such a space, as only its readers hold its key: the unsealing goes on, and a space
  no reader has unsealed stays sealed until one does (step 2). *Settled (owner, 2026-12-19): each space by a reader.*
- **The Aging Project itself.** Whether it is unsealed by (2), when that is built, or founded again unsealed by (1)
  and everyone invited again, which keeps the files, the codebook and the codings, as they are in the folder, and
  loses the history's sync with the copies that exist.
- **A server device's copy** (0170) of an unsealed workspace made from the server's plain copy again, as before 0757,
  or kept as it is made now: for (2).

## Later

- **0778's step 4**, when the owner says sealing's ways are trusted on real devices: the unsealed way goes, with this
  record's (1) and (3), and the tests that try it. *Dropped: unsealed is now the default (above).*

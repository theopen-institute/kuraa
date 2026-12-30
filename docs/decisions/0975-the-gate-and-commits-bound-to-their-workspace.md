---
status: done
area: sync
changes: [0034, 0066, 0082, 0208, 0246, 0898]
---
# 0975 · The gate and commits: a commit bound to its workspace, a merge judged against each side, the format file its admins', a session's views from writers

> Changes [0034](0034-signatures-are-people.md) (a signature is its person's: now in the workspace it was made in),
> [0066](0066-permissions-without-a-centre.md) (who may change what: `.kuraa/format.json` its admins'),
> [0082](0082-annotations.md) (a person's own files judged where there are no rules: a merge against each side),
> [0208](0208-what-a-kuraa-must-know.md) (the file only gains names: and only from an admin),
> [0246](0246-the-lead-of-a-session.md) (views passed on: only by a device that may change the document) and
> [0898](0898-policy-named-before-a-fresh-start-not-waited-for.md) (what is not waited for is no longer counted as
> its signer's, but where the history is judged whole). From the security audit of 2026-12-20, its group *the gate and
> commits*: peers-authz PA-3, PA-5, PA-6 and core-rest-b M-1.

**Status: asked for by the owner (2026-12-20) after the security audit of that day; PA-5 *in the next release*, a
change of what commits carry allowed. Built.**

## What the audit found

1. ~~**A merge judged against its first parent alone (PA-3; low).** Where a workspace has no write rules, the gate
   looks only at what no one brings in, and at a person's own files (`@<id>…`, 0082), which are their owner's alone,
   rules or none. It found those by what a commit changes from its first parent; a merge's maker orders its parents.
   A merge of Ada's commit and Bo's, Ada's first, holding Ada's tree, changed nothing from its first parent, so was
   taken unjudged, and undid Bo's change to his own file (or deleted it) on every device holding his commit.~~
   *Built.*
2. ~~**A commit's signature does not name its workspace (PA-5; low).** A person signs with one key per computer in
   every workspace they are in, and a commit's signature covers the commit alone. Someone in two workspaces with Bo
   could bring Bo's commits from one into the other, where they counted as his changes: a file only he may change
   there took his text from the other. Its `Kuraa-Policy` line names the other workspace's policy, which never comes;
   once the bringer built a commit of their own on it naming this workspace's policy, nothing waited for it (0898),
   or the bringer's device said it held none of it, and it was judged as Bo's.~~ *Built*, for every commit made from
   this release on, and for older ones as far as they can be told (*Not decided*).
3. ~~**A session's views taken from any device of it (PA-6; low).** Which device holds a live session's lead, and which
   devices are together, is read from each device's view (0246), passed on from device to device, unsigned. A view was
   taken as long as the device it named may change the document, from whichever device passed it on: one that only
   reads could say a writer holds the lead, or that the one that holds it does not, so the others waited for the
   wrong one, or went on without the holder, and forked.~~ *Built.*
4. ~~**Saving paused for good by one line (M-1; medium).** `.kuraa/format.json` (0208) names what a Kuraa must know to
   change the workspace, and a Kuraa that finds a name it does not know pauses saving. It is an ordinary file, under the
   ordinary rule: where none is set, anyone in the workspace may change it. One name no Kuraa will ever know
   (`zz-never`), or a file that is not JSON, paused saving on every device of every member, for good; the file only
   gains names as it merges, so a name taken out came back from any copy that still had it.~~ *Built.*

## What is decided

1. **A merge's own files are found against each side.** Where there are no write rules, a commit is judged in full if
   it touches someone's own file where it differs from *any* of its parents, not its first alone; judged in full, a
   merge's own change is found as before (remade, or by what a side changed that it does not hold), and is its maker's.
   What the quick path takes is still what a commit changes from its first parent: the rest is a side's, judged there,
   and what was refused on a side stands. *Built* (gate.ts, `judgeOne`).
2. **A commit counts as its signer's only in the workspace it was made in.** Each commit the host signs carries a
   `Kuraa-Workspace` trailer, its workspace's ID, beside its `Kuraa-Policy` (the committer's `trailersHere`, for every
   commit it signs: the workspace's own, a space's, a branch not checked out, a removal, carried work). The signature
   covers the message, so the trailer cannot be taken off or changed. The gate counts a signed commit as its signer's
   (`madeHere`) only where:
   - every `Kuraa-Workspace` it carries names this workspace (in a history judged whole, also the one it was forked
     from, `kuraa fork`: its past); and
   - unless the history is judged whole, every policy operation its `Kuraa-Policy` names is held here whole. An honest
     commit names what its maker held, which is waited for as before and comes; another workspace's never does. This
     holds for commits from before this release too, which name no workspace.

   A commit that is not counts as one no one known signed (0099): the device bringing it answers for it, refused
   where its person may not change what it changes, and from a server or a device no one in, refused whatever the
   rules. *Built* (gate.ts, `madeHere`; bringing.ts and join.ts give the gate the workspace). Room edits were already
   signed over the workspace's ID (0807, `editText`): the same binding, by the same ID. Unsigned commits, merges among
   them, were already the bringer's, and are unchanged.

   **A history judged whole** (a space's first, or a branch's where nothing vouches for its start, 0970) counts a
   commit from before this release as its signer's whatever policy it names, as before: the commits before the fresh
   start (0712) and before a claim of ownership (0753) name operations no device holds, which the hash alone cannot
   tell from another workspace's, and a space's first history, from a server, would otherwise be refused. Its sender
   answers for it (0970).

   **A device of an older version.** Protocol 33's floor (0959) already keeps v0.35 devices (32) from syncing with
   this one, so no device of a release takes or makes commits with it: its own older commits, made before it updated,
   are judged by the rule for commits from before. A build of 33 from before this record reads the trailer as words
   in a message, makes commits without it, and counts any commit as its signer's, as before; no protocol number moves.
3. **A session's view of a device is taken only from that device, or passed on by one that may change the document.**
   Leads and passes were already taken only as their device's word or signature (0613 L15); a view is not signed, so
   it is now taken from whom it may be trusted. A session's devices are those linked through devices that may change
   the document (`together`), so a view that came only through a reader named none of them: nothing that holds a
   session together is lost. *Built* (rooms.ts, `takeView`); nothing sent changes.
4. **`.kuraa/format.json` is the workspace's admins' to change**, rules or none, as every device judges it: a core rule
   beside the policy's own (`mayChange`, in the gate; and where the host says who may change a file, so another's host
   does not write it, `ensureFormat`, nor offers it for editing). Another's change to it is refused, as any refused
   change is: kept as it was, said in the merge. An admin may still require a name no one knows: an admin is trusted
   with the workspace, and can as well take people out. *Built* (gate.ts, pathRules.ts).

## Not decided

- **Commits from before this release, judged whole or naming no policy.** Someone in two workspaces with Bo can still
  bring Bo's older commits of the other into a history judged whole here (a space they make, whose first history a
  device takes whole), or his commits from before the other's policy was founded (they name no policy at all), and
  have them count as his. Telling those apart from this workspace's own past would need what an operation no device
  holds belongs to, which nothing says; [0897](0897-commits-point-into-the-policys-log.md) (commits pointing into the
  policy's log) would. Left, as the set is closed (no commit made from now on is in it) and the reach small (a file
  only Bo may change, in a space its maker makes). Whether to refuse such commits in a history judged whole, at the
  cost of a space's history from before the fresh start (0712), is the owner's.
- **Older history judged commit by commit.** A commit from before this release naming operations no device holds (from
  before the fresh start, or a claim) that a device takes in for the first time onto history it holds (an old branch
  never merged into the one checked out) now counts as the bringing device's person's: refused where they may not
  change what it changes. No device was seen to need it; said here in case one does. *Known limit.*
- **A workspace claimed (0753) keeps its ID.** A commit made in the copy left behind, after the claim, names the same
  workspace: caught by the policy it names (the old one's, never held in the claim), unless the history is judged
  whole. *Settled by [1069](1069-a-fork-is-a-workspace-of-its-own.md): a fork has an ID of its own.*

## Later

- **A name taken out of `.kuraa/format.json` comes back** from any copy that still has it, as the file merges as the
  union of its sides' names (0208). Only an admin can put a bad name in now; taking one out for good would need the
  file merged against what both sides started from, a change of merging (its version). Not done here.
- **A name its admins' hosts have not written yet.** Where someone not an admin turns a component on, or updates to a
  Kuraa with a new name of the core's before any admin does, their host no longer writes the name into the file, so an
  older Kuraa there is not told until the next admin's host opens the workspace and writes it (0208 had every host
  that may change the workspace write it first). Devices of another protocol do not sync at all, so this is the
  components' names, and a core name added within a protocol. A member's merge of two admins' changes to the file
  holds both and is taken (tried). *Known limit.*
- **A history judged whole that holds an older change to the file by someone not an admin** (a copy taken by a link
  from before links said their tip; a merge of the file made by another version of merging, by a member) is refused
  as any change no one who may made is, where the tip still has the file so. A link made now names its tip, and what
  came before it is not judged, so no join by one is touched; said here in case an old link is. *Known limit.*

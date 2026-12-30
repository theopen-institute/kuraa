---
status: done
area: people
changes: [0688, 0753, 1030, 1050, 1065]
---
# 1069 · A fork is a workspace of its own, which says where it came from

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1070](1070-forks-made-beside-and-known-of.md), [1076](1076-a-fork-backed-up-in-a-place-of-its-own.md) and [1077](1077-a-backup-of-its-own-for-each-copy.md).
<!-- /made -->

**Status: done (2026-12-28).** A fork had no name. Claiming ownership ([0753](0753-recovery-made-simple.md)) kept the
workspace's ID and drew a new secret and a new genesis, so a workspace and its forks were told apart by their geneses.
A genesis changes: each tidying and handover makes one ([1020](1020-the-log-begun-again-in-place.md),
[1050](1050-a-change-of-owner-is-a-new-beginning.md)). So a claim's notice stopped matching the claim it named, a
notice was hidden once the workspace it was made in changed owner, one server or one computer could not hold both, and
your list had one entry for two workspaces ([1030](1030-a-claim-of-yours-stays-in-your-list.md)). Nothing in a fork said
that it was one.

A fork is another beginning on the same files. It is given what any workspace has: an ID and a secret of its own. And
its genesis says which workspaces it came from.

The audit that asked for this proposed to name a fork by the workspace's ID and its first genesis together. An ID of its
own does the same with nothing new to compare: whatever tells two workspaces apart already, the list, the servers, the
device's ways of meeting others, tells a fork apart too.

## 1. Where it came from

A fork's genesis carries its line: each workspace it came from, the first of them first, with the genesis it was forked
at, by whom and when (`state.forks`). Tidying and handing on carry the line as they carry the rest of the state, so it
is there for good, and a fork of a fork says both. It is signed with the genesis. *Built* (`peers/policyOps.ts`,
`peers/judging.ts`; `fork-identity.test.ts`).

## 2. What is already written keeps its names

A private folder's hidden name, the space of everyone, and the contexts things are sealed under are made from the
workspace's ID. A fork has those files and that history, so for these it uses the **origin**: the first workspace of its
line, or its own ID where it was never forked. Nothing is renamed or sealed again. What is signed, and a space made in
the fork, name the fork itself. *Built* (`peers/origin.ts`).

An invite link says the origin beside the workspace's ID, so whoever joins has it before they have the records.

## 3. Work done before the fork

A commit names the workspace it was made in, and one made elsewhere counts as that of whoever brings it
([0975](0975-the-gate-and-commits-bound-to-their-workspace.md)). In a fork, one made in a workspace of its line counts
as its signer's. The policy it names is that workspace's, which never comes to the fork, so it is not waited for.
*Built* (`peers/gate.ts`; `gate.test.ts`).

## 4. Begun beside the copy, then gone on in

Claiming let go of the workspace's policy and secret, then made the fork's: stopped between, the copy was in neither.
A fork is now begun as a claim is joined ([1065](1065-let-in-before-leaving.md)): in an empty repository in the copy's
own state, and only once it is whole does the copy say in the workspace that it forks and leaves, and go on in it.
Stopped anywhere after that, it goes on as it next starts. *Built* (`peers/going-on.ts`, `beginForkAside`).

## 5. Told of by its ID

The notice of a fork, and each word that someone joined it, name the fork's ID: they hold whatever is tidied or handed
on, on either side. A notice is shown whoever owns the workspace now. *Built* (`peers/founding.ts`, `peers/records.ts`).

## 6. Held beside each other

A server or a computer holds a workspace and its fork as any two workspaces: each has its own people, its own entry
in your list and its own place on a server. A link for a fork of a workspace held here still asks whether the copy here
moves over, as before; a server, which has no copy of its own to move, takes the fork beside what it holds. *Built*
(`hub-joins.ts`; `hub-fork.test.ts`, `server.test.ts`, `yourWorkspaces.test.ts`).

Your own backups are set for a workspace's ID. A fork you begin is backed up to the same places, by a copy of the
settings; those of the workspace it came from stay as they were.

## 7. The older fork removed

`kuraa fork` made another kind of fork: a new ID and secret in the same folder, with the old secret kept so that its
devices could still meet the original's and fetch from them. The app never offered it, and it carried a second way of
meeting, a second kind of device in People, and a check in each. It is removed. A copy forked that way is a workspace of its
own and syncs with the devices that share it; it no longer meets the workspace it came from.

## 8. Claims made before

A claim made before this keeps the ID it has, and is told from its workspace by its genesis, as it was. What reads that is
marked to go in 0.41 ([0754](0754-transitions-marked-to-go.md)). Protocol 36, in no release yet, takes the genesis's new
field with it.

## Not decided

- **What passes between a workspace and its forks.** Someone in one hears of a fork only from its notice, or a link sent to
  them; a fork begun by someone already out leaves no notice. A record of the forks known, kept on both sides, needs the two to
  meet for that alone: never for files, policy or who is in them. *Settled by [1070](1070-forks-made-beside-and-known-of.md): through a person in both, with no meeting.*
- **Whether an owner may fork.** They must still give the owner's role to someone else first, as a fork leaves the
  workspace it came from. A fork made as a new copy, leaving nothing, would not ask that. *Settled by [1070](1070-forks-made-beside-and-known-of.md): they may, beside it.*

## Later

- The interface: the forks of a workspace shown with who is in each, going from one to another, and joining one beside
  the copy held as well as by moving it over. *Done in [1074](1074-a-workspaces-separate-copies-shown.md) and [1075](1075-a-claim-joined-beside-the-copy-here.md).*
- Forks of the same workspace do not know of each other where one was made after the other had left. *Done in [1070](1070-forks-made-beside-and-known-of.md), where someone is in both.*
- Places are offered back by themselves only until a fork's log is first begun again; after that an admin gives them.
  *Known limit.*
- A backup kept by a fork and one kept by the workspace it came from share an address where both are yours. *Done in
  [1077](1077-a-backup-of-its-own-for-each-copy.md).*

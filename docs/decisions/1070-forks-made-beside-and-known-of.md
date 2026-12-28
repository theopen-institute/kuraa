---
status: done
area: people
changes: [0753, 1069]
---
# 1070 · A fork made beside the workspace, and forks known of each other

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1071](1071-a-copy-made-with-its-whole-history.md), [1074](1074-a-workspaces-separate-copies-shown.md) and [1077](1077-a-backup-of-its-own-for-each-copy.md).
<!-- /made -->

**Status: done (2026-12-28).** A fork has been a workspace of its own since
[1069](1069-a-fork-is-a-workspace-of-its-own.md), which left two things open. An owner could not fork without giving
the owner's role away first, because whoever forks leaves. And a workspace and its forks did not know of each other,
beyond the notice a fork's maker left behind. Both are answered by one thing: a person may be in a workspace and in its fork.

## 1. A fork made beside

A workspace is forked as it is duplicated ([0914](0914-a-workspace-unsealed-by-its-owners-choice.md)): its folder is copied beside it, and the
copy is begun as a fork, with a new ID and secret, its maker the owner, and the permissions and spaces as they were.
Nobody leaves the workspace forked, and nothing in it changes, so its owner may fork it like anyone else.

- **It claims no one's ownership.** Claiming, reclaiming and contesting are about whose workspace this is, and here that
  isn't in question. So no notice of a claim is made and no one is asked to choose. The fork still holds the places of the
  people who were in it, given back as each joins.
- **It is joined beside.** Its beginning says it was made this way, and its invite links say so too. Someone who holds
  the workspace forked and opens such a link has the fork in a folder of its own. For a claim they are asked, as before,
  whether their copy moves over, which leaves the workspace.
- **It is this device's own.** The copy lets go of what was the first folder's device's (its key, its records, its links)
  and signs with the device's one key ([1040](1040-joining-leaving-and-coming-back-on-one-set-of-rules.md)). The keys its sealed history opens with stay,
  as they may be nowhere else.
- **All of it or none.** Where the fork can't be begun, the copy is taken away and the workspace is as it was.
- **It is copied while in use.** A workspace goes on syncing as it is copied, and a file replaced just then made the
  whole copy fail; Duplicate… too. What is known to be only half written is now left out, and where anything else goes
  meanwhile the copy is begun again, as it may hold history that was only moved (`copyInUse`).
- **It has no backups yet.** A fork gone on in takes the backups of the workspace left
  (1069). One made beside doesn't, because the two would write to one address.

Forking by leaving stays as it is, for claiming ownership: the copy goes on in the fork, and the workspace is told.

*Built* (`HubFolders.fork`, `founding`'s `beside`, `beginForkIn`; `POST /hub/api/workspaces/:id/fork`; `hub-forks.test.ts`).

## 2. Forks known of each other, through whoever is in both

1069 thought of a meeting between a workspace and its forks, for this alone. There is none: it would be a second way for
devices to reach each other across workspaces, open to someone taken out of one of them. Instead, a device whose person
is in two workspaces of one family tells each of the forks the other knows. A fork made beside has such a person from
the start: its maker.

What is told is a record, `fork`: the fork's ID, the ID of the workspace it was forked from, the ID of who made it, and
when. It holds no name, because its maker may be someone the workspace has never met; a name is shown where the device
knows one. It never says anything of the fork's files, permissions or people, and it is no way in: joining takes an invite link, as ever.

- It is taken from a device of someone in the workspace, and not from someone taken out.
- A server is in a workspace for no person, so it tells nothing.
- Each device may tell a workspace of 32 forks, so that they can't push out what is said of people
  ([0793](0793-each-makers-share-of-records-of-who-people-are.md)).
- It is told as a workspace opens, and every five minutes while two of a family are open. When a copy leaves a workspace
  for a fork, by claiming or by joining a claim, the fork is told what the workspace knew.

What a workspace knows is then its own line (1069), the forks whose makers said so as they left
([0689](0689-continuity-carried-further.md)), and those it was told of.

*Built* (`peers/forksKnown.ts`, `hub-forks.ts`; `forks-known.test.ts`).

## 3. Going from one to another

`GET /hub/api/workspaces/:id/forks` answers with the family as this workspace knows it: the first workspace, each fork
with the one it was made of, its maker and when, and for each the entry on this device's list where it is held here. An
interface can draw the forks and open them from that alone.

## What this does not reach

Where no one is in both, neither side hears of the other's later forks. That is the case of a fork made to leave someone behind,
and of one begun by someone already taken out. A link, sent by whoever wants the other to know, says it then.

Someone taken out of a workspace who is in one of its forks may hear, through a person in both, that another fork
exists: its ID, its maker's ID and when. They learn nothing else.

## Later

- The interface: forking a workspace, its forks shown, and going between them. The routes and the client's calls are there. *Done in [1074](1074-a-workspaces-separate-copies-shown.md).*
- Asking, from a fork that is shown and not held here, to be let into it.
- Bringing work from a fork back into the workspace it was made of, or the other way.

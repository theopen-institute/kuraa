# The policy: how every device works it out

A workspace's policy says who is in it, in which groups, with which role, and who may read and change
what ([0066](../decisions/0066-permissions-without-a-centre.md)). Every device holds the policy's
operations and works the policy out from them alone, from the genesis it is pinned to, whose state it begins with
([0915](../decisions/0915-the-genesis-carries-its-state.md)), in one order: what the owner's
checkpoints place ([0903](../decisions/0903-the-policy-settled-by-checkpoints.md)), and after it what has come
that is not placed yet; where no checkpoint is on record, all of them ([0616](../decisions/0616-one-evaluator-where-there-is-no-base.md)).
Devices that hold the same order reach the same policy, whatever order the operations arrived in. This
is the whole of how they do it; `core/host/src/peers/judging.ts` (`evaluateInOrder`) and
`core/host/src/peers/log.ts` (`logOrder`, `policyByLog`) are the code, and
`core/host/test/policy-properties.test.ts` checks what *What always holds* says, over histories made
at random, honest and adversarial.

## Operations

Each operation is signed by a person's signing key, and names the operations its maker had seen
(its *parents*). Its ID is the hash of what it says, its parents and its signer, in this workspace.
The exceptions are a server's own join ([0099](../decisions/0099-servers.md)), and
a server's `drop` of its own key ([0112](../decisions/0112-server-hardening.md)), signed by the
server's own key, which no person vouched for (a key that signed a server's join is never a
person's, whatever vouches for it).

| Operation | Says | Who may make it, in the policy all before it makes |
| --- | --- | --- |
| `genesis` | the policy as it stands when the workspace is founded (owner, groups, permissions, spaces (and, sealed, what their readers agreed to), whether it is sealed, servers, keys dropped and their cutoffs, those taken out, publications), which the policy is judged from ([0915](../decisions/0915-the-genesis-carries-its-state.md); [0712](../decisions/0712-the-break-one-set-of-rules-from-a-fresh-start.md)) | no one: it is the root (below), signed by its owner |
| `grant` | someone is in a group, as admin or member | an admin of the group, or of the workspace (a new group: the workspace's admins). Making or unmaking a workspace admin, only the owner. Into a group other than the workspace, only someone in it. Never the owner made a member |
| `revoke` | someone is out of a group (`cutoff`: the commits the remover had of the workspace's own history; `inSpaces`: those they had of the spaces', which is whose not said (one made before protocol 34 says both in `cutoff`: [1000](../decisions/1000-what-the-review-of-21-december-found.md), A1); `open`: the spaces they read of which the remover held nothing, whose readers say their cutoff, [0959](../decisions/0959-cutoffs-for-spaces-the-remover-cannot-read.md)); or a server out of the workspace | an admin of the group, or the person themselves (leaving). A workspace admin, only the owner (or themselves). Never the owner. A server, only the owner |
| `join` | its signer comes in by an invite link's grant | the person let in, with a grant signed by an admin of the group (making workspace admins: the owner's). A link for one person, once. Not by a link unlinked before it. Only with the word of the device that let its maker in (`letIn`: that device's signing key, when by its clock, and its signature for this link and the join's signing key; [1054](../decisions/1054-the-word-that-lets-someone-in-carried-in-their-join.md)), which the join that counts uses up (taken out of the group after, the same join made again counts for nothing until someone is let in anew), given by a device of someone who could have made the link (an admin of its group; the owner, for one that makes admins or one for a server) or a server's, by a link for one person ([0711](../decisions/0711-only-those-who-may-invite-let-people-in.md)); and a grant signed with the link's expiry, maker and key of its own (`kuraa-grant/4`, [0121](../decisions/0121-server-review.md)), and the link key's signature of the join's signing key. Not by a grant signed with a key dropped, or revoked by its person, before it (1012). With role `server`: the server let in, by its own key (no one's), for the workspace, with the owner's grant for one, carrying the word of the device that let it in, reading everything (`reads: 'all'`); a key not a server already (one taken out may come back so, by a new link) |
| `admit` | made before 1054 and read until 0.41: a device let the holder of a signing key in by an invite link, as an operation of its own before their join | anyone in the workspace; or a server (0099), for a link for one person (0112) |
| `unlink` | an invite link lets no one in any more: into any group where an admin of the workspace made it, whatever group it names; into the group it names where an admin of that group alone did ([0931](../decisions/0931-three-holes-in-the-policys-reading-mended.md)) | an admin of the group |
| `owner` | someone in the workspace is the owner now | the owner, by their identity's own act: its key signs the handover (the workspace, its genesis, to whom, which handover, the key making it), asked with them there as a revocation is ([0979](../decisions/0979-a-handover-the-identitys-own-act.md)); signed by a key the identity has moved from since, it counts still, but not by one a recovery replaced, unless this device followed the handover ([1012](../decisions/1012-the-policy-reviewed-settled-work-judged-once.md)); one by a device's key alone, as made before, counts for nothing since 0.37 |
| `sealed` | the workspace is judged by sealing's rules from now on, for good ([0073](../decisions/0073-encrypted-spaces.md), *Decided* 15) | the owner, once |
| `owner-reads` | in a sealed workspace, whether the owner reads everything (`on`): on, every space made after it names the owner at once, and each already there has the owner proposed to its readers, who say yes or no; off, the owner taken from every space, each sealed anew without them (0073, step 5) | the owner, in a sealed workspace, where it changes the rule |
| `sealed-refs` | a sealed workspace's sealed work is carried on refs of its own from now on, for good ([0868](../decisions/0868-sealed-packs-on-refs-of-their-own.md)) | the owner, in a sealed workspace, once |
| `private-sealed` | whether private files are sealed in a workspace that is not (`on`): on, every space there and each made after it, kept from the servers, the owner reading them still; off, those sealed stay so and new ones are not ([0938](../decisions/0938-private-files-sealed-in-an-unsealed-workspace.md)) | the owner, in a workspace not sealed |
| `perm` | who may change a path; who reads what is made in a folder (with `cutoff` and `inSpaces`, the commits its maker's device held: what an admin of the workspace had taken stands, below) | the workspace's admins |
| `space` | a space's audience | anyone in the workspace who is in that audience (to make it: only with a `nonce`, the space's ID the hash of the workspace, its maker and the nonce, so no one else makes it: 0121, [0932](../decisions/0932-a-space-made-only-with-a-nonce.md)); whoever made it, or the owner (to change it; [0110](../decisions/0110-the-owner-reads-everything.md)). In a sealed workspace, someone who reads it may also say its audience again unchanged, agreeing to it; and whom a change by someone who does not read it adds reads only once a reader has agreed, while whom it takes out goes at once ([0073](../decisions/0073-encrypted-spaces.md), step 2b) |
| `drop` | a signing key (one computer, or a server) no longer counts here (`cutoff`: the commits the dropper had; `inSpaces` and `open`, as for `revoke`) | its own person; or an admin (the owner, for an admin's or the owner's computer; for a server's key, the owner alone, or the server itself: 0112). For good |
| `cutoff` | a space's cutoff for a removal that left it open: the space's tips as the reader's device held them as it took the removal in ([0959](../decisions/0959-cutoffs-for-spaces-the-remover-cannot-read.md)). Several count together; until one has come, the removed person's work there waits, neither counted nor refused | anyone in the workspace who reads the space |
| `publish` | a page published for anyone with its link ([0268](../decisions/0268-pages-published-from-a-server.md)): its ID, the file (in the clear for the workspace's own; by its hash, with its `space`, for a space's), and the commit it shows. Again with the same ID: an update, of the same file in the same space | whoever may say who reads the file, an admin for the workspace's own, its space's maker or the owner for a space's. Not an ID unpublished |
| `unpublish` | a page is taken away, its ID for good: no `publish` of it after brings it back | whoever may publish its file |

Operations made before [0078](../decisions/0078-restrictive-wins.md) are no longer read
([0163](../decisions/0163-legacy-gone-and-libraries.md)): `seal`, `verifier`, `witness`, a legacy
genesis, an operation naming someone by email (`email:`), and a join by a grant from before links
were let in by (`kuraa-grant`, `kuraa-grant/2`). Nor are attestations (`attest`), trustee rotations
(`trot`), or rotations naming trustees. Since [0712](../decisions/0712-the-break-one-set-of-rules-from-a-fresh-start.md),
step 5, nor are `rules` operations, the `held`, `add`, `remove` and `witness` records, or a join by a link with no key
of its own (`kuraa-grant/3`). Each is refused as a record of no known kind, or counts for nothing.

## Working it out

1. **Which count at all.** An operation counts only if its signature is good, its signing key is a
   person's (the operation names the person who makes it, signed into it, and is theirs where their identity ever
   signed for its key as a device's:
   [0918](../decisions/0918-an-operation-names-its-person.md), 0702, [1052](../decisions/1052-a-persons-devices-are-the-persons-to-say.md); an operation
   from before 0918 names none, and is read as naming the one identity that ever signed for its key, until its
   log is begun again; or it
   is a server's join, by the key itself), and it descends from the genesis the workspace is pinned to (every
   invite link carries the pin). A
   key its person signed out (or left behind recovering their identity) signs nothing that counts after the
   primary device's note of it in the order, and what it signed before stands. One whose parents are not all before it waits until right
   after the last of them, the same on every device; one whose parents never come is left out. Nothing
   after an operation in the order is asked about it
   ([1013](../decisions/1013-one-log-read-from-the-top.md)).
2. **One order: the log.** The operations, and the primary device's notes of keys signed out, in what the chain
   of checkpoints places, and after it what has come that is not placed yet
   ([1013](../decisions/1013-one-log-read-from-the-top.md), 1052). Whose device a key is, is no entry of it: a
   person's statements for their devices, their sign-outs and their identity's changes are theirs to say, and
   need no order. A key two identities have signed for is no one's device now; what it made stands as each
   operation names its maker.
   What is not placed (and everything, where no checkpoint is on record) is read as the tail (`logOrder`), each
   entry after what it rests on: an operation after its parents (a join waits for nothing more: the word that let its maker in
   is in it, 1054). An operation whose maker's statement for its key
   is not held waits for it. Of those free to go: operations by the lowest
   ID, then what takes away (`revoke`, `drop`, `unlink`), and last the notes of keys signed out or left behind,
   after all that is held. Nothing is taken away from what anyone else made beside a removal, nor from what a key signed
   beside its sign-out or its person's recovery and the primary device held before its note ([1013](../decisions/1013-one-log-read-from-the-top.md)). So too what whoever a removal takes out made beside it, not
   knowing: it keeps its place, and a rule so made stands until an admin undoes it
   ([1058](../decisions/1058-what-only-fraud-asked-for-taken-out.md), changing 1039's finding 2). A workspace's secret made anew by a
   removal of before ([0916](../decisions/0916-the-removal-carries-the-secret.md); none is since [1056](../decisions/1056-a-workspaces-secret-that-stays.md)) rides in
   the removal that counts last in this order; a sign-out's stands where its key was noted, and after everything until it is.
3. **Each judged by all before it.** Going through that order, each operation is judged against the
   policy everything before it makes. It counts if its maker was allowed to make it there (the table
   above), and its key was not dropped before it. Nothing is "at the same time" in one order: two made
   apart are simply one after the other, and what comes later never changes how one before it was
   judged. An admin's place is the owner's to give and take (0070); who was an admin once
   and is one no more is changed as anyone else is (1013: the rule that only the owner changes them went with
   the order no one chooses). A handover is no operation: it is the beginning of the log
   as the new owner's, made by the primary device and carrying the giver's identity's word
   ([1050](../decisions/1050-a-change-of-owner-is-a-new-beginning.md), 1052). A device made the writer while behind (it signed the lost writer out before it had heard all
   that one settled) goes on from the end of that writer's chain once it holds it, appointed again there, so what
   was settled stays.
4. **A clash is shown.** Each operation judged that did not count is on record (`clashes`): `refused`,
   with why (`refused`: its maker no longer in, or not an admin, by then; the person already out; the
   link revoked, or for one person and used before; …).

Before 0504 (and where nothing had settled, before 0616), two operations made at the same time were
settled by what gives less ([0078](../decisions/0078-restrictive-wins.md): a removal beat what the one
removed did at once, out beat member beat admin, an unlink beat a join by its link, the lower of two
handovers, rules narrowed together). Each device now judges by the one order instead.

The result: groups and roles, the owner, the servers, permissions, spaces and their audiences, the links for one
person used, the operations allowed (`judged`), that counted (`counted`) and that changed something
(`applied`), the clashes, the heads (what a new operation names: of the operations judged alone, never one
passed over, nor one refused of a key that is no one's here, [0941](../decisions/0941-junk-kept-out-of-the-heads-and-the-members-share.md)), and each person out of the
workspace with their cutoff (the commits of theirs that still count: the write gate refuses any
other; in a space their removal left open, its readers' cutoffs too, and until one has come their work there waits, an hour at most,
[0959](../decisions/0959-cutoffs-for-spaces-the-remover-cannot-read.md); a commit of theirs that none of the cutoff's
commits held on a device has in its past waits there while some of them have not come, an hour at most too, counted
only while the device is asking, and is then judged by what is here (the reviews of 23 December: with no limit, one
commit no device connected would ever bring held back everything brought with it, for good); what is in the
workspace's own history waits for commits of that history alone, never for those of a space the device does not read,
[1000](../decisions/1000-what-the-review-of-21-december-found.md), A1).

There is no step for keeping an admin: the owner cannot be made a member, taken out or leave, so the
workspace always has one ([0070](../decisions/0070-an-owner.md)).

## The genesis

The policy is judged from its `genesis` ([0915](../decisions/0915-the-genesis-carries-its-state.md)): the state it
carries is where the policy begins, and what comes after is judged by the rules above, one set of them
([0712](../decisions/0712-the-break-one-set-of-rules-from-a-fresh-start.md): there are no versions of them). A new
workspace's genesis names its owner as its one admin; one founded again ([0753](../decisions/0753-recovery-made-simple.md))
carries the permissions and spaces as they were, the lost owner's place given to the claimant where they reclaim it, and
the line it was forked from (`state.forks`: each workspace, the genesis it was forked at, by whom and when, the first of
them first; [1069](../decisions/1069-a-fork-is-a-workspace-of-its-own.md)). It is a workspace with an ID and a secret of
its own. The hashed paths of private files, the space of everyone and what sealed work is bound to go by the ID of the first
workspace of its line, as what is written already does; and a commit naming a workspace of the line counts as its
signer's, its policy not waited for. A
device pins the genesis (`genesis` in `device/workspace.json`), and every invite link names it. A claim's notice names the fork by its workspace ID, drawn before the genesis is made.

A genesis may go on from another ([1020](../decisions/1020-the-log-begun-again-in-place.md): `state.after`), made by
the chain's writer (`Identity.beginInPlace`): its state then carries all the policy is judged from (the removals and
drops that applied, what was left open, the handovers counted, keys once a server's), the order the entries of who is
who had been settled in (`who`), the end of the chain of before, where it stood so (`at`), and, where a removal of before made the workspace's secret anew, beside the state that secret sealed to every person in (to their own key, 1041). A device follows
one signed by the writer as it reads the chain, or by a key that is the owner's now (`goOnIfBegun`, tried after every
batch of records and as the device starts; of several, the least ID, and of two that go on from the same genesis, the one
by a key that is the owner's now, then the lesser, even where the other is pinned already), and where it holds what
`at` names and all its chain places, only one whose state is the state it works out at its chain's end (`checked`). Whoever the beginning names as reading a sealed space that the device did not know to read it is given nothing of the space by that device (no key sealed, none of it served) until a reader it knew has sealed them its latest key, or its own person agrees ([1042](../decisions/1042-readers-a-beginning-named-given-nothing-unagreed.md)). It pins the genesis first, then lets go of all it
holds that does not follow from it (`leaveBefore`; `policyOrder.ts`, `followsFrom`: the operations that descend from
the pinned genesis, the checkpoints from the one that places it, and the acknowledgements, links and link revocations
made under it, each of which names its genesis, `under`), keeping the genesis of each beginning before; what goes is
written to `logs-before/<the genesis before>.json` in the workspace's state on the device. That letting go is done
again at each start and after each batch of records, so a move cut short is finished. The door then takes nothing of
before, a device's own records neither (`records.ts`, `underBegun`). A device makes itself the writer only where its person says so, where it made the pinned genesis, or where it is the
owner's one device in the workspace ([1021](../decisions/1021-the-writer-is-the-device-its-owner-says.md)); and what waits for a record no one holds does not stop a beginning. No share of the log is counted in the judging; a device holding `HELD_MOST`
operations takes only those of keys the owner or an admin signs with, and what a checkpoint held places (`fullFor`).

A workspace from before 0.34 began with a genesis of an older form, naming its owner alone, and a fresh start from it
(0712: `start`, saying the policy as it stood), which every device followed by a rule of its own copy. Both are still
read (`policyOps.ts`, `readEntry`, until 0.39): the start as the genesis it is, with its state and no parents, under
its own ID; the old genesis as one whose state is its owner alone. A device still pinned to the old genesis moves its
pin to the start it followed once, as the workspace starts syncing, and your settings' store as theirs does (`carries/genesis-from-start.ts`, `settings-genesis-from-start.ts`, by 0712's rule: the owner's,
going on from that genesis, lifting no drop; of two, the lower ID); where no start is one to follow, the pin stays, and
the old genesis is read as its owner alone.

## What always holds

Checked over histories made at random, honest and with adversaries (strangers' keys, someone with an
identity never let in, people taken out going on, operations on an old view of the policy, parents no
one holds, grants and handovers made again by others, a rival genesis), on every device whatever each
holds, in any order a checkpoint might place them in and in the one with no checkpoint:

- **The same everywhere.** The same order, any operation repeated, makes the same policy, clashes and
  all; with no checkpoint, the same operations in any order they came in.
- **Settled stays settled.** Nothing later in the order changes how one before it was judged.
- **One owner, an admin.** The workspace has exactly one owner, an admin; so always an admin. The
  owner reads every space ([0110](../decisions/0110-the-owner-reads-everything.md)).
- **Groups inside the workspace.** No one outside the workspace is in any group; no one never let in
  is in any.
- **Only people's word.** No operation by a key that is no one's counts, but a server's own join and a server's drop of its own key (a server's word that let
  someone in by a link for one person is in that person's join);
  nor one by someone never let in, nor one naming a parent no one holds; nor a server's join signed
  by a person's key.
- **Servers.** A server is in no group, its key is no person's and not dropped; it may change no file,
  and reads every space (0110). One taken out is a server again only by a join of its own after the
  taking out; out, its cutoff is on record.
- **Nothing after one is out.** Of someone out of the workspace, nothing counts after a removal of
  them in the order, but their leaving.
- **Nothing after a key is dropped.** Nothing signed with a dropped key counts after the drop.
- **Nothing by a link unlinked.** No join counts after an unlink of its link; none without the word, for
  its signer and that link, of a device that could let them in, not used by a join before it; and none by a grant naming no key of its link's own.
- **Clashes on record.** Every operation judged that did not count is on record as refused, with why;
  none on record as refused counted.

## What an admin had taken stands

A change is judged by the policy as it stands when it comes, so a device that was off would refuse a change made
while its maker might, and taken by the others, where a restriction came after it. So an operation that takes a
right to change away (a `perm`, a `revoke` from a group other than the workspace, a `grant` making a group's admin a
member) says the commits its maker's device held (`cutoff`, `inSpaces`), and where its maker is an admin of the
workspace the policy keeps them (`stands`): a change the path rules now refuse is taken where it is in the past of
one of them, and the merges there that kept a refused change out are read as they are, so what that device had
refused stays out ([1055](../decisions/1055-what-an-admin-had-taken-stands-when-they-restrict.md)). Not for
someone's own files, nor the workspace's form, nor anyone removed or a key signed out, whose lines are their own.
A commit named and not here yet is waited for, as a removal's. A beginning's state carries the set.

## Servers

A server ([0099](../decisions/0099-servers.md)) is a key no person vouched for, in the workspace as
itself by its own `join` (role `server`). It reads everything in the workspace, every space too
([0110](../decisions/0110-the-owner-reads-everything.md): before, only a space whose audience named its
key); it may change nothing, whatever the rules say
or where they say nothing, not even a file named for it; it is in no group (a grant naming it counts
for nothing, and its join takes it out of any a grant before it put it in). Nothing else
its key signs counts, but its word that it let someone in, carried in their join: it lets people in by their links while every member is away
(the link's grant, an admin's, is what lets them in; its word says only that the link held when it
did), by a link for one person only (0112); and its `drop` of its own key, given up (0112). The owner takes it out as a person is taken out, a `revoke` of the workspace
naming its key: it is out, with its cutoff on record, and may be invited back, its join by a new link
counting again. A `drop` of its key (lost or stolen), the owner's too, is for good: no join by it
counts again. As for anyone, a drop of its key or an unlink of its link before its join in the order
refuses the join.

## A document's own files

A path in a folder named as a file with an extension, then `.files` (`ch/report.md.files/bay.jpg`), is
one of that document's own files ([0109](../decisions/0109-a-documents-own-files.md)). Who may change it is
worked out up the tree as for any path, with the document counted between its files' folder and the
folder the two are in (`permissionPaths`: itself, `ch/report.md.files/`, `ch/report.md`, `ch/`, `''`).
So whoever may change a document may change its files, and a document's own permission is theirs. It
is known by name alone, whether or not the document is there, so every device works it out the same.
Who reads one is its space's, as for any file: the host keeps a document's own files in its space.

## A person's own files

A file whose name is `@` and an identity ID, with any extension (`@7f3a…e1.jsonld`), in a folder
beside a document (`p01.md.annotations/`: the document's name and a dotted ending, the document
there), is that person's own ([0082](../decisions/0082-annotations.md): annotations are their
authors'). The policy needs no operation for it, and knows no feature: `mayWrite` says that only
its owner may change it, wherever they read it (in the workspace's own files: anyone in the
workspace; in a space's history, its audience), and that no one else may, whatever the rules say,
admins and the owner included. A file so named anywhere else (beside no document) is judged by the
rules, as any file. Where there is no policy (one computer), anyone may, as with every file.

The gate judges a commit touching anyone's own file even where there are no rules (a merge, where it
differs on one from any of its parents, not only from the first, which its maker chooses: 0975): whether it is
beside a document it looks in the commit (or, a document deleted with it, its first parent). It
takes one more thing, from anyone: a move of someone's own file, unchanged, with its document (the
file taken away and the same content put under the same name beside the document's new name, the
document taken away and put there, in the same commit), so a document renamed carries everyone's
files beside it. A change to one, or a move of it elsewhere, by anyone but its owner is refused, and
their version kept.

Live rooms keep to the same where it can be told (rooms.ts, `takes`): an edit to a person's feature
state only as its maker's own; a sync, which holds anyone's, whole from someone who may change the
document. What protects a person's file is that each host writes into it only what its own person
did in the room (their clients' changes, their own devices' edits, and their seeding from the
file): whatever else is in their state is shown, never signed as theirs.

## What a Kuraa must know

`.kuraa/format.json` names what a Kuraa must know to change the workspace
([0208](../decisions/0208-what-a-kuraa-must-know.md)): a device whose Kuraa does not know a name in it pauses saving.
So only the workspace's admins change it, rules or none, as every device judges it
([0975](../decisions/0975-the-gate-and-commits-bound-to-their-workspace.md)); another's host does not write it, and
another's change to it is refused, its version kept. Where there is no policy (one computer), anyone may.

## Making one again

A refused operation is made again on purpose by someone who may make it now (an admin, as the
change needs): the same operation, as theirs, naming the current heads, so it comes after what refused
it and counts (a `join`, which only its maker makes, as a `grant` of the same place; a removal or drop with
the commits the device has now as its cutoff).

## Which devices are in

Not an operation of its own ([0072](../decisions/0072-ranks-devices-and-changes-not-kept.md)): a device
is in the workspace where it signs with a key (its `signs` record), a person stated that key as a
device of theirs ([0702](../decisions/0702-one-holder-and-devices.md)), the policy has that person in the workspace, and the key is neither dropped nor revoked; or where it
signs with a key the policy has as a server (and no person vouched for it). Who a server's device is,
where a person's has its person: the server's key. It is out
where its key is dropped or revoked, or its person was taken out (or left); a device whose person is
not known, or not in yet, is neither. A removal
counts on each device as soon as it holds it, and its links to the devices out close then: nothing
that takes away ever waits.

## No clock

Nothing here reads a device's clock: devices that read theirs differently would reach different
policies. An invite link's expiry is checked by the device that lets its holder in, by its clock,
when it does (its word, in their join), and a link revoked is unlinked.

Nor does a device hold a record back for its date, where the date decides nothing: an operation, a key's
revocation, a change of an identity, a checkpoint and anything numbered are taken whenever their maker's clock
says they were made, so a device whose clock runs ahead is heard like any other
([1013](../decisions/1013-one-log-read-from-the-top.md)). Where the latest of several words counts (which key a
device signs with, a person's statement for a device, what a device has seen of the policy, a claim of ownership
and who went on in it, whose place a new identity takes), the higher number its maker signed counts, not the later
date. Only two dates are still set against a clock: a record of those kinds made before they were numbered (till
0.37), which waits while it is dated more than ten minutes ahead, and an invite link's, as when a lost device is
signed out the links made before then are closed.

## No genesis pinned

A workspace with no genesis pinned has no policy: it counts no operation, and none can be made in
it. Workspaces from before 0066 were such, and were founded again by their owners (0078); since
[0163](../decisions/0163-legacy-gone-and-libraries.md) nothing reads what they kept, and they are
not founded again.

A genesis pinned but not held (the records damaged and set aside, or not come yet) is not the same (1012): there is a
policy, which the device cannot read. Until it comes, work from other devices waits, their live edits are not taken, and
no one is let in; what its own person writes is kept.

## What it does not decide

How identities' keys change (`kel.ts`), and which commits come in (`gate.ts`), build on the policy
and are described in the decisions that made them.

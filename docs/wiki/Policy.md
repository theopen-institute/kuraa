# The policy: who is in, and who may do what

A shared workspace has no server in charge of it. Who is in it, with which role, and who may read and
change what is its **policy**, and every device works the policy out for itself, from signed changes it
holds ([0066](../decisions/0066-permissions-without-a-centre.md)). The changes go into one order that every
device agrees on, and each change is judged by everything before it in that order; once a device of the owner's
has placed a part of it in a checkpoint, that part is settled and never changes again
([0903](../decisions/0903-the-policy-settled-by-checkpoints.md)). So every device reaches the same policy, and a change made
late, on a device long offline, can take back nothing that was settled before it. This page explains how. How
the app shows the policy (People, Permissions, invite links) is in [Working together](Working-together.md);
the operations in full are in [Policy in full](Policy-in-full.md), with the code in
`core/host/src/peers/judging.ts` (`evaluateInOrder`) and `core/host/src/peers/log.ts` (`logOrder`, `policyByLog`).

## What the policy says

- **People and roles.** Whoever made the workspace is its **owner**, its one admin who makes and unmakes
  other admins ([0070](../decisions/0070-an-owner.md)). Admins invite people, take them out, and say who
  may change what. Everyone else in it is a member. There is always exactly one owner, so there is always
  an admin.
- **Groups**, named in rules (`group:editors`), each with its own admins and members.
- **Servers** in the workspace ([0099](../decisions/0099-servers.md)): they read everything, change
  nothing, and are in no group. A server someone made one of their devices also signs as that person, with a
  device key of theirs, as their laptop would; its own key still signs as no one
  ([0702](../decisions/0702-one-holder-and-devices.md)).
- **Who may change a file or folder** (a *rule*), and **who reads one** (a folder's readers, or a
  *space*'s audience: files fewer people read are kept in a history of their own, sent only to their
  readers). In a workspace its owner has sealed, whom someone who does not read a space adds to its audience
  reads it only once one of its readers agrees; whom they take out goes at once
  ([0073](../decisions/0073-encrypted-spaces.md), step 2b).
  A rule that takes a right away says what its maker's device held: what an admin's device had taken before it
  is taken on every device, one that was off then too
  ([1055](../decisions/1055-what-an-admin-had-taken-stands-when-they-restrict.md)).
- **Invite links** used, and links that no longer let anyone in.
- **Pages published** from a server, and pages taken down
  ([0268](../decisions/0268-pages-published-from-a-server.md)).

Which **devices** are in follows from it, with no change of its own: a device is in where it signs with
a key that a person in the workspace vouched for, and that key has been neither dropped nor revoked
([0072](../decisions/0072-ranks-devices-and-changes-not-kept.md)). The vouch must be a
*statement*: the identity naming the key as a device of its person's, with that device's box key
([0702](../decisions/0702-one-holder-and-devices.md)), and what it is among their devices where said (a key
name, and the server device it signs in through). The device's `signs` record, its *binding*, says which signing
key it signs with in this workspace, with its name, signed by that key. Each is numbered by
whoever signs it, the statement by the identity and the binding by the device, and of several the higher number
counts (a statement under the identity's latest key first), never the time whoever passed it on wrote on it; one
from before carries none and counts as 0 ([0713](../decisions/0713-a-device-stated-once-and-bound-by-number-server-devices.md),
protocol 24).

## Changes to it: operations

Each change is an **operation**. It is signed with its maker's signing key and names the operations
its maker's device held when it was made (its *parents*), so the operations form a history like git's
commits. Its ID is the hash of what it says, its parents and its signer.

| In the app, or `pnpm host` | The operation |
| --- | --- |
| Making a workspace | `genesis`: the policy as its founder signs it, its owner and one admin, which the policy is judged from ([0915](../decisions/0915-the-genesis-carries-its-state.md)). Every invite link carries it, so a device joins only the workspace it was invited to |
| Someone joining by an invite link | their own `join`, carrying the word of the device that let them in ([1054](../decisions/1054-the-word-that-lets-someone-in-carried-in-their-join.md)) |
| Revoking an invite link | `unlink` |
| Making someone an admin or a member (`role`); adding to a group (`group`) | `grant` |
| Taking someone out (`remove-person`), or leaving | `revoke`, with the commits the remover had (its *cutoff*); for each space they read of which the remover held nothing, the first device of one of its readers to take it in says that space's `cutoff` ([0959](../decisions/0959-cutoffs-for-spaces-the-remover-cannot-read.md)) |
| Block access, of a server whose key may be in someone else's hands | `drop` of its key, for good (a person's device is never dropped: its person revokes its key, [1041](../decisions/1041-a-persons-key-and-three-acts.md)) |
| Make owner… (`owner`) | `owner` |
| Lost their identity key? › Give them the place… on the lost identity's page ([0686](../decisions/0686-a-new-identity-takes-a-lost-ones-place.md), [0752](../decisions/0752-a-new-identity-made-in-place-of-a-lost-one.md)) | `grant`s, `perm`s and `space`s naming the new identity where the old one was, then the old one's `revoke`; and a `continues` record, which only shows it. Spaces the admin may not change are proposed to whoever may, and carried over only as they accept ([0702](../decisions/0702-one-holder-and-devices.md)) |
| Invite back in their place… ([0738](../decisions/0738-a-lost-identity-succeeded.md)) | an ordinary link for one person; its place kept on the admin's device alone, given by the same operations as Give their place… as the join counts |
| Claim ownership… (`POST /api/peers/fork`: a fork, for anyone with a copy, [0753](../decisions/0753-recovery-made-simple.md); before it Found again…, [0689](../decisions/0689-continuity-carried-further.md), [0738](../decisions/0738-a-lost-identity-succeeded.md), [0740](../decisions/0740-lost-identity-tidied.md)) | the claimant's `revoke` of themselves where they are in it, then the fork's `genesis`, in which their copy goes on; a `founded` record in the workspace before, reclaiming the owner's place or contesting it (`contests`), which only says things; a `joined` record from each who joins it, naming it. The fork has an ID of its own, which both name, and its genesis says which workspaces it came from ([1069](../decisions/1069-a-fork-is-a-workspace-of-its-own.md)). Both taken only from someone who left by themselves. Places are given back by ordinary `grant`s, as accepted |
| A fork made beside the workspace (`POST /hub/api/workspaces/:id/fork`, [1070](../decisions/1070-forks-made-beside-and-known-of.md)) | nothing in the workspace forked; the fork's `genesis`, in a copy of the folder, with a `founded` record there for the places. A `fork` record in each, made by a device of someone in both, says the other exists: it only says things |
| A file's or folder's Permissions… (`kuraa rule`) | `perm`, `space` |
| Publish, and taking a page down | `publish`, `unpublish` |
| Sealing the workspace, the owner's alone (from the start since [0778](../decisions/0778-every-workspace-sealed-without-asking.md); one made before, by its owner's device as it opens), and a reader agreeing to whom someone who does not read a file added to its readers (`POST /api/audience/agree`) ([0073](../decisions/0073-encrypted-spaces.md)) | `sealed`, once; the agreement a `space` saying its audience again |
| Encrypt private files end to end, under Privacy, the owner's alone (`POST /api/workspace/private-sealed`) ([0938](../decisions/0938-private-files-sealed-in-an-unsealed-workspace.md)) | `private-sealed`, on or off |

Who may make which is the table in [Policy in full](Policy-in-full.md#operations).

## How it travels between devices

**Gossip delivers; the owner's checkpoints order.** Policy operations are **records**, alongside the other records a
workspace keeps about itself: people's identities and their key changes (`key-event`,
[0454](../decisions/0454-one-place-holds-your-identity.md)), which signing key is whose (`vouch`, `revoke-key`,
`signs`), invite links (`link`, `revoke-link`), the checkpoints of the order (`checkpoint`), and how much of the policy
a device holds (`ack`). The workspace's secret is in none of them: it stays as it is ([1056](../decisions/1056-a-workspaces-secret-that-stays.md); one a removal of before
carries, and `secret-for`, are read still). `person-key` and `person-key-for` are a person's own key named and passed to their devices ([1041](../decisions/1041-a-persons-key-and-three-acts.md)). Records of kinds no longer made (`secret`, `rekey`, `held`, `witness`, `add`,
`remove`, `base`) are no longer read ([0712](../decisions/0712-the-break-one-set-of-rules-from-a-fresh-start.md)). Each
device keeps them in its workspace's git folder (`kuraa/shared/records.json`; the git folder is beside the workspace's
folder since [0700](../decisions/0700-a-workspaces-history-beside-its-folder.md)) and passes them on, so a record
reaches every device through any other ([records.ts](../../core/host/src/peers/records.ts)).

**A person's devices are in every workspace of theirs.** A device's binding to the key it writes with (`signs`) is
that key's signature over the device and the device's own beside it, so any other device of the same person carries it, with the identity's
statement for the key, into each workspace it holds; a key of theirs revoked in one workspace is revoked in the
others the same way ([1041](../decisions/1041-a-persons-key-and-three-acts.md)). So a new device is known in a
workspace before it has a copy of it, and a removed one is out of all of them. No one removes one device from one
workspace only.

**Removing a device of yours leaves your own key as it is** ([1058](../decisions/1058-what-only-fraud-asked-for-taken-out.md)). The device removed is turned away
by every device that has heard of its removal, and keeps its copy of your key as of then. What is sealed for you
afterwards is sealed to the same key. A key a Kuraa from before made anew at a removal is followed, and the one
before kept for what was sealed to it. A lost device reaches every workspace of its person's until its removal
reaches that workspace: at once where the removing device has it open, elsewhere when any device of theirs that has
heard of the removal is next on with it.

**Before any hello, a device says whether it holds a workspace only to who may ask.** Two devices have one
connection, and each asks on it for the workspaces it wants, by a tag made from the workspace's ID and both keys. A
yes is given to a device in the workspace, or one that shows its secret, the key its folder had before, or an invite
link a member signed; anyone else, and anyone asking for a workspace not held, hears nothing, so yes cannot be told
from no ([1040](../decisions/1040-joining-leaving-and-coming-back-on-one-set-of-rules.md),
[asking.ts](../../core/host/src/peers/asking.ts)).

1. **A hello says what a device holds.** As two devices connect, each says in its hello a hash of
   all the records it holds. The same records give the same hash, in any order.
2. **Different hashes: asked for.** A device whose hash differs sends a `want`, listing what it holds; the
   other sends the records it lacks, and asks once in turn for any it lacks itself
   ([gossip.ts](../../core/host/src/peers/gossip.ts)).
3. **Each record judged as it comes.** A record signed through and through by its maker (a policy
   operation, an identity's event, a vouch) is taken from whoever passed it on: no device can forge one.
   An invite link is taken only from a device already in. From a stranger, only the records
   that show it is in. A device taken out is let in by none and sent nothing; it keeps the workspace's secret, which
   stays ([1056](../decisions/1056-a-workspaces-secret-that-stays.md)), so it can still find where the others meet, and reads nothing they write. One message carries only so many records, and a
   device asking again and again is answered in batches: no member can make the others do unbounded work.
4. **Taken, then acted on.** Once the members change, the device connects to those now in, tells and lets go
   of those now out, and says its new hash to the rest. A device that learns it is itself out first tells the
   others what it holds that they lack, then stops syncing: it sends and takes no work. It stays connected ten
   minutes more, at each start too, taking only the records of who is in: a removal the others refuse (its signer was
   removed first, on devices this one had not heard from) is put right by their records, and the device is back in
   without being invited again ([1039](../decisions/1039-the-policy-of-protocol-34-reviewed.md)). Still out after the
   ten minutes, it closes.

**The owner's checkpoints put them in one order.** A `checkpoint` is a record a device of the workspace's
owner makes ([checkpoints.ts](../../core/host/src/peers/checkpoints.ts),
[checkpointing.ts](../../core/host/src/peers/checkpointing.ts)): it names the checkpoint before it (none: the
first) and what it places after it, in order: the workspace's log ([1013](../decisions/1013-one-log-read-from-the-top.md)). Placed are the policy's
operations, and nothing else: the log holds people, and whose device a key is, is that person's own to say
([1052](../decisions/1052-a-persons-devices-are-the-persons-to-say.md)). Each operation names the person who makes
it, and is theirs where their identity ever signed for the key that signed it (a statement naming it as a device:
`vouch`), which has no "when" in it, so every device answers alike. A person's statements for their devices, their
sign-outs (`revoke-key`) and the changes of their identity (`key-event`) travel with the workspace's records and
are no entry of its log. One thing of a device is placed: the primary device, hearing a key is signed out (or left
behind by a recovery or a move), **notes** it in its next checkpoint (`o:` and the key), after all it holds. What
that key made and was placed before the note stands; what comes after is passed over, on every device, holding the
sign-out or not. The primary device is believed on which came first. No removal makes the workspace's secret anew ([1056](../decisions/1056-a-workspaces-secret-that-stays.md)); where
removals of before did, which secret counts is which removal counts: the last in the order that counts carries it
([0916](../decisions/0916-the-removal-carries-the-secret.md)). A removal is one from the workspace (not from a group, which
anyone may leave), a dropped key, or a key's sign-out that counts, of a key its person's devices signed with,
passed on by another device of theirs or an admin's
([0974](../decisions/0974-a-handover-final-whoever-reads-and-junk-kept-from-the-policy.md)); a sign-out stands
where its key was noted, and after everything until it is. A key that two identities have signed for (only whoever
holds it can make that so) is no one's device now; what it made stands as each change names its maker. Invite
links, acknowledgements and which key each device signs with (`signs`) are not placed either. A log of before
0.39, which placed claims on keys, identities' changes and sign-outs, is read as it is and begun again once by
its primary device. A checkpoint also says the
**state** the log makes up to its last place (a hash of who owns the workspace, who is in and as what, what each
may do, which people are out, and which keys are noted as signed out: `logState`). It is optional in a checkpoint's form, so a later
version may say another kind of state, or none. A device follows the chain
whatever state its checkpoints say; where its last says another than the device works out from the same entries,
Health says at once that this device and the owner's read the workspace differently (two versions of Kuraa, or a
bug). The state is a check and no more: every device
reads the log from its first entry, each time, and no checkpoint carries the state itself, nor does a device keep
one it agreed with or an invite link name one to begin from (the largest
real log is a hundred entries, read in a few milliseconds:
([1013](../decisions/1013-one-log-read-from-the-top.md)). A checkpoint's ID is the hash of what it says; it
names the signing key it is said with and carries that key's signature
([0940](../decisions/0940-a-checkpoint-is-its-signing-keys.md)), and is signed and gossiped as any record.

- **The chain is the settled order.** Every device reads, from the records it holds, one chain of checkpoints
  from the first (which one, of several: below). What the chain places is settled: no later change, however old
  its parents, is put before it. After it comes what is held and not placed yet. Holding fewer records never reads
  another order, only a shorter one.
- **One device writes, the writer** ([1013](../decisions/1013-one-log-read-from-the-top.md)). A checkpoint
  counts where it is said with the writer's signing key. A checkpoint can also say *the chain's next writer is the
  key I am said with*: it counts, and makes that key the writer, where the key is a device's of the owner's as
  the policy stood at the end of the checkpoint before it (the first: over its own places) and theirs as the log
  stands with the checkpoint's own places, and its number is one more than the chain has had (the writer's own key, going on after it ended its term, keeps its number: it is no new writer). So the first
  checkpoint appoints the device that writes it; an owner who recovers their identity appoints the device they
  recovered on; and a handover ends the log, which is begun again under
  the new owner, whose device writes the first checkpoint there (1050, below). The writer passes the writing on by a
  checkpoint naming another device of the owner's (1053), and ends its term itself by a
  checkpoint that places nothing and names no one. A checkpoint by anyone else, or one placing a record placed
  already, counts for nothing. A device takes one only from a device of
  someone who could own the workspace (its genesis's owner, or someone a handover made by one of them names), and
  passes over one said by no key of theirs before judging anything for it
  ([0974](../decisions/0974-a-handover-final-whoever-reads-and-junk-kept-from-the-policy.md)). Servers and
  admins order nothing: a server is a relay with storage, which makes and judges no change (0066).
- **Written as changes come.** The writer (in the app, the workspace's *primary device*), holding records the chain does not place, writes the next checkpoint
  after a wait of a second or two, placing all that waits in one. Another device of the owner's writes only to become
  the writer, and only where there is none to go on: no checkpoint yet, the writer's key
  revoked or left behind by a recovery (the checkpoint that appoints the next places that cut, the owner's
  identity's own word; after it nothing the old writer's key writes counts; a drop of the writer's key ends its term
  only where the writer itself places it, as any key of the owner's can make one), or the writer's own word that its term is over. No device is made the writer over one whose term stands: done on a device that
  was offline, that would put out what the first writer had settled meanwhile. So **a writer that is away is waited for**, the changes counting all the same from the part not placed;
  **a writer that is lost is signed out by its owner (Settings › You), and another device of theirs takes over**
  (by itself where it is the one device they have left in the workspace, else the one they choose: People,
  **Make this the primary device**; [1021](../decisions/1021-the-writer-is-the-device-its-owner-says.md)), also past a checkpoint of the old writer's naming a change that never arrives. People says, on a device
  of the owner's, when changes have waited an hour for another of their devices, and what to do if it is lost.
  A writer whose key no device signs with any more (its device signed in again, the key of before never signed out)
  is said to the owner's devices at once, and **Make this the primary device** there signs that key out by their
  identity and takes the term ([1044](../decisions/1044-a-primary-device-left-behind-by-a-sign-in.md)).
  **The owner moves the writing** off a device seldom open, on that device (Statistics, **Change the primary
  device…**, then the device it goes to, of the owner's others in the workspace): its next checkpoint names that
  device's key, which is the writer from there, with no time between in which nothing settles and nothing to do on
  the other device, which need not be on ([1053](../decisions/1053-the-primary-device-passed-on-by-itself.md)). A
  workspace taken off the writer's computer passes the writing the same way where the owner has one other device in
  it; with several it ends its term, and the owner chooses **Make this the primary device** on one of them.
- **Which branch is read, of several.** One whose writer's key its owner has signed out since goes after every
  other; then the one with the most writers appointed, then the longest, then the one
  whose first differing checkpoint has the least ID: one rule, of all the branches held at once, the same
  whatever order the records came in. A recovery, a handover and a lost writer signed out are each the next
  appointment, and so go on over whatever the writer of before writes beside them. Nothing else is asked: not who
  gave the workspace away, nor whose key is cut but the writer's own at a branch's end. **Two branches with as many writers are a dispute.** Every device
  reads the same one of them. Where both end with the same owner (two of their own devices, apart for a while), there
  is nothing to settle and nothing is said. Where they end with two owners, Health says so, and the people settle it: these rules keep order among people who trust each other,
  and where that trust is gone (a change of mind, a theft) the answer is the workspace claimed again (Claim
  ownership…, a fork: 0753), the others told and sent a new invite link, and what should not have been done
  undone by hand (the owner, 23 December).
- **What the rule does not prevent.** Whoever holds a signing key that was a device's of the owner's at some point
  in the chain (a former owner; a stolen device, since revoked) can, with a changed app, write a branch from that
  point that appoints it, and with as many writers or more it is read. One key alone cannot make its branch
  more than the one that cut it (ending its own term and going on adds nothing to its number); two keys that were
  both the owner's then can, each appointed after the other. Till 0.37 rules of their own stood against
  this (a handover final against its giver, a branch by a cut key out, a recovery over all): they were where the
  chain's reading was hardest and its faults were found. **What to do if a device of the owner's is lost:** recover
  the identity with its recovery key on another device, which becomes the writer and places the recovery; in our
  app the lost device can then do nothing. Where someone builds a chain against that all the same, claim the
  workspace again.
- **A handover** is the giver's identity's own act
  ([0979](../decisions/0979-a-handover-the-identitys-own-act.md)): its key signs it, asked with them there as a
  revocation is (or by the server keeping it, on its page), for one handover, of one workspace, made by one key.
  It is made on the primary device, which first confirms all it holds, and it is one record: the log begun again
  from there, the new beginning naming the new owner and carrying the giver's identity's word. No operation is made
  for it, and nothing waits to be confirmed (1052; `kuraa owner` does the same). Each device that follows works
  the new state out from the one it held and the word. The owner is so fixed for the life of
  a log, and no beginning names another without such a word
  ([1050](../decisions/1050-a-change-of-owner-is-a-new-beginning.md), changing
  [0942](../decisions/0942-a-handover-is-final.md)). A device that missed the handover follows the beginning. One
  of the giver's that went on by itself, settling changes on the old log, stays there with all it settled: the
  workspace then continues as two copies, and Health says so on each side, naming the other's owner. Written work does
  not cross between the two: a device brings in work only from its own log, so nothing one copy refuses is taken
  out of the other. So too a workspace handed on twice, from two of its owner's devices that had not met: each
  beginning is a copy with a primary device of its own, and neither places the other
  ([1057](../decisions/1057-the-reviews-of-27-december.md)). A handover by a device's key alone, as made before, counts for nothing since
  0.37.
- **What is not placed yet: nothing taken away from what was made beside it** (1013, 1058). Each change comes after its parents; one whose maker's statement for its key is not here yet waits for it. Of
  those free to go, the changes go first; then what takes away (someone taken out, a device dropped, a link
  closed); last the notes of keys signed out. So someone
  let in by a link by an admin who was being taken out at that moment, before the writer had placed it, stays in.
  So does a change by whoever was being taken out, or by a device being dropped: made not knowing, it keeps its
  place, and a rule so made stands until an admin undoes it
  ([1058](../decisions/1058-what-only-fraud-asked-for-taken-out.md); a rule that put theirs after the removal
  took honest work with it, and whoever does it on purpose is answered by a fork). What anyone made beside a removal keeps its place, and so does what a key made beside its
  sign-out and the primary device held before it noted the key, undone by a new change if it should not. Once the
  primary device has noted a key, nothing that key makes after counts. A key is noted though a change waits for
  something that has not come (1057): only where a checkpoint the chain rests on names a record not held is nothing
  noted.
- **Settling is not deciding.** A checkpoint makes no change and judges none: every device still judges each
  operation by the rules (0066: no role makes a device an authority). It only fixes an order, so that every
  device comes to the same one.
- **A record not held waits.** A checkpoint placing a record this device does not hold (or a change whose maker's statement for
  its key is not here) ends the chain there until
  the record comes (asked of every device connected, 0899's R2); the tail is still judged meanwhile, and nothing is
  written on top of a chain that waits. Nor is a record placed that names one not held: a change whose parent has not come: a
  checkpoint places what is before it, and it waits ([0929](../decisions/0929-the-policy-read-checked.md), 1013).
- **One judge.** Who the writer is, and who may be appointed the next, is read by the same judging as the policy
  itself: the chain over what it places, the device writing asking the chain (0929).
- **A workspace from before 0.37** (1013): its checkpoints say no state and are read by no device; each device
  lets go of them as it opens the workspace (the carry `log-begun-again`), and the owner's device places the whole
  log again in a first checkpoint that says its state. Until then everyone reads the log with nothing placed. A new
  workspace's first checkpoint places its genesis. A device still
  joining reads the chain as the records come.

**Commits name the policy they were made under.** A signed commit carries a `Kuraa-Policy` trailer: the
latest operations its maker's device held. A device bringing those commits in first waits until it
holds that much of the policy, asking the device they came from (an `ops` message) for any operation it
lacks, with everything that operation descends from. So no device judges a commit by less than its maker
knew. An operation the sending device says it does not hold is no one's, and is not waited for.

**Commits name the workspace they were made in** ([0975](../decisions/0975-the-gate-and-commits-bound-to-their-workspace.md)).
A person signs with one key in every workspace they are in, so each commit the host signs carries a
`Kuraa-Workspace` trailer, its workspace's ID. A commit naming another workspace counts as one no one
known signed: the device bringing it in answers for it. One from before commits named their workspace
counts as its signer's where the policy operations it names are all held here (another workspace's never
are), or where the history is a first one, judged whole.

## How a device works it out

The order a device judges by is the chain's (what the checkpoints place), and after it whatever has come here
that is not placed yet (each entry after what it rests on, [in full](Policy-in-full.md)), so that a change takes
effect as it arrives and takes its place once it is placed. Going through it, every device does the same:

1. **Which count at all.** The signature is good, the key is a person's as the records before it in the
   order say (or a server's own, for its own join), and the operation descends from the genesis the device is
   pinned to. An operation that reaches the order before one of its parents waits until right after the last
   of them, the same on every device; one whose parents never come is left out. A key revoked cuts off only
   what comes after that in the order; a dropped key's operations after its drop count for nothing. A
   revocation holds nothing back, and takes nothing from what was made beside it: where neither is placed yet, it
   goes after the changes held (those its maker had seen always), and what the key made beside it counts; what
   counted and should not have is undone by a new change (a handover alone, which nothing undoes, always comes
   after it)
   ([0708](../decisions/0708-four-holes-in-the-identity-closed.md), [1013](../decisions/1013-one-log-read-from-the-top.md)).
2. **Each judged by all before it.** An operation counts if its maker may make it in the policy that
   everything before it in the order makes ([the table](Policy-in-full.md#operations)). Not by its own past, and
   not by what was made at the same time: nothing is "at the same time" in one order. What anyone was ever
   made an admin of (and those its genesis names) and the spaces made are as far as the order has come, never
   what comes after. An admin's place is the owner's to give and take; someone no longer an admin is changed
   as anyone else is (1013).
3. **Two changes made apart are simply ordered.** Ada, an admin, adds Bo to the editors while the owner,
   offline, takes Ada out: the order puts one before the other, the same on every device, by no merit. If the
   removal comes first, Ada is no longer in when her change falls, and it is refused; if Ada's comes first,
   Bo is an editor and Ada is then out. A late removal is an ordinary removal from where it falls: it takes back nothing
   that came before it. Of two rules for one path, the later in the order says.
4. **A refused change is shown.** One not allowed where it falls is on record as a clash (`refused`), with
   why (its maker was no longer an admin, the person it took out was already out, the link was revoked or
   used, …), and listed in Workspace settings' **Health**, for its owner and admins
   ([0876](../decisions/0876-the-invite-and-move-pages-say-less.md)), which says it in plain words
   ([0923](../decisions/0923-health-said-plainly.md), [0937](../decisions/0937-a-testers-seventh-round.md)): "You took Bo
   out on 19 Dec, but it had no effect: they had already left the workspace." Under it, where it fell in the log
   and the entry before it that made it so ("Entry 41 in the workspace's log. Before it, entry 38: Ada took Bo out
   on 19 Dec."; [1013](../decisions/1013-one-log-read-from-the-top.md)); a change a device made after it was signed
   out is listed the same way. Whoever may can **Make it again**: the
   same change, made now, so it falls after both and counts; a join is made again as a grant of its place, its button
   saying so ("Let Mateo change things"). It is offered only where it would count, and a change asked for (made again,
   or any admin's) is judged before it is made, and not made where it would have no effect, so nothing refused is put
   on record by trying; where something must be done first, the line says what ("They need to be invited to the
   workspace first."). **Dismiss** takes a line away for you, on all your devices ([1157](../decisions/1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md)); the change stays on record. Not said at all once what it would have done holds (someone
   taken out who is out now, a join or grant whose person is in the group now, a link unlinked, a key dropped):
   on record still, but nothing to say, nor to make again
   ([0883](../decisions/0883-a-device-in-already-let-in-by-a-link.md)).
5. **Taking effect, then taking its place.** A change counts on a device as soon as it arrives there, so
   someone let in can work at once, and a removal closes links at once. Until it is settled, a change made
   elsewhere at the same time may still be put before it, and what it did may then change (a grant refused
   after all). Once settled, nothing ever changes how it was judged.
6. **A new reading said.** Each device keeps how it last read the policy and from which changes. Where an update
   reads the same changes otherwise (who is in, in what role, which changes count), which only a change in how
   the rules are read can do, it is logged and said in **Health** for two weeks ("Since Kuraa was updated, this
   device reads who is in this workspace differently from the same changes: Mateo now in")
   ([0929](../decisions/0929-the-policy-read-checked.md)). Before a release that changes the reading, it is run
   over real workspaces against the last release ([Releasing](Releasing.md)).

Nothing in these steps reads a clock: devices whose clocks differ would reach different policies. An invite
link's expiry is checked once, by the device letting its holder in, which gives them its signed word that it did, for
their `join` to carry ([1054](../decisions/1054-the-word-that-lets-someone-in-carried-in-their-join.md)); so a `join` counts
only where that device's person could have made the link (an admin of its group, the owner for one that makes admins
or one for a server), or it is a server's, by a link for one person
([0711](../decisions/0711-only-those-who-may-invite-let-people-in.md)).

**Counted per person** ([0702](../decisions/0702-one-holder-and-devices.md)). A policy is worked out from at most
20 000 operations. Of people neither the owner nor an admin, at most 10 000 count, and at most 1 000 from any one of
them: past that, theirs are passed over, so a member flooding the policy freezes nothing an admin does, their own
removal included. Links follow their makers too: a join by a link whose maker's key was dropped before it counts for
nothing; someone taken out by another comes back only by a link for them alone or an admin's adding them, not by a
link for anyone (someone who left by themselves, by any); and a group admin's link puts in its group only someone
already in the workspace.

**Where no checkpoint is on record yet** (a workspace whose owner's device has not opened it since it was
updated, or a device still joining), the device works the policy out the same way, over everything it holds
placed as the tail is: parents first, then by ID
([0616](../decisions/0616-one-evaluator-where-there-is-no-base.md); before it, by 0078's rules, where of two
made at the same time the one giving less counted). Once a checkpoint comes, it reads the chain.

## What the policy is used for

- **Commits coming in** ([gate.ts](../../core/host/src/peers/gate.ts)). Each new commit is judged by who
  signed it, against the rules. A file changed by someone who may not change it keeps this device's
  version in the merge; the change stays in the history, listed as *not kept*. Where it was made on top of a
  change by someone who may, coming in with it, that one is brought in first, and kept
  ([1039](../decisions/1039-the-policy-of-protocol-34-reviewed.md)). A commit by someone taken
  out, or by a key revoked, counts only if it is among the commits their removal named. Where one of those is not
  here, the work waits for it, an hour at most; refused then by what is here, it is judged again once that commit
  comes, and a change that counts is put back by the device that sees it, in a commit every device takes as no
  one's change (1039). A server's commits
  change nothing. Every device holding the same policy judges the same commits alike.
- **Who is sent what.** A space's history goes only to the devices of the people who read it.
- **Changes made here.** Before it commits, the host asks what the gate will ask of the commit
  (`mayChangeHere`: the path, the space it is in, whether a document is beside someone's own file): making,
  moving or deleting a file or folder that is not this person's to change is refused as they ask, and a
  room takes no edit of theirs to its document (their own comments still go in), rather than a commit the
  other devices then keep out (1000 R1).
- **Live editing.** A document opens read only for whoever may not change it, and a person's own files
  (their comments, say) take changes only from them. A device takes another's edits as the gate would judge a commit
  of them: in the space the file is in, someone's own file by the document it is beside, and `.kuraa/format.json` from
  admins alone. Devices hear of a new permission one after another: once each has, the rooms on them hold one text
  again. What someone wrote before their device heard that they may no longer change the file, and no one took, goes
  from their page too, which says so, and stays in the file's history on that device, as not kept (1000 R1). Who leads a session is read from each device's view,
  taken only from that device or passed on by one that may change the document (0975).
- **Who is connected.** A device out has its links closed as soon as the others hold its removal: nothing
  that takes away ever waits.

## One set of rules, from the genesis

Every workspace is judged from its **genesis**, by one set of rules: those above, with no version to judge by
([0712](../decisions/0712-the-break-one-set-of-rules-from-a-fresh-start.md)). The genesis carries the policy as its
founder signs it ([0915](../decisions/0915-the-genesis-carries-its-state.md)): owner, groups, permissions, spaces,
servers, keys dropped and their cutoffs, those taken out, publications, sealed or not. A new workspace's names its
owner as its one admin and nothing else; one founded again (a claim, [0753](../decisions/0753-recovery-made-simple.md))
says the permissions and spaces as they were. A device pins the genesis, and every invite link names it: nothing else
counts, and no genesis is judged against another.

**A workspace from before 0.34** began with a genesis naming its owner and, after it, a fresh start saying its policy
(0712), which every device followed. The start is its genesis now: read with its state and no parents, under its own ID,
so links and commits naming it still do. Each device moves what it is pinned to from the old genesis to that start once,
as the workspace opens, by the rule it followed it by; a device pinned to an old genesis with no start to follow reads
it as its owner alone, and judges what followed it by today's rules.

**The log begun again in place** ([1020](../decisions/1020-the-log-begun-again-in-place.md)). The owner's device
that settles the changes (the writer) can make a new genesis that carries the policy's state in full, as it stands
with everything confirmed, and says which genesis it goes on from. Every device goes on under it by itself: it pins
it and lets go of the operations, checkpoints and invitation links of before, keeping each beginning's genesis, so
that a device away across several walks forward through them; no one joins again. The log let go of is kept beside
on each device, as signed, in `logs-before/` in the workspace's state there: for the record, read by nothing, and
deleted when the device leaves the workspace. A
device that holds the log to its end works the state out itself first; where the state said is another, it follows
all the same and Health says so for a week ([1059](../decisions/1059-nothing-lost-at-a-beginning.md)); none follows a beginning less sealed than the policy it holds.
What a device had made that the beginning did not keep (the primary device had not heard of it: someone let in by a
link, a role, a rule) it makes again by itself under the new beginning, where its person still may. Where the log was begun again more than one way, by devices apart, a device goes to
the way the owner stands by, however many beginnings back it parts from its own
([1102](../decisions/1102-the-beginning-the-owner-stands-by.md)): one made by a device of theirs that is in (of two, the
lesser ID, so that every device ends on the same), else one under which such a device confirms changes. Where each of two
has changes confirmed under it, no device is moved, and Health asks the owner to tidy the one to keep. The owner does this by hand (Settings › Workspace, Statistics: *Tidy the record of changes…*), and the
primary device by itself once only, for a log from before protocol 34, when it has met every device in the workspace
since the update; no log is tidied by itself for its size (1058);
nothing changes for anyone, but that invitation links not used yet stop working. There is no going back to an
earlier state: what is to be undone is undone by a change. Because of it no one's share of the log is counted:
there is no limit on how many operations a person makes.

The version of the protocol devices speak to each other, which each says in its hello, is another thing.

## What always holds

`core/host/test/policy-properties.test.ts` checks these over histories made at random, honest and with
adversaries (strangers' keys, people taken out who keep going, operations made on an old view of the policy,
parents no one holds, a rival genesis). For the policy in one order, it checks them on every device whatever
each holds, in any order a checkpoint might place them in (parents first):

- there is exactly one owner, and so always an admin; the owner reads every space;
- nothing counts from a key that is no one's, from someone never let in, or naming a parent no one holds;
- of someone out of the workspace, nothing counts after their removal in the order (but their leaving);
  nothing signed with a dropped key counts after the drop; no join counts after its link was unlinked, nor
  without someone letting its maker in before it;
- a server is in no group, may change no file and reads every space; one taken out is back only by a join
  of its own after;
- every change judged that did not count is on record as refused, and none on record as refused counted;
- **nothing that comes later changes how one before it was judged**: settled stays settled;
- the same order, with any operation repeated, gives the same policy.

The same file checks the order used where nothing is placed yet (parents first, then by ID): the same
operations, in whatever order they came, give the same policy, and it keeps the rules above as they read in
that order.

## When nothing settles

Settling needs a device of the owner's. While none is open, changes go on taking effect on every device,
unsettled, and settle the moment one is: nothing stops for good, and nothing begins again. Workspace settings
says how far the order has settled (so many of so many placed), since when something has waited, and the record a
checkpoint waits for where one does; the sync light says, as trouble, only that changes have waited long with no
device of the owner's seen ([0876](../decisions/0876-the-invite-and-move-pages-say-less.md)).

What remains:

- **Unsettled is not yet fixed.** Until a device of the owner's has placed a change, one made elsewhere at the
  same time may still come before it, and someone taken out may still date an operation back among those
  before their removal (the fallback order places it by its parents and ID). The window closes the moment the
  owner opens Kuraa; the owner accepted this ([0903](../decisions/0903-the-policy-settled-by-checkpoints.md)).
- **The owner gone for good** leaves the chain where it was and the tail judged by the fallback rule. The way on
  is founding the workspace again, or claiming ownership ([0753](../decisions/0753-recovery-made-simple.md)).
- **Until the owner's device has opened a workspace since it was updated**, it has no checkpoint, and nothing
  bounds how far back "at the same time" reaches there (0616). A device not yet updated knows nothing of
  checkpoints and does not sync with one that does.

---
status: withdrawn
area: people
changes: [0686, 0752, 1002]
replaces: [1003]
---
# 1010 · An identity retired without a new rule

**Withdrawn (the owner, 24 December): built on protocol-34, never released, and deleted there; its code is gone.**

**Status: in progress** (steps 1–6 built; not yet tried on real devices; **not offered in 0.37**: its button is not
shown, the owner's decision of 23 December after that day's reviews, [1013](1013-one-log-read-from-the-top.md); and since 24 December the host refuses to begin one (`person-routes.ts`, `RETIRING`), so no untried path is live; one begun goes on and can be stopped. Offered or deleted at 0.38. Before it is
offered: `retiring.json` was removed only on Stop (it goes with the keys now, where they are deleted); a place is now
passed on only where its handover was placed here). Decided by the owner on 22 December 2026:
*"waiting for an admin is fine"*. [1003](1003-an-identity-retired-into-another.md) was built on a branch and paused the
same day: it had become too much for what it is for. This is the simpler way, in its place.

## Why not as 1003 has it

1003 gives the policy an operation of its own (`succeed`: my place here is theirs now, on my word alone) and gives an
identity's log an end. Both have to hold whatever anyone else said meanwhile, not having seen them: a removal, a
recovery, a stolen key. The first version that worked added 248 lines to the nine files the policy is worked out in.
Four reviews found 31 problems, several of them in what mended earlier ones, and the lines added came to 992, with
no review yet clean. An identity is retired once or twice in a person's life. The policy is read by every device,
every time.

## Decided

**The policy learns nothing new. A place passes by the operations there are, made by whoever may make them.**

1. **A workspace you own: at once, by you.** You can do all of it today, one by one. Your device puts your other
   identity on record there, makes it an admin, puts it in your groups, and names it in each permission and space that
   names you. It then hands it the workspace, by your identity's own act
   ([0979](0979-a-handover-the-identitys-own-act.md)), final as any handover is
   ([0942](0942-a-handover-is-final.md)).
2. **A workspace you don't own: you ask, and one press gives it.** Your identity signs a word, *I go on as …*, kept as a
   record there. Whoever may give your place (an admin, or the owner if you have ever been one:
   [0686](0686-a-new-identity-takes-a-lost-ones-place.md)) sees *Bo goes on as Bo B.* on your page in People, with
   **Give them the place…**. That does what 0686 does for a lost identity, but takes no one out. The admin need not ask
   who it is: your identity has said so itself. Then your device adds your other identity to the spaces you made.
3. **You leave last.** In each workspace you are both in until your other identity has everything this device holds
   there; then your old identity leaves, as anyone leaves. Its devices are out by that, as for anyone who has left. A
   workspace where no one has answered yet is listed as waiting, and you stay in it as you were.
4. **The old identity is not ended, only emptied.** Once it is in no workspace, its role on your servers is passed on
   and what is your own is carried ([0752](0752-a-new-identity-made-in-place-of-a-lost-one.md)), this device signs out
   of it and deletes its keys ([0402](0402-signing-out-of-a-device.md)). Its recovery key still opens it, and finds an
   identity with no place anywhere.
5. **No new protocol.** Every device reads the operations as it does now. The word in 2 is a record that only says
   something: a device from before drops it, and shows neither the request nor *continues …*. So it can come in any
   release, and nothing has to be updated together.

What you see is 1003's: **Retire this identity…** in Settings › You, the other identity chosen among those signed in
here or by its four words, the list first, and one confirmation. The list says for each workspace *passes now* or *asks
an admin*.

## Beside 1003

| | 1003 | This |
|---|---|---|
| Workspaces you own | pass at once | pass at once |
| Workspaces you don't | pass at once, no one asked | once an admin says yes |
| The old identity | ended for good, everywhere | in no workspace; its recovery key still opens it |
| The policy | a new operation, an end to a log, places and changes of keys put in order | as it is |
| Protocol | 34: every device and server updated together | as it is |

## What it costs

- **It waits for someone.** In others' workspaces you keep the old identity until an admin answers. You may also leave
  one without passing your place, ticked by itself.
- **Spaces.** A space you made keeps your old identity as its maker, so after you leave only the owner can change who
  reads it. A space someone else made is theirs, or the owner's, to add your other identity to, asked as
  [0689](0689-continuity-carried-further.md) asks. Both are so for a lost identity today.
- **Your annotations** ([0082](0082-annotations.md)) stay the old identity's, shown as *Bo (now Bo B.)*, and your new
  identity cannot change them. So it is for a lost identity today.
- **It is several operations, not one.** A stop halfway leaves both identities in, and it is gone on with from there:
  each step looks at what is already so.

## What it gives that 1003 did not

- No one is brought into a workspace by a member's word alone, someone an admin took out among them. 1003 needed rules
  for that.
- An admin has agreed to it, so no one can be made to look like someone else's continuation there by a changed app.
- A removal, a recovery or a stolen key meanwhile is judged as it is judged now.

## Steps

1. The word *I go on as …*: signed by the identity's key, kept as a record, read by People. **Built.**
2. A workspace you own, passed on by the operations there are. **Built.**
3. **Give them the place…** from that word, for someone not in the workspace yet, taking no one out. **Built.**
4. The waiting, and the leaving once nothing is held here alone. **Built.**
5. The dialog, the servers and the carrying, from 1003's branch. **Built.**
6. The wiki, and 1002's answer replaced. **Built.**

## As built

- **The word is a record, `goes-on`**, of the identity's own key, for one workspace: the later one counts, and *I go on as
  myself* takes it back. Who answered it is said by the `continues` record 0686 has, which counts only
  for someone who said so themselves. Neither gives anything by itself.
- **Your identity's key is asked for once**, for all of it: the words, the handovers, your roles on servers, and this
  device's key let go of as it signs out. So it is done on the device that keeps the key. A key a server keeps is moved
  to a device first (*Move…*, 0611).
- **It is a list of what is left** (`retiring.json`, beside your identity's file), looked at every few seconds, more
  seldom while only an admin is waited for, and after a restart. Settings › You says what it waits for, with **Stop…**: you
  stay in the workspaces still waiting; what has passed stays passed.
- **An admin's place is the owner's to give**, as 0686 has it. An admin sees that they asked, not the button.
- **On the same device** a folder passes whole, history and all, unless the other identity has the workspace already:
  then its own copy syncs, and yours stays where it is. **On another device**, the one that stays shows four words
  (*This one: retire another into it*), and copies each workspace; both are kept open until then.
- **What cannot pass is ticked, one by one** (0723): a workspace not open, on another device alone, or that you are no
  longer in; a server not reached.
- **Your other devices** are out of each workspace as your identity leaves it. They are not signed out from afar.

## Not decided

- **Whether an admin's place should pass in two parts**: as a member at once, by themselves, with the owner asked for
  the admin's role alone. Quicker for them, and a second way to explain. As built: no.
  *Dropped: this record is withdrawn.*
- **Whether the old identity should say of itself that it is retired**, as a note that decides nothing, so that someone
  who invites it by mistake is told who to invite instead. *Dropped: this record is withdrawn.*
- **A handover undone by its giver's identity moving afterwards** ([1011](1011-three-weaknesses-in-the-policys-reading.md),
  2) is so for a workspace passed on here too, for a device that reads it anew. A retired identity is not moved by
  anyone but whoever has its recovery key. *Settled by [1012](1012-the-policy-reviewed-settled-work-judged-once.md): it stands.*

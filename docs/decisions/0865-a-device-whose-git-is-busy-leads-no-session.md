---
status: done
area: sync
changes: [0077, 0246, 0851]
---
# 0865 · A device whose git is busy leads no session

> Answers what [0851](0851-what-a-busy-device-typed-comes-in-once.md) left for later: *four seeds still time out … either
> may be a stall of the sessions themselves, not of the test*. They were the sessions' own stalls. No `PROTOCOL` bump: the
> one thing said that is new (`paused`, in a device's view of a session) is ignored by devices that do not know it.

**Status: built.**

## What was wrong

A device whose git is in the middle of an operation (a rebase, a merge, a cherry-pick or a bisect left under way in the
folder, outside the app) saves nothing, and brings nothing in: bringing in refuses it until git is done
([0851](0851-what-a-busy-device-typed-comes-in-once.md)). [0246](0246-the-lead-of-a-session.md) had such a device hand
the lead of a session on only when it had edits it could not save. With none, it kept the lead, and three things
followed, each for as long as its git stayed busy:

- **Others' work did not come into the session.** A commit brought in at another device (from elsewhere, or another
  device's) reaches a session through the device that leads it, which brings it in and so into its room. The busy
  leader brought nothing in, so the document open on every device lacked it. The rule that passes over a holder that
  writes nothing (0246) did not fire either: the room owed the holder nothing.
- **A split did not join up again.** Where two sessions of one document meet ([0077](0077-one-leader-per-room.md)), the
  one with the higher id gives way: its holder commits, and its devices move once the session kept holds that commit.
  When the session kept was led from a busy git, it never came to hold the other's commit, and the other side waited
  for ever. When the busy one had to give way, it could not commit, and waited too (that one, rightly: below).
- **The lead went to a device that could not take it.** A busy leader that did hand on (having edits) named the first in
  order of the others, busy or not; a busy device does not take a lead until its git is done, so the session had no
  holder, though a device that could have led was there.

Looking at these brought out a fourth, older than this record, which handing the lead on more often made more likely:
**a leader that brought in a commit said its room held it before the commit's change had come into the room.** The
change comes in by the file, as an outside change, just after; with git busy in between, it waited. Handed on in that
moment, the next holder built on that commit with a room that lacked what it changed, and its first commit took the
change away (seen: an edit made elsewhere lost).

## What changed

- **A leader whose git is busy cannot save, edits or not** (`cannotSave`): it hands the lead on, as 0246 has one with
  edits it cannot save do, when another device in the session may lead.
- **Each device says in its view of a session whether its git is busy** (`paused`; FollowGit tells the rooms when git
  goes busy or is done). The lead is handed to, and taken by, a device whose git is busy after every other (`first`, with
  those passed over).
- **Where two sessions meet, one whose holder says it is busy is not the one kept** while another is there: it gives
  way, whatever the ids say. Alone in its session it had no one to hand the lead on to; it moves to the others' once it
  can commit what it holds, that is, once its git is done. Its edits cannot be saved anywhere before that, and no one
  else waits on it any more. A session kept stops meeting; it now meets again when another session's holder, or
  whether that holder is busy, changes, or two sessions could each have taken their own to be kept.
- **A commit brought in is said to be held by a room only once its change came into the room** (the file as the room
  last took it in). With git busy since, it is said once git is done and the room has taken it in and committed.

The random test (`sessions.test.ts`, *the lead of a session, at random*) prints each device's room and last commit when
the wait for the rooms committed times out, which it did not; its wait for one session leaves out devices whose git is
busy, as its wait for the rooms committed did; and it sets a short wait for a merger
([0866](0866-a-merger-that-merges-nothing-is-passed-over.md)), as a merger whose git is busy merges nothing. Seeds 4, 7
and 33 pass.

## After a review

Another session reviewed this record and its building (2026-12-17): the design right, the code as the record has it, no
hole in what is said unsigned (`paused` is taken only from a device speaking for itself, so a false one demotes only
its own session). Three gaps; two closed, one tried and left:

- **A draft holds a commit brought in.** A draft has no file until something is written in it (0097), so "its file as
  the room last took it in" was never true of one, and a led draft held no commit brought in, as it did before this
  record. A draft with no file, its text the empty one it began with, has nothing to take in: it holds the commit
  (integrate.ts, `fileTakenIn`). Tried by a test (host.test.ts). *Built.*
- **A leader whose git is busy still hands the lead on at the second look, not the first.** The review asked for the
  first: a busy git is sure, said as it begins (FollowGit), where two looks guard against a save that fails once.
  Tried (rooms.ts, `stuckCheck`), also only where a device not busy was in the session to take it: seed 33 then ended
  in a session that no device led, two of its three devices busy, in 2 of 7 runs, where as before it passed 6 of 6. So
  the second look stays: handed on sooner, a lead seems to go to a device that, its links cut, never takes it, which
  the longer wait had hidden. *Decided against for now: see Later.*
- **Seed 4 in the test's default run**, beside 77, 1, 2 and 15, so that CI keeps a session led from a busy git from
  stalling again; 7 and 33 run by `KURAA_SESSION_SEEDS`. *Built.*

Seen and left: a session that gave way while its git was busy may find, once it is done, that it is the one kept
after all, so the other gives way too, and both move once; they meet no more after, so it ends there.

## Not decided

- **Devices of an older version** do not say `paused`, nor hear it. Where a session led from a busy git meets one of
  theirs, both may give way, and wait as before this record, until the git is done.
  *Dropped: devices that old no longer sync (protocol 32, [0942](0942-a-handover-is-final.md)).*

## Later

- **A lead handed on that no device takes.** Handing the lead on at a busy git's first look (*After a review*) left
  seed 33's session with no leader in 2 of 7 runs: found why, and fixed, the first look can come.
  `KURAA_SESSION_SEEDS=33,33,33,33,33,33` shows it, with `stuckCheck` handing on at `l.stuck < 1` where git is busy.
- **One say of whether a device can lead.** Three now say it, apart: `cannotSave` (room-sessions.ts), a led room's
  `paused` and the host's `gitPaused` (rooms.ts). They agree where they meet (`sayView`, `later`), but one would make
  the next change easier to follow.

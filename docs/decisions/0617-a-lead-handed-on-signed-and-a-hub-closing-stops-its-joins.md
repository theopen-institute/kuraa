---
status: done
area: sync
---
# 0617 · A lead handed on, signed; a hub closing stops its joins and copies

> Answers [0613](0613-what-the-core-review-of-10-december-found.md)'s L15 and M7 (with L13, L14, L22, which only make
> the code do what records say). Interprets [0246](0246-the-lead-of-a-session.md) (who a `lead` and a `pass` are taken
> from) and [0479](0479-several-people-signed-in-at-once.md) (a hub closing while another opens). No `PROTOCOL` or
> `ROOM_PROTOCOL` bump: a device of the release before is understood as before, but for what it passes on for others.

**Status: accepted; built.**

## A lead handed on is the holder's word, signed

- **What went wrong.** A room's `lead` (the holder handing the session's lead on) and `pass` (the next asking a stalled
  holder for it) are passed on through the session (0246), and were taken from any writer as they said whom they came
  from. A writer could say the holder had handed the lead to another device, which took it while the holder still
  held it: two holders of one session, the one thing 0246 rules out.
- **Now each is signed by the device it comes from**: a lead by its holder (`from`), over the session, the message's id,
  `from`, `to`, the commit it is built on and how far the room held it (`roomLeadText`, in the kernel's signed texts); a
  pass by the device asking (`to`), over the session, the id, the holder passed over and itself (`roomPassText`). The
  signature goes in `sig`, with the device's own key (the one its links are made with).
- **Taken where it is that device's word**: heard from it on its own link, signed or not, or signed by it, however far
  passed on. Any other is not taken nor passed on, and said in the log. One heard from its sender on its own link
  needs no signature: the link already says who it is (secret-stream).
- **A device of the release before** sends neither signed. Its lead is taken by the devices linked to it, as before,
  and they pass it on; a device of this release beyond them does not take it from them (it cannot tell it from a
  forged one). In such a session, where the one named is not linked to the holder, it is not handed the lead: the
  devices with it go on in a fork after `rejoinMs`, as for a holder gone without a word (0246), and meet the session in
  git. A device of the release before ignores `sig`, and takes what it took before.
- **A pass forged** could only ever make a holder hand on to the device it would name itself (0246); signed, it is no
  longer anyone's to say but the asker's.

## A hub closing stops its joins and copies

- **What went wrong.** A join, or a copy (from a device of the workspace, a computer of yours or a backup), ending after
  its hub had begun to close (a person switched, a hub closed for memory, the app quitting) added the workspace and
  opened its host after the hub had closed the others: a host no one would close, syncing on, and taking the folder
  from the hub opened next.
- **Now, closing**: nothing is added, joined or copied (refused: *Kuraa is closing*), and no host is started (a node a
  join kept is closed instead). The joins and copies under way are told to stop: a join or a copy from a device closes
  its node, which ends its links and the fetch on them, and ends at once; a copy from a backup stops before its next
  fetch (one under way runs to its end or its time limit). Each takes its folder away, as one that failed does, and is
  asked for again once Kuraa is open. The hub waits for them, and for what was asked of its list before, and only then
  closes its workspaces.
- **And**: the hub's folders are no longer held in its name once it has closed (L22), and what was sent back from a
  workspace's imports (0415) is forgotten as it is taken off the list.

## The rest, as records already say

- **Suspend and resume** (a phone going to the background and back, 0221 step 8): one at a time, in the order asked,
  each looking again after its waits at what was asked last: a resume does not dial devices once a suspend is asked
  after it, and a transport is never resumed while a suspend under way lets it go (L13).
- **A record whose append to the workspace's base failed** is appended again at the next relay, not passed over while
  the base stays open (L14).

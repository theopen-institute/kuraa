---
status: done
area: sync
changes: [0246, 0615, 0136]
---
# 0807 · Edits in a room signed by their device; what a node's links hold, together and while joining

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0966](0966-what-a-device-serves-and-what-it-takes-first.md).
<!-- /made -->

> The architecture review of 15 December ([0792](0792-what-the-architecture-review-of-15-december-found.md), A7: F8,
> F9, F10). `ROOM_PROTOCOL` is now 3: devices of an earlier release share no sessions with these (their sessions meet
> in git, as [0246](0246-the-lead-of-a-session.md) says of any two room protocols). `PROTOCOL` is unchanged.

## What was wrong

- **F8: whose an edit passed on is.** An edit passes from device to device through a session, so not every device need
  be linked to every other ([0246](0246-the-lead-of-a-session.md)); passed on, it said the device it was made on
  (`origin`), and was judged as that device's: whether its person may change the document
  ([0066](0066-permissions-without-a-centre.md)), whose notes it may change ([0082](0082-annotations.md): a person's
  maps, only from their own devices) and whom to credit. Nothing tied `origin` to that device: any writer passing an
  edit on could name another. So a writer could put notes under another writer's name; worse, that writer's own
  devices took them as made on one of theirs and wrote them into that person's own file, committed as theirs.
- **F9.** A room's `base` (and `open`, `sync`, `close`, `lead`) said a state vector of any size, up to a frame's 15 MB,
  kept for each writer and for each of the last commits said
  ([0136](0136-what-a-review-of-the-whole-application-found.md)'s open item).
- **F10.** Each link may hold 256 MiB waiting to be written (`MAX_BACKLOG`) and 256 MiB waiting to be taken
  (`MAX_WAITING_BYTES`), so a node of 64 links (more on a server) nothing bounded but its memory; and a device joining
  took without limit from a device it had not let in yet ([0615](0615-frames-under-the-connections-limit-and-before-hello.md):
  *a device joining counts nothing*).

## Decided

- **Each edit made on a device is signed by it** (`kuraa-room-edit`: the workspace, the session, and the room's key and
  the edit hashed), by its device key, through the signer ([0743](0743-the-keys-in-a-signer-of-their-own.md); one more
  kind a device's key signs). An edit passed on carries that signature, and **is passed on as it came** (its bytes, its
  `origin`, its signature), once (remembered by its signature), to the others of the session; before, each device passed
  on the change its own room made of it, which no signature would hold. An edit said to be made on another device than
  the one passing it on is **taken only where that device's signature holds**; then it is judged as before, as that
  device's, and both devices' people must still be ones who may change the document (0066).
  - *Why a signature, not a rule of who may pass on:* any rule that trusts the device passing an edit on (the session's
    holder, say) trusts a writer, as any writer may come to hold the lead; refusing edits passed on from another
    person's device would leave the devices behind it short of them, and Yjs holds back everything after a change it
    lacks. The signer answers in microseconds (it already seals each block of a sealed pack), and a signature is checked
    in some tens.
- **A sync's changes passed on are a sync's** (`update` with `sync`): what a device took whole from another as they
  joined a session (anyone's edits) is passed on by it as its own sync, judged as one from it: whole from a device that
  may change the document, never written into anyone's own file as theirs (host.ts: a sync is no one's), crediting no
  one. Before, it went on as an edit of the device it came from, which any device passing it on could say.
  An edit a device could not sign (its signer refused) is taken by the devices linked to it, as one from it, and passed
  on by them as a sync's changes.
- **F9: a state vector is at most 256 KiB** (`STATE_VECTOR_MOST`, messages.ts), in every room message that says one: a
  pair of numbers (some 10 bytes) for each Yjs client that wrote in the session, so some 25,000 clients, far past any
  session; one larger is not of its shape, and dropped (0613 2D).
- **F10: a node's links have a budget together** (`LinkBudget`, link.ts), beside each link's own limits:
  - waiting to be written, **512 MiB**: past it, the link with the most waiting (the device reading least of what it is
    sent) is closed, as one past its own `MAX_BACKLOG` is;
  - waiting to be taken, **128 MiB**: past it, the link with the most waiting that is still read is read no more until
    it has less (slowed, as one past its own `HOLD_BYTES`), then the next; **512 MiB**: the link with the most is
    closed.
  - *Why these:* a device of this kuraa sends at most some 80 MB to one device at once (a welcome and what a joining
    device asks for, at a workspace's limits: `MAX_BACKLOG`'s note), so several such at once pass well within them; a
    node so loaded holds about 1 GB at most, where 64 links at their own limits held 32 GB.
- **A device joining takes at most 96 MiB from a device before it lets it in** (`JOINING_BEFORE_LET_IN`), not without
  limit: the hellos (`BEFORE_LET_IN`), then the welcome and its parts (0615), which hold the workspace's records, some
  40 MB at its limits, the largest kinds about 1 KB each. Past it, the link is closed, as any is past `BEFORE_LET_IN`.

## Not decided

- A device joining lets more links wait to be let in than `MAX_UNACCEPTED` (node.ts skips the count while joining), each
  now bounded: a bound on how many is the open question.

---
status: done
area: sync
changes: [0050, 0071, 0136]
---
# 0615 · Records in parts under the connection's limit; what a link takes before it is let in

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0807](0807-edits-signed-by-their-device-and-what-links-hold.md), [0901](0901-a-fetch-waits-to-be-let-in-and-a-refusal-says-why.md) and [0970](0970-what-a-device-serves-and-what-it-takes-first.md).
<!-- /made -->

> Answers [0613](0613-what-the-core-review-of-10-december-found.md)'s H3 and M9. Changes how a welcome and records
> are sent ([0050](0050-networking-review.md), [0071](0071-network-review.md)) and
> what a link takes before hello ([0136](0136-what-a-review-of-the-whole-application-found.md)). No `PROTOCOL` bump: a device
> of the release before syncs with one of this as it did.

**Status: accepted; built.**

## What went wrong

- **A frame over 16 MiB closed the link.** Every link is Hyperswarm's secret-stream, which refuses a frame over
  `256³ − 1` bytes by destroying the stream. A welcome held every record in one message, as did the answer to a want
  and the records passed on when the members changed. Past about 25,000 records (some 650 bytes each as JSON), a
  device joining was welcomed, its link died, it connected again, and so on for ever; and since key events and vouches
  are taken from any member who passes them on, one member could push a workspace there.
- **A stranger's frames were parsed before it said hello.** Control, room and data frames were decoded as JSON as they
  came, and only then dropped for a link not let in: 16 MiB a frame, on each of the 64 links that may wait
  (`MAX_UNACCEPTED`), none of which need ever say hello.

## Records in parts

- **Records go in messages of at most 5,000 (`MAX_RECORDS`, what a device takes from one) and about 8 MB**
  (`gossip.ts`, `inParts`, `sendRecords`): the answer to a want, to `ops`, the records passed on when the members
  change, and those told to a device found out.
- **A welcome holds as many records as fit in 12 MB, with no count**, and says how many records messages follow it
  (`parts`). A device of this release takes the welcome with its parts together (`node.ts`, `welcoming`; at most 24
  parts), so it is checked against all of them as before. A device of the release before ignores `parts`: it takes
  the welcome's records whole, as it always has, and needs them to tell whether the device welcoming it is in, so for
  any workspace it could join before (under 16 MiB of records) it gets nearly all of them in the welcome; the parts
  reach it after as records from a device it has let in, and what one part needed of another is asked for again at
  the next hello (0071).
- **Nothing larger than 15 MB is sent** (`link.ts`, `MAX_FRAME`): such a message is said in the log and dropped, and
  the link is kept, where before the stream died with it.
- **Left: a room's `sync`**, a whole document's live state for a device coming into its session, has the same ceiling.
  A document whose live state passes 15 MB is not sent live to that device (said in the log); it reaches it through
  git, as a document does between devices of different room protocols. No document of text comes near it. Device data
  already keeps itself under 8 MiB.

## What a link takes before it is let in

- **Up to 1 MiB (`BEFORE_LET_IN`) from a device not let in, nor shown to know the workspace's secret** (`belongs`, its
  hello's code): each message is counted before it is parsed, and past that the link is closed, the message unparsed,
  and said in the log. A device in the workspace says two hellos before it is let in, its first and one with what shows
  it is in (`MAX_PROOF` records of about 1 KB each, as measured: a vouch 885 bytes, a key event 739; some 200 KB):
  this holds both, twice over.
- **The count ends once the device shows it knows the secret**, not only once it is let in: a device of the workspace
  that let this one in first may send, before this one has let it in, a want listing all its records (some 1 MB at a
  workspace's limits). Its first hello shows the secret, and is taken before anything it says after it can arrive.
- **A device joining counts nothing**: its welcome, and all the records, come from a device it has not let in yet.
- **Rooms and device data are opened only once the other end is let in**, as git, tunnels and work streams already
  were. A device of the release before opens them at once: what it sends on them before it is let in waits unread
  (protomux holds a channel's messages until both ends have opened it, and stops reading the connection past 32 KB of
  them), and is taken once it is let in, in the order sent. Room messages so held were before taken in the order they
  came among the control messages; now they come after those taken meanwhile, which rooms do not depend on (a room
  message is never sent before the hello that lets its sender's room protocol be known).

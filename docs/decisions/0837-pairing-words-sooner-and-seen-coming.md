---
status: done
area: people
changes: [0748, 0515]
---
# 0837 · Pairing words sooner, and seen coming

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1035](1035-reconnect-answered-before-syncing-starts-again.md).
<!-- /made -->

**Status: done.** The owner (2026-12-15) found the four words in *Invite people…* slow to come, above all after *Make
another*, and nothing showing that they were coming: under the link the dialog said only *Making a code…*, in small
grey words, where the words would be.

## What took the time

Since [0748](0748-pairing-words-found-when-typed.md) the words are shown once the offer can be found. Making an offer
took 4.5–7 s on the owner's Mac (the app's log: `POST /api/pair` 4.7–6.5 s), in three steps one after the other:
OPAQUE's record (0.15 s), the offer's swarm listening, its own new key announced on the DHT (about 2.3 s), and then the
nameplate's topic announced, with the nodes that key was announced to (about 2.3 s). Hyperswarm announces a topic only
once its swarm listens, so that whoever finds the topic finds the offer by those nodes, without a second look.

## What changes

1. **A swarm made ahead.** The host keeps one swarm listening already, on the DHT the offer is made on, for the next
   offer to take: it waits then for its topic's announce alone. One is made as an offer stands (for *Make another*, or
   *Stop* and *Show the words*), and as the invite dialog opens (`POST /api/pair/ahead`), while the link is chosen. It
   lets in no one before it is taken (no one knows a topic of it), is let go of if not taken in three minutes, or as
   its person's host or hub closes. An offer takes it while its OPAQUE record is made, and makes its own where there is
   none. Measured on the public DHT: 7.1 s without, 2.4–2.9 s with. The words still come only once they can be found
   (0748). *Built.*
2. **The words' box at once.** While the words are made, their dashed box is shown in their place, four word-sized
   places pulsing in turn in it (still, where less motion is asked for), with *Making a code…* under it where *Waiting
   for the other computer…* comes. Wherever words are shown (inviting, adding a device, moving your identity). *Built.*

## Not decided

- Whether to show the words before the topic is announced, now that the taker looks again every three seconds for a
  minute (0748 step 1): they would come at once, at the risk of words typed faster than a slow network announces them.
  Left as 0748 has it. *Answered in the item itself: left as 0748 has it.*

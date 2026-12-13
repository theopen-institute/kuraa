---
status: done
area: sync
---
# 0621 · Every peer message checked once, by its kind's schema

> Answers [0613](0613-what-the-core-review-of-10-december-found.md)'s 2D and
> [0249](0249-what-the-audit-leaves-open.md)'s "one checked shape and bound for every message a link takes", on
> [0615](0615-frames-under-the-connections-limit-and-before-hello.md)'s limits. Moves three signed texts into the kernel
> ([0339](0339-signed-texts-built-once.md)). No `PROTOCOL` bump: what a device sends is as it was.

**Status: accepted; built.**

## What went wrong

- **Each handler checked what it was sent by hand**, some more than others: about a hundred copies of
  `/^[0-9a-f]{64}$/`, and per-field checks in `node.ts`'s `message`, `rooms.ts`'s `handle`, `work.ts`, `yoursAsk.ts`
  and `tunnels.ts`. Where one was missed, nothing said so.
- **What waited to be taken on a link was counted, not weighed**: reading stopped at 64 messages waiting (`HOLD_AT`),
  each of which may be some 15 MB (0615's `MAX_FRAME`), about a GB held for one link.
- **Two signed texts were built on both sides** (`kuraa-revoke-key`, `kuraa-box`: the host's records.ts and
  settingsKeys.ts, the browser's identity.ts and browserBox.ts), and a seat's ask (`kuraa-yours-ask`) joined by hand.

## One schema a kind, checked as it comes

- **`peers/messages.ts` holds a zod schema for each kind of message on a link** (`ControlMessage`), and for each of a
  room's ops, checked once in `PeerLink.deliver`, for the control, rooms and data channels alike. The handlers take
  messages of their shape, and check only what a shape cannot: who may say it, signatures, whether it is news.
- **A message not of its shape is dropped whole, and said in the log**: the first five from a link, then no more from
  it. The link is kept: 0615 counts nothing toward closing one for this, and a device that keeps sending them is held by
  the limits it is held by already. **A kind, or a room op, not known here** (a later release's) is dropped without a
  word, as before.
- **The schemas keep what they do not know of** (loose objects): a later release may say more, and what is passed on
  through others (a room's base, lead, pass) goes on whole.
- **Fields read by readers of their own are typed loosely**, so that a hello is never dropped for them: branches and
  device data (`readHeads`, `readData`), what a device offers (`readOffers`), where it is woken (`readWake`), records
  (each a signed record, checked as it is taken), a run or render asked for, a seat's ask (`readYoursAsk`, a schema of
  its own), a session's views (`readView`). Each takes what it can and leaves the rest, as before.
- **Where a handler took the rest of a message with one field wrong, the whole is now dropped**: an `ops` or
  `present` list with one id not a key, a welcome whose secret is not hex, a health with a negative number, an `also`
  entry not of its shape. No release sends such a message.

## What waits is bounded in bytes too

- **Reading stops once the messages waiting weigh 32 MiB (`HOLD_BYTES`)**, as at 64 of them, and goes on below half;
  past 256 MiB waiting (only frames read before the hold took hold could bring it there) the link is closed, as past
  `MAX_WAITING`. Each message is weighed as it came, before it was parsed. A welcome and its parts (0615) pass through
  in turn.

## Keys checked alone, and signed texts

- **A key or a signature checked alone, outside a message's schema**, is checked by `isHexKey` and `isSignature`
  (`peers/shapes.ts`, beside the schemas `hexKey` and `signature`, by the same patterns), in the host and the server,
  where a hand-written pattern checked the same thing. Routes' patterns and patterns of more than a key stay as they are.
- **`revokeKeyText`, `boxText` and `yoursAskText` are the kernel's** (`signed.ts`), used by the host and the browser
  alike: byte for byte the texts they built before (a test holds them to golden strings), so a device of a release
  before verifies them.
- **Not moved: what a server-add request's identity signs** (`serverAdd.ts`, `proofMessage`): the connection's
  handshake hash as raw bytes between text, which a signed text (fields of text joined by NUL) cannot make the same.
- **The server's check of the identity's word for a browser's own key**, made in two places (`/approve-here` and an
  app's approval), is one (`presentWord`, `web.ts`).

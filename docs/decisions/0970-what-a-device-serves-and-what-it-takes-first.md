---
status: done
area: sync
changes: [0066, 0099, 0400, 0417, 0615, 0677, 0807, 0846]
---
# 0970 · What a device serves, and what it takes first

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0977](0977-this-computer-not-dialled-at-another-devices-word.md) and [1060](1060-a-members-first-copy-behind-the-link-taken.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-20) after the security audit of that day; its findings PT-1 (found again as
PA-1), PA-2, PT-3 to PT-6 and the note U-7 of the peers' areas. Built.**

## What the audit found

1. ~~**Refs served by a deny-list (PT-1, PA-1; high).** A device fetching from another names the ref prefixes it wants,
   and is sent every ref under them that a list of hidden prefixes does not name. The list named the spaces, others'
   spaces as fetched, and the pack logs, but not `refs/kuraa/backup-spaces/` (a personal backup's plain copy of the
   spaces its person reads, 0757) nor `refs/kuraa/fetched/` (the device data fetched of others). Any device let in, a
   member who reads no space or a sealed workspace's server among them, could ask for those and have them, with all
   they reach.~~ *Built.*
2. ~~**A first history taken unjudged (PA-2; high in a sealed workspace).** Where a device had no commit of a branch
   (a copy waiting for its history, 0846; a sealed workspace's copy, whose history comes from the everyone-space's
   logs; a branch new to it), it took another device's as it was: only a server's plain copy was turned away. A person
   who may change little could so hand it files they may not change, which its next edit there would take up as its
   own on every device. A join judged a server's first copy (`firstCopyRefused`), not a member's.~~ *Built.*
3. ~~**`kuraa-whose` read without a limit (PT-3; medium).** Whose a DHT connection is (0677) is said on a channel of
   its own, before anything else, by anyone who can reach the device. Each message on it was parsed as JSON, up to
   16 MiB a frame, frame after frame, and the channel never closed: 0615's limit counts only a link's own
   channels.~~ *Built.*
4. ~~**DHT nodes from any member (PT-4; low).** A member's hello named a DHT node to start from, and every device of
   the workspace added it to the DHT shared by every workspace of the process, at any IPv4 address.~~ *Built.*
5. ~~**The wake relay (PT-5; low) and a component's redirects (U-7; low).** A member's phone names where it is woken,
   and every device of the workspace posted there, following redirects, to any https address: this computer's or its
   network's included. A component's fetch (`checkedFetch`, 0417 §9) checked a redirect only after the platform had
   followed it, the request (a 307's body too) already sent where the rule refuses.~~ *Built.*
6. ~~**A join's allowance kept after the join (PT-6; low).** A link made while the device joined could send 96 MB
   before it was let in (0807) for as long as it stayed open, and was never closed for saying no hello, as the timer
   that closes such links passed over it while the device joined.~~ *Built.*

## What is decided

1. **What a device is served is an allow-list.** `Access.hiddenRefs` hides everything (`refs/`, `HEAD`) and shows only
   what a fetch of this release asks for and the device's person may have:
   - the workspace's branches, `refs/heads/` (Transfer.fetch, and a whole history asked again, 0860), to every device
     but a sealed workspace's server (0757);
   - the devices' shelves, `refs/kuraa/data/` (fetchData, 0319), to the same;
   - each space its person reads, `refs/spaces/<id>/` (0066), to every device.

   Nothing else is served to anyone: not others' spaces as fetched here, sealed spaces opened here, pack logs, a
   backup's copies of spaces, device data fetched of others, outputs, tags or other devices' branches as fetched
   (`refs/remotes/`, which no fetch asks for). A namespace added later is hidden until a record says to whom it is
   served. Past versions (0756) are served by the same list, so from the same branches and spaces. Hellos and `refs`
   messages already said only branches, shelves and readable spaces, and a sealed server none of the first two; the
   sealed refs (0868) are their own repository, served sealed to every device let in, as decided there; git's own
   `upload-pack` has been refused since 0804. A fetch asks for `refs/heads/`, `refs/spaces/`, `refs/kuraa/data/` and
   `refs/spaces/<id>/heads/`: all still served, so devices of the current release sync with a device of this one both
   ways.
2. **A first history is judged before it is taken, from any device.** Where a device brings in a branch it has no
   commit of, it is judged as a space's first history is (0071): what no one known signed is the sending device's
   person's, and a refused change that the tip still holds means the history is not taken from that device (said once
   for each of its tips; judged again when it has another). What it is judged from:
   - what the device holds of the workspace's already (its checked-out branch), where it holds some: a new branch's
     commits are judged as a merge's would be;
   - else the tip of the link it joined by, which the link's maker signed and so vouched for all before it, as a join
     judges a server's copy; a history that does not hold that tip is not taken from that device;
   - else, where it joined by no link that says a tip (a copy of its person's own, 0376, or a link from before links
     said one), a history from a device of its own person is taken as its own, as a personal backup's is (0115), and
     one from anyone else's is judged whole.

   A join judges each source's first copy so (`firstCopyRefused`), a member's as theirs. A member's copy refused, or
   from before what the link's maker had, is not taken, and the join goes on: from another device, or with none
   (0846), its history then judged as it comes. A server's refused copy fails the join, as before.
3. **Whose a connection is: one short message.** The channel takes what the other end says as bytes, reads it only
   where it is at most 1 KiB, reads only the first, and is closed once whose the connection is, is known. What is sent
   is unchanged.
4. **A DHT node is started from only where a server names it** (by the policy, 0099: the only devices whose node the
   app says to start from), and only at an address a member's word may be dialled at (`mayDialHint`, 0243).
5. **A wake is posted to a public address only**, a name looked up as it is connected to (no second look-up to answer
   otherwise), and a redirect is not followed: its status is logged. **A component's fetch follows redirects itself**,
   each checked by the rule before it is asked, as fetch follows them (a 303, and a 301 or 302 of a POST, as a GET; a
   307 or 308 with its body, not a spent stream's; an origin's own headers not sent to another).
6. **A join's allowance lasts as long as the join.** A link's allowance before it is let in is read as each message
   comes, so a link made while joining takes a stranger's once the device is in; and every link not let in when the
   join ends is given its while to be let in again from then (HELLO_MS; a server's, SERVER_HELLO_MS).

## Mended (2026-12-20)

v0.36.0's candidate failed on CI, every try: a recovery with the recovery key alone, every computer of Ada's lost, no
longer brought back what they wrote, neither a sealed workspace (`recoveryKeyDoor.test.ts`) nor her settings
(`your-servers.test.ts`, 0830). The new computer holds nothing, so its first history comes from a carrier's copy of a
lost laptop's packs (0830, step 5), judged whole (step 2). The laptop's key is out since the recovery, so the laptop
was no one's: what no one signed there (the first commit, *Initialise workspace*, and any history from before Kuraa)
was counted as no one's and refused, and with it the whole history. Now, in a first history from a device whose key is
out, what no one signed there is judged as that key signed it (gate.ts, `fromKey`): its person's only among the
commits the key's cut keeps, as what it signed is, and as theirs. Their own work comes back; nothing written after the
key went out counts, signed or not, so a device taken out for being lost or stolen cannot add unsigned work as its
person's; and no one gains more than that person may do. *Built* (`Bringing.firstHistoryRefused`, `attribute`).

## Not decided

- A member's TCP hints, and now a server's DHT node, may still name this computer's own addresses (loopback):
  `mayDialHint` lets a private or local address through where the device has an interface in that network, and every
  computer has one on 127/8. Tests and a server on the same computer rely on it. Whether to refuse loopback from
  another device's word, with a way for those, is left open. *Settled by
  [0977](0977-this-computer-not-dialled-at-another-devices-word.md)*
- Which first history a device prefers where two members offer different ones that both pass: the first that passes,
  as a join's sources have always been taken in turn. *Known limit.*

## Later

- A whole first history judged where there is no tip to judge from (a member's, by a link that says none) costs a walk
  of every commit; measured nowhere yet. Such links are from before tips were said, and few. *Known limit.*

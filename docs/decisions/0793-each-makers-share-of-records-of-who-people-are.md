---
status: done
area: people
changes: [0136, 0473]
---
# 0793 · Each maker's share of records of who people are

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0800](0800-the-identity-played-on-several-devices.md).
<!-- /made -->

**Status: done.** From [0792](0792-what-the-architecture-review-of-15-december-found.md), F1.

Records of who people are (an identity's key events, vouches, X-Wing keys named, the key each device signs with, and
where the workspace went on: `continues`, `founded`, `joined`) are taken from whoever passes them on, before anything
shows their maker to be in (0072). 0473 M2 bounded them with one number for the whole workspace, 50,000, counted over
every maker: past it, every message holding one was refused on every device. One member, or a stolen device, could fill
it; then no one's vouch, new device, or key event (a recovery's rotation) was taken anywhere.

## Decided

Each maker has a share of its own (`peopleQuota.ts`), and only its own records past it are let go of; the rest of the
message is taken.

- **Whose share.** An identity's: its key events, and what its keys say of keys (`vouch`, `xwing`), which only its keys
  sign. A signing key's: the devices that say they sign with it (`signs`), and what it said of where the workspace went
  on, which only it signs, with no identity needed.
- **How much.** Far past what a person makes: **1,000 key events** an identity (one at first, one at each recovery, one
  each time it moves to another computer: tens in years); **2,000 vouches and X-Wing keys** an identity (a vouch and an
  X-Wing key for each device and browser key, again after each recovery: a person with twenty devices and five keys
  over the years has 200); **32 records** a signing key (the copies of a workspace on one computer sign with its key,
  each saying so once; what it says of where the workspace went on, once).
- **Which are let go of.** Those ranked last, by what the records are, never by when they came, so every device holding
  the same records keeps the same of them. An identity's events: its inception, then its rotations, then its moves,
  each by its place in the log (a thief holding the identity's key can move it, never rotate it: 0454). What its keys
  said: the key its latest rotation revealed first, then earlier rotations' and the inception's, then keys moves gave
  it, by their place. So a thief's flood under a key they hold never outranks what a recovery's key says. Within one
  key, by the key spoken of. A record let go of is remembered, and passed over when offered again, until a key event, a
  vouch or an operation is taken (which may change where it ranks).
- **Never counted:** revocations (`revoke-key`): every one judge lets through is taken.
- **No cap on the people in the workspace.** Its people (in it, taken out of it, or a server, as its policy has it; in
  a workspace with no policy yet, the people of its devices in) are only as many as its operations let in, and those
  are bounded already (0136, `OPERATIONS_KEPT_MOST`; 0702 H6). So a person in it, flooding, fills only their own share:
  3,000 records, and 32 for each of the 2,000 keys they vouch for.
- **Those of makers not in it, together, at most 50,000** (`PEOPLE_MOST.outsiders`, the old number): an identity made
  by anyone, a signing key no one in vouched for. Past it, by maker and as within its share. A flood of made-up makers
  can hold up someone joining (whose vouch comes before the policy has them in), never anyone in.
- A device's own records are never let go of on that device.
- The base's order (0504) brings records too: those let go of are not kept again from it, and what it brings is let go
  of past its share as what a message brings is.
- **The device says so**, as before (`tooLarge`, 0136): someone made far more records of who they are than people do,
  and those past their share are not kept here.

## Known limits

- A thief holding an identity's key can make its key events past the share by a long line of moves; a recovery made on
  a computer that holds the whole line rotates after its last move, which the others let go of, and so do not follow
  it. A recovery made on a device of the workspace rotates after what it kept, as every device kept the same.
- Records already in the base are the base's: what the base's own order makes of the policy (0504) reads them all,
  whatever each device keeps of them.

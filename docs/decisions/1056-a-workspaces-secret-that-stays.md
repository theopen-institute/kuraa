---
status: done
area: people
changes: [0916, 1040, 1041]
---
# 1056 · A workspace's secret that stays

**Status: done (2026-12-27).** The part of "Authority one way" on the workspace's secret (never made anew at a
removal), whose record asked for a trace first: what the secret does on the local network and for tunnels, and what
carries it. The trace is here, with what it changed in the proposal: it found one thing the proposal said that is
only partly true (what someone removed gains), which the owner weighed and took (2026-12-27).

## What the secret does today

It seals nothing. No file, pack, space's key or record is encrypted with it or with a key made from it (every read
of it was followed). It is used for:

- **where a workspace's devices meet**: the swarm's topics for this week and last (`topics.ts`), and those of the
  workspace a fork came from;
- **the local network**: the tag by which a device's announcement there is known as this workspace's (`lan.ts`);
- **"is this workspace held here?"** (`belongs`, an HMAC in a device's first words): a device whose key is not
  known is answered, told who the answering device is (its name, its person's name and identity, its proof), has
  its own proof weighed, and is not held to the small limit of a stranger. It is let in by none of this: that takes
  a member's key by the records, a proof the policy accepts, or a link;
- **which other workspaces a connected computer holds** (`also`, `tunnels.ts`), and which one a tunnel is for. A
  tunnel is given only to a member;
- **a server's welcome**: a link carries the secret's hash, and a joiner refuses a server's welcome with another.

It is kept in a workspace's folder on every device and server, in your settings' list of workspaces, in a fork (the
one it came from), and, sealed, in every removal, sign-out and beginning since
[0916](0916-the-removal-carries-the-secret.md), and in `secret-for` records
([1041](1041-a-persons-key-and-three-acts.md)).

## What making it anew costs today

A device that was off at a removal, and has no key the removal sealed to, keeps syncing with the devices it knows
and loses the rest until it has the new one: the topic, the local network, tunnels by `also`, meeting a device it
does not know yet, and letting anyone in (its welcome is refused: "a secret that is not the workspace's"). This is
the friction the proposal takes away, and it is the good-faith case.

## What someone removed would gain from a secret that stays

The proposal said: "they know each device's lasting key already". That holds for the devices in when they left, not
for devices and people who come later. With a secret that stays, someone removed, under a key no one has seen:

1. finds the devices added since (on the topic, or on a local network they are on), for as long as the workspace
   lasts;
2. is told who they are: the device's name, its person's name and identity. This is the plainest gain;
3. can ask any device whether it still holds the workspace;
4. is dialled by members as one that announces there (bounded: 64 waiting, closed after a minute).

Not gained: being let in, anything written, a tunnel, a place on the local network's sync, or standing in for a
member to someone joining. A device lost is the same case.

## Decided

1. **No new secret at a removal, a sign-out or a dropped key.** The fields stay in the operations' form (they are
   in what is signed and in the ID), and say nothing.
2. **What was made anew before is still applied**, marked to go (`TRANSITION`): a workspace that has had a removal
   has a secret its later joiners know and its first devices may not, and a device behind must still reach it. So
   the secret that stays is the one that counts now, not "the one it was made with". A beginning goes on carrying
   it while that lasts.
3. **A claim of ownership still makes one** (the same workspace's ID, two workspaces from then on): it is part of
   what keeps them apart.
4. **`secret-for` is made no more**; read while 2 lasts.
5. **The gains are taken as a known limit** (the owner: a fair price for a device that was off never losing the
   others; fraud is answered by a fork, and someone removed has every device's lasting key of before in any case).
   Said in the wiki's Known limits. To be rid of someone wholly, the workspace is begun anew.

## Steps

- No secret drawn or sealed at a removal, a dropped key or a sign-out; no `secret-for` made; a device retired
  (signed out with no new secret) is no case of its own (`workspaceSecret.ts`, `policyMaking.ts`, `keyRecords.ts`,
  `identity.ts`, `members.ts`). Built.
- A beginning says the secret only where a removal of before made one anew and this device holds it. Built.
- What is read still marked `TRANSITION(1056, until 0.41)`. Built.
- The tests of making anew turned to say none is made; those of reading make an old removal by hand. Built.
- The wiki: Policy, Policy in full, Keys and codes, Working together, Known limits. The pages said someone out could
  not read what is written because of the secret, which no code did. Built.

## What it costs

- The gains above, for good.
- A device of an earlier build of protocol 36 makes a secret anew still, and every device follows it, as before.
- Ticking **This device is lost or stolen** no longer moves where its workspaces' devices meet: it closes the links
  the device holds and makes your settings' key anew, as before. `Known-limits.md` said a device's
key on the network changes weekly, which it has not since
[1040](1040-joining-leaving-and-coming-back-on-one-set-of-rules.md): mended with this record.

## Later

- **A device not known says who it is first.** Before a device answers `belongs` from a key it does not know with
  its name and proof, that key shows a proof or a link. It would close gain 2 and leave 1 and 3. Not designed: two
  devices of a workspace that do not know each other (a copy made from your list of workspaces) meet this way
  today, and one of them must show first.
- Your settings' key sealed to your own key, once, as the proposal has it: not traced.
- What reads a removal's secret of before, dropped at 0.41 with its marker; the fields stay in the operations' form.

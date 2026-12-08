# 0502 · The policy settled, on Autobase

**Status: asked for by the owner (2026-12-08); not built: a spike first.** It interprets how changes made at the same
time are settled ([0078](0078-restrictive-wins.md), [docs/policy.md](../policy.md) steps 3–4) by bounding how far back
"at the same time" reaches. It builds [0066](0066-permissions-without-a-centre.md)'s sequencer of policy changes, which
that record left for later, and makes it any workspace's, not only a shared server's. It would be rules 17.

The owner: *"It seems important to have a fixed rule for settling policy and locking it. This isn't a huge issue for an
individual and their phone, but it's important for large workspaces. We need a window past which new changes can't be
made."* And: *"If there's an actual dispute, it should be mediated socially, not by tech. Forking is always the
possibility of last resort. This is a consensus community. The tech here is just to manage communication; it's not
voting."*

## What was there

Each policy operation is judged by its own past, and of two made at the same time (neither in the other's past) the
one that gives less counts. Nothing bounds that: an operation whose parents are a year old, from a device offline that
long or made so on purpose, is at the same time as everything since, and a removal made so takes back a grant settled
months ago, and with it all that grant let its holder do. Records travel by gossip of whole sets (`gossip.ts`).

## What is decided

- **Policy operations, and the records judging them reads, go into an Autobase**
  ([holepunchto/autobase](https://github.com/holepunchto/autobase)): each device appends to its own log, Autobase puts
  them in one order on every device, and our rules are its `apply`. `apply` may read only what is in the base, so the
  identity records the policy reads go in too (`key-event`, `vouch`, `revoke-key`, `held`); invite links and the
  workspace's secret stay in gossip (the secret must never reach a removed device).
- **Settled is fixed.** What the indexers have signed (`signedLength`) never changes again.
- **A change arriving after it is settled past is judged as made at the settled point**: it counts if its maker may
  make it there, and takes back nothing settled. A late removal is an ordinary removal from then on. A dropped key's
  late operations still count for nothing.
- **Settled as soon as the indexers have a change.** No waiting time.
- **The indexers follow from the policy, never a setting**: the workspace's servers where it has any, otherwise the
  owner's devices. Not admins, who are many and often away.
- **Settling is not deciding.** Indexers make and sign no change and judge none; every device still checks each one
  (0066: no role makes a server an authority). Settling only fixes an order so that communication converges. A dispute
  is the people's to settle among themselves; forking stays the last resort.
- **Rules versions apply from where they are settled**, no longer to the whole history: with the order fixed, a maker
  can no longer choose parents from before one.
- **Nothing settled yet works as today.** A change takes effect on every device as it arrives; until it is settled, a
  change made at the same time may still beat it, as now.

## What the spike answers first

- Our randomized policy histories (policy.md's *What always holds*) through an Autobase with our rules as `apply`,
  all still holding, plus: nothing settled changes.
- **A lost indexer.** With the owner's laptop and phone as indexers, settling needs both; one lost or dropped must not
  stall it for good (Autobase cannot remove the last indexer). What `removeWriter` does without the lost one's say,
  and if nothing, a way for the owner to begin settling again from the last settled point.
- What a dishonest majority of indexers could do, beyond settling early.
- Autobase's storage (Corestore, a native addon) in the desktop app, on Bare on phones, and in a browser seat.
- Moving a workspace's records over: one protocol break, every device updated together.

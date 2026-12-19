---
status: in progress
area: process
changes: [0238]
---
# 0920 · A network sim: devices on networks of their own, joining

> Changes [0238](0238-tests-for-real-questions.md): a kind of test of its own, heavier than the integration project,
> run for a question about the peer layer and not with the suite.

**Status: asked for by the owner (2026-12-19); step 1 built.**

## Why

> The owner (2026-12-19): *"The biggest problem that Kuraa has right now is inconsistency with network operations,
> especially finding/downloading/joining new workspaces. This is very difficult to test on a single network."*

Every peer test runs its devices on one computer, on a DHT of its own on 127.0.0.1 (`hyperdht/testnet`). There, a
direct connection always works; whether a network changes its port for each connection is set by hand
(`relay.test.ts`), and a relay forced; every device is on the same local network. What fails in the field is just what
this cannot show: a punch through two routers failing, a NAT taken for the wrong kind, the turn to a relay or a server
(0050, 0850) coming late or not at all, a router forgetting a quiet connection, a slow or lossy line. The owner's log
of 2026-12-16 (*"no computer reached it"*, 0850) is of that kind.

## What is decided

**A sim of networks, made of Linux's own**: network namespaces for the internet, the routers and the computers behind
them, joined by virtual cables; nftables for the routers' NAT; `tc netem` for lines. Real devices run in it: Kuraa's
host and its command line (`kuraa invite`, `kuraa join`), unchanged, each in a namespace and a home of its own. It
runs in a container (privileged, as it makes networks): on a Mac in Podman's machine, on a Linux runner in Docker.

- **The internet is 11.0.0.0/16**, one flat segment: hyperdht drops addresses it takes for reserved (TEST-NET among
  them), and the namespaces reach nothing outside the sim, so a range no device takes for private serves.
- **The sim has a DHT of its own**, five nodes at addresses of their own: hyperdht tells the kind of a NAT from four
  samples by different nodes, and with one address it could not tell a router that changes its port.
- **Routers, by the kinds devices meet:**
  - *home*: Linux's masquerade, which keeps a computer's port where it can (hyperdht: consistent);
  - *random*: `masquerade fully-random`, a new port for each connection (phone hotspots, campus and carrier
    networks; hyperdht: randomized);
  - *no-udp*: an office network letting TCP alone out.

  Every router lets in only replies, drops what comes unasked to itself (as home routers do, rather than answering it
  refused), and forgets a quiet UDP mapping after 30 s. A router may sit on another's LAN: a carrier's NAT above a
  home's (100.64/10).
- **A scenario** is a pair of devices on networks of their own, the owner inviting by a link and running its host,
  the other joining by it; and what the design promises for that pair: a join within so long, or none (and why the
  design makes none). A scenario that does not do what is promised is a finding; the report says so for each.
- **When it runs**: as the tests do, for a question (0238): a change to the peer layer's finding, connecting, relays or
  joining, or a report from the field to reproduce. Through the machine's test gate. Not with `pnpm test` and not on
  CI yet (Later).

## How

`node dev/netsim/netsim.mjs [scenario...]` (`--list` names them; `--keep` leaves the last running to look at). It sends
the checkout as it is into the container, whose volume keeps the Linux dependencies between runs, and writes
`test-results/netsim/report.md` and each scenario's logs. Development's page in the wiki says how to set up the
machine.

## Steps

1. The sim, its routers and lines, and joins by a link between two devices on each kind of network: same LAN, two
   homes, a home and a hotspot either way, two hotspots, double NAT, a poor line. *Built.*
2. A server in the sim (`--peer-port`, `--public-address`), its relay named in the answer (0850): two hotspots joining
   through it, and a device on a network without UDP joining over TCP.
3. Joining by words (0171), and a device's address changing while it joins (Wi-Fi to cellular: its cable moved to
   another router).
4. Syncing after the join: a change made on one reaching the other on each kind of network, and after a router has
   forgotten a quiet connection.

## Later

- On CI: a workflow of its own (Docker on GitHub's Ubuntu runners can make namespaces), nightly or before a release,
  not on each push.
- The desktop app's own host under Bare (0265), and the phone's, in the sim beside Node's: Bare runs on Linux.
- What each join tries and why it gives up, said by the device as one trace (a *join report*), so a failure in the
  field says which scenario to add.

## Not decided

- Whether scenarios become assertions of the integration suite (a vitest project run in the container), or stay a
  report: a report while the promises are being found out; the suite once they hold.

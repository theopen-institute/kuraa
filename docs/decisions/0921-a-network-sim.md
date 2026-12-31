---
status: in progress
area: process
changes: [0238, 0836]
---
# 0921 · A network sim: devices on networks of their own, joining

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0996](0996-a-joins-wait-and-its-report.md), [1119](1119-people-simulated.md) and [1126](1126-a-dht-node-kept-once-and-places-announced-at-once.md).
<!-- /made -->

> Changes [0238](0238-tests-for-real-questions.md): a kind of test of its own, heavier than the integration project,
> run for a question about the peer layer and not with the suite.
> And [0836](0836-pairing-failures-say-what-was-seen.md): what a pairing that failed saw of the network is said for a
> join that reached no device too.

**Status: asked for by the owner (2026-12-19); steps 1, 2 and 5 built, and the first finding's message.**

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
- **A scenario** is a pair of devices on networks of their own, and what the design promises for that pair: a join
  within so long, or none (and why the design makes none). A scenario that does not do what is promised is a finding;
  the report says so for each. The owner's host runs, and the link is made by its API, as **Invite people…** makes it
  (which also turns syncing on). The joiner joins as the app does: its own hub running already, asked to add the
  workspace by the link; `--join-by cli` has it run `kuraa join` instead. A scenario may have a server, given the
  workspace by a link for a server (**Add a server…**) before the joiner's link is made, so that link names it; may
  stop the owner's host once the link is made; may wait before the link is opened; and may make the workspace large.
- **Each scenario as often as asked** (`--times`), in networks made afresh each time: what is inconsistent shows as
  how often, and the spread of how long.
- **How the two met is read from the host's log**: a device's *connected* line says the address it is reached at and
  the way, UDP or TCP. The sim knows who has each address: the joiner's own (the local network), its outermost router's
  (directly, through the routers), or another's (that one's relay). The line says the same in the field.
- **When it runs**: here, as the tests do, for a question (0238): a change to the peer layer's finding, connecting,
  relays or joining, or a report from the field to reproduce, through the machine's test gate; not with `pnpm test`.
  On GitHub, a workflow of its own (*CI: Network sim*): every scenario on each release candidate, nightly on `main`
  where it has moved since it last passed, and by hand for chosen scenarios. No release waits for it: what it finds is
  a question for the peer layer, not a reason to hold one.

## How

`node dev/netsim/netsim.mjs [scenario...]` (`--list` names them; `--keep` leaves the last running to look at). It sends
the checkout as it is into the container, whose volume keeps the Linux dependencies between runs, and writes
`test-results/netsim/report.md` and each scenario's logs. On a Mac the run has a Podman machine of its own (`netsim`),
made, started and removed when the run ends, however it ends, as its disk grew to some 12 GB in a day; the image and
the volume go with it, so a run makes them afresh, and `--keep-machine` leaves it for the next.

## What it found first (2026-12-19)

Thirteen scenarios, the quick ten three times each, joined as the app joins: every one did what the design promises.
Two homes, double NAT and the same LAN join in under a second; a hotspot on one side in 3–9 s, the spread the hotspot's;
two hotspots with a server, through its relay, in 0.7 s; a link opened six minutes later as at once. So the first
meeting holds where the design says it does, and what fails in the field is something the sim does not have yet: the
public DHT, a router of another kind, a phone's app sent to the background, a workspace's server down. Seen on the way:

- **Two hotspots with no server, the person is told the wrong thing.** The join fails, as the design says it must, and
  the app says *"Could not reach a device of the workspace: is one running, with syncing on? If one is, the link may
  have been used or revoked: ask for a new one."* The owner's device was running and the link was good; the joining
  device knew its network changes its port for each connection (it said so in its log). Asked for a new link, the same
  happens. *Mended, below.*
- **Joining through the server alone takes 6.4 s every time**, on a network without UDP and with the owner's computer
  off: steady to a tenth of a second, so a wait in the join before it turns to the server, not the network. *Not
  in the join: the node that joined, let go of as the workspace opened, waited for the DHT to give up (0996). Mended.*
- **A large workspace comes from the owner's computer, not the server**, when the server holds it sealed: 30 MB through
  the relay on a 2 Mbit/s line took 280 s, against 120 s on the wire. The first copy is as fast as the owner's upload
  and the relay, however good the server's line.

## A join that reaches no device says why

A join that gives up having reached no device now says why, as far as the computer can tell, as pairing does (0748,
0836): a joining device keeps each try to reach a device with HyperDHT's reason it failed (`watchedConnects`, as
pairing's), and its message is chosen from those and from what its network is (`unreached`, pair-diagnosis.ts):

- a device found, the two networks letting no direct connection through (both changing their port for each
  connection): *try from another network, such as a home Wi-Fi*, and, where the link names no server, *or ask them to
  add a server to the workspace*;
- a device found but not reached otherwise: a firewall or a VPN, on either computer;
- no device found (none answered where it was looked for): *no device of the workspace was online to let you in*, and
  only then that the link may have been used or revoked;
- the DHT not reached at all: this network lets Kuraa reach no one (some offices, campuses and public Wi-Fi).

Each is a sentence the app shows as it is; under it, behind Details, each try and why it failed, and how this computer
stands on the network. The sim's scenarios that promise no join name what the person is told (`says`), so the sim
holds the message to it: two hotspots, and the owner's computer off with no server (*owner-offline*).

## Steps

1. The sim, its routers and lines, and joins by a link between two devices on each kind of network: same LAN, two
   homes, a home and a hotspot either way, two hotspots, double NAT, a poor line. *Built.*
2. A server in the sim (`--public-address`), its relay named in the answer (0850): two hotspots joining through it, a
   device on a network without UDP joining over TCP, the owner's computer off; a link opened six minutes after it was
   made; a 30 MB workspace copied through the relay on a slow line. Joins as the app joins, and each scenario as often
   as asked. *Built.*
3. Joining by words (0171), and a device's address changing while it joins (Wi-Fi to cellular: its cable moved to
   another router).
4. Syncing after the join: a change made on one reaching the other on each kind of network, and after a router has
   forgotten a quiet connection.
5. On GitHub: a workflow of its own (`netsim.yml`), with Docker on an Ubuntu runner, its report the run's summary. *Built.*

## Later

- Why a join through the server alone waits 6.4 s before it turns to it, and whether it need. *Done in
  [0996](0996-a-joins-wait-and-its-report.md).*
- Scenarios for what the sim does not have yet: a router that maps endpoint-dependently but keeps the port (some
  carriers), a workspace's server offline, the joiner's address changing mid-join, a router with hairpin NAT.
- The desktop app's own host under Bare (0265), and the phone's, in the sim beside Node's: Bare runs on Linux.
- What each join tries and why it gives up, said by the device as one trace (a *join report*), so a failure in the
  field says which scenario to add. *Done in [0996](0996-a-joins-wait-and-its-report.md).*

## Not decided

- Whether scenarios become assertions of the integration suite (a vitest project run in the container), or stay a
  report: a report while the promises are being found out; the suite once they hold. *Answered in the item itself.*

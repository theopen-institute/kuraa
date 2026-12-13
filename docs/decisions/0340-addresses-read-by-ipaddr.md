---
status: done
area: sync
---
# 0340 · Addresses read by ipaddr.js

> Follows the second review of the core (3 December 2026, kept outside the repository): its section 5 row "parsing
> addresses and CIDR ranges (connections.ts, tcp.ts) → ipaddr.js". Interprets
> [0243](0243-the-audits-small-findings.md) (which hints a device dials) and [0112](0112-server-hardening.md)
> (a connection's limits counted by where it is from).

**Status: built.** The owner: *"merge and carry forward"*.

## Why

The peers code read IP addresses by hand in three places: whether a member's address hint may be dialled (each
range written out, IPv4 and IPv6 parsed into numbers, the mapped form unwrapped), where a TCP connection counts as
coming from for its limits (an IPv6 address expanded to its /64 by hand), and whether a TCP connection is from the local
network (one regular expression). ipaddr.js (2011; used by Express) parses both families, unwraps IPv4-mapped
addresses, matches CIDR ranges and names the range an address is in. Pure JavaScript, so the phone's host takes it too.

## What is built

- **`mayDialHint`** asks ipaddr.js the address's range: one no one is at (unspecified, multicast, broadcast, reserved)
  never; a local one (private, unique local, link-local, loopback, a carrier's NAT) only where an interface of this
  device is in the same network; any other. The reserved ranges now include the documentation and benchmarking
  networks (192.0.2/24, 198.51.100/24, 203.0.113/24, 198.18/15, 2001:db8::/32), which no member is at either: they had
  counted as public.
- **`addressGroup`**: an IPv4 address as itself (mapped or not), an IPv6 one by its first 64 bits, as before.
- **A TCP connection from the local network** is one from a private, unique-local, link-local or loopback address, as
  the expression said; a carrier's NAT (100.64/10) still is not.

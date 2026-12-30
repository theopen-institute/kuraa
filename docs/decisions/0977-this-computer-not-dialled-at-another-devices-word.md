---
status: done
area: sync
changes: [0243, 0970, 0170]
---
# 0977 · This computer not dialled at another device's word

> Settles the first item [0970](0970-what-a-device-serves-and-what-it-takes-first.md) left open. Narrows which
> addresses a member's word may have a device dial ([0243](0243-the-audits-small-findings.md)), and how a server
> device's copy reaches the server it is on ([0170](0170-signing-in-to-a-server-from-a-browser.md)).

**Status: decided by the owner (2026-12-20), after the security audit of that day; built.**

## What was wrong

A member's hello names where its server takes TCP connections, and a server's names its DHT node; an invite link names
servers' addresses too. Every device of the workspace dials them (`mayDialHint`), and a server's DHT node is added to the
DHT shared by every workspace of the process. A private or local address was let through where the device had an
interface in that network, and every computer has one on 127/8: so any member could have every device connect to
whatever listens on that device's own loopback, or at its own network address. Tests, and a server on the same computer
as a device, relied on it.

## What is decided

1. **This computer's own addresses are refused from another device's word** (`isThisComputer`): its loopback (127/8,
   ::1, and either as an IPv4-mapped IPv6 address) and every address one of its interfaces has, a public one too. Both
   for a TCP address (a hello's, a link's, one kept in `hints.json`) and for a server's DHT node. A name is looked up
   first, as before, and refused where it comes to such an address. The log says *this computer's own address*, once.
2. **A node may be told to dial them: `dialThisComputer`.** A start option, set in code, not a setting: `NodeOptions`,
   and from there `PeerOptions` (a host's and a hub's `peers`), a join's and a copy's options (`JoinOptions`,
   `CopyOptions`, passed on by the hub's joins and copies), and a server's (`startServer`, passed to its hub and its
   server devices). The tests that reach a server on the same computer by its address pass it; nothing in the app
   sets it, and no environment variable does.
3. **What this computer named itself is dialled all the same** (`ownHints`): a server device's copy from the server it
   is on (0170, `copyFrom`) is told the server's `127.0.0.1:<port>` by the server's own process, not by another
   device. That address, for that device alone, is dialled; any other member's word naming this computer is refused
   as above. The hub's other copies (from your other computers, 0376; from a workspace's servers, 0789) take the
   addresses as another device's word.

Never dialled, as before: an address no one is at (0/8, multicast, reserved), nor a private one on a network this
device is not on, with the option or without.

## Later

- A server and a desktop on one computer, the server with `--public-address localhost` (or this computer's own
  address): the desktop no longer dials the server at that address, and finds it by the local network or the DHT, as
  any device does. A command-line flag for `dialThisComputer` can come if someone needs it. *Known limit.*
- A server device, after its copy, keeps the server's own `127.0.0.1` address only while its node runs; once the
  server's hello names its public address (where the server has one), and after a restart, it holds that one, which on
  a computer whose interface has the public address itself is this computer's own and so no longer dialled: the server
  device then reaches its server by the DHT, as before where the address was not dialled. Kept in its hints as this
  computer's own word, it could be dialled there; not done, as nothing has shown it needed. *Known limit.*

---
status: done
area: apps
changes: [0131]
---
# 0774 · Quitting leaves the DHT at once, and says what it waited for

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1132](1132-what-was-done-last-given-to-a-server-on-closing.md) and [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-14); built.**

Quitting the desktop app took a few seconds more than it seemed to need. Its log said why only in part: every open
workspace was saved in a few milliseconds (`stopped in 2109 ms (saved in 14 ms)`), and all of them, even the small
settings workspaces with nothing to send, then took another one and a half to six seconds to stop.

Most of that went on leaving the DHT politely. Each workspace's swarm, destroyed, first took back this device's notice
under each of its topics ("this device is here"), a round trip to the DHT nodes nearest each one. Measured alone, a
swarm destroyed so took 1.5 s; destroyed with `force`, which leaves its topics without that, 0.5 s.

## Decided

1. **Quitting, the notices are left to expire.** When the app quits (the desktop app's `quit`, or the shell gone), each
   workspace's swarm is destroyed with `force`. Nothing rests on taking the notices back: by then every edit is
   written and committed, what was to go to the online copies has gone or has been given its while (0131), and every
   link to another device is closed, the transfers on them ended. A notice expires by itself within the DHT's twenty
   minutes or so, as it does whenever a computer sleeps, loses its network or stops without warning; a device that
   finds one meanwhile tries this one, fails, and goes on with the others, as it does then. A workspace closed while
   the app runs on (left, removed, its person switched) still takes its notices back, as other devices may go on
   looking for it. The shared DHT node is let go of as before: `force` does not reach it (dht.ts). *Built.*
2. **A stop says what it waited for.** A workspace's `stopped in` line names, after the time it took to save, each
   part that took 50 ms or more, with its own time (they may overlap): pushing to its online copies, letting its
   devices go and, within that, fetches under way, the workspace's base, pack logs, the local network, transfers
   ending, the relay, the DHT, the bridge; then its features, runs, pages and folder. The hub says its own stop too:
   its server, joins and copies under way, workspaces still opening, then its workspaces, and whether it was quitting.
   A quit slow again says where it went. *Built.*

## Later

- The shell waits up to a second for the closing page to load before it tells the host to stop (shell.rs). Told at
  once, with the page loading meanwhile, a quit would be shorter still; the page would then show steps already under
  way, which it is told again as each changes (0412). *Done in [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md).*

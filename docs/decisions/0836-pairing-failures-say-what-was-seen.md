---
status: done
area: people
changes: [0748]
---
# 0836 · Pairing that failed says what it saw of the network

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0921](0921-a-network-sim.md).
<!-- /made -->

**Status: built.** The owner (2026-12-15) offered pairing words on their Mac to invite a person back into a workspace
they were in before 0.28. The other computer, on the same network, was told "The computer offering this code was found,
but could not be reached: a router or firewall between the two may be in the way. Try again with both on the same
network". They were on the same network already, and neither computer said anything more. On the Mac, the log only
showed that the code had been offered. The firewall was off, no VPN was connected, and nothing was logged as refused.

## What failed

- **The advice was wrong for the case.** Two computers on one network are told to get on one network. The likely
  causes there are a code closed before it was typed (its announce is still found for a while), a VPN on either
  computer (the two then seem to be on different networks), or Kuraa's Local Network permission refused on a Mac (macOS
  then lets no connection to a computer nearby through, and says nothing).
- **Nothing was kept of why.** Hyperswarm counts the tries to reach an offer but keeps their errors to itself, so
  neither the dialog nor the log could say whether the offer answered nothing (`PEER_NOT_FOUND`), nothing came back
  while trying to connect directly (`HOLEPUNCH_PROBE_TIMEOUT`), or both routers made a direct connection impossible.
- **The desktop app never said why it wants the local network.** The iPhone apps and Kuraa Notes give macOS/iOS the
  reason (`NSLocalNetworkUsageDescription`); the desktop app did not.

## Decided

1. **The sentence names what to check.** Found but not reached: the code still shown there, no VPN on, and Kuraa
   allowed the local network on both (on a Mac: *Privacy & Security › Local Network*). *Built.*
2. **Under it, what was seen** (the lines after the sentence, which the app shows behind *Details*, as it does for
   git's words): each offer tried, how often, and why each try failed, in plain words with HyperDHT's code; how this
   computer stands on the network (its address as seen from the internet, whether behind a router, whether its router
   changes the port for each connection, its addresses on the local network). The same for "no one offers this code"
   (how long it looked) and "reached but not paired". The joining computer's log keeps the whole of it.
   (`peers/pair-diagnosis.ts`). *Built.*
3. **The offering computer's log says how its code ended** when it was not taken: expired, refused or called off,
   how many computers reached it, and how it stood on the network. A code typed elsewhere that reached nothing here
   is then plain on both sides. *Built.*
4. **The desktop app says why it wants the local network** (`NSLocalNetworkUsageDescription` in its Info.plist).
   *Built.*

## Later

- When this computer's public address and the other's are the same (one network), HyperDHT tries their local
  addresses; whether it did, and which, is inside its connect and not said. Said once HyperDHT gives it.
  *Known limit.*

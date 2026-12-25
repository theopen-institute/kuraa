---
status: done
area: sync
changes: [0985, 0112]
---
# 1032 · A device turned away is met less and less often, and the one that turned it away says so

> Changes 0985 (a device that was here and went is looked for two seconds on) and 0112 (what is logged of a device not
> let in).

**Status: done**, not yet tried on devices. Asked for by the owner (2026-12-25), from a server's log.

## What there was

On 25 December a server and a laptop, both on 0.36.4, met some 780 times in 22 minutes in one workspace. The server let
the laptop in; the laptop, which did not know the server to be in the workspace, told it to go. The server then took
the laptop for a device lost, looked for it two seconds on (0985), met it, and was told to go again, until both were
updated.

Nothing was harmed: no record was made by it. But each time cost both a connection and a hello, and the laptop's log
said nothing of what it did, or why. The server's said "laptop left", which reads as the laptop's going.

## Decided

1. **Where one of two devices told the other to go, it is not looked for as one lost.** It is looked for on the schedule
   (15 s, then 1, 2, 4 and 8 minutes, and every 8 from then), from its start the first time and from where the schedule
   stands after that. Twenty minutes without being turned away, and the next is a first again. A device lost without a
   word is looked for two seconds on, as before; and either of the two started again, or the network back, looks at
   once. *Built.*

   Each look is still a few meetings, not one: Hyperswarm tries a device it dials up to five times in some ten seconds,
   from each end. Left so, as a device told to ask again is let in by one of those. Two devices on one computer, one
   turning the other away, over three minutes: 140 meetings before, some 20 in each half minute to the end; 26 after,
   20 of them in the first half minute and none in the last.
2. **The device that turns another away says so in its log**: which, and why. Once for each device and reason until it
   is let in, and twenty such lines an hour at most, as strangers are turned away too (0112). *Built.*
3. **The one turned away says "turned this device away"**, not "left". *Built.*

## Not decided

- A device whose records say a member knows it, where that member lost those records (its folder put back from before,
  say): it shows the link it joined by without the link's key's word, and is told to go before it can show it is in.
  Read in the code, as a way to come to what happened here; not shown to be what did.

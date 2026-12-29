---
status: in progress
area: sync
changes: [0868, 0936, 0971]
---
# 1079 · A phone open for seconds still syncs: a sealed part gone on with, keys left in their files, a report's refusal said as it is

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1083](1083-where-the-host-listens-let-go-of-as-the-app-leaves.md) and [1085](1085-a-connection-that-dies-without-a-word-on-the-phone.md).
<!-- /made -->

**Status: in progress (2026-12-28).** Steps 1–3 built, tried by their tests alone: not yet on an iPhone, nor against the
owner's server. Step 4 is not built.

The owner's iPhone, on 0.39.0, did not seem to sync (2026-12-28). Its log, the server's and the Mac's, read together,
said why:

- Until the server was updated that evening, and with Kuraa quit on the Mac, the phone had no device on its protocol to
  sync with. Nothing to mend: the app said so of each.
- After that, one sealed part of 8 MB (in the owner's settings) never reached the server. The phone was open for 10 to
  40 seconds at a time, its upload passed 1 to 4 MB in that, and a part cut off was asked for whole again each time.
- On most returns the app found nothing listening at its host's address and started the host again (nine times that
  day), which opens every workspace anew and takes about eight seconds of the time it is open.
- The log held 5,957 lines of the key store refusing a signing key: 673 in its last hour.
- Send a report… answered "Say where reports go first." with an address set, and the log said nothing of it.

## What it decides

1. **A sealed part broken off is gone on with.** The device fetching keeps what came of the blob it was in the middle
   of (one, a part's size at most, in memory) and asks for it first next time, `from` where it came to; the device
   giving sends the rest and says `from` back. A giver of before says nothing back and sends the part whole, which is
   read as before, so the two kinds sync and the protocol's number stays. The part is checked by its name as every blob
   is; one fetch at a time fills it. *Built.*
2. **A key kept in its file from before the store is left there, and not offered to the store.** 0971 decided that the
   app's store takes its signer's keys from no host. The host still offered such a key at each read, wrote its file
   again, and logged the refusal. It now reads it and gives it to the signer, no more. *Built.*
3. **A report not sent because your settings were not read says that**, to its person and in the log, in place of
   "Say where reports go first.", which is left for where no address is set. Why the owner's phone read none that
   evening is not known: the address was set, and signed by the phone itself. The log will say next time. *Built.*
4. **The phone's host kept, not started again, where iOS took its listening socket.** Not built: see below.

## Not decided

- Whether the phone's host can listen again at its address, in place of being started again, when iOS has taken its
  socket while the app was suspended (Apple's TN2277; 0291, 0984). It would keep the workspaces open and save the eight
  seconds. To be tried on an iPhone: what Bare's server does once its socket is gone is not known, and an error thrown
  there while suspended (`Cannot read properties of null (reading 'byteLength')`, from a TCP socket's close) ended the
  host three times on 2026-12-28.
  *Settled by [1083](1083-where-the-host-listens-let-go-of-as-the-app-leaves.md): the host lets go of the address itself, and
  listens again on return.*

## Later

- Steps 1–3 tried on the owner's iPhone and server, once both run a build that has them.

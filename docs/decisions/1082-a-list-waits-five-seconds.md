---
status: done
area: research
changes: [0181, 0254]
---
# 1082 · A list from outside waits five seconds

**Status: done (2026-12-29).** Tried against stand-ins in tests; untried on a real outage.

The owner's Mac's log (a report sent on 2026-12-29): while its network faltered, with ElevenLabs' and reMarkable's
clouds out of reach, `GET read-aloud/voices` took 113 seconds and `GET devices/marks` 46 and 13. Each request had a
limit of its own, but the answer had none:

- one answer of read aloud's asks each service for its voices three times, and a listing that failed was let go of at
  once, so each of the three waited out the same outage, with three tries each;
- a document's marks were read from the tablet's cloud request after request, each up to 15 seconds and tried again.

## What it decides

1. **A cloud voice service's list is waited for five seconds**, counted from when the service was asked, whoever asks
   meanwhile. The listing goes on past it, for the next answer. One that failed stands for 15 seconds before the
   service is asked again. *Built.*
2. **The voices last listed are given while a service is away** or busy, not where it refuses the key. *Built.*
3. **A document's marks wait five seconds for its person's devices**, all asked at once. One that has not answered is
   said ("reMarkable: no answer yet."), with the marks last read from it for that document. *Built.*
4. **Marks that come later are shown**: the page is told, as when a device says it changed, and asks again. A first
   listing of a large library takes most of a minute, so it cannot simply be given up on. A device that fails after all
   is not told of, or the page would ask and wait again for as long as it is away. *Built.*

## Later

- The Devices view's overview reads the same cloud with no limit on the whole: it is asked for by opening that view,
  and says it is loading. *Known limit.*

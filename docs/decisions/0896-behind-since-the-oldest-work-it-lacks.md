---
status: done
area: sync
changes: [0112, 0551]
---
# 0896 · Behind since the oldest work it lacks

**Status: asked for by the owner (2026-12-18), from a tester's fifth round (0890 changed the wording); built.** A server
was said to have been *"missing some of your work since 4:53"* beside its own *"last took in anyone's work at 5:23"*,
and the tester asked which was true.

## Decided

1. **A device behind that takes more in is behind only since what it still lacks.** A device lacking this device's
   latest work was said behind since it first lacked any (0112, 0551), until it held it all. A server taking in each
   change but the newest, as one does while someone types (the newest made before the last was taken), never held it
   all, and was said behind since the first: an hour on end, its progress unseen, and after ten minutes no longer
   relied on to pass work on (Bringing's syncsThroughServer). Now a device behind that is seen to have got further (its
   branch, its sealed log's length or its sealed chain, whichever it is judged by) is behind since the oldest of this
   device's heads it still lacks was first seen here; never sooner than before, so one that takes in an old change at a
   time, the newest withheld, is still behind since that newest came. This device's last 32 heads are kept for it, with
   when each was first seen. *Built* (peers/behind.ts).

## Not decided

- **Folds that did not follow the tester.** Folds follow you with your settings (0379), seats included (0384). On the
  owner's devices they do: fold changes are committed to your settings, which come in from the iPhone and the server
  alike. Why they did not for the tester needs to know which devices they used, and whether their settings sync at
  all (People's view of their own devices, or the log's "[your settings …]" lines).

## Later

- **A workspace's entry in your settings written by turns.** The owner's Mac and iPhone wrote one workspace's entry
  (`workspace:<id>`, "Change which workspaces your computers know of") by turns, sealed again each time: three to six
  commits within seconds, 53 on 2026-12-18 and 417 on 2026-12-15. Each computer writes the entry again where its own view
  differs from what is there (yourWorkspaces.ts, `noting`: its name, source, server keys or sealed flag), and two whose
  records differ for a moment (likely its servers, as its records catch up) each find the other's wrong. It settles
  once their records agree; a computer could write it again only once its records have what the other's entry names.
  Unconfirmed: which part differed was not read, as that needs the settings key from the system's key store.
  *Done in [0935](0935-settings-written-less-and-held-work-waits-for-nothing.md)*: read with the key on 2026-12-19, each
  rewrite of an entry was a computer's own view changing as a workspace started (its pin carried to its start, 0915;
  its policy read again), none a lasting disagreement; most writes were each computer's holders, said again each at its
  own hour, which now fall due together; and a rewrite says in the log which fields differ.

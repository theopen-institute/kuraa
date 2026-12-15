---
status: done
area: apps
changes: [0145]
---
# 0827 · The desktop app starts its host again when it stops of itself

**Status: asked for by the owner (2026-12-15), after a review of git, libgit2 and es-git; built, untried in a built
app.** libgit2 runs in the host's own process, and a fault in a native part (libgit2's, or napi-rs's: a crash
reopening the repository works around, not mends) ends the process. The desktop app then said *the host stopped* and
went, every window with it. Since 0809 nothing typed is lost by that (the rooms' journals are read back as the host
starts), but the app is gone until the person starts it again.

## Decided

1. **Started again** (built). A host that stops without being asked, once it had shown it works (not code on trial, whose
   failures go on as 0145 has them), is started again a second later, not the app gone:
   - its hub started again as the app's first was;
   - nothing the launch asked for done again (`--open`, `--join`);
   - the windows shown again only where its hub's address moved. Where it did not (the hub keeps its address from one start to the next, 0244), their
     pages reach it again by themselves, as after a moment offline, and say so while they cannot;
   - each person's window beside it (0479) follows their hub's address as it is told it, as before.

   The log says it stopped, how, and that it was started again. What asks the host afterwards asks the new one: the app
   keeps its handle in a slot replaced as it starts (`HostSlot`), no longer one set once.
2. **Not again and again** (built). At most three times within ten minutes (`may_restart`): a host that stops more often
   than that is said as before (the message, the app gone), so that a fault at every start is not started for ever.

## Later

- Tried in a built app: a host killed while a document is open (its edits typed, a moment offline, then the page back).

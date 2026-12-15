---
status: done
area: run
changes: [0019]
---
# 0793 · What runs code never keeps a workspace shut

The owner switched Podman off in Settings, with running code (R) still on, and every workspace then failed to open:
*"Field notes" cannot be opened: Engines are on, but no environment to run code in is loaded.* — and offered to remove
it from the list. *"That should never be the case."*

[0019](0019-engine-and-environment-components.md) had the host refuse to start where its engines and environments did
not fit together: engines on and no environment loaded, several loaded and none chosen, one not sandboxed without
`--allow-unsandboxed`, an engine not loaded, two engines on for one kind of chunk. Those were meant for an operator's
flags at a command line; since components are switched on and off in Settings, each device's own, the same refusals
come from a switch, and a refusal to start is a workspace that cannot be opened.

**Decided.** None of these is an error now. The runner leaves running code off (an engine not loaded is passed over,
the others kept), says why in the host's log (*running code is off: …*), and the workspace opens without it.
Settings › Components already says, under *Needs attention*, that running code has no environment loaded. A flag
mistyped at a command line is said in the log, no longer refused at start. Done.

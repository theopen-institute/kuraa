---
status: done
area: apps
changes: [0051, 0145, 0244]
---
# 0893 · Started again in its own Dock tile

**Status: asked for by the owner (2026-12-18), from a tester's fifth round (0890, 0891); built, untried on a real
update.** *"Every update when I click 'Restart Kuraa' it opens as a new app, not the existing app in my sidebar. It's
really annoying."* After each update the Mac's Dock showed Kuraa running in a second tile, past the apps kept there,
and the tile kept in the Dock not running.

## Decided

1. **The app opened again only once it has gone.** Tauri's restart opens a new copy of the app (`open -n`) while the
   one restarting still runs; the Dock gives that copy a tile of its own, and it keeps it once the first has gone. On a
   Mac the app now starts a small helper of its own as it restarts (to update, 0051; with its own code after downloaded
   code failed, 0145), quits the way it always does (the host stopped, the update put in place), and the helper,
   once the app has gone, opens it: LaunchServices starts it as the one kept in the Dock. Should the app not have gone
   within a minute, the helper opens a new copy anyway, as before, so no one is left without one. Elsewhere, and when
   the app is not in a bundle, Tauri's restart as before. *Built* (relaunch.rs).
2. **The app's own variables go with it.** A launch by `open` passes no environment, so what a restart left for the
   next start (whether the window showed, 0244) and a test's or `pnpm try`'s data folder (`KURAA_USER_DATA`) were lost
   in Tauri's restart; each `KURAA_` variable is now given to `open` (`--env`). *Built*.

A change to the shell, not the code: the release carrying it is a whole-app update (0145), and the restart that
first does it this way is the one after it, the shell restarting being the one running.

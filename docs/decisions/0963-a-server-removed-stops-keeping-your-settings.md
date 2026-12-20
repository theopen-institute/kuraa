---
status: done
area: people
changes: [0830, 0121]
---
# 0963 · A server removed stops keeping your settings

**Status: decided (2026-12-20); built.** 0830 left open: *"A server unpaired keeps carrying your settings, sealed, until
you take it out of the store (no way in the app yet)."* The owner asked for it to be done.

## Why

Your servers are kept in your settings' store (0442), and each carries the store itself, sealed, as a server of that
workspace (0830): one the store's policy names as its server, handed a link for a server (`keep-settings`). **Remove…**
under Your servers took the server off your list and took you off it there (0456), but left it a server of your
settings' store. Nothing took it out: `keepSettings` only adds. So a server you removed kept a sealed copy of your
settings for good, and went on taking every change to them. It cannot read it, but it was no longer yours to keep it.

## Decided

1. **Remove… takes it out of your settings too.** After it is off your list, the computer you removed it on takes it
   out of your settings' store as a workspace's owner takes a server out (`Peers.removeServer`, a revoke, 0099): you
   are the store's owner. Not dropped for good: paired again later, it is handed them again and joins as a new device
   (0933). Said nowhere: it is what removing a server means.
2. **One off your list that still carries them is listed apart, to take out.** A server removed before this, or
   removed on a computer where your settings were not open, still carries them. Your servers lists it under the others
   (*No longer your servers, but still keeping your settings, sealed:*), each with **Stop keeping your settings
   there…**, asked (0723: removal per item, asked, never by default), which takes it out the same way. One still on your
   list is refused there: it would be handed them again within the hour, so it is removed instead.
3. **The server deletes its copy as soon as it hears.** A server taken out of a workspace keeps its copy a week
   (0121), in case the taking out is undone and so that work that reached only it is not lost. Neither holds for your
   settings' store: your devices hold it whole, and you took it out to have it go. So a server deletes a settings' store
   it carried (`settings-kept.json` names it) at its next sweep after it is taken out, a minute at most, and stops
   keeping it as yours there, so its meeting point no longer offers it to your recovery key. The protocol has no
   request to have a server delete a workspace you have no role on; the taking out is that request. An older server
   keeps the copy its week, then deletes it. A server none of your devices reaches as it is taken out may never hear
   it, as the store's secret is made anew (0916) and it finds them no more: its copy stays there, sealed, taking no
   change from then on.

## Steps

1. Removed, taken out: `YourServers.remove` calls `stopCarrying`, by `SettingsForServers.takeOut` (hub.ts). *Built.*
2. Listed apart and taken out as asked: `YourServers.carrying`, `carrying` in the list's answer, `DELETE
   /hub/api/servers/:key/carries`; YourServersSetting.vue. *Built.*
3. Deleted at once on the server: `ServerPart` told which workspaces are settings' stores (`settingsStore`,
   `letGoOf`), `SettingsKept.forget`. *Built*, tried end to end (your-servers.test.ts): two servers carrying Ada's
   settings; one removed, the other taken off her list alone, listed apart and taken out as asked; each out of the
   store and its copy deleted.

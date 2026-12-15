---
status: done
area: servers
---
# 0833 · A workspace opens after the list's turn

**Status: done.** From [0831](0831-what-the-core-audit-of-15-december-found.md)'s R10d.

A hub does what changes its list one step at a time, in its one queue (the list's turn): a workspace made, a folder
added, joined, copied, found again, moved or removed; and the settings, the components and the device's name, saved in
it too. Adding a workspace started its host inside that turn and waited for it there. Opening can be slow (a folder a
cloud storage service keeps, a phone's one thread), and for as long as it took, every other change waited: what the
device saves, its name, another workspace made.

So **the list's turn holds only what changes the list**: the workspace's id and entry, the list saved, and its opening
begun. The host opens after the turn, listed as opening meanwhile (as at start, 0103), and whoever added it is answered
once it has opened (or could not), as before.

What is asked of one workspace that is opening waits for its opening outside the list's turn, then takes its turn, and
waits again if another opening began before that turn came (settings applied): removing it, deleting it, finding its
folder again, moving it out of a cloud folder, following its folder moved by hand. The same folder added twice at once
is one workspace, opened once: the second is answered once the first's opening is over. A join learns which workspace
holds what it joins once those opening have opened, waited for before its turn too.

What still waits in the list's turn for every workspace to open: settings that open them all again (saved settings, a
component added or loaded again, a device's feature that runs code), which must have each one open to close it. The
hub closing waits for the list's last turn, then for every opening (none begins once it closes), and closes them with
the others. A workspace joined again for a copy of it that was taken out (0730) takes that copy off the list once it
has opened, in a turn of its own.

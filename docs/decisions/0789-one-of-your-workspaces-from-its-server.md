---
status: done
area: sync
changes: [0376, 0445, 0782]
---
# 0789 · One of your workspaces from its server

**Status: asked for by the owner (2026-12-14), from a tester's report; built.** *"Can you copy an entire workspace to
your device from a server? I think so. However it says 'copying from Mateo's Mac' even though Mateo's Mac is powered
off"*, a tester wrote. A workspace of yours that a computer of yours holds is offered on your others (0376), and copied
from those computers alone, or from its personal backup (0445). A server that holds the workspace (0442) was never
asked, though it is the one device that is always on; 0782 made the copy say it is looking for the computer, not
copying from it, but where that computer is off, and there is no backup, the copy could only wait and fail.

## Decided

1. **Your computers first, then the workspace's servers, then its backup** (built). The servers are those its records
   name (the devices in it whose person is a server). The workspace's entry in your list names them, and whether it is
   sealed, as each computer of yours that holds it says (every five minutes, and as it starts): the records the entry
   carries are written again only as the rest of it changes, so they would not name a server that joined after the
   entry was first written. An entry from before names none, and its records are read instead. A server lets a new
   device of yours in as it lets any of your devices in, by its proof. The first to let it in is copied from, and the
   copy syncs from then on as any does.
2. **Your computers waited for a while only, where something else may answer** (built): 5 seconds where none of them
   has been seen in the last minute (0782), 15 where one has and there is a backup, as before; where one has been seen
   and there is no backup, the copy's whole wait, as that computer is most likely on. A server is waited for 20 seconds:
   it is on, or it is not there to answer. *Since the trial of 0868 (2026-12-18)*: 15 seconds too where one has been
   seen and the workspace has a server, as a computer seen a minute ago may have been closed since (a phone, its Mac
   closed, waited out the copy's whole time and never asked the server).
6. **A server dialled where it takes TCP** (built, the trial of 0868): the entry names, beside each server, where it
   takes TCP connections, as the computer writing it knows them, and the copy dials it there as it starts, not by the
   DHT alone, which a phone on a mobile network may not cross within the wait.
3. **Not servers in `also`** (0376's computers to copy from): a server always on would win over your computers, which
   0782 put first, as they hold what you wrote last.
4. **A workspace sealed to its servers (0757, sealed by default since 0778) from a server only where there is no
   backup** (built). A server holds none of its history in the clear: the copy starts empty and takes its history from
   the sealed packs once one of your other devices, or another member's, seals the workspace's key for this one. Where
   there is a backup, that one is copied, as it brings the history at once. Copied so, it says so: *its files arrive once
   another device of yours, or of someone in it, is on.*
5. **Said as it goes** (built): asked first, the copy says it comes from your computer, *or from the workspace's
   server if it is not on*; while the servers are looked for, *Mateo's Mac is not on, so from the workspace's server,
   kuraa.mateo.lol…*. Where none of them answers, what each said.

## Not decided

- Offering a workspace in your list that no computer of yours holds any more and no backup keeps, where a server may
  hold it: the list does not know which servers hold what without opening the entry's records, and an offer that may
  not be copied could mislead.

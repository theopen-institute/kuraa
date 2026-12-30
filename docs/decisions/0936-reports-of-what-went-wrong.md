---
status: done
area: apps
---
# 0936 · Reports of what went wrong: a device's logs sent, sealed, to a server that takes them

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0953](0953-a-testers-reports-of-20-december.md), [0969](0969-the-servers-limits-against-strangers.md), [0998](0998-a-report-holds-its-persons-lines-alone.md), [1026](1026-the-reports-of-25-december.md), [1079](1079-a-phone-open-for-seconds-still-syncs.md), [1106](1106-small-open-items-the-easy-ones.md) and [1108](1108-ten-open-questions-answered.md).
<!-- /made -->

> Asked by the owner (2026-12-19): a way for people to share their logs with the developer, for quality. *"Privacy is
> important, but at this stage of development these will be people working in my organization who know and trust me
> personally."* Then: *"Build everything, including the standing switch. Maybe this part of a new section on 'You' for
> debugging. In the future, we'll constrain this. Make it a setting, not hardcoded, where the log gets sent."*

Every device keeps a log already (deviceEntry.ts's keepConsole: the desktop app's `kuraa.log`, in `~/Library/Logs/kuraa`
on a Mac; a phone's `host.log`), put aside as `.old.log` past 5 MB. Nothing showed it but Help › Show Log File, and the
page's console was kept nowhere. Bugs were found from logs (0744's 1,300 records), but only from the owner's own devices.

## The decision

1. **A report** (core/host's reports.ts) is the end of each log (4 MB of the log now, 1 MB of the one put aside, from a
   line's start), the page's last 500 warnings, errors and uncaught errors (core/client's pageConsole.ts, kept from the
   page's start), the device's name, release, platform and system, the workspaces open (id and name), why it was made
   and its person's words. The home folder is said as `~`. Nothing else is scrubbed: logs name workspaces, folders,
   files and devices, never what a document says, and scrubbing names out of them is unreliable.
2. **Sent sealed.** It is packed (gzipped JSON) and sealed with X-Wing (0755) to the key of the inbox it goes to, for
   `kuraa-report` alone, so a copy of the inbox's folder without its key reads nothing. The inbox's key is no device's or
   person's: it opens reports only, and is opened outside the signer (signerCore.ts's `openReport`).
3. **Where it goes is a setting**, not built in: Settings › You › **Reports**, *Send to* (your settings' `reportsTo`, a
   server's address, over HTTPS; plain HTTP to this computer alone, for trying it). Yours, so set once on every device
   of yours. None set: a report is saved as a file.
4. **Send a report…** in the Help menu and on that card: *What happened?* (optional), then **Send**, which says *Sent to
   kuraa.example.org. Its code is …*, the code to name in an issue; or **Save as file…**, the report as readable JSON,
   unsealed, for its person to look at and send as they choose (also the way when the server cannot be reached).
5. **The standing switch**: *Send one each day, and after a crash* (your settings' `reportsDaily`, off unless turned
   on). The hub looks two minutes after it starts and then hourly: one the day after the last it sent, and one at once
   where Kuraa stopped without stopping itself, known by `reports.json` beside the identity's file saying it was still
   running. Only the desktop app looks for stops: iOS ends an app as it pleases.
6. **A server's inbox** (core/server's reports.ts) is off until whoever runs it says `kuraa server reports on`, which
   makes its key in `<data>/reports/`. Its web side then answers `GET /reports/key` and takes `POST /reports` (at most
   16 MB, 20 an hour from an address), keeping each as it came for 30 days (2,000 at most). `kuraa server reports` lists
   them, `kuraa server reports <id>` writes one out to read, `remove <id>` lets one go, `off` takes no more.
7. The hub's routes (`POST /hub/api/report`, `/hub/api/report/file`, `GET /hub/api/report/places`) are its owner's, as the device's logs are: a
   browser signed in to a server device has neither, nor the card.

8. **Turned on from the app too** (asked by the owner the same day: *"configuring the server is good"*): its owner's
   server settings (Settings › Servers › the server) have **Take reports**, in effect at once, not at a restart, and
   only where it has a web side. It is the inbox's own state (its key's `takes`), never kept in `settings.json`.
9. **Servers say where they take reports**: the answer a server gives its people's devices (`people`, 0699) carries its
   web side's address while it takes them, so *Send to* is a choice: *Nowhere*, each of your servers that takes reports,
   or *Other server…*, an address typed.
10. **A server can send its account people's reports to itself** (0699's *For people*, *Send their reports here*,
    shown where it takes reports): their apps then send there while they named no other (`reportsTo` laid under their
    own, as 0699's sets are).
11. **Read by the developer, and by Claude, over SSH**, not in the app (the owner: *"No need to read reports inside the
    app. I just need Claude to access them via a clear process."*): `ssh <server> kuraa server reports` lists them,
    `ssh <server> kuraa server reports <id>` writes one out; the steps are in the wiki's Running a server, *Reading
    reports*.

## Why so

The people sending are the owner's colleagues, who know whom they send to: the protections are that nothing is sent
unless they ask or turn it on, that the dialog says what a report holds, and that it is sealed in transit and at rest.
The owner means to constrain it later; these are the places to do it.

All steps built.

## Not decided

- Whether the key should be kept off the server, so that only the developer's computer opens reports (the server
  keeping sealed copies it cannot read). Now the key is beside the reports: whoever reads the server's folder reads them.
  *Done in [1108](1108-ten-open-questions-answered.md): a key of the reader’s own, where one is given.*

## Later

- The workspaces' Health (0744) in a report: their facts, not only their names.
  *Done in [1106](1106-small-open-items-the-easy-ones.md).*
- On a device several people use (0402), a report holds the one log the device keeps, so the others' lines too. *Done in [0998](0998-a-report-holds-its-persons-lines-alone.md).*
- The `kuraa` host run from a terminal keeps no log file: its reports hold the page's console alone.
  *Done in [1000](1000-what-the-review-of-21-december-found.md) (S1).*

---
status: done
area: servers
---
# 0638 · A server's settings from the app: shown to its owner and admins, changed by its owner, the command line winning

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0722](0722-settings-in-parts-under-headings.md), [0783](0783-a-server-holds-a-workspace-once-and-says-why-not-in.md), [0795](0795-each-server-device-in-a-process-of-its-own.md), [0947](0947-a-servers-settings-saved-as-changed.md) and [0951](0951-a-newer-server-said-and-taken-from-the-app.md).
<!-- /made -->

> Builds on [0451](0451-a-servers-owner-and-admins.md) (a server's owner and admins, asked over the DHT as their
> identity) and builds what its *Not decided* left for later (its status and workspaces, and having it leave one);
> takes [0611](0611-server-held-identities.md)'s accounts, and their mail, from flags alone to the app as well.

**Status: accepted; built.** Asked for by the owner (2026-12-11): *"Can I provide an interface for configuring the
server, using an owner identity somehow?"*, then *"yes, do all that"* to the proposal below. Where the proposal left a
choice, this record took: every setting listed at once, not in steps; admins see the settings but do not change them;
the SMTP server set from the app too, its password write-only, with a test mail.

## What it was

A server was configured by its command line alone: the flags its service was installed with (`kuraa-host install
--service …`), changed by editing the service's file on that computer and restarting it. Its owner, paired from the app
(0451), could make admins and hand on the role, but not see how it stood or change anything about how it ran. Turning
accounts on (0611) meant an SMTP address with its password on the command line or in `KURAA_SMTP`.

## What it is now

**Settings…** on a server's row under Settings › You › Your servers, for its owner and admins (`YourServerSettings.vue`),
asks the server itself, over the DHT as 0451's requests are:

- **`settings`**: what may be set from the app, each as it is in use or will be, and which are **fixed** (given on its
  command line), which **pending** (saved since it started), whether it has a web side, runs a release, can restart, and
  its last twenty changes (when, by whom, which settings; never what to).
- **`set-settings`**: its owner's change, checked by the server (`settings.ts`, a strict schema), kept in
  `settings.json` in its folder (written as `accounts.json` is: readable only by its user), with who made it.
- **`test-mail`**: a mail sent by the mail server saved, within 12 seconds, said back where it failed.
- **`restart`**: where a service runs it, it answers, then stops as for an update (waiting up to an hour for a join
  under way), and the service starts it again. Started by hand: refused, saying so.
- **`about`**: its release, since when it runs, whether by a service, its disk, and each workspace it holds, as `server
  status` says them.
- **`leave`**: its copy of a workspace let go of, as `server remove` does there; the server stays one of the
  workspace's members until the workspace's owner takes it out.

What may be set from the app is what cannot cut it off from the app: its **name** (`--name`, now for a server without a
web side too: its pairing words and the app), **accounts** with their allowed domains, sender and SMTP server, what
**seats** keep (0382, 0385), how many **days** a removed workspace's copy is kept (0121), and whether it **updates
itself**. Its ports, addresses, certificates, folder, key and code-running stay on its command line.

### The command line wins

A flag given wins over what is kept, and the app shows that setting as set there, not to be changed: `--name`,
`--keep-removed-days`, `--no-seat-backups`, `--no-seat-credentials`, and `--accounts`, which brings all four of
accounts' settings with it (its mail server is in its flags or `KURAA_SMTP`). Whoever runs the server keeps the last
word, and a server set up by flags before stays as it was.

**Updating itself is the other way about.** Its service gives `--auto-update` to every start, so a flag winning would
leave the app nothing to change. The app may turn it off (and on again) where the flag is given, and where it is not,
it is not offered: the release's launcher counts failed starts, and goes back to the release before, only when started
with the flag, and turning updates on without it would lose that.

### Nothing set from the app keeps it from starting

A setting takes effect as the server next starts; the app says which are waiting and offers **Restart…** where a
service runs it. Accounts are refused as they are saved without a web side, a mail server and a sender; and where the
server finds them so as it starts (its web side taken away on its command line since), it says why in its log and
starts without them. A settings file that cannot be read is taken as none. A mail server that does not answer is said,
not waited on, and does not stop accounts from starting (0611).

### Who may

Its owner and admins see the settings and how it stands, from any device of theirs. Only its owner changes them,
restarts it, sends a test mail and has it let go of a workspace. **Changing its settings and letting a workspace go
need the owner's identity**, its key read for the act (0578), as making admins does (0473 W1): a device of theirs that
does not keep it is refused (`identityOnly`, `serverAdd.ts`, now one list for the server and the app). Seeing them, the
test mail and restarting are routine, from any of their devices.

### Thirty requests a minute

A server answered ten requests a minute from one address (0451, 0520); opening Settings… asks two, and saving, a test
mail and letting a workspace go one or two each, beside You's dot and People…, so an owner setting a server up
reached the limit within a minute. It answers thirty now: each is one signed JSON exchange, and the limit is there
against a flood, not an owner at work.

### The SMTP password, write-only

The app is shown the mail server's host, port, user and whether it is secure from the start, and only *whether* a
password is kept. Left empty in a change, the password kept is kept, where the host and user are the same; it is never
sent back, nor written to the log. Any provider taking SMTP serves (Mailgun, SendGrid, Postmark, Amazon SES and the
like); there is no provider's HTTP API.

## Why

- **The owner's identity is already the proof** of who runs a server (0451); asking it to configure the server is the
  same proof for the same person, with nothing new to keep secret, and no web page on the server for configuring it that
  would need guarding.
- **The command line winning** keeps the server's operator, who may not be its owner in the app, in charge, and leaves
  servers set up by flags as they were. Showing such a setting as fixed, with why, says where to change it.
- **Only what cannot cut the app off**: a port, an address or a certificate set wrong from the app would leave nothing
  to set it right with but the shell; those stay there.
- **Saved, then restarted**, not applied at once: the settings are read where the server starts (its web side, seats,
  accounts are made once), and a restart is what its service already does for an update.

## Not decided

- **Admins changing some settings**: none for now. For later, if an owner asks to share it.
  *Answered in the item itself: none for now.*
- **Settings applied without a restart** (its name, seats' options): each would need its part to take a change while
  running. For later, if restarts are missed. *Known limit.*
- **A provider's HTTP API for mail** (Mailgun's, Postmark's) in place of SMTP: SMTP serves all of them. *Decided against: SMTP serves all of them.*

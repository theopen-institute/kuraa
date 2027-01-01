# Running a server

For whoever runs a Kuraa server for a team: what it holds, who can read it, how to look after it, and
what to do when something goes wrong. How to install one is in the wiki's [Servers](Servers.md) page (*A server
in your workspaces*); why it works as it does is in decisions
[0099](../decisions/0099-servers.md), [0110](../decisions/0110-the-owner-reads-everything.md),
[0112](../decisions/0112-server-hardening.md) and [0121](../decisions/0121-server-review.md).

## What it holds, and who can read it

A server is always on, working for each workspace's owner. It holds a full copy of every workspace
it is in, **every space too**: files only some people read are on it as well
([0110](../decisions/0110-the-owner-reads-everything.md)). It changes nothing in them.

So **whoever controls the computer it runs on can read everything in those workspaces**: you, anyone
with root on it, and the company hosting it. The server's folder (`~/.kuraa/server-data`) is
readable by the user it runs as alone, which protects it from other users on the computer, not from
an administrator or a hosting company. Run a server only where the workspaces' owners would trust
that.

To keep it that way:

- **A user of its own.** Run it as a user that does nothing else.
- **An encrypted disk.** Then a disk taken out, or thrown away, gives nothing away.
- **Snapshots and backups hold everything too.** A hosting company's snapshots of the disk hold every
  workspace; deleting a workspace from the server does not delete it from them.
- **The release key reads everything as well.** A server that updates itself runs whatever is signed
  with the release key; with every space on it, that key is trusted with everything. If that is too
  much, install its service with `--no-auto-update` and update it yourself (`kuraa update`), or
  build releases with a key of your own (`KURAA_UPDATES`, `SERVER_SIGNING_KEY`: see the wiki's
  [Releasing](Releasing.md)).

The workspaces' owners hold everything too, on their own computers (0110): their laptops want an
encrypted disk as much as the server does.

## Pages it publishes

With a web side (`--web-domain`), a server serves the pages its workspaces' members publish
([0268](../decisions/0268-pages-published-from-a-server.md)) at `https://<domain>/p/<id>`, to anyone with
the link, no account needed. It makes each from its own copy, as the document was at the version
published, and keeps it in the workspace's folder (`.git/kuraa/cache/publications/`). A page runs nothing
and can reach nothing of the server's (it is sent with a policy that sandboxes it), and asks search
engines to pass it by. Who publishes what is in each workspace's policy: whoever runs the server
neither publishes nor unpublishes, and a page unpublished is gone from every server at once.

## What to back up

- **Its key**, `~/.kuraa/server-data/signing.json`, and the device keys, `devices/`. The key **is**
  the server: copied to a new computer, the server is the same server there, in every workspace.
  Whoever has a copy of it can act as the server, so keep the backup encrypted.
- **Its relay's key**, `relay.json` beside it. Its members name the server's relay in invite links and in their
  answers to devices that come, so a device joining gets through the server where it cannot connect to them directly
  ([0850](../decisions/0850-joining-through-the-workspaces-server.md)). Lost, a new one is made; links made before name
  the old one, and devices joining by them connect without it, as before.
- **Its accounts**, where it keeps people's identities: `accounts.json`, and the accounts' key, which is kept apart from
  the folder (`~/.config/kuraa-server/accounts-….key`, or where `--accounts-key-file` says). `accounts.json` holds each
  identity key sealed by that key, so neither is any use without the other: back both up, apart from each other. The
  same for the accounts' recovery key, where you gave one (`--accounts-recovery-key-file`). Lost, each person takes
  their identity back with their own recovery key ([Keys and codes](Keys-and-codes.md)).
- **Its people and what it is set to do**: `people.json` (its owner and admins), `settings.json`, `for-people.json` and
  `given.json` (what it gives the people whose identities it keeps), and `server-devices/` (each person's server
  device, with the passkeys that sign in to it). Lost, the owner pairs with it again (`server pair`), sets it up again,
  and people sign in again.
- **Not the workspaces.** Every member has a copy, and the owner's computers have all of it. A server
  whose disk is lost copies each workspace again when it is invited back.

Never run two servers from the same key at once (a restored backup beside the original): they would
be the same devices twice. One server runs from a folder at a time; a second refuses to start there,
but a copy of the folder elsewhere would not know.

## Ports, logs and updates

- **Ports:** 5872, TCP (members' connections) and UDP (its DHT node), open in its firewall. Its API,
  on 4322, is for its own commands, on this computer only.
- **Logs:** `journalctl --user -u kuraa -f` on Linux. On macOS, `~/.kuraa/server/kuraa.log`, which
  nothing trims: rotate it with `newsyslog`, or remove it now and then (the server goes on writing a
  new one after a restart). It says what it is doing ([0506](../decisions/0506-a-command-line-that-says-and-helps.md)):
  as it starts, its key, folder and ports, then each workspace as it opens (`[<id>] open: <name>`) and how many
  opened, and *ready*; while it runs, each member's device as it connects and goes, the work it brings in, and once
  an hour a line on how it stands (workspaces held, members' devices online, when work last came in, room left on
  its disk). A start that fails says why, and what to do where that is known (a port taken, one below 1024).
- **Its components** ([1001](../decisions/1001-a-server-takes-components.md)): what it does beside holding workspaces,
  each a component of its own, Kuraa's (the reports inbox, `server-reports`; the wake relay, `server-push`) or one
  given it. `kuraa server components` lists them, whether each is on, and its options, each as set or its default;
  `kuraa server components <id> on` (`off`, `default`) turns one on or off as the server next starts, and
  `kuraa server components <id> <option>=<value>` sets an option (`<option>=` unsets it), kept in its
  `settings.json`. A component reads its options as it works: some are in effect at once, the rest as it next starts.
  A secret is never an option's value: the option is the path of a file holding it, which the component reads. One
  whose options it cannot do without are not set does not start, and the log says which to set. Each keeps what it
  keeps in a folder of its own, `components/<id>/` in the data folder. What runs code is listed after them, for its
  options alone, in effect as the server next starts: `kuraa server components engine-r images=<image>` names a base image
  workspaces may use for R besides the default (several, with commas between), `kuraa server components env-podman
  buildMinutes=90` the longest an environment's build may take, in minutes. `--option` on the server's command line wins,
  and names the Podman program, which is set nowhere else.
- **The wake relay** ([0400](../decisions/0400-waking-a-phone-to-sync.md)), for whoever holds the app's push key: a
  phone is woken to sync by the devices it syncs with. Its options are the key (`keyFile`, a `.p8` file from Apple's
  developer site), its id (`keyId`), the team (`team`) and the app (`topic`, `org.kuraa.ios`); the flags `--push-key`,
  `--push-key-id`, `--push-team` and `--push-topic` give them too, and win. Its phones' registrations are kept in
  `components/server-push/`.
- **Reports** ([0936](../decisions/0936-reports-of-what-went-wrong.md)): `kuraa server reports on` makes it take
  reports of what went wrong from people's devices (a server with a web side only): they send them encrypted to a key
  kept in its data folder (`components/server-reports/`, with the reports: whether it takes them is the reports
  inbox's option `takes`), or to one of your own that the server cannot open them with (below), when they choose *Send a report…* or each day where they turned that on (Settings › You ›
  Error logging, *Send to* this server's address). `kuraa server reports` lists those kept (each 30 days), `kuraa server
  reports <id>` writes one out (what its person said, the app's errors, the device's logs; any character that would
  drive the terminal written as its code), `off` takes no more. It keeps at most 2,000 reports and 1 GiB, the oldest let
  go of first, and takes two at once from one network and eight in all
  ([0969](../decisions/0969-the-servers-limits-against-strangers.md)). Its
  owner can turn it on and off in the app too (the server's settings, **Collect error logs and crash reports from users**, at once), and send its account
  people's reports to it (*New accounts*, *Send their error logs and crash reports here*): their *Send to* is then this server unless they
  chose another. Its owner and admins see it among the choices of *Send to*.

### Reading reports

Reports are read where the server runs, not in the app. From a computer that reaches it by SSH (the server's own
`kuraa`, under `~/.kuraa/server/` where it was installed by the script):

```sh
ssh <you>@<server> '~/.kuraa/server/kuraa server reports'            # the list: code, when, device, why, size
ssh <you>@<server> '~/.kuraa/server/kuraa server reports <code>'     # one, written out: words, errors, logs
```

The code is the one its person was shown (*Its code is …*) and names in an issue. Add `--data <folder>` where the
server keeps its data elsewhere. A report saved as a file by its person is the same JSON, read as it is.

Whoever can read the server's data folder can read its reports so. To have them open on your own computer alone, make a
key there and give the server its public half
([1108](../decisions/1108-ten-open-questions-answered.md)). Your computer's own `kuraa` is
meant here; in this repository, `pnpm -s server` in place of `kuraa server`.

```sh
kuraa server reports new-key ~/.kuraa/reports.key | ssh <you>@<server> '~/.kuraa/server/kuraa server reports key -'   # once; keep a copy of the file
ssh <you>@<server> '~/.kuraa/server/kuraa server reports sealed' | kuraa server reports open ~/.kuraa/reports.key                      # the list
ssh <you>@<server> '~/.kuraa/server/kuraa server reports sealed <code>' | kuraa server reports open ~/.kuraa/reports.key <code>        # one
```

Those sent before the key was given still open on the server, for the 30 days they are kept.
- **Help:** `kuraa help` lists every command; `kuraa help server`, `kuraa server help join` or
  `kuraa server join --help` explains one, with its options and examples.
- **Its git:** 2.38 or later, on the PATH its service has. An older one fails each merge of changes
  made on two devices at once (`git merge-tree` saying how it is used), while all else works; the
  server says so as it starts, and `server status` names the git it runs
  ([0151](../decisions/0151-the-git-a-server-runs.md)). After installing a newer one,
  `systemctl --user restart kuraa`.
- **How it stands:** `kuraa server status` says the release it runs, since when, how it updates,
  the git it runs, and for each workspace whether it is in, how many members' devices are online, when work last came
  in, and how much room it takes; and the folders it set aside, for as long as they are there.
- **Metrics:** `GET /hub/api/server/metrics` on its API, with its access code as a bearer token (in
  `server.json`), answers the same in Prometheus's text format: when it started, the room left on its
  disk, and for each workspace, by its ID (never its name), whether it is in, its members' devices
  online and known, and when work last came in. Its API is on this computer only, so a monitor runs
  there too, or reaches it through a tunnel.
- **Updates:** with `--auto-update` (as its service runs it), it looks every six hours and takes each
  release as it comes out, restarting to it at once, after saving everything and once any workspace
  being joined is in ([0477](../decisions/0477-a-server-restarts-to-an-update-at-once.md)). A release that changes how devices sync is taken as any
  other: devices still on an older release update themselves
  ([0284](../decisions/0284-a-server-takes-every-release.md)). To keep a server on one version, install its
  service with `--no-auto-update` and update it by hand; it still looks, to tell you of a newer release, unless it is run
  with `--no-look-for-updates` ([1147](../decisions/1147-ten-more-open-questions-tiff-components-and-looking.md)). `kuraa update` takes the latest now, for
  the next start, and says if devices on older releases will not sync with it. If a new version fails to start three times, it goes back to the last one that ran well, and
  never takes that one again. Only the service's own starts count; up to 0.13, each `kuraa-host`
  command did too (`server join`, `status`, …), so a few run while a new version waited to be started
  put it back ([0136](../decisions/0136-what-a-review-of-the-whole-application-found.md)).
- **Its service file is never rewritten by an update.** One written by an older release may give the server less time to
  stop than it needs to seal everyone's copies; its log says so as it starts (*its service file … has an older limit*).
  To mend it, run `kuraa install --service` again with the flags the file has now, after `--`, then load it as that says
  (Linux: `systemctl --user daemon-reload`). It gets a new access code.

Members see whether the server holds their latest work, in its view under **People**, and which
release it runs, beside its name there and in the list
([0155](../decisions/0155-each-device-says-its-release.md)). One that has
not for a while is marked *behind*, and members stop relying on it to pass work on. A server of a
sealed workspace holds no branches, so it says instead how far it holds each member's device's sealed
log of the workspace's history ([0849](../decisions/0849-a-sealed-server-says-it-holds-your-work.md)).
A server of a release before it says nothing of this, and members see no line either way. The same view
says how the server says it stands: the room left on its disk, and when it last took in work, and
warns when it has stopped taking work in for want of room. If that happens, see that it runs
(`server status`), that it is up to date, and that its disk is not full (it fetches nothing with less
than 1 GB free; with less than 10 GB, one workspace at a time, each no more than the room left).

## Taken out of a workspace

- **Removed** by the owner (*Remove from workspace…*): it stops syncing there as soon as it hears
  (listening ten minutes more, in case the others read the removal as refused),
  and keeps its copy **a week** (`--keep-removed-days`), in case the removal was a mistake: invited
  back within it, it takes up where it was. After that, if it is still out, it deletes the copy.
  `server list` says *removed* meanwhile.
- **Blocked** by the owner (*Block this server's access…*): its key can never join that workspace
  again, and it deletes its copy as soon as it hears. Only for a key that may be in someone else's
  hands. A server removed before can still be blocked, from **People › Removed servers**; no longer
  connected, it does not hear it, and deletes its copy when the week is out.
- **Its own key given up** (`server new-key`, below): its copies kept until the second step.

`server remove <id>` lets a workspace go from the server's side: its copy deleted, though the server
stays in the workspace until its owner removes it.

## When its key may be in someone else's hands

1. While the server runs: `kuraa server new-key`. It blocks its own key in every workspace it
   holds, at once, and says which had a member online to hear it.
2. Stop it (`systemctl --user stop kuraa`), and run `kuraa server new-key` again: every
   workspace's copy is deleted, and then the old key put aside in `keys-retired/`. It refuses where
   the first step did not block the key in a workspace, or no member was online to hear it there
   (else no one would know the key is no longer to be trusted): start the server again, wait until a
   member is, and run the first step again. It runs only in a server's folder.
3. Start it again: it makes a new key. Ask each workspace's owner for a new link for a server
   (**People › Add a server…**), and `server join` each.

If the server cannot run (the computer is gone), `new-key --force` on a new one starts afresh, and each
workspace's owner blocks the old server themselves.

## When its disk is lost

Install a new server. With the old key and device keys from the backup, it is the same server, but
holds nothing yet: ask each owner for a link for a server (**Add a server…**) and `server join` it;
it joins as the server it was, and copies the workspace again. Without the backup, it is a new
server: each owner adds it, and removes the old one, or blocks it if the old disk may be in someone
else's hands.

While a workspace has no server, its members still sync with each other, and merge among themselves.
What they lose is being let in, and syncing, while everyone else is away. Work that had reached only
the server, and no member, is gone with it.

## One server or several

A workspace may have more than one server; between two, only one makes the merges, as between two
people. A server may hold many workspaces; each is opened when it starts, a few at a time, and each
connects to its members on its own.

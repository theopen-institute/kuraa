# Servers

How to look after one once it runs is in [Running a server](Running-a-server.md).

## A server that updates itself

For a Linux computer that runs kuraa all the time, each release has it on its own, an archive for each processor
(`kuraa-server-<version>-linux-x64.tar.gz` and `-linux-arm64`;
[decisions 0492](../decisions/0492-smaller-downloads.md), [1108](../decisions/1108-ten-open-questions-answered.md); for a
Mac or Windows, use the desktop app, or build one: `node dev/scripts/build-server.mjs darwin-arm64`, say): one program in two roles, needing only Node 24 and git 2.38 or later
(and Podman to run R): a **host** serving the app to browsers (this section), or a **server**, a headless,
always-on device of shared workspaces (the next section). Installed, it updates itself
([decision 0052](../decisions/0052-the-server-updates-itself.md)):

```sh
v=$(curl -sLo /dev/null -w '%{url_effective}' https://github.com/<owner>/<repo>/releases/latest); v=${v##*/v}
p=linux-$(node -p process.arch)   # this computer's, as the archive names it
curl -L https://github.com/<owner>/<repo>/releases/download/v$v/kuraa-server-$v-$p.tar.gz | tar xz
node kuraa-server-*/kuraa-host.mjs install --service -- --workspaces ~/kuraa
# Installed kuraa in ~/.kuraa/server, with a service (systemd's) that runs
# ~/.kuraa/server/kuraa --auto-update --workspaces ~/kuraa, with an access code of its own.
systemctl --user daemon-reload && systemctl --user enable --now kuraa   # as it says
```

Its command is `kuraa` (`~/.kuraa/server/kuraa`), and on Linux and macOS installing links `~/.local/bin/kuraa` to it,
so a shell with that folder on its `PATH` runs it as `kuraa`, as the commands below are written. Ubuntu's and Debian's
shells take that folder once it is there, at the next login; elsewhere install says the line to add (macOS:
`export PATH="$HOME/.local/bin:$PATH"` in `~/.zprofile`)
([decision 0762](../decisions/0762-the-command-is-kuraa.md)).

The flags after `--` are the server's (`--host`, `--port`, `--workspaces`, as above). For devices on
networks that block UDP (many companies and universities), and to be where the workspace's devices
start from, give it a public address: `-- --workspaces ~/kuraa --peer-port 5872 --public-address
kuraa.example.org --dht-port 5872`, with that port open in its firewall (TCP and UDP 5872: kuraa's
own number, as a server's below; a service cannot listen on one below 1024, such as 443).
Members learn them from it, and invite links made from then on carry them. With
`--auto-update`, it looks for a newer release every six hours, takes it only if it is signed with
the release key, puts it beside the one running, and restarts to use it at once, saving everything
first: members' devices are out of touch with it for the few seconds it takes, and connect again on
their own ([decision 0477](../decisions/0477-a-server-restarts-to-an-update-at-once.md)). It
takes every release so, whatever protocol it speaks: devices still on an older one update themselves,
and a server meant to stay on one version is run without `--auto-update`
([decisions 0112](../decisions/0112-server-hardening.md), [0284](../decisions/0284-a-server-takes-every-release.md)). Removed
from a workspace by its owner, a server keeps its copy a week (`--keep-removed-days`), then deletes it; someone's
settings, which it carried sealed, it deletes at once ([0963](../decisions/0963-a-server-removed-stops-keeping-your-settings.md)). `install --service --no-auto-update`
makes a service that does not update itself: whoever runs it updates it, as below. Its
service starts it again; the version before is kept. `kuraa update` takes the
latest by hand, for the next start; `--version` says which runs. Whether or not it updates itself, an installed server
looks for a newer release every six hours and tells its owner and admins in the app, where its owner can take it with
**Update…** (below, [0951](../decisions/0951-a-newer-server-said-and-taken-from-the-app.md)), unless it is told not to look
(`--no-look-for-updates`, or *Look for updates* in its settings: [1147](../decisions/1147-ten-more-open-questions-tiff-components-and-looking.md)): then nothing is asked until its owner chooses
**Update…**, and it does not update itself. Run from the repository (`pnpm
host`), a server does not update itself: `git pull`, `pnpm install` and `pnpm web:build`.

## A server in your workspaces

A server is in a workspace as itself, not as anyone's computer
([decision 0099](../decisions/0099-servers.md)): always on, it keeps everyone's work and passes it
on while people are apart, and changes nothing. In a workspace made before Kuraa 0.31.1 and not yet sealed, it
reads everything in it, as its owner does, files only some people read too
([decision 0110](../decisions/0110-the-owner-reads-everything.md)). In a sealed workspace, which every workspace is now (new ones from the start, others once
their owner opens them in Kuraa 0.31.1 or later: *Working together*), a server knows who is in the workspace, never what is in it: it lets go of what it held, the workspace's
own files and history among them, and keeps and passes on members' changes sealed, without being able to open them, as
members' computers do with the files they do not read ([decision 0073](../decisions/0073-encrypted-spaces.md), steps 4
to 6; [0757](../decisions/0757-the-workspaces-own-history-sealed.md)). It still knows who the people are, their names and
devices, the groups and who reads each file, and when something changes. Members' computers merge each other's changes
there, as people do; the server merges nothing. Its page under People says so, and so does **Add a server…**. Only the workspace's owner adds one: **Add a server…**, at the foot of Workspace settings'
**Servers** (beside **Invite people…** under People, while there is no server yet), offers the servers paired with
you (below) and makes an invite link for any other server
([decision 0507](../decisions/0507-add-a-server-one-dialog.md)).

It is the same program as the host above, in its server role: `kuraa server`. For a computer
that runs one unattended, install the release (as above) with a service that runs it as a server,
updating itself and started again whenever it stops:

```sh
git --version                                                           # 2.38 or later (Ubuntu 22.04's is 2.34: ppa:git-core/ppa)
sudo ufw allow 5872/tcp && sudo ufw allow 5872/udp                      # members' connections, and its DHT node
node kuraa-server-*/kuraa-host.mjs install --service -- server --public-address kuraa.example.org
systemctl --user daemon-reload && systemctl --user enable --now kuraa   # as it says (launchd on macOS)
loginctl enable-linger "$USER"                                         # to run while no one is logged in
kuraa server join 'kuraa-invite:…'                                      # the owner's link for a server
kuraa server list                                                       # what it holds (a person's settings by their name), and whether each took it in
kuraa server status                                                     # how it stands: release, updates, members, latest work
kuraa server remove <id>                                                # let a workspace go (its copy here taken away)
kuraa help server                                                       # every option of a server, and its commands
```

Each command explains itself: `kuraa server help <command>`, or `<command> --help`. Running, a server says
what it does in its log: each workspace as it opens, each member's device as it connects and goes, and once an hour
how it stands ([Running a server](Running-a-server.md#ports-logs-and-updates)).

It lists the workspaces it holds in `.kuraa-workspaces.json`, beside them in its workspaces folder. Starting, it puts
right what a stop left there ([decision 0832](../decisions/0832-no-step-taken-on-a-guess.md)): a folder of a join cut
short (a `.joining-<id>` mark beside it) is taken away; a workspace it joined that the list does not name is listed
again, so a list lost (a copy of the folder that left out names beginning with a dot) is made again; any other folder
is moved, whole, into `.set-aside/` there, and said in its log. It removes nothing it cannot tell for a join cut short.

### Your server: paired once, it takes your new workspaces

Rather than a link given to `server join` for each workspace, a server can be paired with you once. Pairing makes you
one of its people: its **owner** if it has none yet, otherwise an **admin**
([decisions 0442](../decisions/0442-your-servers-take-your-new-workspaces.md),
[0451](../decisions/0451-a-servers-owner-and-admins.md), [0456](../decisions/0456-pairing-makes-a-servers-people.md)):

```sh
kuraa server pair                 # four words, for ten minutes: whoever types them is its owner if it has none, else an admin
kuraa server pair --owner         # words making whoever types them the owner (the owner before stays an admin)
kuraa server people               # its owner and admins, by identity
kuraa server owner <id>           # an admin made the owner
kuraa server unadmin <id>         # an admin, or the owner, taken off (the start of the id is enough)
```

It is opt-in: a server no one has paired with has no owner and no admins, and is run from its command line alone, by
whoever can reach it, as it always was. Nothing ever makes an owner or an admin but pairing words (or the shell).

In the app, type the words under **Settings › You › Your servers › Pair a server…**. The server is then known on
every device of yours (it is kept, sealed, in your settings). It also carries your settings themselves, sealed as any
workspace is, reading none of them: handed to it as it is paired, and to each server of yours once an hour where it does
not carry them yet. A recovery with your recovery key alone finds them there, copies them and opens them on the new
computer, with what your lost computers last wrote in them as far as the server holds it
([0830](../decisions/0830-your-servers-carry-your-settings-sealed.md)). Your servers lists each on a line of its own, as
Workspace settings lists people ([decision 0647](../decisions/0647-your-servers-as-people-are-listed.md)):

- **Its name is the server's** ([0645](../decisions/0645-a-servers-name-follows-the-server.md)): its `--name`, or the
  name set in its settings, else its domain or address. It says it each time it answers, and the app keeps what it
  says, on every device of yours: a server whose domain changed shows its new one as You next opens, without pairing
  it again. Two servers of one name show the start of each one's key beside it (`kuraa server key` says it there).
- **A dot before its name** says whether this device reaches it, asked as You opens: pulsing while it asks, coloured
  where the server answered, orange with *not reached* where it did not (hover for why). A server that answered
  anything in the last minute is not asked again, as it takes only thirty requests a minute from one address.
- **Your role** there, and **the version it runs**, such as *0.25.2*, as the server said it when it was last asked: a
  server says it from the release after 0.26.1 on, and one run from the repository says none. (Workspace settings
  show it too, beside the server among the workspace's people.)
- After your identity is recovered, each server is marked *look at its people* until you open it: whoever had your
  identity's key before may have changed who runs it, and the recovery does not undo that there.

Clicking a line opens **the server's own view** in the card's place, with **‹ You** to go back. Each of its parts is a
card under a heading ([0722](../decisions/0722-settings-in-parts-under-headings.md)), and what an action says shows in
its card:

- **Status**: your role, whether it is reached and why not, with **Check again** where it is not (it says *Checking…* until the
  server answers, up to 15 seconds).
- **Workspaces**, first **New workspaces**: where ticked (on when paired), **Add a workspace** has *Add “…”* ticked under the name for this
  server. The workspace is handed to it as it is made, and the server joins it by itself, as `server join` would:
  your browsers signed in to that server see it there.
  Beneath it, each of this device's workspaces with a box, to add the server to several at once
  ([0718](../decisions/0718-a-server-added-to-several-workspaces.md)). Those it holds are ticked and greyed; those you
  may not add it to are greyed, saying why (only a workspace's owner adds a server, or it is not open on this device).
  Tick the others and **Add to N workspaces**: each is handed to it in turn, as **Add a server…** does one.
- **Owner and admins**, asked of the server as the view opens. Where it answered within the last minute (Settings ›
  You asks each server as it opens), its answer shows at once while it is asked again. **Only the owner** makes
  admins (**Add an admin…** shows words to pass on), takes them off (**Remove…**), and hands the role to one of them
  (**Make owner…**), staying an admin.
- Its settings and how it stands, which **only the owner** changes
  ([0638](../decisions/0638-a-servers-settings-from-the-app.md)); see *Its settings, from the app* below.
- **Remove from your servers**, last: **Remove…** takes you off the server there. If you were its owner, it is left with no owner: its
  admins stay, and its command line changes the rest. It also takes the server out of your settings, and the server
  deletes its sealed copy of them as soon as it hears ([0963](../decisions/0963-a-server-removed-stops-keeping-your-settings.md)).

A server removed before that, or removed where your settings were not open, may still keep them. Your servers lists it
under the others, as *No longer your servers, but still keeping your settings, sealed*, with **Stop keeping your settings
there…**, asked, which takes it out of them and has it delete its copy.

**Add a server…** in Workspace settings lists each server of yours not in the workspace yet, with **Add** (the
owner's), and **Pair a server…** for one not paired yet.

#### Its settings, from the app

*[Decision 0638](../decisions/0638-a-servers-settings-from-the-app.md).* **Settings**, in a server's own view under Your servers, shows,
to its owner and its admins, each in a card of its own:

- **Its settings**, which its owner changes, in four cards (**Settings**, **Accounts**, **User Login**, **Mail**),
  each saved as it is changed ([0947](../decisions/0947-a-servers-settings-saved-as-changed.md)): a box as it is
  ticked, a field as you leave it, and the Mail card's as a whole as you leave the card: its **name** (in pairing words, on its sign-in page and in the app, on
  its row once it restarts with it, and under People in each workspace it holds, as its device there is called; by default its domain or the computer's name), how many **days** it keeps a workspace it was taken out of (7), whether it
  **looks for updates** ([1147](../decisions/1147-ten-more-open-questions-tiff-components-and-looking.md)) and, where it does, **updates automatically**, whether it **collects error logs and crash reports from users**, **who can use it from a
  browser** as one of their devices (**Anyone using Kuraa**, from a server on 0.37 or later, **Anyone in its workspaces**,
  **Its owner and admins** or **No one**; people with accounts always can, so where accounts are on **No one** reads
  **Only people with accounts**, and the others say so; [0950](../decisions/0950-who-uses-a-server-from-a-browser.md)) and how much memory each person may take (`--device-memory`, below), and **accounts** with
  their mail: **who can make an account** (**No one**, **People the owner invites**, **Anyone at an allowed address**, with the
  **allowed addresses** beneath it, or **Anyone**; [0952](../decisions/0952-accounts-by-who-and-new-accounts.md)), the address mail is sent from, and the mail server (host, port, user,
  password, TLS from the start). Accounts can be turned on once Mail is set up. **Send a test mail** saves Mail and tries it. Any mail server that takes SMTP will
  do, such as Mailgun's, SendGrid's, Postmark's or Amazon SES's.
- **How it stands**: the release it runs, since when, its free disk; a newer release where one is out (also said on the
  server's row in Your servers as *update available*, and among what waits for you at the window's lower right, with **See it…**), with its **Release notes**, and **Update…** for its owner, which downloads it, checks it is
  signed with the release key, and restarts the server to it where a service runs it (started by hand, it is ready for
  its next start, and the panel says so); **Restart…** for its owner, where a service runs it, at any time
  ([0951](../decisions/0951-a-newer-server-said-and-taken-from-the-app.md)); and, beneath how many workspaces it holds and
  the room they take in all, each one, the latest work first, by the name your device knows it by (a server cannot read
  a sealed workspace's name), with its size, and beneath it the devices connected and when work last came in; or, one it is not in, why: opening, could not open and why, waiting for a member's
  device to let it in, or taken out), with **Let go…** for its owner, as `server remove` there, its copy deleted: the
  server is still one of the workspace's members until the workspace's owner takes it out. A server holds a workspace
  once: a second copy of one it is in, not in itself, it lets go of within the minute,
  its folder kept thirty days in *Deleted workspaces*, beside its workspaces
  ([0783](../decisions/0783-a-server-holds-a-workspace-once-and-says-why-not-in.md),
  [1089](../decisions/1089-only-what-is-checked-is-deleted.md)); but not one that could not open,
  which stays, saying why, for its owner to let go of, as what it holds was never read
  ([0832](../decisions/0832-no-step-taken-on-a-guess.md)).
- **The last changes** to its settings, by whom and which (never what to); one person's changes within ten minutes
  are one line.
- **People with accounts**, where accounts are on: each account and invitation, with **Add a person…** for its
  owner (below).

A setting is saved in `settings.json` in the server's folder and takes effect **when the server restarts**: the panel
says which are waiting in a banner at its top that stays in view as you scroll, with **Restart…** where a service runs it (it waits for a workspace it is
copying, and the service starts it again; the panel says it is restarting until the server is back, then that its
settings are in effect); started by hand, restart it where it runs. Changing settings and letting a workspace go need
the device keeping your identity, as making admins does; seeing them, the test mail, restarting and updating do not.

**The command line wins.** A setting given by a flag (`--name`, `--keep-removed-days`, `--no-look-for-updates`, or `--accounts` with its `--smtp`, `--mail-from`, `--account-domains`, `--accounts-by-invitation` and `--accounts-keep-workspaces`) is shown as set
there and not changed from the app. Updating itself is the other way about: it is offered in the app only where its
service was installed with `--auto-update`, and the app can turn it off there (and on again). Its ports, addresses,
certificates and folder are the command line's alone: nothing set from the app can keep it from starting, and accounts
are refused without a mail server and a sender, or left off and said in its log if it finds them so as it starts.

The SMTP password is never shown or sent back: the panel says one is kept, and leaving the field empty keeps it. It is
kept in `settings.json`, readable only by the server's user, as `accounts.json` is.

Your device reaches the server for this over the DHT (as pairing words do), not its command port, which stays on its
own computer. `server pair` starts listening there anew each time it shows words, and shows them once they are
announced: if it cannot within a minute (no network, or UDP blocked), it shows none and says why. It says when the
words are typed, and *paired* once the app has claimed its role; if the app never reaches it to claim it, it says no
one was paired, and you run it again ([0491](../decisions/0491-server-pair-reached-and-said.md)). Being its owner or an admin lets a device hand the server invite links for
a server, nothing else: the workspace's devices still check that each is the workspace owner's. A device proves who is
asking by its identity's key, signed over that one connection; a device of yours that does not keep your identity
signs with its own key, which your identity vouched for, and the server counts it while your identity still does
([0473](../decisions/0473-the-second-identity-review.md)): a device you removed from your devices is refused, once a
workspace the server holds says so or a recovery left it out. Such a device pairs, hands over workspaces, lists the
people and leaves; making admins, taking them off and handing on the owner's role need the device keeping your
identity. No secret for a role is kept, so taking someone off ends what all their devices can do at once. The server keeps its owner and admins in `people.json`.

A server also waits on the DHT for its owner, its admins and whoever has a server device on it, at a *meeting point*
made from each one's backup key ([0806](../decisions/0806-the-recovery-key-opens-and-finds.md)), so that a device with
nothing but their recovery key finds it. It answers only whoever signs with that key, and seals the answer to it: their
identity's log, the workspaces of theirs it holds, and what their settings are taken by. Its web side says the key it
waits under in `/auth/api/info` (`meet`), for a device given its address instead.

Before running one for others, read [Running a server](Running-a-server.md): what it holds
(everything, every space too, but in a sealed workspace nothing it can read, nor private files where their owner has them encrypted), who can read it, what to back up, and what to do when its key or its
disk is lost.

From the repository, `pnpm server` is the same (`pnpm server join …`, `pnpm server list`,
`pnpm server key`), not updating itself. Its folder is `~/.kuraa/server-data` (`--data`): its key
(one for all its workspaces; no identity), its workspaces, and `server.json` (where its API is, and
its access code). It makes no workspaces and runs no code. Without `--web-domain` it is headless: it
serves no page, and its port (`--port 4322`, on this computer only unless `--host` says otherwise) answers, with its
access code, only what its commands ask: `join` (and how a join is going), `list`, `status`,
`remove` and `new-key`. Members reach it on **5872**, TCP for their connections and UDP
for its DHT node (`--peer-port`, `--dht-port` say otherwise; 0, any free port). `--public-address`
tells them where, so devices on networks that block UDP reach it too; without it, it is reached as
any device is. A device never dials an address that is its own computer's at another device's word (its loopback,
or an address of its own: [0977](../decisions/0977-this-computer-not-dialled-at-another-devices-word.md)): a device
on the same computer as the server finds it as it finds any device (the local network, the DHT), not at that
address. `server join` says how it goes, the copy included, however long it takes. The owner
takes it out from its view under **People** (**Remove from workspace…**), and may invite it back with a
new link, which it joins as a new device of its own ([0933](../decisions/0933-a-server-taken-out-joins-again-as-a-new-device.md)); **Block this server's access…**, there too, shuts its key out for good (a server with a new
key may join again). Either way, the server deletes its copy as soon as it hears. A server blocks
its own key in every workspace it holds with `server new-key`, run while it runs; run again once it
is stopped, it puts the old key aside and starts afresh, with no one signed in to it from a browser: each
person signs in again (its owner and admins keep their roles, and pair it again for its new key). One
service per computer: installing one as a server replaces a host's.

### Signing in from a browser

With `--web-domain`, people who made the server one of their devices, or keep an account there, sign in from a
browser at that address, with a passkey, and use the app there as on a computer of their own
([decisions 0170](../decisions/0170-signing-in-to-a-server-from-a-browser.md),
[0702](../decisions/0702-one-holder-and-devices.md)); a server that only holds your workspaces is no way in from a
browser. Beneath its sign-in page is a link to Kuraa's source code
([0964](../decisions/0964-looking-for-updates-turned-off-and-the-source-linked.md)). Each has a **server device**
on the server: a computer of theirs, with a key that signs as them and its own copy of each of their
workspaces, holding only what they may read, kept in `server-devices/` in the server's folder (called seats before
[0713](../decisions/0713-a-device-stated-once-and-bound-by-number-server-devices.md), their folder `seats/` moved
there as the server first starts). There is no password, and no sign-up but for an account where the server keeps them:

- someone with the Kuraa app, on the device keeping their identity, makes the server **one of their devices**:
  in **Settings › You › Add a device… › A browser, on a server**, choosing it by name among their servers where they
  are its owner or an admin, else by its address
  ([0912](../decisions/0912-a-browser-on-a-server-made-from-your-devices.md)) (said plainly first: whoever
  runs it can then read their settings and credentials and act as them in their workspaces, as with any device of
  theirs, while their identity stays where it is and they may remove the server from their devices at any time). Its
  server device's key is vouched for as a device of theirs, and the app shows a link, good once for an hour: opened in a
  browser, it makes a passkey there that signs that browser in from then on
  ([0702](../decisions/0702-one-holder-and-devices.md)). For now its owner and admins, and anyone in one of its
  workspaces; the sign-in page's **This computer doesn't know me yet** › **Use the Kuraa app** says how. Removing it from their devices ends its server
  device there;
- someone with only a browser has an account on a server that keeps accounts (below), and signs in with **Sign in**,
  as everyone does: its passkey, and the identity the server keeps vouches for their server device's key; on a computer
  that has no passkey of theirs yet, **This computer doesn't know me yet** › **Email me a code**
  ([0948](../decisions/0948-sign-in-by-situation.md)). A browser no longer
  holds an identity or keys of its own ([0702](../decisions/0702-one-holder-and-devices.md)). Without one yet, **Make an
  account** makes it there, where the server's accounts are open to them (below,
  [0913](../decisions/0913-an-account-made-from-the-sign-in-page.md));
- after that, their passkey; another browser, a passkey the platform syncs, or a new link from the app, **Another
  browser…** in the server device's own view under Your devices, the server already chosen where you are its owner or
  an admin (or, with an
  account, a passkey made by a passcode to its address).

The server keeps a key that signs as each person signed in to it, a device of theirs, so whoever runs it could make
changes in their name **while they are signed in there**; anyone may remove it from their devices in Settings › You, as
a lost laptop is. While they are away an honest server cannot ([0709](../decisions/0709-a-servers-keys-open-only-while-you-are-there.md)):
the server device's keys and credentials are sealed by their passkeys, each passkey's PRF (a secret only it gives) unlocking
them, and the cookie of each session signed in by one; the server device starts only as they use it, and stopped, nothing of it
is open on the server. A server run against its people (its code changed, or taken over while running) could keep
what it opens as they sign in, and go on acting as them after: signing in to a server trusts it as far as a computer of
yours, as the app says as a server is made one of your devices (the sign-in page no longer says it: [0948](../decisions/0948-sign-in-by-situation.md)). Changes to a workspace itself (who is in it, roles, rules, its owner) signed from a
server device are listed in the workspace's Health for its owner and admins, so that one not meant is seen and undone
([0870](../decisions/0870-a-server-you-sign-in-to-is-trusted-as-your-device.md)). It stops a quarter of an hour after its last page closes, unless work they started there is
under way (a run, a render, a copy): that runs to its end, a day at most, and then it stops
([0710](../decisions/0710-work-on-your-server-runs-to-its-end.md)). As it stops, its copy of their work (their
workspaces and history, their settings, their credentials) is sealed by the same keys and its plain copy deleted, then
opened again as they come back ([0073](../decisions/0073-encrypted-spaces.md), step 4b). A computer of theirs can open
it too, with no browser: as it stops, the server device seals its key to each of their devices, and their computer
opens that and gives it back. Their computer does so itself when a run of theirs waits for a device that can run it:
on a server started with `--engine` (and `--env`, `--max-run`, and `--option <component>.<option>=<value>` for what
runs code's options: `engine-r.images=<image>`, `env-podman.podman=<path>`, or `--podman <path>` until 0.39; but for the program, `kuraa server components` sets them too), their
server device runs their own code with the server's engines and their options, whatever `--run-for` says for its
members. A copy a crash left plain stays
plain until they next come back and leave. So a passkey must be one that gives a PRF: one kept by a recent Safari, Chrome, Edge or
Firefox, by a phone, or by a password manager that supports it; another is refused, and a server device from before is sealed
by the first such passkey that signs in or is added (its other sessions are signed out). There is no way back in by
mail: someone who has lost every passkey makes the server one of their devices again, from a device of theirs.

Each server device runs in **a process of its own**
([decision 0795](../decisions/0795-each-server-device-in-a-process-of-its-own.md)): started as its person signs in,
stopped as above, its keys opened in that process alone (handed to it by the server, never on its command line), with
its own LibreOffice, and at most the memory the server's setting **Memory for each person's server device** allows
(`--device-memory <MB>`; by default a quarter of the computer's, between 512 and 2048). One that runs out of memory, or
dies, takes no one else's with it: it starts again at its person's next request. Any number run together, but at most four
start at once: where more people come at the same moment, the rest start in turn, a little slower. What is still shared: the server's
user on its computer (and so its files, Podman's containers and their images), whoever runs the server, and the page
it serves, which unlocks your keys ([0137](../decisions/0137-before-a-public-release.md)). A separate user for each
person is not taken: it would need the server to run as root.

What your computers keep sealed in your settings is never opened in a browser on a server, as the server could then
read it too: your servers' pairings, the credentials your computers share, and which workspaces you are in
([decision 0539](../decisions/0539-a-browser-on-a-server-says-what-is-sealed.md)). Where they would be, the browser
says what it may and that the rest is not available while signed in to a server: **Settings › You › Your servers**
names the server you are on, your role there, and how many other servers you paired; a feature's key it cannot keep
(Header art's Unsplash key) says whether your computers share one; one it keeps (a backup's token, a tablet's pairing)
is kept for that server only. A browser no longer opens any of it itself, having no key of its own
([0702](../decisions/0702-one-holder-and-devices.md), which ends 0583's and 0587's browser part): your workspaces are
asked of your computers ([0467](../decisions/0467-a-seat-asks-your-computers-for-your-workspaces.md)).

HTTPS is needed (passkeys need it, and a fixed domain), in one of three ways:

```sh
# Certificates from Let's Encrypt (it asks on port 80; renewed by the server):
kuraa server --public-address kuraa.example.org --web-domain kuraa.example.org --acme-email you@example.org
# Certificates of your own (taken again when they change on the disk):
kuraa server … --web-domain kuraa.example.org --tls-cert /etc/ssl/kuraa.crt --tls-key /etc/ssl/kuraa.key
# Behind a proxy that does HTTPS (the server listens on 127.0.0.1:4323, plain HTTP):
kuraa server … --web-domain kuraa.example.org --behind-proxy
```

Ports below 1024 (443, and 80 for Let's Encrypt) need leave for an ordinary user on Linux
(`sudo sysctl -w net.ipv4.ip_unprivileged_port_start=80`, and in `/etc/sysctl.d/` to keep it), or a
proxy. Behind Caddy, for one:

```
kuraa.example.org {
  reverse_proxy 127.0.0.1:4323
}
```

`--web-port` and `--web-host` say where it listens; `--web-origin`, where its pages are if not
`https://<domain>`; `--trust-proxy`, a proxy on another computer, by its address or a range
(`--trust-proxy 10.0.0.0/8`, `--trust-proxy fd00::/8`; given again for more), whose word for the browser's
address it takes, through a chain of such proxies too (it counts tries at signing in by that address, an IPv6
one by its /64 and by its /48: [0969](../decisions/0969-the-servers-limits-against-strangers.md)); `--name`, what it is called to
people (or set from the app); `--source`, where your source is if you changed Kuraa's code, which its pages then link
to, as the AGPL asks ([1154](../decisions/1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md)); `--acme-staging`, Let's Encrypt's service for trying it out. To try it on this computer:
`pnpm web:build`, then `pnpm server --web-domain localhost --behind-proxy`, and open
`http://localhost:4323` (browsers allow passkeys on `localhost` without HTTPS).

### Accounts: an email address and a passkey

*Decisions [0611](../decisions/0611-server-held-identities.md), [0643](../decisions/0643-passkeys-not-passwords.md) and [0694](../decisions/0694-six-digit-codes.md).*
With `--accounts`, a server with a web side keeps accounts, and the identities of the people who choose one: **in the
server's control**, beside the usual way of keeping your identity on a device of your own. There are no passwords: an
account signs in by a **passkey**, made and used on the server's own page (`/auth/app`), as a passkey belongs to the
server's web address. A person makes an account from the app (Settings › You › *Sign in with a server account…*, or the
welcome), which opens that page, or on the server's sign-in page, with **Make an account**
([0913](../decisions/0913-an-account-made-from-the-sign-in-page.md)): their email address, proved by a passcode the
server mails to it, then a name and a passkey. Made on the sign-in page, the account goes on to the app, as an
invitation's does (below): the browser signs in by it once a workspace on the server has them in. Where accounts are by
invitation, the button says so, and where *Not my computer* is ticked, it says to make the account
on a device of their own. An address that has an account already signs in to it there. The
server makes their identity and holds its key; its recovery key is made in their browser and shown to save there, the
server never having it, so they can always take their identity back with it; and each device they sign in on is vouched for by it. Whatever the app
asks to do as the account (sign in, an act it signs for the identity, move it, change its address) is approved there
with the passkey; the page names the act (removing a device, adding one, a new name: the only acts the server signs
for the identity, and it never gives its key out), and sends a code back to the app that asked (or shows it to type),
which only that app can use; nobody is to be given that code.
The app and the page say *passkey* nowhere but the browser's own dialog: a passkey is *a computer that remembers you*
([0948](../decisions/0948-sign-in-by-situation.md)). Passkeys are listed in Settings › You (*Remembered on*, under the
server keeping your identity), the same ones the server's page lists for your browsers there, where one is forgotten
(never the last), and another added by **Remember another computer…**, which opens the server's page with a link good once, for a
few minutes: a passkey is added only from a device of yours ([0702](../decisions/0702-one-holder-and-devices.md)). A
passcode to the address always adds one too (**This computer doesn't know me yet › Email me a code**; [0952](../decisions/0952-accounts-by-who-and-new-accounts.md)): the
account is its address's, and whoever reads that mail can sign in as them, held back by the wait below where they have
another computer that remembers them. Passcodes and the page's codes are six digits; a passcode
works for ten minutes and five tries, and after ten wrong passcodes in a day an address gets none until the next day
(its passkey still signs in). An app's ask approved on the page says when and from what network address it came, and warns where that is not the
network the page is on: an ask someone else sent you, for you to approve as yours, comes from theirs. A server mails at most ten passcodes an hour to those asking from one network address
(thirty from one IPv6 /48), and a thousand an hour in all, the last two hundred only to networks that asked none that hour
([0969](../decisions/0969-the-servers-limits-against-strangers.md)). A recovery key is never made by the server: a page that makes none cannot make an
account: the recovery key is its person's alone. The identity keys the server keeps for its accounts
are sealed by their passkeys ([0709](../decisions/0709-a-servers-keys-open-only-while-you-are-there.md)): each account's
key is in a vault of its own, opened by a passkey's PRF as it approves something, or by a device of the person's that
asks for a passkey link, and by **the server's recovery key** where it has one. An account whose key is in no vault yet
(moved here with no passkey that gave a PRF, on a server with no recovery key, or kept from before 0709) is sealed by
the next passkey with a PRF it is used with; until then its key is sealed in `accounts.json` by a key kept apart from the data
folder (`~/.config/kuraa-server/accounts-….key`, or where `--accounts-key-file` says). Nothing changes for a server
without `--accounts`.

**The server's recovery key: email restores everything.** With one, a passcode mailed to an account's address that
adds a passkey opens the account's vault by the server's copy, so someone who lost every passkey is back with their
address alone, and a passkey that gives no PRF is accepted too (it opens by that copy). **A passkey added by mail
waits three days** before it opens anything, where the account has another passkey
([0805](../decisions/0805-a-passkey-added-by-mail-waits.md)): its mail says when, the account's other passkeys are told
as they are next used on the server's page (which offers to stop it), and Settings › You › *Passkeys* lists it with when
it opens; any passkey of theirs that opens, any session signed in to their place on the server (*Stop it*), or removing
it from a device of theirs stops it. With no other passkey, it opens at once: the mail is all there is. Passkeys that
wait never push out those that open (an account keeps twenty). Without one, a passkey added by
mail only signs in (the page says so: it opens the identity once a passkey they had, or a device of theirs, adds it
again), every passkey must give a PRF, and the server says so in its log and in the app's server settings. It is not
the identity's recovery key, which never goes on a server. **The cost:** the server, whoever runs it, and whoever reads
the account's mail can open an account's key; a copy of the disk or a backup alone cannot, as long as the recovery key
is kept outside both. Whoever runs the server sets up:

- **where the key lives:** `KURAA_ACCOUNTS_RECOVERY_KEY` (64 hex digits) from a secret store, or a file outside the data
  folder given by `--accounts-recovery-key-file` (or `KURAA_ACCOUNTS_RECOVERY_KEY_FILE`): the server refuses one inside
  it. `kuraa server accounts new-recovery-key <file>` makes one;
- **that backups leave it out:** a backup holding both the data folder and the key opens every account. Keep a copy of
  the key apart; lost, accounts open by their passkeys alone.

```sh
KURAA_SMTP='smtp://kuraa%40example.org:app-password@mail.example.org:587' \
  kuraa server … --web-domain kuraa.example.org --accounts --mail-from 'Kuraa <kuraa@example.org>'
```

`--smtp-file <file>` takes the mail server's address from a file only you may read (`-` for standard input), in place
of `KURAA_SMTP`; `--smtp` takes it on the command line, where other users of the computer see it, password and all, in
its list of processes (it says so as it starts). Its access code likewise: `KURAA_TOKEN`, `--token-file`, or `--token`,
seen. `--account-domains example.org` keeps accounts to addresses at those domains. Or turn accounts
on, with their mail server, from the app: **Accounts**, under Settings in the server's own view in Your servers (above), with
**Send a test mail** to try it.
`kuraa server accounts` lists them (address, name, how many devices and passkeys, since when), never a key.

**Adding people** ([0642](../decisions/0642-people-added-by-a-servers-owner.md)): under **People with accounts**, in
the server's own view, the server's owner gives an address and, if they like, a name, and the server mails an invitation at once,
with a link that works for fourteen days (**Send again** for a new one, **Cancel it** to take it back). With **Who can make an account** set to **People the
owner invites** in Accounts (or `--accounts-by-invitation`), no one else can make an account there: an
address not invited is mailed that accounts are by invitation.

**The invitation's link** opens the server's page, where the person gives their name and makes their account with a
passkey on that device, before Kuraa is on their computer if it is not yet; then **Get Kuraa**, and **Open Kuraa**, which
takes them to *Sign in with a server account…* with the server's address filled in (or, once a workspace there has them
in, they sign in in the browser). The mail says these steps, and the link keeps working: opened again once the account
is made, it says so, with the same two buttons. A passcode's mail has no link: the passcode is typed on the page that
asked for it.

**Their workspaces kept there too** ([0697](../decisions/0697-a-server-keeps-its-accounts-workspaces.md)): with **Keep
the workspaces of people with accounts** set in Accounts (or `--accounts-keep-workspaces`), each person with an account
there has every workspace they own kept on the server, as its owner's are, without being its owner or an admin. Their
app lists the server under Your servers as *has your identity key* and hands it each workspace they own that syncs, once:
a workspace they take it out of is not handed again (Add a server… adds it back by hand), and unticking *New workspaces*
there hands it no more. The server takes only workspaces the person owns, by a link one of their devices made.

**Workspaces given** ([0698](../decisions/0698-workspaces-a-server-gives.md)): under **Workspaces given**, below People
with accounts, the server's owner or an admin who is also an admin of a workspace on their computer chooses **Give a
workspace…**: the workspace, the domains whose addresses are given it (`example.org`), addresses besides, and whether
**They cannot leave it**. Left without domains or addresses, it is given only to people invited with it: **Add a
person…** then ticks the workspaces given that they are given. Each person's Kuraa joins it as a member as they first
sign in to the server, and, once signed in, within seconds of its being given while Kuraa is open (it keeps a question
open to the server, except while the computer saves its battery or data; otherwise hourly); one they leave, or an admin
takes them out of, is not joined again. People with an account whom a workspace is newly given are told by mail. Kept, their Kuraa does not let them leave it while the server keeps their identity (an admin can still
take them out). **Stop giving…** gives it to no one new; those in stay in.
The server cannot let anyone into a workspace by itself: the admin's Kuraa hands it links for one person each, ten at a
time, and more as soon as they are used, from any computer of its owner's or an admin's that holds the workspace and is
on. A proxy in front of the server needs no change for the questions Kuraa keeps open: the server says something every
25 seconds, within nginx's 60-second `proxy_read_timeout`. Each
person is handed one bound to their own computer, so it is no use to anyone else. Whoever runs the server can give those
links to anyone whose address the rule takes, so give a workspace to a server you trust as you would a colleague handing
out invitations.

**New accounts** ([0699](../decisions/0699-what-a-server-sets-for-its-people.md), [0950](../decisions/0950-who-uses-a-server-from-a-browser.md), [0952](../decisions/0952-accounts-by-who-and-new-accounts.md)): below People with accounts,
what each account starts with: whether **their workspaces are kept on this server** too (in effect once it restarts),
and its components and limits. Where accounts are off, the card is **For people using it from a browser**, its
components alone. The server's owner sets each component for everyone who uses it from a browser, and for the people whose identity it
keeps on their own computers too, such as **Personal backup** or the **reMarkable** **Always off** where the server
should not push to git sites or keep tablets' pairings for them: **As they choose**, **On at first** or
**Off at first** (their own switch still changes it), or **Always on** or **Always off** (their Kuraa offers no switch
for it while the server keeps their identity, and says so in Settings › Components). Their Kuraa follows a change within
seconds where it is open. One you added yourself, which is not part of Kuraa, is named to them with the git repository it is
from: a Kuraa without it lists it at the top of Components, with **Add…** ([1152](../decisions/1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md)). On their own computers this is kept by their Kuraa, not enforced; on the server it is the
server's own word. Two limits, shown where accounts are on, are the server's own: **Workspaces kept for each person** and **Room for each person**, counted over the
workspaces each person hands it as theirs (Keep their workspaces on this server, above); past either, it takes no
more of theirs, and keeps syncing those it has. Admins see these; only the owner changes them.

**Whoever runs the server can act as the people whose identities it keeps**, while they use it, and with a recovery key
at any time, as can anyone who breaks into it or, with a recovery key, reads their mail: each person is told so as they
choose an account. Accounts are kept in `accounts.json` in the
server's folder, with the identities' keys and the accounts' passkeys (their public halves), readable only by the
server's user: back it up with the server's keys, and keep it as safe.

In a browser, the server's sign-in page's **Sign in** takes the account's passkey as it takes a server device's (or
**This computer doesn't know me yet** › **Email me a code** makes one, by a passcode to its address), and the identity the server keeps vouches for that server device's key, as for a device of theirs;
that passkey signs in there from then on (on a shared computer, for that visit alone). An account is the person's server
device that also holds their identity, with one set of passkeys
([0713](../decisions/0713-a-device-stated-once-and-bound-by-number-server-devices.md)): the passkeys listed in Settings ›
You are the ones their browsers sign in with, and those listed on the server's page are the account's. One added on the
server's page, in a browser signed in there, is the account's too (its address is mailed so), and approves for the identity
where the server keeps a recovery key; elsewhere it only signs in until it is added from a device of theirs. One removed,
on either, is gone from both, and signs out where it signed in. A session's cookie opens the person's server device and
never their identity.

A person can move their identity between the two ways at any time, from Settings › You: from the device holding it to
an account (*Move your identity key…*, then *An account on a server*), their recovery key staying theirs; or back to a device of
theirs (*Keep your identity key on this device instead…*): the device makes the key to keep it, and the server signs its
half of the move to it, so no key ever leaves it and nothing it kept is any use after; the account is deleted then. The keys kept as theirs are those
the device knows to be theirs, never a list the server gives ([0702](../decisions/0702-one-holder-and-devices.md)).
Moving your identity off the server ends the server's hold on it from then on: the server deletes what it kept (the
locked identity key, every passkey's and device's copy, the copy by its recovery key, and anything it held open for an
approval), and the key it held no longer signs for you
([0709](../decisions/0709-a-servers-keys-open-only-while-you-are-there.md)). Backups made before the move still hold the
old, locked copies; they open only with the server's recovery key, so keep that key out of backups, and let old backups
expire. The server made your device stays yours if the move keeps it among your devices; if not, the server removes it within a
minute. Someone who would rather not trust a server with their identity keeps it
on a device of their own: there are no password vaults ([0643](../decisions/0643-passkeys-not-passwords.md) undid
0620's); the passkeys' vaults of [0709](../decisions/0709-a-servers-keys-open-only-while-you-are-there.md) keep the key
closed while they are away.

### Pages published

A server with `--web-domain` also serves the pages its workspaces' members publish, to anyone with the link
([0268](../decisions/0268-pages-published-from-a-server.md)). **Publish…** in a document's ⋯ menu makes a
page of it as it is now, at `https://<domain>/p/<id>`, read with no account; it stays as it was until
**Update page**, and **Unpublish** takes it away for good. **Publish…** in a folder's menu makes one page of the whole folder, its book as
its Export settings have it; only an admin may, and files only some people read are left out ([1159](../decisions/1159-twenty-more-open-questions-books-fonts-and-an-index.md)). Whoever may say who reads a file
may publish it: an admin for the workspace's own files, whoever chose a space's readers (or the owner) for
a file in one. In a sealed workspace the server holds nothing to make a page from: one of a reader's server devices on
it (above) makes it while it runs, and until one does the page says to try again later. Nor does a server serve a
sealed workspace's repository over git (`/git`). Markdown documents only, for now: a server runs no code. A page runs nothing and asks search
engines to pass it by. From one address, at most sixty pages a minute are shown; past that, it says to wait a minute, counted
apart from signing in, which reading pages never stops ([0831](../decisions/0831-what-the-core-audit-of-15-december-found.md), R3).

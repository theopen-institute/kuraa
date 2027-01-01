# Running a host

Build the web client once, then start the host:

```sh
pnpm web:build
pnpm host --static apps/web/dist                       # your workspaces, as the desktop app
pnpm host --dir ~/research/notes --static apps/web/dist   # one folder, and nothing else
```

With neither `--dir` nor `--workspaces`, `pnpm host` serves **your workspaces**, just as the desktop
app does: new ones go in the folder Settings names (`~/Kuraa Workspaces` at first: never Documents, which iCloud often keeps, 0103), its list and its
settings are kept with the app's data (`settings.json` and `host-workspaces.json`, or beside the file
`--settings` names), so choosing another folder for new workspaces keeps the list. `--workspaces
<folder>` names that folder instead (its list kept in it), and wins over Settings. `--dir` serves
exactly one folder, a git working tree (`--init` makes it one), and nothing can be added from the
app. Either way it is the same kind of host, a hub
([decision 0030](../decisions/0030-one-kind-of-server.md)).

`pnpm host help` (released, `kuraa help`) lists every command, and `pnpm host help <command>` (or
`<command> --help`) explains one, with its options and examples; `help run` gives the options below. A command or
option typed wrong is answered with the nearest one, or the command whose option it is
([decision 0506](../decisions/0506-a-command-line-that-says-and-helps.md)).

The host says each step as it starts (each workspace as it opens), then prints its URL, the access token, a link that
opens the client with the token filled in, and for `--dir` a `git clone` command, and says *ready*; while it runs, it
says each device of a workspace as it connects and goes. `--dir` with `--init` makes the folder if it is not there. Run as a service (`kuraa install --service`), it
leaves the token out, as its output is a log file. What it says is also kept in a log beside its settings
(`logs/host.log`, put aside as `host.old.log` once it passes 5 MB), which a report sends with it; and one host at a time
serves from that folder: a second is refused, saying which process holds it (give it a folder of its own with
`--settings`). The desktop app counts as one: on a Mac both keep their data in the same folder unless told otherwise, so
`kuraa` does not start while the app runs, nor the app while `kuraa` does (as a service too), each saying which runs. To
use both, give `kuraa` a folder of its own with `--settings` ([1000](../decisions/1000-what-the-review-of-21-december-found.md) S1).

**Whoever has the access code of a host listening only on this computer is its owner**, as the
person using the desktop app is ([decision 0047](../decisions/0047-browser-equals-desktop.md)):
in a browser too they have **Settings…**, **Open a folder…** (any folder on the computer, chosen
in the page), their identity and the personal backup. That is the default (`--host 127.0.0.1`). With
`--host` naming a network address, those are off, and the app says why; invites and devices stay,
for the workspace's admins ([0066](../decisions/0066-permissions-without-a-centre.md)). A server
for many people, signed in to from their browsers, is the same program in its server role: [Servers](Servers.md).

Without the access code a host answers only what is the same for everyone: the app's own files (the page and the files
its folder has), components' client halves, a download's files a page loads, the programs the render page runs, and a
browser's question before a request (CORS). Everything else asks for the code before anything is chosen to answer it:
any other path, even one that would be the page ([0792](../decisions/0792-what-the-architecture-review-of-15-december-found.md), A5).

Every setting below is in **Settings** (This computer’s host), in a browser and in the desktop app alike, so nobody
needs a flag; a flag given at start wins over its setting for as long as the host runs, and
Settings says so. The last column says where. What stays on the command line, and why, is in
[decision 0047](../decisions/0047-browser-equals-desktop.md).

| Option | Default | Notes | In the app |
| --- | --- | --- | --- |
| `--port` | `4321` | — | Command line only: how the server is reached |
| `--host` | `127.0.0.1` | Use `0.0.0.0` to let collaborators on your network connect (Settings, opening folders and your identity are then off) | Command line only (as `--port`) |
| `--token` | random | Or set `KURAA_TOKEN`, or `--token-file <file>` (a file only you may read; `-` for standard input). Given as `--token`, other users of the computer can read it in its list of processes while it runs | Command line only (as `--port`) |
| `--static` | none | The built web client to serve | Command line only (as `--port`) |
| `--allow-origin` | none | A page served elsewhere that may use the server (its origin, e.g. `https://notes.example.org`); repeatable. The server's own page, `pnpm dev` and the desktop app need none | Command line only (as `--port`) |
| `--dir` | off | Serve this one folder, and nothing else | Command line only; **Open a folder…** adds one to your workspaces |
| `--settings` | `settings.json` in your app data folder | Where Settings are kept | Command line only |
| `--workspaces` | Settings, else `~/Kuraa Workspaces` | Where new workspaces go (their list kept in it). See below | Settings: New workspaces |
| `--bootstrap` | Hyperswarm's | DHT nodes for finding devices (`host:port`), for a private network | Settings: Other computers › Advanced |
| `--relay` | none | Relays to connect through when computers cannot connect directly, by key (`pnpm host relay` runs one) | Settings: Other computers › Advanced |
| `--peer-port`, `--public-address` | none (`kuraa server`: 5872) | A server's: take devices' connections over TCP on this port, and where they reach it (`host` or `host:port`), for networks that block UDP; told to members and put in invite links | Command line only |
| `--dht-port`, `--no-serve-dht` | any (`kuraa server`: 5872), serving | A server's: its DHT node on a fixed port, for members to start from; never serving the public DHT | Command line only |
| `--flush-ms`, `--commit-ms` | 2000, 30000 | Write to disk after this long idle; commit after this long idle | Settings: Saving › Advanced (in seconds) |
| `--engine` | every engine on for this device | Which engines run code: `--engine r`, or `--engine none`. See below | Settings: Running code, Run code in documents |
| `--env` | the only one loaded | Where code runs, by environment: `--env podman` | Settings: Running code, Where code runs (shown when there is a choice) |
| `--memory` | `4g` | The most memory a code session's container may use | Settings: Running code, Advanced |
| `--cpus` | `2` | How many CPUs a code session's container may use (fractions allowed: `0.5`) | Settings: Running code, Advanced |
| `--disk` | `2g` | The most a code session may write (its scratch folder and `/tmp`); past it, the session is stopped | Settings: Running code, Advanced |
| `--max-sessions` | `8` | The most code sessions at once (one for each document that runs code). Past it, the one unused longest is stopped for the next; when all are busy, a run for another document is refused, saying so | Command line only, for now |
| `--format`, `--feature` | — | Taken and passed over, saying so: every format and feature a host has is on, each person turning on the features they use and each workspace those that organise it, in Settings › Components ([decisions 0201](../decisions/0201-settings-the-hosts-the-workspaces-and-yours.md), [0592](../decisions/0592-components-say-where-they-are-relevant.md)) | — |
| `--allow-write`, `--allow-network` | off | Let a workspace ask for write access to itself, or for the network | Settings: Running code, Advanced |
| `--allow-installs` | on | Let people install packages and download tools such as TeX (`--no-allow-installs` to refuse) | Settings: Running code |
| `--data-dir` | your app data folder | Where package versions and tools are stored, shared by workspaces (an empty folder, or one already used for them) | Settings: Running code, Advanced |
| `--option <component>.<option>=<value>` | as set in Settings | An option of a component that runs code, as its manifest declares it, over its setting (repeatable; a list's once for each word): `--option engine-r.images=docker.io/rocker/r-ver:4.4.2`, further base images a workspace may name for R in `.kuraa/run.json`; `--option env-podman.podman=/opt/podman/bin/podman`, the Podman program (else found on the `PATH` or where the installers put it, or `KURAA_PODMAN`). A value its component does not take stops the start, saying why ([1000](../decisions/1000-what-the-review-of-21-december-found.md) M1) | Settings: Running code, or the component's page where it names no topic; a program's path command line only, as it names a program run with your rights |
| `--r-image <image>`, `--podman <path>` | — | The same as `--option engine-r.images=<image>` and `--option env-podman.podman=<path>`, until 0.39 | as above |
| `--component` | none | Load a component by path or package name: a package (or a folder laid out as one) whose `package.json` has a `kuraa` manifest: a feature (among them one giving a language, an environment, a tool or a renderer), a format, a theme, a language pack, or several | Command line only: code run with your rights |
| `--without-components` | off | Start without components from elsewhere: neither those named with `--component` nor those in the Components folder, nor newer versions of Kuraa's own from its catalogue (`components/` beside the settings, or in the desktop app's data), whose components are otherwise loaded as it starts, one that fails listed in Settings › Components rather than stopping it | Command line only |
| `--allow-unsandboxed` | off | Allow an environment that is not sandboxed (none ships) | Command line only: code run with your rights |

A host with a Components folder asks GitHub once a day for Kuraa's catalogue of components. **Look for updates
automatically**, in Settings, turns that off ([0964](../decisions/0964-looking-for-updates-turned-off-and-the-source-linked.md)).
While the device saves data or battery, or is offline, the catalogue and the updates it offers wait until it no longer
does; **Check for updates** asks at once ([0988](../decisions/0988-the-catalogue-waits-for-the-budget.md)).

On a computer with no page open, `kuraa components` does for your own components what Settings › Components does
([1147](../decisions/1147-ten-more-open-questions-tiff-components-and-looking.md)): alone, it lists them; `components add`
takes a git repository's address (`--branch`, a branch or a version to keep; `--folder`), a folder or a zip file; `components check` looks for newer
versions, `components update` takes them (`components update <id> --branch v1.2.0` keeps that version, [1155](../decisions/1155-twenty-more-open-questions-web-pages-versions-and-first-words.md)), and `components remove <id>` takes one out. What was done is in use when the host
next starts.

`--allow-invites`, `--manage-online` and `--manage-person` are gone: invites are always on, and the
personal backup and your identity follow from where the host listens.

Everyone who has the URL and token can edit. The first time, the app welcomes each person and asks
what to call them, with an email if they like and a cursor colour: each change is credited to them by name
(and email, where they gave one). The menu's **You** section changes them. In the app the URL and token are the **host address** and **access code**.

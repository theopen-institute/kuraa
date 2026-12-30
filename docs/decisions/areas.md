# Decisions

One record for each departure from, or interpretation of, the prototype build spec, numbered in the order they were
written. A record says what was decided and why, as it was then; later records change it, and say so. How the app
works now is the [wiki](../wiki/Home.md)'s to say: each area below names its pages.

This index is made from [areas.md](areas.md), its words, and each record's header
([0703](0703-the-decisions-index-made-from-the-records.md)): change those, never README.md.

## Writing a record

- **Its name** is its number and a few words: `0704-what-it-decides.md`. Take the number after the highest on main.
  If another branch reaches main with the same number first, merge-to-main gives yours the next free one as it merges,
  and changes the lines your branch added to say it.
- **Its header**, then its title:

  ```yaml
  ---
  status: decided
  area: sync
  changes: [0028, 0035]
  replaces: [0032]
  ---
  # 0704 · What it decides
  ```

  `status` is *proposed* (written, not decided), *decided* (nothing built yet), *in progress* (some of it built),
  *done*, or *withdrawn* (decided against, or given up). `area` is one of those below. `changes` names the earlier
  records whose decisions it changes in part; `replaces`, those it puts wholly out of force. Each of those then says
  so under its title, and here.
- **What it holds** is the decision, why, and its steps. As a step is built, say so in a word (*Step 2 built.*) and
  change `status`; what was built, batch by batch, is for the commits. A review's findings are listed once, and struck
  as each is done, not followed by a section for each batch.
- **What it leaves open** goes under `## Not decided` (questions) and `## Later` (work put off), one list item each,
  and is gathered into [open.md](open.md). When a later record settles or builds one, mark the item in the record that
  left it open, at its end: *Settled by [NNNN](…)*, *Done in [NNNN](…)*, *Decided against: why*, *Dropped: why* or
  *Known limit* (how it is, asking for no work unless someone comes to need it).
- **After changing a header or an open item**, `node dev/scripts/decisions.mjs --write` makes this index, open.md and the
  records' lines again. `pnpm lint` says when they are not as made.

## Writing in the editor
<!-- area: editor -->

The page, typing and Markdown cues, tables, math, links, peeks, undo, and what a document is. What is true now:
[Using Kuraa](../wiki/Using-Kuraa.md).

## Formats and files
<!-- area: formats -->

The formats Kuraa opens and edits (Markdown, R Markdown, text files, PDFs, EPUBs, Office documents, images), their
headers and fields, and importing. What is true now: [Using Kuraa](../wiki/Using-Kuraa.md) and
[Rendering](../wiki/Rendering.md).

## Reading and research
<!-- area: research -->

Reference libraries and Zotero, tablets and reMarkable, comments, annotations and coding, read aloud, and Kuraa
Khaani. What is true now: [Using Kuraa](../wiki/Using-Kuraa.md).

## The window
<!-- area: interface -->

The sidebar, file tree and sets, panes and tabs, Settings, search, dialogs and menus, themes and typography, the
welcome. What is true now: [Using Kuraa](../wiki/Using-Kuraa.md).

## Rendering, export and publishing
<!-- area: render -->

HTML, Word, PDF and EPUB, Export and Compile, export styles, and pages published from a server. What is true now:
[Rendering](../wiki/Rendering.md).

## Running code
<!-- area: run -->

Engines, environments and sandboxes, R sessions, chunks and their outputs, tools. What is true now:
[Running R code](../wiki/Running-R-code.md).

## Sync, history and backups
<!-- area: sync -->

A shared workspace syncs from device to device, with no server in between. Devices find each other on the DHT under a
key that changes each week, on the local network, or through each other and relays. Each workspace syncs by itself,
with nothing to press, and a light says how it is going. Work done apart meets in git: Kuraa makes its own merges
(version 11) through libgit2, the host's only git. A document open on several devices is one live session, with one
device holding the lead. A workspace's git folder is kept beside its folder, in `~/.kuraa/repositories`. A personal
backup is the person's own git remote, pushed to after each save, fetched from every few minutes, and never shared.
What is true now: [Working together](../wiki/Working-together.md) and [A personal backup](../wiki/Personal-backup.md).
Start with [0028](0028-peers.md), [0050](0050-networking-review.md), [0246](0246-the-lead-of-a-session.md),
[0247](0247-merge-version-9.md), [0115](0115-a-personal-backup.md) and
[0700](0700-a-workspaces-history-beside-its-folder.md).

## Identity, keys and permissions
<!-- area: people -->

A person is one identity. Every device of theirs carries it, and each device signs their work with a key of its own.
The authority to change the identity sits in one place, its holder (a device of theirs or a server account), with the
recovery key kept offline and outranking it. The identity's key is never copied: Move… makes a new key where the
identity goes. A key signs as a person only through the holder's statement naming it as their device (rules 17). A
browser is a session on a server the person made one of their devices. Each workspace has an owner, admins and
members; who is in, and who may read and change what, is a signed policy, put in order by an Autobase and settled by
the servers or the owner's devices. The owner and the servers read everything. What is true now:
[The policy](../wiki/Policy.md), [Working together](../wiki/Working-together.md) and
[Keys and codes](../wiki/Keys-and-codes.md). Start with
[0066](0066-permissions-without-a-centre.md), [0070](0070-an-owner.md), [0504](0504-the-policy-settled.md),
[0702](0702-one-holder-and-devices.md), [0643](0643-passkeys-not-passwords.md) and
[0686](0686-a-new-identity-takes-a-lost-ones-place.md).

## Hosts, hubs and servers
<!-- area: servers -->

A server is `kuraa-host server`, the same program as a host, and it updates itself. It is an always-on member of the
workspaces an owner or admin gives it. It reads everything in them and signs as no one. Paired once by words, it has
an owner and admins, who see its settings from the app. Its owner changes them, and the command line wins. With
`--web-domain` it serves browsers, but only to people who made it one of their devices, or who keep their identity
there as an account (an email address and a passkey, never a password). Such a server keeps its people's workspaces,
gives them workspaces and sets their components. What is true now: [Servers](../wiki/Servers.md),
[Running a host](../wiki/Running-a-host.md) and [Many workspaces: a hub](../wiki/Workspaces-and-hubs.md). Start with
[0099](0099-servers.md), [0456](0456-pairing-makes-a-servers-people.md),
[0638](0638-a-servers-settings-from-the-app.md), [0643](0643-passkeys-not-passwords.md),
[0697](0697-a-server-keeps-its-accounts-workspaces.md) and [0702](0702-one-holder-and-devices.md).

## Components and the core
<!-- area: components -->

Everything past the core is a component. Each is sealed and reaches the app only through versioned points named in its
manifest: contribution points it gives to, and service points it calls. There is one kit for each part of Kuraa. A
point's old majors are still served through translations, and `pnpm compat` refuses a release that breaks one. A
feature's scope (person, workspace or device) follows from who would notice it. Most features are a person's: their
switch is their default, with exceptions for a workspace or a device. Settings › Components lists features in tabs by
level, grouped by category. Shapes say what a kind of document must hold, and templates begin drafts of them. What is
true now: [Making components](../wiki/Making-components.md). Start with
[0418](0418-the-core-the-shell-and-surfaces.md), [0426](0426-every-component-sealed.md),
[0468](0468-points-of-two-kinds-contributed-to-and-called.md),
[0434](0434-feature-kit-split-by-part-old-majors-served.md), [0592](0592-components-say-where-they-are-relevant.md)
and [0586](0586-shapes.md).

## The desktop and phone apps
<!-- area: apps -->

The desktop app on Tauri, the iPhone app, Bare on phones, the menu bar, and updates. What is true now:
[The desktop app](../wiki/Desktop-app.md).

## How Kuraa is made
<!-- area: process -->

Checks and tests, CI, releases, the repository's ways of working, and the reviews of the code. What is true now:
[Developing Kuraa](../wiki/Development.md) and [Releasing](../wiki/Releasing.md).

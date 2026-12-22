---
status: in progress
area: interface
changes: [0064, 0083, 0084, 0169]
replaces: [0095, 0104, 0105]
---
# 0201 · Settings: the host's, the workspace's and yours, overridden on a device

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0241](0241-set-differently-on-this-device.md), [0486](0486-component-choices-default-or-this-device.md), [0585](0585-components-listed-by-what-they-are.md) and [1007](1007-a-components-settings-on-its-page.md).
<!-- /made -->

**Status: going ahead; steps 1 and 1b built, and step 2 for the core's settings** (*"start on step 1"*;
then, the components' review ([0196](0196-components-from-elsewhere.md)) paused, *"Check its status and
continue"*); 1a waits for the branches open to land: see [Steps](#steps). It
revises how Settings is sorted ([0064](0064-four-kinds-of-settings.md),
[0169](0169-settings-say-whose-and-where.md)), the components' Host column
([0083](0083-host-components-by-kind.md), [0084](0084-components-under-host.md)), the one table of
components ([0095](0095-components-in-one-table.md)) and its tab for each kind
([0104](0104-components-a-tab-for-each-kind.md), 0196 §0), and where your own settings are kept (0169:
"Kept on this device, not shared or synced").

The owner's question:

> "I'm a bit confused about the entity model we have right now. […] Host has a weird relationship to
> this hierarchy, because it sometimes functions at the user device level and sometimes at the
> workspace level."

And then, of the components' table:

> "It's clear what turning a component on for a workspace or user means, but it's much less clear
> what turning it on for the "host" means. I realize this is a practical matter...a host needs to have
> the code it runs. But, given that, does it make sense to define host-level settings?"

## The things settings belong to

As the code has them now, unchanged by this decision:

| Thing | What makes it | Kept |
| --- | --- | --- |
| A **person** | their identity | `~/.kuraa/person.json` (0035) |
| A **computer** of theirs | a signing key, one per person per login on a machine, or a **seat** on a server (0170) | `~/.kuraa/signing.json` |
| A **server** | a signing key no identity vouches for (0099) | its own |
| A **workspace** | a git repository and its policy | the repository |
| A workspace's **device** | one computer's copy of one workspace | `.git/kuraa/device.json` |
| A **host** | `kuraa-host`, running: the desktop app, `pnpm host`, a server | — |

A person has many computers. A workspace has many people and servers, and each of them holds it on
one or more devices.

**A host is where Kuraa runs**, not a level among these. On a person's own computer it is that
computer's Kuraa, and its operator is that person. On a server it is the server's Kuraa, and its
operator is whoever runs the server, who may be no one in any workspace on it. A seat on a server is a
computer of its person's (it signs as them), but not a host: it runs inside the server's.

The word was confusing partly because the code uses it for two processes: the hub, one per host, and
the process the hub starts for each workspace (`startHost`, 0029). In the code, the second is to be
renamed a **workspace process** (a step of its own, below). In the interface, *host* means only the
first.

## What is decided

### Three sets of settings, one override, one chain of limits

| Set | Its own settings | Whose | Kept |
| --- | --- | --- | --- |
| **Host** | safety, resources, folders, network, upkeep | its operator's | the host's settings |
| **Workspace** (and **Document**) | its name, people, groups, permissions, syncs; what it uses and how; a document's header | the group's, by its policy | the workspace; a document's in its file |
| **You** | your name, colour, editing, layout, hidden features, word target, theme | yours | for you, kept in step across your hosts (step 3) |
| **This device** | only overrides of You | yours | this device's storage for you (0173) |

The owner: *"Workspace-User-Device is a hierarchy, whereas Host would just be a completely different
set of settings, no? Or are Workspace settings different too?"* Workspace is different too:

- **An override** replaces the same setting with a more specific value. Only *This device* over *You*
  works this way. *"Each user setting is shared by default and can be overridden on a particular
  host"* (proposed, and agreed: *"This is good"*), and then on a particular device rather than host.
- **A precondition** is what one set's decision needs from another's, without the two being one
  decision. Only components have them:

  ```text
  what the host has and allows   →   what the workspace may use   →   what you may show
  ```

  A workspace cannot use what its host does not have or allow; you cannot show what the workspace does
  not use. Nothing is overridden, and the decisions are not one chain: the owner, *"Something being off
  for a host may influence what a user can do, but it's not the same decision chain."* So a precondition
  is said where it is missing, as a note, and never drawn as a column beside the decision it allows.
- **Everything else** belongs to one set alone. A workspace setting changes what everyone sees or
  what is in the files; yours changes only what you see; the host's, what may run where it runs. None
  of these overlap, so none override another.

A workspace never sets a default for one of your settings. It could later, as a fourth relation (a
suggested layout, say), if wanted; nothing needs it now.

### The host's settings are its operator's

What the host's settings hold (`packages/host/src/settings.ts`), and why each is the host's:

| Group | Settings | Why the host's |
| --- | --- | --- |
| Safety | running code; letting a workspace ask to write its folder, use the network, install packages | what runs on this machine |
| Resources | where code runs (Podman), memory, CPUs, disk, R's base images, rendering where code runs | this machine's hardware and programs |
| Folders | where new workspaces go; where packages and tools are kept | paths on this machine |
| Network | starting points, relays; the server's port, public address, DHT port (flags) | this machine's connections |
| Upkeep | tools downloaded, updating itself | files on this machine |
| Timing | how soon edits are written, how soon a version is saved | the host writes and commits (but see *Left open*) |

A browser cannot keep any of these: it runs no code, keeps no files and connects to no one. A person
signed in to a server must not change them: the owner, *"perhaps servers should not have host-level
settings, and these are instead deferred to the local storage on a particular browser device."* So
**only the operator has host settings, and a seat has none.** To anyone else, Host shows what the host
allows, and says that whoever runs it sets that.

**Host settings are no tier of your own.** On your own computer you are its operator, and Host is
yours to change, but as the computer's settings, not as a level above You.

### The host's on/off switch for each component goes

Today a format or feature is on where the host has loaded it *and* its owner has left it on
(`HostFeatures.isOn`, `settings.formats`, `settings.features`): a third switch over the workspace's and
yours, and the one that was hard to explain. It goes:

- **A component the host has is available**, to every workspace on it. What the host has is decided as
  it starts, as now (bundled; `--component`, 0196). Adding one is its operator's consent.
- **What the host allows stays**, as permissions on what components do: running code, writing,
  network, installs, where code runs. Those are what a host's operator has reason to refuse.
- **Components shows what the host has and allows** in its Host tab (step 1b): *Needs Podman*,
  **Download**, not a checkbox for each format or feature.

If an operator turns out to need a component off without removing it, it can come back as *Off on this
host*, under Advanced, not as a column.

### What a host lacks is said

Every component is bundled now, so a workspace or you can name something a host cannot give only in a
few ways, each said where the component is (its row in Components, and where the workspace uses it):

- the host does not allow what it needs (running code off; no network for code);
- the host lacks what it needs (no Podman; a tool not downloaded);
- another member's computer runs a Kuraa without it (as 0155 already says for releases).

Notifications beyond these are left for when components come from elsewhere (0196).

### You: kept in step across your hosts

**You** holds what is yours wherever you are. Now kept in each browser or app (`kuraa:settings`,
`kuraa:editors-off`, `kuraa:theme`, a feature's settings for you), it moves to a store of the person's
that every host of theirs keeps in step (step 3). Until that is built, You is kept as now, on each
device.

What is not in You, though it is personal:

- **This computer's signing key**, and **the address and access code of a host elsewhere**: they are
  this device's, by what they are.
- **Credentials** (a reference library's key, a device's pairing): personal data a host keeps for its
  person, because the host is what uses them (0177, 0181), on a person's computer or in their seat on a
  server. Not a settings tier, and not kept in step for now; whether they are is the owner's to decide,
  separately (as 0181 said).
- **What the app remembers** (folds, the open document, the sidebar's width): not settings, kept for
  each seat as 0173 has it.

### This device: an override of a setting of yours

*Shown since [0241](0241-set-differently-on-this-device.md) not as a checkbox beside each setting but
offered as one is pointed at, *Set differently on this device*, and said beneath it once set; not for
your name or colour.*

Beside each setting in You, and in Components' You column, **Only on this device**: on, the value
chosen here is this device's and replaces yours here alone; off again, yours applies. The owner: *"A
user may have reasons for wanting different settings on different user-devices. They may want
different display layouts on phone than on a laptop."*

- **Kept** through `@kuraa/feature-kit/storage` (0173), so each person signed in on a browser has their
  own; in the desktop app, in its web view, the same way.
- **Not a section, and not a noun.** *Device* already names a workspace's copy on a computer, and a
  kind of component (0181); a fourth meaning would make the word worse. The toggle needs no name for the
  tier.
- **Clearing the browser's data loses them**, which is acceptable for preferences: yours apply again.
- A component reads its settings for you through the feature kit, which applies the override; no
  component reads either value alone.

### Components, divided by who decides (step 1b)

The owner, of a first draft that kept Components as one table with a column for each tier: *"I wonder
now if this cascade from Host -> Workspace -> User is actually semantically coherent."* It is not: the
columns drew three decisions, made by different people for different reasons, as one. And then: *"I'd
still like to keep the components tab, but perhaps its primary division needs to be Host / Workspace /
User, not component type?"*

So **Settings › Components keeps its place, divided first by tier**, a tab for each, and within each the
kinds a component contributes as subheadings (shown where some component brings one, as 0196 §0 has
it). A component can have settings at every tier; each is in its tier's tab, and only there.

| Tab | What is decided there | Whose | Its components |
| --- | --- | --- | --- |
| **Host** | what this host has and what it lets them do | its operator's; anyone else sees it | formats and features it has (a list); languages (run code); environments (where code runs); tools (**Download**, **Remove**) |
| **Workspace** | what the open workspace uses | whoever may change its settings | features on or off, with their settings for the workspace; syncs |
| **You** | how it works for you | yours (each with *Only on this device*, step 2) | formatting as you type; features shown or hidden, with their settings for you; reference libraries (your key) and devices (your pairing), until 0196 step 10 moves them |

- **A precondition missing is a note**, in the tab that needs it, linking to the tab that decides it
  (0183, Settings opened at a place): in Workspace, *this host doesn't have it* or *needs running code,
  which this host doesn't allow*; in You, *off for this workspace*.
- **It opens at** the highest tier this person decides at (Host for its operator; Workspace for whoever
  may change the workspace's settings; else You), and at the tab and component a link names.
- **Superseded**: the one table with a column for each level (0095, and 0105's columns by role), and
  the tab for each kind (0104) as Components' first division; 0196 §0's tabs by kind become
  subheadings within each tier.
- **Not changed**: what each switch does, who may change it and where it is kept; the other sections
  (Host, Workspace, You) keep the settings that are not a component's.

### Settings' sections

**Document**, **Workspace**, **You**, **Host**, **Components**, as now. Each section's first line
(0169) says whose its settings are and where they are kept; You's becomes *Applies to you, on every
device of yours* once step 3 is built, and each overridden setting says *Only on this device*.

## Left open

- **How You is kept in step** is a decision of its own (step 3). The likeliest: a small store of the
  person's, kept in step among their own hosts by the code that syncs workspaces, which servers already
  relay for and the personal backup (0115) already reaches; joining a second computer could be one step
  with bringing over one's identity. Kept by a server alone would leave people without one out; kept
  with the identity cannot work, as it lives on one computer (0035). *Settled by [0205](0205-your-settings-kept-in-step.md).*
- **On a server's page in a browser**, where You comes from until that store reaches it: likely the
  server keeps a copy for the seat. *Settled by [0384](0384-a-seat-keeps-your-settings.md).*
- **Layout by screen size or by device.** Two browsers signed in to one seat share its settings; a
  layout chosen for narrow and wide screens, kept in You, may serve the phone-and-laptop case better
  than an override on each device. To be tried when layout settings are added.
- **How soon a version is saved** shapes the history everyone in a workspace sees, and may belong to
  the workspace rather than the host. How soon edits are written stays the host's. *Settled by [0206](0206-credentials-and-the-version-timing.md).*

## Steps

1. **Host as its operator's** (built). The Host column's checkboxes and the host's format and feature
   lists go (a format or feature the host has is available); what a host allows and lacks said; Host
   shown to others as what it allows. See *Step 1, as built*.
1a. **The workspace process renamed in the code** (`Host`, `startHost`, `RunningHost`). It touches
   nearly every file and test of the host, so it waits for a time when few other branches are open,
   and changes nothing anyone sees.
1b. **Components divided by who decides** (built). Three tabs, `tier:host`, `tier:workspace`,
   `tier:you`, in place of a tab for each kind; in each, a section for each kind it decides about
   (`components-<kind>` as before), each with at most one column: Host lists formats and features it
   has with none, and has **Run R code**, **Where code runs** and the tools' **Download**/**Remove**;
   Workspace turns features on (their settings for the workspace, and those it has on that this host
   lacks) and has the syncs; You has formatting as you type, features shown or hidden (their settings for
   you), reference libraries and devices. A feature off for the workspace says so in You, with a way to
   Workspace. Opened at the highest tier this person decides at, or at the tier a place names (0183: a
   feature's by its settings). *Components from elsewhere* (0196, step 8) shows beneath Host's tab alone.
   The 0196 kinds stay subheadings shown where some component brings one.
2. **This device.** *Only on this device* beside each setting of yours, kept through the feature kit's
   storage, applied for every component's settings for you. *Built for your name, email and colour*
   (the owner: *"do what you can before that"*, the components' review about to pause), beneath each in
   Settings › You, shown where your settings are kept in step (0205): kept in this browser
   (`kuraa:you-here`), applied over yours, never sent, never filled into the store; off again, yours
   applies (or, where you have none yet, the value here becomes yours). Formatting as you type and the
   features you hid get theirs with Components' You column (1b); a component's own settings, with
   `ctx.you` (0205, part 4). *Formatting as you type and the features you hid: built with 1b*, one
   *Only on this device* for each, beneath its section's heading in You (each is one setting: the list).
3. **You kept in step**, on a store of the person's: [0205](0205-your-settings-kept-in-step.md), a
   workspace of your own; its parts 1 and 2 built (the owner: *"go ahead with parts 1 and 2"*), ahead of
   the hold, as they touch no contract.
4. **Credentials and the version timing**: decided in [0206](0206-credentials-and-the-version-timing.md):
   credentials sealed in your store for your own computers (a reMarkable pairing on one, unless its own
   setting allows it), built with 0196's step 10; the version timing left the host's.

**Held, so two redesigns do not compete** (the owner: *"Would it be better to hold until the components
review […] is finished, so these two threads aren't competing for major redesigns"*). Step 1 is merged;
1a, 1b and 2 wait for 0196 to reach a pause (2 adds to the feature kit's contract, which 0196 is
packaging); 3 and 4 are designed first, as both feed 0196 (themes kept with a person's other settings;
step 10's credentials).

Each step is useful alone. Step 1 changes what a host does with settings it already has: a format or
feature its operator had turned off is available again, its `formats` and `features` lists no longer
read (and their flags, `--format` and `--feature`, gone or kept only to say so). An update's notes
(0143) say it.

### Step 1, as built

- **No host turns a format or feature off.** `formats` and `features` are gone from the host's
  settings (`settings.ts`); a settings file, or an app from before, that names them is read without
  them. `HostOptions.formats` and `featuresOn` are gone: a host registers every type it has
  (`types`, which an embedder or a test may narrow: what the host *has*), and `HostFeatures` has no
  list of its own (`onForHost` is *loaded*). `FeatureStatus.host` stays in the contract, always true.
- **`--format` and `--feature` are taken and passed over**, saying so (`cli.ts`, the desktop app's
  host), so a service installed with them still starts.
- **What the host allows, said to everyone**: `/api/components` answers `allows` (running code and
  where, network, writing its folder, installs; `Runner.allows`). Settings › Host shows it, as *What
  this host allows*, to anyone but its owner, who sees the settings themselves.
- **What a workspace uses that the host lacks**: `/api/features` answers `missing`, the features the
  workspace has on that this host has not loaded; Components lists each in a row of its own, *On for
  this workspace, but this host doesn't have it*.
- **Components**: formats have no Host column (formatting as you type alone); features have
  Workspace and You for everyone, the host's owner too (its old note for a feature hidden in its
  browser, from when it had no You column, is gone). The Host column stays for languages,
  environments and tools, which the host's operator does decide.

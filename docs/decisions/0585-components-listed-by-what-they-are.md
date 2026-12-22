---
status: done
area: components
changes: [0095, 0104, 0201, 0427]
---
# 0585 · Components listed by what they are, not by who decides

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0592](0592-components-say-where-they-are-relevant.md), [0874](0874-components-with-no-workspace-open-and-podman-off-until-wanted.md), [1007](1007-a-components-settings-on-its-page.md) and [1009](1009-components-settings-by-topic.md).
<!-- /made -->

Revises how Settings › Components is laid out: [0201](0201-settings-the-hosts-the-workspaces-and-yours.md) step 1b (a
tab for each tier: Host, Workspace, You), [0104](0104-components-a-tab-for-each-kind.md) and
[0095](0095-components-in-one-table.md) (kinds as sections of one table), and
[0427](0427-run-kits-kinds-become-brokers-points.md)'s grouping of the host's features by where each is switched. Who
decides each thing (0201) is unchanged: only where it is said.

**Status: built (steps 1 to 4).** *Since [0592](0592-components-say-where-they-are-relevant.md) (when its step 3 is
built):* the list is in parts by level (For you, the workspace's, this device) in place of the filter, each feature
being at one level. *Since [0667](0667-library-sources-listed-with-the-library.md):* a feature people reach only
through another (its manifest's `listedWith`) has no row of its own, its parts listed with that one: Zotero and the CSL
JSON file under the Library, Reference libraries (now *Library sources*) on the Library's page.

> Asked for by the owner (2026-12-09): *"The components section is still really unruly. There's a huge amount of
> content there, and the relevance of all of it is just not clear. It tells me I have 61 components, but nowhere is
> that list coherently visible. Some sections have long lists, some sections have settings. It's not clear what is
> where or why. […] There are different levels of configuration (host/workspace/user), and there are different levels
> of permission, but I just want my users to have a coherent view of everything that's going on."* Then, shown the
> proposal below: *"Write the decision record and build step 1"*; then *"Merge it and go on to step 2"*; then *"Merge
> it and go on to step 3"*; then *"Merge it and go on to step 4"*.

## What was wrong

Seen in the owner's own app (one workspace, the standard components):

- **Sorted by an administrator's question.** The tabs answer *what does the host decide, what does the workspace
  decide, what do you decide*. A writer asks *what is this, is it working for me, and where do I change it*. One
  component's answer was spread over up to four places: Read aloud's voice Kokoro had its download in the Host tab, its
  switch in You, the feature it serves switched in Workspace, and its settings in a subpanel.
- **A count no list shows.** "61 available" was 7 formats + 2 blocks + 34 features for a workspace + 10 for each
  person + 8 for each device. Mermaid and DAGitty were each counted twice, as a block and as the feature that brings it.
- **Settings in five forms.** Drawn in the list (Document details' statuses, fields and keyword colours; Links' Pandoc
  filter); behind a link to a subpanel (Typing ›, Personal backup ›); credential rows (Zotero, reMarkable, ElevenLabs);
  switches in a table's header (whether code runs, and where); and a device's features in Settings › Host, with the rest
  of running code under Host › Advanced.
- **Notes repeated until nothing stands out.** *Switched on for each person, in the You tab* ten times; *On for you in
  every workspace, and with none open* ten times; *Switched on for each device, in Settings › Host* eight times; while
  the one thing wrong (Podman not started) was said twice as a raw error.
- **What nobody turns off listed beside what one might.** Editor, Sidebar and File tree beside Graph and Read aloud.

## Decided

The list is of the things a writer recognises, one row each; the levels are properties of a row, not the tabs one
browses.

1. **One row per thing, its parts folded into it.** What only serves another component is shown with it, not as a row
   of its own among the rest: a feature's block renderers in the feature's row; a source, voice, import plan, kind of
   annotation or kind of device under the feature it plugs into (see [Step 1](#step-1-parts-folded-into-what-they-serve));
   a format's editor and downloads in the format's row (as already); a feature's languages, environments, renderers and
   tools in its row (as 0427 §6 already did).
2. **A page for each component, with everything about it.** What it is, what it adds to and needs; how it stands
   (working, waiting for something, refused); where it is on, one level under another (this workspace, you, this
   device), each with its switch; its settings at each level and its credentials; its downloads. It takes the place of
   the subpanels and of settings drawn in the list.
3. **One way to say a permission.** A level the person may not change is still shown, its switch disabled, with who
   decides it (*Set by the workspace's admins*, *Set by this computer's owner*): never hidden, never a dash, never a
   trip to another tab.
4. **The tiers become a filter.** *Show: All · Needs attention · What this workspace decides · What you decide · This
   device*. The host's owner still gets the host's view; what is the host's alone (the space its downloads take,
   components from elsewhere) goes in a card at the foot of the list.
5. **A count the list shows.** The section says how many are on and how many need attention, and the list shows those
   rows.
6. **Grouped by what each does for the writer** (writing, organising, research, code and rendering, reading aloud,
   bringing in and sending out, devices and sync, the system), with the core's own (Editor, Sidebar, File tree…)
   together and folded at the foot. A component says its group in its manifest (`category`, from a fixed list), so
   others' components land in one; one that says none is under *Other*.

All of this stays in the Components section: no section is added, and nothing leaves it. Settings › Host keeps its
*This device* card; a device's feature's page shows the same switch, and leads there for its settings for the device.

## Steps

1. **Parts folded into what they serve** (built, below).
2. **A page for each component** (2), replacing the subpanels and the settings drawn in the list, with one way to say a
   permission (3) (built, below).
3. **Status lines, *Needs attention*, the filter in place of the tabs, and the count** (4, 5) (built, below).
4. **`category` in the manifest** (6): the manifest schema and the kits' compatibility check (0434) (built, below).

### Step 1: parts folded into what they serve

**What is a part.** A feature is a part of another when that other is the one feature it is nothing without: its
`requires` (0146, from its manifest's points as the host reads them, 0403) names exactly one feature here other than the
editor. The editor is left out as the shell is: drawing in the editor (`editor.*`, 0423) is where a feature shows, not
what it belongs to, as nearly every feature does. So, among Kuraa's own:

| Part | Folded under | By the point it requires |
| --- | --- | --- |
| Zotero, CSL JSON file | Reference libraries | `references.sources` |
| Kokoro, Cloud voices | Read aloud | `read-aloud.voices` |
| Notion import, Obsidian import | Import | `import.plans` |
| Comments, Coding | Annotations | `annotations.kinds` (and `editor.plugins`, left out) |
| reMarkable | Devices | `devices.kinds` |

Composition mode, Find and replace, Links and Header art require only the editor among features, and stay rows of their
own. A part of a part is folded under the first that is not one. A part whose feature is not listed where it is (another
tier's, or not on this host) stays a row of its own.

**What it changes.**

- A part is listed straight after the feature it serves, set in, with its own switch and notes as before. *Adds to* no
  longer names the feature it is shown under.
- A block renderer brought by a feature (Mermaid's, DAGitty's) is said in that feature's row (*Draws \`\`\`mermaid
  blocks*), in every tier. Only those no feature brings (the shell's; a component of blocks alone, as `acme.shout` in the
  tests) are left under Blocks, which is not shown when there are none. `blockDrawings.ts` keeps which component gave each
  renderer; one the shell carries for a component (the web app's Mermaid and DAGitty) names it
  (`blocks: [{ renderer, component }]`), a bare renderer still being the shell's own.
- The Host tab no longer heads its features by where each is switched (*For a workspace*, *For each person*, *For each
  device*): a part is listed with its feature, whatever its scope, and each row says where it is switched, as it did.
- The count beside Components counts the rows not folded into another (a block or a part counts with what it serves):
  in the owner's app, 50 where it said 61.

### Step 2: a page for each component

**Opened from its name.** A component's name in the list (a feature's or a format's, in every tier) is a button that
opens its page in place of the list (`ComponentPage.vue`, drawn from what `SettingsComponents` says of it); *‹
Components* goes back to the list where it was left. A place that opens Settings at a component (0183: Header art's
picker, References' *Add your key*, the Library's link, a backup that failed) opens its page; back from one opened so is
the tab that decides about it (yours, for one with keys of yours and no settings for the workspace).

**What it shows**, each part only where there is something to say:

- What it is: its description; *Part of* the feature it serves and *With it* its parts, each opening that one's page;
  what it draws (its blocks), its files (a format's), what it gives to running code; what it needs, adds to and what
  adds to it (0146, moved here from the row's (?), the feature it is part of and its parts not named again).
- What keeps it from working: what it waits for, a version this page does not serve, what is passed over, what this
  device lacks, what the shell refused, an environment not available.
- **Where it is on**: each level it is switched at, one under another, with its switch: a workspace's feature, the open
  workspace (*everyone in it*) and you (*shown*, on this browser or your devices); a person's, you, in every workspace; a
  device's, this device (the same choice as Settings › Host's); a format's, formatting as you type. A level this person
  may not change is still shown, its switch disabled, with why: *Set by whoever may change “Field notes”'s settings*;
  *Shown or hidden for you once it is on for “Field notes”*; the only editor; what this device lacks; no workspace open.
  A format says nothing switches it (0201: every one the host has is on).
- **Settings**: its panels for the workspace and for you (`shell.settings`, the subpanels' and those drawn in the list,
  inline or not: Document details' fields, Links' filter, Running code's packages), each saying for whom; while it is
  off, that any it has show once it is on. A device's settings for the device are not drawn here but in Settings › Host,
  as before, the page saying so with a way there: a panel mounted twice would show its controls twice.
- **Your keys**: each credential of its own, the row Settings has for every one (0298).
- **On this computer**: its downloads, with Download and Remove (0427 §6).

**The list keeps** each row's switch, notes and downloads, how each key of yours stands (*Not added yet.*, in You), and
what keeps it from working; it no longer has links to subpanels, keys' links, settings drawn under a row, or (?)s
saying what a feature needs or adds to. The kind's switches in the Host tab (whether code runs, and where) stay at the
head of its features until step 3 (which moves them to Running code's page).

### Step 3: the filter, how each stands, and the count

**The filter.** The tabs Host, Workspace and You give way to *Show*: **All** (where Settings opens, for anyone, and
where it goes back to from a page opened from another place), **Needs attention** (only while something does, with how
many), **This workspace decides**, **You decide**, **This device** (only where a device's feature is listed). The words
are the filter's, not the tiers': the levels are a row's (2), and the filter only narrows the list. The one chosen last
is kept while the window is open, as the tier was.

- **All** lists every component the host has. Each feature's row says how it stands for this person, under its name: *On
  for “Field notes”* or *Off for “Field notes”* (with *· hidden for you* where you hid it), *On for you* or *Off for
  you*, *On for this device*, *Off for this device* or *Not used on this device*; a format, *On wherever this host has
  it*. It has one switch, where it is switched: the workspace's for a workspace's feature (disabled, saying who decides,
  for whoever may not change its settings), yours for a person's, this device's for a device's (the same choice as
  Settings › Host's). Every other level is on its page.
- **This workspace decides** and **You decide** are the old Workspace and You tabs (their columns, the *n of m on*,
  Default or This device). **This device** lists the device's features with their switch, their settings for the
  device staying in Settings › Host.
- **Needs attention** lists the features that keep from working here and that someone can see to: one wanted on (by
  the workspace, or chosen for you or this device) that waits for a feature it needs; one written for another version
  of the page; one the shell refused something of; one whose environment is on but not available (Podman not
  started); and those the workspace has on that this host lacks. Each says why, in its row, as All does. Not counted:
  what this device lacks (a browser has no menu bar: that is the device's, not a fault), a key not added yet (its row
  and page say so), what is passed over (a contribution to a point nobody here offers).

**Off the rows, onto pages.** What the Host tab said in a row and nobody switches there goes to the component's page:
what it gives to running code (*Runs R code*, *Where code runs: In a Podman container*, *Renders documents: Pandoc*) and
its downloads (Download, Remove); *Switched on for each device, in Settings › Host* goes, as the row's state says it.
Whether code runs, and where (the host owner's switches, and *Downloading tools is off*) are on **Running code**'s
page, under *On this computer*; *No environment is loaded* is said there among what keeps it from working. Downloads
that no component here gives are at the foot of All; components from elsewhere (0196) are under All, below the list,
for the host's owner.

**The count.** Beside Components in Settings' list, and at the head of the list: *32 on · 2 need attention*. On, for
this person: every format the host has, each block no feature brings, and the features on for them (the workspace's on
for it and not hidden, a person's or a device's as chosen, each whose host says it is on), a part counted with what it
serves. It replaces *n available · This computer | Workspace | You*, which counted what could be switched at the
highest level the person switches at: a number no list showed.

### Step 4: grouped by what each does

**In the manifest.** A component that brings a feature may say what it does for the writer, its manifest's `category`,
one of a fixed list (`FEATURE_CATEGORIES`, in feature-kit beside `FeatureScope`): `writing`, `organising`, `research`,
`code`, `reading-aloud`, `in-and-out`, `devices`, `system`. A fixed list, not a free word, so that every component,
Kuraa's own or another's, lands in a group people know, and none makes a group of one. The host checks it as it checks
`scope` (one not on the list refused, saying the list; one in a manifest that brings no feature refused), passes it on
in the feature's status (`FeatureStatus.category`, absent where none is said) and in a hub's list of its features, and
the authors' JSON Schema says it. Optional: an older component, and a host that does not know the field, go on as
before (the manifest is read loosely). Adding it is compatible: the kits' declarations still fit the last release's.

**Kuraa's own**, each in its manifest:

| Group | Its features |
| --- | --- |
| Writing (`writing`) | Composition mode, Find and replace, Word counts, Templates, Header art, Outline, One text |
| Organising (`organising`) | Corkboard and outline, Document sets, Document details, Inspector, Links, Graph, Documents in documents, History, Search, Quick open |
| Research (`research`) | Reference libraries (with Zotero, CSL JSON file), Library, Annotations (with Comments, Coding), Kuraa Khaani |
| Code and rendering (`code`) | Running code, R, Podman, Pandoc, TinyTeX, Mermaid, DAGitty, Preview |
| Reading aloud (`reading-aloud`) | Read aloud (with Kokoro, Cloud voices) |
| Bringing in and sending out (`in-and-out`) | Import (with Notion import, Obsidian import), Export, Publish |
| Devices and copies (`devices`) | Devices (with reMarkable), Personal backup |
| The app itself (`system`) | Editor, Sidebar, File tree, System menu bar, System pop-up menus, Haptics, System notifications, Theme editor |

The example feature (Marks) says none, and is listed under **Other**. *Devices and sync* (6) is called *Devices and
copies*: what is in it is other devices and the copies kept of your work, while sync is the core's, not a component's.

**In the list.** Under Features, in every filter, the rows are grouped under a heading each (where there is more than
one group), in the list's order, Other before the app's own, which are last. A part is in the group of the feature it
is listed with, whatever its own manifest says. Under *All* each heading folds its group, and the app's own is folded at
first (opened, it stays open while Settings is): what nobody need turn off is not in the way, and is a click away.
Under the other filters nothing is folded: *This workspace decides* is where the editor and the sidebar are turned off.
Formats and blocks are not grouped: they are kinds of their own, short lists, before the features.

### Afterwards: messages name the page

Asked for by the owner (*"Fix the Settings › Components › You messages"*): what other components say sent people to
*Settings › Components › You*, a tab that is gone. Each now names the page of the component it is about, as a
component's name in the list opens it: a missing key or library, *Settings › Components › Reference libraries* (and a
source's own, *› Zotero*); a cloud voice's key, *› Cloud voices*; Unsplash's, *› Header art*; a backup's token, *›
Personal backup*; pairing a device, or changing it from Kuraa, *› Devices* (whose panel leads on to its provider's
page, where it is paired). Where no one component is meant, Settings › Components with the filter: the host's refusal
to switch a person's feature for a workspace says *in Settings › Components, under For you* (the filter's words since,
below); read aloud's word for any voice source with no key says to add it on the page of the component its voices come
with.

### Afterwards: what was left open, settled

Asked to decide (*"do what you think is best for now"*):

- **The filter's words** are the rows': *All · Needs attention · For this workspace · For you · For this device*. Each
  row says how it stands in those words (*On for “Field notes”*, *On for you*, *On for this device*), so a filter
  names what its rows are on for, where *This workspace decides* and *You decide* named who decides, the tiers'
  question again. The levels on a component's page keep theirs (*“Field notes”*, *You*, *This device*, *Formatting*,
  each with for whom beneath), which say the same.
- **The device's features for running code are not folded under Running code.** Pandoc and TinyTeX serve Preview and
  Export, not Running code; and none of the four requires it, so folding them would be a case beside the rule for parts
  (step 1), for a grouping step 4's *Code and rendering* already gives.
- **Annotations stays a feature**, its parts beneath it: it is switched (Comments and Coding are nothing without it),
  so a heading in its place would hide a switch; set in beneath it, its parts already read as its group.

## Not decided

Nothing, for now.

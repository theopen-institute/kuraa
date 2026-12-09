# 0585 · Components listed by what they are, not by who decides

Revises how Settings › Components is laid out: [0201](0201-settings-the-hosts-the-workspaces-and-yours.md) step 1b (a
tab for each tier: Host, Workspace, You), [0104](0104-components-a-tab-for-each-kind.md) and
[0095](0095-components-in-one-table.md) (kinds as sections of one table), and
[0427](0427-run-kits-kinds-become-brokers-points.md)'s grouping of the host's features by where each is switched. Who
decides each thing (0201) is unchanged: only where it is said.

**Status: going ahead; steps 1 and 2 built.**

> Asked for by the owner (2026-12-09): *"The components section is still really unruly. There's a huge amount of
> content there, and the relevance of all of it is just not clear. It tells me I have 61 components, but nowhere is
> that list coherently visible. Some sections have long lists, some sections have settings. It's not clear what is
> where or why. […] There are different levels of configuration (host/workspace/user), and there are different levels
> of permission, but I just want my users to have a coherent view of everything that's going on."* Then, shown the
> proposal below: *"Write the decision record and build step 1"*; then *"Merge it and go on to step 2"*.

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
3. **Status lines, *Needs attention*, the filter in place of the tabs, and the count** (4, 5).
4. **`category` in the manifest** (6): the manifest schema and the kits' compatibility check (0434); until then the
   rows are in the order the host lists them.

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
head of its features until step 3.

## Not decided

- Whether the device's features for running code (R, Podman, Pandoc, TinyTeX), which require the core's points
  (`kuraa.run.*`) and so no feature, should be shown with Running code; step 4's group may be enough.
- Whether Annotations, which a writer never meets but through Comments and Coding, should be shown as their group
  rather than as a feature.
- The words of the levels on a component's page, and of the filter.

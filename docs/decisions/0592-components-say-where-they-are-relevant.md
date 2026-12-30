---
status: done
area: components
changes: [0417, 0585]
---
# 0592 · Components say where they are relevant, and to whom

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0614](0614-components-in-tabs-by-level.md), [0657](0657-a-persons-feature-set-otherwise-on-its-page.md) and [1096](1096-a-service-asked-for-as-components-change.md).
<!-- /made -->

Revises what a feature's `scope` means ([0417](0417-feature-5-shell-and-surfaces.md) §10) and which of Kuraa's own
features is a workspace's, and so how Settings › Components is laid out
([0585](0585-components-listed-by-what-they-are.md)). Who may change a workspace's settings
([0201](0201-settings-the-hosts-the-workspaces-and-yours.md)) is unchanged.

**Status: built** (the contract; the levels moved; Settings › Components by level; the wiki).

> Asked for by the owner (2026-12-10): *"Components are still kind of a mess. I think the underlying reason is that the
> semantics are wrong. Components themselves may need to declare where they are relevant and to whom. For example,
> many things are listed as workspace settings that are, in fact, not. For example, why is composition mode a
> workspace setting? Or corkboard and outline? The vast majority of components are really user-level. The only ones
> that should be treated as workspace settings are the ones that change how the workspace is organized (similar to how
> device settings are only for things that interface with hardware or environment). This also means that relatively
> few settings will have settings at multiple levels. Let's organize this whole components section in a more coherent
> way, one linked to how users actually want to be able to access and understand it."* Then, shown the proposal below:
> *"Write the decision record and build step 1"*.

## What was wrong

0585 laid the list out by what each component is, but kept where each is switched, and that was wrong for most of
them. A manifest that said no `scope` was a workspace's, and 34 of Kuraa's 50 features said none: Composition mode,
Find and replace, Outline and Quick open were switched by a workspace's admins for everyone in it, and each person
could only hide them. The reason was the contract, not a choice: a person's feature could have no host part for a
workspace (0417 §10), and nearly every tool has one (Corkboard reads a folder's cards, Word counts the history, Search
the files), so they were left a workspace's. So:

- **The workspace's choices were mostly not the workspace's.** Whether I write in composition mode is no business of
  the workspace's admins, and nothing about it reaches anyone else.
- **Two switches where one would do.** Each such feature had the workspace's switch and a person's *hide*, so its page
  said two things, and the list a third (*On for “Field notes” · hidden for you*).
- **What does belong to the workspace was lost among them.** The fields a workspace's documents carry, how they link,
  its codebook: these are how a workspace is organised, and they were one row among 34.
- **An outside component that said nothing changed the workspace for everyone**, where most components are one
  person's tools.

## Decided

**A component says where it is relevant, and to whom**, its manifest's `scope`, by one question: *if it is on for me
and off for you, is your copy of the workspace wrong or incomplete?*

- **This workspace** (`"workspace"`), where it is: it changes how the workspace is organised, or what its documents
  hold for everyone. Everyone in the workspace has it or nobody does; whoever may change the workspace's settings
  switches it, and everyone else sees its switch disabled, with who sets it (0585 §3).
- **You** (`"person"`), where nobody else would notice: a way of seeing or working with what is there. Each person
  switches it for themselves, in every workspace and with none open, and may set it differently on one device (0486).
- **This device** (`"device"`), as before: what works with the device's hardware or system.

Each feature has **one switch, at its one level**. A person no longer hides a workspace's feature: one that is a
person's is switched off, and one that is the workspace's is how its documents are organised (its panels can still be
closed, as any). **Settings at more than one level are the exception**: a person's feature keeps settings for a
workspace only where what it does keeps to something of the workspace's (Running code's packages, so its documents
render the same for everyone).

**A manifest that says no scope is a person's**, the reading that changes nothing for anyone else, unless its host
half keeps a room or companions, which a workspace shares (so an older component that kept them is read as before).
Kuraa's own each say theirs.

### Kuraa's own

| Level | Features |
| --- | --- |
| **This workspace** | Document details (the fields, statuses and labels its documents carry); Shapes; Document sets; Documents in documents; Links (a link names its document by an id in its header: without the feature it is dead); Annotations, with Comments and Coding (kept beside its documents, with its codebook); Kuraa Khaani; Templates (which of its folders are templates); Publish (served by its servers); and the Editor (editing together is a room the workspace keeps: see step 2) |
| **You** | Composition mode, Find and replace, Word counts, Outline, One text, Header art, Corkboard and outline, Inspector, Graph, History, Search, Quick open, the Library and Reference libraries (as now), Read aloud and its voices (as now), Running code (its packages the workspace's), Preview, Export, Import, Devices, Personal backup (as now), Mermaid and DAGitty (as now), the theme editor (as now); and the app's own (Sidebar, File tree), folded |
| **This device** | As now: the menu bar, pop-up menus, notifications, haptics, R, Podman, Pandoc, TinyTeX |

### Settings › Components

The levels become the list's parts, in place of 0585's filter (each feature being at one level, its level is part of
what it is): **For you**, grouped by what each does (0585 §6), the app's own folded at the foot; **How “Field notes”
is organised**, for everyone in it, set by its admins; **This device**; **Document formats**. *Needs attention* stays,
as the count at the head (0585 §5), and each component keeps its page (0585 §2), shorter. Nothing leaves the
Components section.

## Steps

1. **The contract** (built, below).
2. **The levels moved**: Kuraa's own features as the table says, and the page following (a person's feature's switch
   and its settings for the workspace, on its page); what was said before carried over: a feature you hid, off for
   you; a workspace's `on` for a feature now a person's, no longer read; *hidden for you* gone (built, below).
3. **Settings › Components laid out by level**, as above, the filter gone (built, below).
4. **The wiki**: *Using Kuraa*'s pages on Settings and on each feature, where they say who switches it (built, below).

### Step 1: the contract

- **What a person's feature may have.** A part for the open workspace (`workspace`: what it reads of it, its routes)
  as well as one for the person; never a `room` or `companions`, what everyone in a workspace shares. A device's is
  as before. `scopeProblem` says so as the host starts and as a component is loaded, so `kuraa-component check` does
  too. The host runs a person's feature's workspace part wherever it has the feature (and what it requires): it cannot
  tell whose switch is on, a person's choices being kept by their browser where their hub keeps none of theirs (0417
  §10); the page shows it only to whoever has it on.
- **Where none is said**: `scopeOf` reads a manifest's `scope`; where it says none, a person's, unless its host half
  keeps a room or companions; a host half given with no manifest at all (a test's) a workspace's, as before.
- **A person's feature's settings for a workspace**: its entry in `.kuraa/features.json`, without `on`, read, given its
  parts and sent in its status, as a workspace's are; changed through the same route by whoever may change that file.
  Its switch there is still refused (409), and an `on` written for it before is dropped as its settings are saved.
- **Kuraa's own say theirs**: the 34 that said none say `"scope": "workspace"` for now, so this step moves nothing;
  step 2 changes them. The example feature (Marks, kept beside documents) says `"workspace"`; the template for a
  component (Hello) says `"person"`. Test features made by `manifestOf` are a workspace's unless the test says.
- **Said for authors**: the manifest's JSON Schema, `FeatureScope`'s comment, and *Making components* › *Where it is
  on: scope*, which asks the question above.

### Step 2: the levels moved

- **A person's now**, in their manifests: Composition mode, Find and replace, Word counts, Outline, One text, Header
  art, Corkboard and outline, Inspector, Graph, History, Search, Quick open, the Library, Read aloud, Running code,
  Preview, Export, Import (with Notion and Obsidian import), Devices, the Sidebar and the File tree (23). **The
  Editor stays the workspace's**: its host half keeps the room people edit in together, which the rule gives the
  workspace, and nobody switches it anyway. The rest of the table's workspace features already were.
- **One switch each.** The page uses a workspace's feature wherever it is on for the workspace, and a person's or a
  device's as switched (`activeFeatures`, `featureRelations`, which says a feature waits for one switched off for
  you, as it said one hidden). A component's page shows its one level; *For you* lists a person's features alone, each
  with its switch, disabled (*the only editor*) where it is the only one that opens documents; the *shown for you*
  switch, *· hidden for you* and *Off for this workspace: shown for you once it is on there* are gone. **Default or
  This device** (0486) beside *Features* under *For you* is now that of your switches (`personFeatures`), as it was
  of what you hid; the You level says *On for you only, in every workspace*.
- **Carried over**, once the open workspace's host has said how its features stand (`hiddenAsChoices`): each feature
  you hid that is now a person's, switched off for you where you had not switched it; a workspace's no longer hidden;
  your switches and the emptied list kept as your settings are, so your other devices have them too. A workspace's
  `on: false` for a feature now a person's is not read, as step 1 said; nothing is written over in it.
- **With no workspace open**, a person's feature whose host half has a part for the workspace (Corkboard, Search,
  Preview…) is off (`HostFeatures.scoped`): it has nothing to work on, and its routes would answer nothing. One with
  only a page part (Find, Outline, the file tree) runs there as before, harmlessly.
- **Running code's packages** stay the workspace's, on its page, its feature now a person's (step 1's settings for a
  workspace). *Using Kuraa* says who switches what.

### Step 3: Settings › Components by level

- **Parts, not a filter.** 0585's filter (*All*, *For this workspace*, *For you*, *For this device*) is gone, and with
  it each row's line saying how it stands (*On for “Field notes”*, *Off for you*): the part a row is in says whose its
  switch is, and the switch whether it is on. One page lists, in order: **For you**, grouped by what each does, the
  app's own folded at the foot (as *All* folded them), with Default or This device (0486) beside its name; **How
  “Field notes” is organised** (*This workspace* with none open), flat, how many of its features are on beside its
  name, and those it has on that this host lacks; **This device**, where any feature is a device's; **Document
  formats**, each with formatting as you type, and Default or This device beside it; then the blocks no feature
  brings, and the downloads no component gives. Each part has its one column, and a line under its name saying for
  whom it is.
- **Needs attention** is the count at the head (*34 on · 2 need attention*): pressed, only those are listed, as a part
  of their own, each with its switch where it is switched (the one column of every level that is left); pressed again
  (*Show all*), everything. What keeps a feature from working is said in its row wherever it is listed, where before
  *For you* and *For this device* left it out.
- **Components from elsewhere**, its owner's, stays beneath the whole list, not beneath a page or *Needs attention*.

### Step 4: the wiki

*Using Kuraa* says, under Components, which features are yours, the workspace's and the device's, and how Settings ›
Components is laid out (steps 2 and 3, with them); its overview of Settings names the parts; Kuraa Khaani says it is
the workspace's, turned on for everyone by whoever may change its settings; keys are entered on a feature's page.
*Working together* names the two Default or This device menus where they now are; *Running a host* says each person
turns on the features they use, and each workspace those that organise it; *Making components* says the scope a
manifest leaves unsaid (step 1) and that only a person's features are grouped by `category`.

### Templates and Publish stay the workspace's

Left open at first (each could have been a person's, using folders and servers the workspace already has); the owner
decided (2026-12-10) that both belong to the workspace: which of its folders are templates, and where its pages are
served, are how it is organised, the same for everyone in it. Nothing changes: they were put there in step 1.

## Not decided

- **A person's feature's workspace part runs for everyone**, whether or not they have it on. Started the first time a
  page that has it on asks for it, it would cost nothing for those who do not; not done, as Kuraa's own are cheap to
  run and nearly all were on by default for every workspace before. *Decided against: Kuraa's own are cheap to run.*

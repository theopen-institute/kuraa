---
status: done
area: components
---
# 0418 · How Kuraa is built: the core's fundamentals, its hooks, the shell and its surfaces

**Status: decided (2026-12-05).** The owner, of its six questions and 0417's: *"Yes to all twelve."* Built by 0417 and the records after it. The model that component work builds to from here.
[0417](0417-feature-5-shell-and-surfaces.md), feature 5.0, is its first build. It builds on:

- [0087](0087-navigation-is-made-of-components.md): navigation made of components;
- [0146](0146-components-own-extension-points.md): components' own extension points;
- [0403](0403-one-manifest-versioned-points.md): one manifest, versioned points.

It decides no member of any contract; the records that build it do.

The owner, after the first draft of 0417 and two questions about it (whether "feature" is too broad, and whether the
sidebar and editor should be components that define what plugs into them):

> "Let's work on this a bit more broadly.
>
> The core handles fundamentals. Fundamentals are components of the app that aren't up for negotiation. That
> includes, for example, the basic data structure of a workspace, the persistence layer provided by git, the
> interactivity over data provided by yjs, etc. Other things too, probably. Exactly what goes into core is evolving,
> but they're fundamentals that are available to everyone.
>
> The core should provide hooks that compnents can attach to, either providing or receiving data and behavior.
>
> One fundamental component of the core is the shell. The shell is the interface of the app available to direct user
> interaction. Some elements of teh shell may be defined directly, others may be defined by components. This gives us
> flexibility. It's quicker and easier to hardcode certain features into the application, but defining them as a
> component contract is more flexible.
>
> One kind of component contract the shell should define is surfaces. Surfaces are permanent (the sidebar, the editor
> window) or transient (the command palette, etc.) components of the shell available to user or interaction. As much
> as possible, the shell should allow surface components to define their own behavior: how they appear, when they
> appear, what they do. Additionally, these surface components might define their own interfaces that accept
> subcomponents. The Remarkable component, for example, might instruct the tree how to display its documents. The
> Annotations component might display an editor surface about how to display annotations.
>
> The relationship between the editor window and formats will also need to be clarified. Some components might
> directly relate to particular formats, such as code blocks used in markdown editors.
>
> Is this coherent? Can we work with this?"

Then, of how a personal backup would fit, and of the answers to both: *"Great. I really like this. How do we
implement it?"* And, offered this record and 0417 reworked on it first: *"yes, let's start"*.

## Why

Each contract so far has grown from its first use. The result:

- **A feature reaches into everything.** It has one point at 4.21, a page context of 49 members, and 11 host halves
  that are only a name (0417's census).
- **The sidebar is a component, but the views in it plug into the core.**
- **The editor is the core's,** and so is everything around it.
- **Six components already offer points of their own.** Nothing says when a thing should be a point, a service or a
  component, or what the core must keep.

So each new kind of component has been designed on its own. This record is the rule they are designed by.

## The model

### 1. The core holds the fundamentals

**A fundamental is something two devices or two components must agree on for a workspace to work.** The core holds
it, it is on everywhere, and no component replaces it.

What the core holds as fundamentals today:

| Fundamental | Where |
|---|---|
| A workspace's structure: its files, their headers, companions, kept files, order | host: `files`, `order`, `kept-files`, `featureFiles`, and `workspace-files`, the narrow port its readers take ([0632](0632-the-workspaces-files-a-port-of-their-own.md)); kernel (its entry: what two devices must agree on, [0630](0630-the-kernels-entry-what-two-devices-agree-on.md)) |
| Persistence in git: history, commits, merging, what comes in judged | host: `git`, `repository`, `merging`, `committer`, `quarantine`, `history`; libgit2 |
| Live editing over Yjs: rooms, documents edited together | host: `hub`, rooms; session (engine-neutral, 0627), and ProseMirror's binding to it, session-prosemirror |
| People, keys and permissions: who someone is, what the policy lets them change | host: `keys`, `devicePeople`, the gate (0099, 0112) |
| Devices and sync between them: peers, servers, seats | host: `peers/`; server (a server's start, recovery and sweep its own, through the hub's `ServerRole`: [0633](0633-the-servers-own-code-out-of-the-hub.md)) |
| The file types a workspace holds (§7) | formats' registry, of the types the program starting the host gives it (Kuraa's, `@kuraa-writer/formats`, given by each program, none the host's own: [0634](0634-the-host-without-kuraas-own-formats.md)); a file cleaned before it is kept by its type's `clean` (an image's details, the image format's: 0630) |
| The registry of hooks: points, services, events, and their versions (§2) | host: `components`, `host-halves`; the kits' tables |
| Credentials and settings: a person's and a device's, never a workspace's | host: `credentials` |
| What the device offers: the platform's services (0369) | apps; feature-kit's `platform`; the desktop's policy (its update hold, people's windows) its host's, the shell showing it ([0631](0631-the-shells-leftovers-the-desktops-policy-and-its-bridge.md)) |
| The shell (§4) | client |

The core may also hold **built-in elements** that are not fundamentals, because building them in was quicker. They
follow §3. Today these are:

- the services in the core: the workspace's search index, renders, downloads (a service of their own, out of the
  runner: [0625](0625-downloads-a-service-of-their-own.md)), linked documents, publications, references;
- what works across the person's workspaces on a device: moves between them and imports from one another (`across.ts`,
  on the hub's `kuraa.workspaces`, which person parts are given: [0629](0629-the-persons-workspaces-a-service.md));
  the system's search, once the hub's, is a component of its own over it (system-search, 0629);
- most of the shell.

What is a fundamental changes by record: one that moves something into the core or out of it says so.

### 2. Hooks, in both directions

The core offers hooks that components attach to, to give data and behaviour or to receive them. There are three
kinds, and nothing else:

- **Points**, which components contribute to: a view to the sidebar, a destination for history, a section to the
  inspector. Giving.
- **Services**, which components call: the git copying, the credential store, a reference library. Asking.
- **Events**, which components listen to: a commit made, a file changed, the device online again. Receiving.

Every hook rests on the same base:

- **Versioned** by 0403's rule (`major.minor`).
- **Declared once, in a contract module**: the kits for the core's, a component's `/contract` entry for a
  component's (0146).
- **Named in the manifest** of a component that uses it.
- **Gated by `may`** where it writes.

A component offers hooks of the same three kinds as the core, on the same registry.

### 3. Built in, or a component

An element of the core that is not a fundamental, whether of the shell or of the core's services, may be built in or
made a component.

- **Building it in is quicker. Making it a component is more flexible.**
- **A built-in element still offers its hooks under its own name**, declared and versioned as a component's would be.
  So building in locks nothing: when the element moves out into a component, nothing that plugs into it changes.
- **An element moves out when a second one is wanted, or when someone must be able to replace it.**

The editor is the first case. Its points are named as the editor's in 0417, and its code moves later.

### 4. The shell

The shell is the core's interface for direct interaction: what the person sees and works with. It is a fundamental,
and it is kept thin: some of it built in, some of it components (§3).

**What the shell keeps for itself: the frame.** These must be the same for everything in it:

- **Regions**: navigation, the main area's panes and tabs, the side column.
- **One layer** for what comes and goes.
- **Focus**: where it goes when something opens, and where it returns when it closes.
- **Layering**: which transient surface is on top, and Escape closing it.
- **One keyboard map**: surfaces declare their keys, and the shell resolves clashes.
- **Small screens**: a surface says what its narrow form is (a drawer, a sheet), and the shell decides when to use it.
- **Accessibility**: roles, labels, order.
- **The window's primitives**: menus (the System's where it has them), popovers, dialogs, choosing.

The shell also keeps commands and the menu bar, and Settings. Every surface's contributions use them.

### 5. Surfaces

**A surface is whatever the shell places: in a region, or in the layer.**

- A **permanent** surface stays in a region: the sidebar, the editor in a tab, the inspector in the side column.
- A **transient** surface comes and goes in the layer: quick open and its commands, find's bar, a dialog.

The surface defines everything inside the frame:

- **how it looks;**
- **when it appears**: its keys, its command, the event it opens on;
- **what it does.**

A surface may offer points of its own, for what other components place inside it. **What a surface places inside
itself is a contribution to its points**: the file tree's rows, the editor's marks, the inspector's sections.
Surfaces nest: the inspector is a surface in the side column, and it offers sections.

**A point may be offered by any surface that keeps to it.** A point is declared once, in a contract module, and
another surface may offer it too. A second sidebar can carry the same views, and a contributor is not tied to one
implementation.

### 6. Data before display

**By default, a component gives the core facts, and surfaces decide how to show them.** A component contributes to a
particular surface only for display that is that surface's own.

- **reMarkable's documents** are reMarkable's, with their sync state and icon. It gives these to the core as facts
  about those files. The file tree, a Devices page, a phone's layout and a second sidebar all show them, and none of
  them needs reMarkable to know it exists.
- **How annotations are drawn in a document** is the editor's own display. So annotations contribute to the editor's
  points. Their data (where each is, who wrote it, its replies) still goes through the core, so a PDF's view or a
  panel can show it too.
- **A backup's state** (up to date, behind, failing and why) is a fact about the workspace's sync. The shell shows it
  wherever sync is shown, today the warning triangle (0377).

### 7. Formats and the editor

- **A format is what a kind of file is**: how it is stored, its structure, how it converts to others (Pandoc's model),
  and its text for search. It is a hook into the workspace's structure (§1).
- **The editor is a surface that edits text documents.**
  - It asks a document's format for its structure, its editor module (editor-kit's `kuraa.format`).
  - There is one editor for every text format, so editing together, comments, marks and find work alike in all.
- **A format may bring its own surface** where the shared editor doesn't fit: the PDF's and the image's views today,
  a spreadsheet or a drawing later.
- **Which surface opens a file is a shell slot.** A tab shows a surface: the editor or a format's own view for a file,
  a folder view for a folder, a page for a page.
- **A component tied to a format** often contributes to both the format and the editor. A code block, or Mermaid's
  drawing of one:
  - tells the **format** what it *is*: its node, how it is stored and converted, what of it search reads;
  - tells the **editor** how it *looks*, and what it does while it is worked on.

  So meaning goes to the format, and appearance goes to the editor.

Format 4.0's record builds this. It covers today's DocumentType semantics, one header, and `toPandoc`, from the review
of 4 December.

### 8. Background work and scope

- **Not everything is on screen.** A component's background part attaches to the core's hooks as its screen part
  does: indexing, syncing, talking to an outside service. It needs a surface only to show what it does, and often
  gives facts instead (§6).
- **A component is switched on for a place**: a workspace (the default), a person (on for them in every workspace), or
  a device (on for this device).
- **Credentials and settings follow the same three.** They are a person's or a device's, never a workspace's data.

### 9. The run components' kinds: brokers and providers

The run components' kinds (syncs, voices, devices, references, engines) become **points of whoever uses them**.

- **The core's**, where the user is a fundamental: a sync is a destination for the workspace's history.
- **A feature's**, where the user is a feature: voices are read-aloud's, devices are the Devices feature's.

This is the owner's answer of 5 December (services as consumer features' points), with the core as one consumer.

**Brokers, providers and consumers** (the owner's words, 6 December). Such a point is a **provider contract**, and these
are the names for the three sides of it:

- **A provider** is a component that does one job interchangeably with others, by contributing to a provider contract.
  Zotero is a references provider.
- **A broker** owns the provider contract. It gathers the providers, holds what they share (merging, choosing, caching,
  citation styles), and offers one **service** for the rest. References is a broker, and so is read aloud for voices.
- **A consumer** calls the broker's service and never sees a provider. The Library view and the editor's @ are
  consumers of references. The sidebar is not one: it draws the Library view, as it draws every view the shell gives it.
- **The core can be a broker**, where the job is a fundamental: syncs, as a sync is a destination for the workspace's
  history.

**The roles are relations, not sorts of component** (the owner, 6 December). A component has a role only towards
another, and one component has several at once: References is a broker towards Zotero, offers its service to the
Library view, and is a consumer of the core's credentials. It would be a provider too, in another relation, if it
contributed to someone else's provider contract (sources of results for the workspace's search, say). "Provider" is
kept for that one relation, contributing to a provider contract, and not used for whatever offers a service.

A broker is a component like any other: it reaches files, the network and settings through the core's hooks, as its
providers do. **Whether a job has a broker is decided case by case**: one where several components could do it
interchangeably, and those who use it should not care which is on; the core called directly where there is one way of
doing it, or the job is the core's.

## Worked examples

**Personal backup** (0115, 0382, 0383).

- **Not a fundamental.** A workspace works without one, and only its owner uses it.
- **What stays in the core**: the copying, git's push and fetch, and how commits coming back are judged: as the
  owner's, by the policy, alike on every device (0025). A backup component can never loosen that.
- **What the component says**: where the history goes, and with which account.
- **Its hooks**:
  - points: the core's "places history is copied to", a Settings panel, and "places to get a workspace from" (so the
    welcome screen can restore from it);
  - services: the core's copying, credentials, the scheduler;
  - events: a commit made, back online, the app closing.
- **Where it is on**: scoped to the person. It follows its owner onto each of their devices, seats and phones, with
  their credentials.
- **On screen**: no surface. The core does the copying, so how the backup stands is a fact the core already holds
  about sync, shown wherever sync is shown (§6).

**reMarkable.**

- Its background part (device-remarkable, contributing to the Devices feature's point) talks to the tablet's cloud.
- It gives the core the tablet's documents as outside files, with their state: facts, as file marks already are.
- Every surface that shows files shows them.
- Its notebooks' pages, drawn and typed on, are the Devices feature's own surface, opened in a tab.

**Annotations and comments.**

- **Data**: a background part keeps the comments, beside the files they are on.
- **In the editor**: contributions to its points draw the marks and the margin.
- **In a PDF**: contributions to the views of shown files draw them on its passages.
- **Elsewhere**: a panel lists them, and menu items act on them.
- **Their own points**: comment kinds, which coding contributes to (`annotations.kinds`).

## The shell today

| Element | Kind | Today |
|---|---|---|
| Window, panes, tabs | frame | built in (`PaneGroup`, `TabStrip`, `layout`) |
| Menus, commands, the menu bar | frame | built in; the System's menus by components (popup-menus, menu-bar) |
| Settings window | frame | built in; its sync section (`SyncsSection`) is the backup's, to move with it |
| Notices, the error banner | frame | built in |
| Welcome, sign-in, the workspace menu without navigation | frame | built in |
| Sidebar | permanent surface | component (0087) |
| The views in it: file tree, search, library, devices | contributions | components, to the core's `views` point (to be the sidebar's) |
| Editor, its source view, a past version | permanent surface | built in (`Editor.vue`, `SourceEditor`, `PastVersion`) |
| The bars above a document: access, link, over and under the title, the formatting bar | the editor's | built in (`AccessBar`, `LinkBar`, `OverTitle`, `UnderTitle`, `FormatBar`) |
| Views of shown files: PDF, image | permanent surface | formats' (format-pdf, format-image) |
| Folder views: corkboard, one text, sets | permanent surface | components |
| Pages: library, devices, search | permanent surface | components |
| Inspector, side panels | permanent surface | components (panels) |
| Quick open and its commands | transient surface | component (a panel placed as a dialog) |
| Find's bar | transient surface | component (over the editor) |
| Dialogs: new file, rename, move, images, files, permissions, invite, release notes, sign out | transient surface | built in |
| Help (⌘/) | transient surface | built in (`HelpSheet`) |

## What follows

1. **[0417](0417-feature-5-shell-and-surfaces.md): feature 5.0.**
   - The hooks' registry used for the core's own hooks.
   - The background part and the screen part reshaped.
   - The shell's frame and the surface contract.
   - Contributions moved to the shell's and the surfaces' points, the editor's named.
   - Data before display for files and sync, slots chosen in Settings, scope, and `may` checked.
   - Fakes and docs.
2. **Format 4.0**: §7 built.
3. **The editor's code moved** out of the client into a component of its own, behind the points it already offers.
4. **The kits published** as `@kuraa-writer/*` (the owner, 5 December).
5. **The run components' kinds** as points of whoever uses them (§9), replacing the separate run 5.0 and service-kit
   majors.

## Decided: the owner's questions

1. **The test for a fundamental** (§1): something two devices or two components must agree on for a workspace to work.
   *Recommended.*
2. **Built in or a component** (§3). A built-in element offers its hooks under its own name, and moves out when a
   second is wanted or someone must replace it. *Recommended.*
3. **The shell keeps the frame** (§4): regions, the layer, focus, keys, small screens, accessibility, the window's
   primitives. Surfaces define everything inside it. *Recommended.*
4. **Data before display** as the default (§6). *Recommended.*
5. **Formats and the editor** (§7): meaning to the format, appearance to the editor; one editor for every text
   format; a format's own surface where it doesn't fit. *Recommended.*
6. **The run components' kinds as points of whoever uses them** (§9), the core among them. *Recommended: it is the
   5 December answer, with syncs the core's.*

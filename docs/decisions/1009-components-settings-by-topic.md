---
status: done
area: interface
changes: [1007, 0064, 0585, 0662]
---
# 1009 · Components' settings by topic, in the Settings sidebar

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1019](1019-documents-open-as-formatted-text-or-source.md), [1027](1027-a-components-settings-on-its-page-too.md), [1086](1086-connections-a-line-each.md), [1113](1113-notifications-kept-by-the-core-said-by-a-component.md), [1121](1121-nothing-moves-as-it-opens.md), [1149](1149-ten-more-open-questions-bibliographies-and-back.md) and [1150](1150-ten-more-open-questions-pictures-codes-and-licences.md).
<!-- /made -->

**Status: built: step 1 (Editor and Notifications) on 2026-12-22, the rest on 2026-12-23, asked for by the owner; Links stays on its page (step 4).** The owner, after [1008](1008-the-main-panels-drawn-by-the-core.md):
*"keep you/document/workspace/host as fixed to core but … provide thematic sections for components that can appear in
the settings sidebar. This way, somebody looking for editor settings or notifications might have a clearer sense of
where to go, and it would break up the mass of components that keeps accumulating. Is this a coherent design?"* Shown what follows: *"Build it, but make sure there's a clear separation between the core
you/document/workspace/host, the component sections, and then acknowledgments at the bottom."*

## In short

Yes, with **four topics: Editor, Notifications, Connections and Running code**. They take 12 of the 18 places where
components' settings are now. The other six stay on their component's page. Components is then for what is installed, and
for turning it on or off.

## What was asked

Settings has two kinds of thing in it. You, Document, Workspace and Host are *whose* a setting is, and the core's alone
(1008). Everything else is under Components, by the name of the component that brings it (1007): someone who wants fewer
notifications has to know that System notifications is a component, on the Device tab.

Most components are only a switch. Of 67, about 25 have anything to set, so what anyone sets is lost among
what is only turned on or off.

## What there is, sorted

Each row is one place today: a component's page, with the keys and settings of the parts that serve it.

| Today, in Components | What is set there | For whom | Topic |
|---|---|---|---|
| Editor | smart punctuation; the formatting bar fading | you | **Editor** |
| Pandoc Markdown, R Markdown | formatting as you type | you | **Editor** |
| Composition mode | typewriter scrolling, word count, fading | you | **Editor** |
| System notifications | which kinds; the system's permission | you, on a device | **Notifications** |
| Library, with Zotero and CSL JSON file | sources and their keys; what may be written to | you | **Connections** |
| Devices, with reMarkable | devices paired; what may be written to | you | **Connections** |
| Sites, with Ghost | a site's address and key; the folders linked to it | you | **Connections** |
| Personal backup | where your copies go | you | **Connections** |
| Running code | whether, where, for whom, limits; the workspace's packages | the host's owner; the workspace | **Running code** |
| Pandoc | whom this computer renders for; rendering where code runs | the host's owner | **Running code** |
| R | other base images | the host's owner | **Running code** |
| Podman | the program; the longest build | the host's owner | **Running code** |
| Document details | statuses, fields, keywords' colours | the workspace | its page |
| Kuraa Khaani | each project's library | the workspace | its page |
| Shapes | a button to the page of shapes | the workspace | its page |
| Links | saving a file for Pandoc and Quarto | the workspace | its page |
| Read aloud, with Cloud voices | the voices listed; the services' keys | you | its page |
| Header art | an Unsplash key | you | its page |

Left out: Wake relay and Reports inbox, whose options are a server's.

What the sorting shows:

- **Export and publishing is not a topic.** It was the first guess, but an export's choices are made as it is exported,
  and what is left is a site to connect and whom this computer renders for.
- **Connections is.** A library, a device, a site and a backup are set the same way: give an address or a key, see that
  it works, say what Kuraa may change there.
- **Topics hardly mix whom they are for**, which was the main worry. Editor and Connections are all yours. Only Running
  code mixes, the host's owner with the workspace.
- **The six left over are not lost.** Document details, Khaani and Header art are opened from where they are used. Read
  aloud, Shapes and Links are not, and should be (step 4).

## Proposed

The sidebar, in three groups with a line between: the core's; what components bring; and, at the foot, what Kuraa is built
on:

```text
You
Document
Workspace
Host
────────────────
Editor
Notifications
Connections
Running code
Components

────────────────
Acknowledgments
```

1. **The core has the list of topics; a component names one of them** for its settings, in its manifest
   (`settingsTopic`), and cannot add one. Settings that
   name none, or one this Kuraa does not know, are on the component's page, as now.
2. **A topic earns its place by being what people look for**, not by how many components fill it: Notifications has one.
   A topic with nothing in it here is not listed (Running code on a phone that cannot run any).
3. **Each setting is in one place.** A component whose settings are in a topic has a line on its page that goes there.
   Whatever opened its page for its settings opens the topic at its card.
4. **In a topic, each component's settings are a card** under its panel's name, or cards where there is much, each under a window
   high ([0722](0722-settings-in-parts-under-headings.md)). Where a card is not yours alone, its heading says whom it is for: this
   workspace, this device, this computer.
5. **Off, a component leaves one line** in its topic, *Off*, with **Turn on**: the same switch as in Components, and only
   for who may use it there. One set otherwise in some places (0657) has the way to its page instead, as the switch
   would give those up. Otherwise Notifications would be empty for the very person looking for it.
6. **1008 holds.** You, Document, Workspace and Host are still the core's alone. A topic's page, its order and its cards'
   headings are the core's; what is inside a card is the component's, as on its page now.
7. **What is the core's stays where it is, with a link** from the topic where someone would look: Theme (You) from Editor,
   Your servers (You) from Connections.

## What it changes

- **It adds sections to Settings**, which the owner has been against: an *Account* section was undone on 2026-12-06, since
  nobody could tell it from You. These are told apart by what they are about, which You, Host and Account were not. But
  the sidebar goes from six rows to ten, so four should be the most for a good while.
- **1007 in part**: Running code's and Pandoc's settings, just moved to their pages, would move to a topic.
- **Components' list gets no shorter.** It gets quieter: hardly anyone needs it but to turn something on or off.

## Steps

1. A topic a component names, the sidebar's three groups, and **Editor** and **Notifications**: the smallest that shows
   whether it helps. **Built**, with these particulars:
   - The topic is in the manifest, not on the settings panel as first proposed: a component that is off draws no panel,
     and its topic must still list it.
   - Formatting as you type is one card of Editor's, a box for each format, with 0669's **For** menu in place of the
     column under Document formats and of *Except* on each format's page. Its default still sets it everywhere (0662).
2. **Connections**, with its components' keys. **Built**, with these particulars:
   - Its cards are Devices, Library, Personal backup and Sites. What serves one of them and has only a key (Zotero,
     reMarkable, Ghost) is a part of its card, its key there; off, it is one line in that card. Library sources, listed
     with the Library (0667), are in the Library's card.
   - Your devices, the Library and Sites say nothing of a device, source or site not given yet whose field is in the same
     card, and have no button to it: the field says it. A panel is told so (`keyHere`, `shell.settings` 1.2).
   - Whatever asked for a provider's page (the Library without a key, say) opens the card with the key's field ready to
     type in.
   - A provider from elsewhere that names no topic keeps its key on its own page, and the panel its button there.
3. **Running code**, whose settings the core draws, and which is the most to move. **Built**, with these particulars:
   - Running code is two cards, as it is for two: *On this computer* (whether, where, for whom, limits), and the
     workspace's packages, *For everyone in* it. Pandoc, R and Podman are a card each, for this computer.
   - The topic is listed only where code can run: something here gives a language, or a place to run it. Where none does (a
     phone), Pandoc's settings stay on its page.
   - Off for you, Running code leaves its line, and this computer's settings under it: the computer may still run code
     for others.
   - A value refused as Settings closes opens the topic, with **Advanced** open where it may be.
4. Read aloud, Shapes and Links opened from where they are used. **Built** for two: **Choose voices…** beside the voice
   in Read aloud's player opens its page, and a document's kind, under its title, has **Show the shapes…** last in its
   menu. **Links** stays on its page: its one setting saves a file for Pandoc and Quarto run outside
   Kuraa, so there is no place in Kuraa where it is used. Its button says so: **Save a file for Pandoc and Quarto**, not
   *Save the Pandoc filter*, which read as a setting for which links are allowed.

## Instead

- **Search in Settings.** It finds a setting whatever it is under, and grows with the components, but only for someone who
  knows what to type. It goes well with topics, and would be the better answer had most settings fitted none.
- **Components' own groups** (Writing, Research, Running code…, 0585) in the sidebar. No new idea to learn, but they sort
  what components *are*: System notifications and the Editor are both among the app's own (`system`).
- **As it is**, with more links from where things are used. The least work, and no help to someone who opens Settings to
  look.

## Not decided

- Whether to go on after step 1. *Settled: the owner, 2026-12-23, steps 2 to 4.*
- Whether *Connections* is the right word: it holds your library's sources, your devices, your sites and your backups,
  and not the servers a workspace syncs with. *Settled by [1149](1149-ten-more-open-questions-bibliographies-and-back.md): it is.*
- Whether Links' filter should be reached from anywhere but its page. *Settled: the owner, 2026-12-23, no; step 4 is
  closed without it, as the filter is used outside Kuraa.*
- Whether Read aloud is looked for in Settings enough to be a topic of its own.
  *Decided against in [1150](1150-ten-more-open-questions-pictures-codes-and-licences.md): its settings are on its page in Components.*

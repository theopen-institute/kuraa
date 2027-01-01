---
status: done
area: research
---
# 0600 · A Khaani project's Zotero group

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md) and [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md).
<!-- /made -->

Extends [0570](0570-kuraa-khaani.md)'s Quick start (**New reading response**) and its step 3 (reading responses from
Zotero), using the Library's `library.references` ([0177](0177-reference-libraries.md), 0298).

**Status: decided; built.**

> The owner (2026-12-10): *"It should also be possible to associate a particular Khaani with a particular zotero group.
> Suggestions and links should be limited to that group if such a link exists."*

## 1. A project names one library, in its file

A project's file (`.kuraa-khaani.yml`) may name the reference library its reading responses read from:

```yaml
library:
  source: zotero
  id: groups/456
  name: Seminar readings
```

- **By the source's own id** (`groups/456`, as Zotero names a group's library), the same for everyone the group is
  shared with: a class working in one workspace, each with their own key, all find the same group. The name is kept
  as it was when chosen, to say which library is meant to someone whose key does not reach it.
- **In the project's file, not a setting:** it belongs to the project as its code does (0570 step 2), is the same
  for everyone in the workspace, and is committed and credited as any change to the file is. With none named, as
  before: every library of the writer's switched on.
- **Any library may be named,** not only a group: a writer's own *My Library* (`users/123`) ties a project they work on
  alone to it. A personal library is reached by no one else's key, so a shared project wants a group; the button's tooltip says so.

## 2. Chosen in Settings, named beside the quick start

> The owner (2026-12-10), of the first build's *Found in …* beside *New reading response*: *"Get rid of the 'Found in'
> here, and sort the library/group list alphabetically, but with My library at the top. Also, I think this needs to be
> in a Kuraa Khaani settings pane. It's not just a property of the quick entry."*

- **Settings › Components › Kuraa Khaani**, its settings for the workspace (`shell.settings`, place `workspace`):
  *Each project's library*, one row for each project in the workspace (by its folder), each with a list: **Every library
  of yours**, then each library the writer has switched on, the writer's own (*My Library*) at the top and the rest
  by name (named with its source where there are several sources). A library named that this writer's key does not
  reach stays in the list, chosen, said so. Saved as it is chosen, into the project's file (§1), so for everyone in
  the workspace, as any setting for the workspace is. A project's settings page of its own was not made: the
  component's page already holds settings for the workspace, and the projects are few.
- **Beside *New reading response*'s label,** the library's name alone (**Refuge group**, or **Every library of
  yours**), quiet: clicked, it opens Settings there. The field's placeholder names it too.

The first build chose it there, from a menu, and said *Found in …*: the owner found that it is the project's, not the
quick start's, and the words were in the way.

Only libraries switched on are offered (Settings › Components › Reference libraries): a group the key reaches but the
writer has switched off is switched on there first, as for citing.

## 3. Suggestions and links from it alone

- **Suggestions:** what is typed in *New reading response* finds items of the project's library alone. Where it is not
  among the writer's libraries switched on, none are found, and why is said under the field (*"Seminar readings" is
  switched off, in Settings › …*, or *Your key does not reach that library.*): never the writer's other libraries
  instead, which would link items others in the project cannot open.
- **Links:** a reading response is linked (`source:`, the item's address) only to an item chosen from that list, so only
  to the group's; its new note (the Library's *New note from this document*) is made in the group, where everyone in it
  sees it, where the writer's key may write there.
- Enter alone still makes a reading response of the typed title, reading nothing yet, as before.

**The Library's search takes a library.** `ReferenceService.search(text, { library: { source, id } })` (and
`?source=&library=` on its `search` route): items of that library alone, `reason` saying why where there are none to
be had. Optional, so its other callers (a note's @) are as they were; `library.references` stays 1.x.

## Not decided

- **Reading responses already linked to items outside the group** are left as they are, and not marked. A next step
  (*Reads an item outside Seminar readings*) could say so, if the owner wants the group enforced after the fact. *Done in [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md).*
- **The `source:` field typed by hand** under a reading response's title is not checked against the group. *Done in
  [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md).*
- **Several groups for a project** (a class's group and a writer's own library): one for now, as asked.

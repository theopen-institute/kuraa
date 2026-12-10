# 0600 · A Khaani project's Zotero group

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

## 2. Chosen beside the quick start

Beside *New reading response*'s label, a quiet **Found in every library of yours** (or **Found in Seminar readings**)
opens a menu: **Every library of yours**, then each library the writer has switched on (named with its source where
there are several sources). A library named that this writer's key does not reach stays in the menu, ticked, said so.
Not a settings panel or a dashboard section of its own: the owner's dashboard is "just a dashboard", and this is where
the choice matters.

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
  (*Reads an item outside Seminar readings*) could say so, if the owner wants the group enforced after the fact.
- **The `source:` field typed by hand** under a reading response's title is not checked against the group.
- **Several groups for a project** (a class's group and a writer's own library): one for now, as asked.

---
status: done
area: components
changes: [0570, 0606]
---
# 1033 · A Khaani's favorites, first in each list

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1111](1111-ten-more-open-questions-answered-again.md).
<!-- /made -->

> Changes 0570 (what a project keeps in its folder) and 0606 (the order of the dashboard's and the pages' lists).

**Status: done**, not yet tried on devices. Asked for by the owner (2026-12-25): favorites at the top of the list,
shared by everyone; *"favorites should be metadata for the khaani or folder, not a property of the file. Marking a
favorite shouldn't change the file itself."* Also the first change of Khaani to go out by itself, as 0.1.3
([0944](0944-components-released-on-their-own.md)).

## Decided

1. **A star beside a document's title** makes it a favorite, or no longer one: in a kind's table, on the line pages and
   on the dashboard. An empty star shows where the pointer or the keyboard is, and always on a touch screen. *Built.*
2. **Favorites are first in each list**, then the rest, each part in the list's order. Observations listed by day have
   theirs above the days, under *Favorites*, each with its day. The dashboard's few are the favorites first. *Built.*
3. **They are the project's, the same for everyone**, kept in a file of its folder, `.kuraa-khaani-favorites`: a
   document a line, by its path in the project. Nothing of a document is changed by it: not its text, nor its history,
   nor when it last changed. *Built.*
4. **Not in `.kuraa-khaani.yml`.** Two people starring at once can leave both changes between a merge's marks, and that
   file, no YAML then, would lose the project's code, library and folders until it was mended. In a file of its own,
   both sides' are read, so both stars stand, and the next one marked leaves no marks. *Built.*
5. **They follow a document renamed or moved**, or in a folder that was, by the device that does it; one taken out of the
   project is no longer one. *Built.*

## What to know

- A device with an older Khaani (a phone or a server, until the app's next release) shows no stars, and a document
  renamed there loses its own.

## Not decided

- Favorites of one's own, beside the project's. *Decided against in [1111](1111-ten-more-open-questions-answered-again.md).*
- A star in the calendar, and under an open document's title. *Done in [1111](1111-ten-more-open-questions-answered-again.md)* under the title; not in the calendar.

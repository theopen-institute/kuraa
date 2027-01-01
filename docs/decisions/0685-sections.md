---
status: done
area: interface
---
# 0685 · Sections: folders grouped under headings

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0920](0920-a-testers-sixth-round.md) and [1147](1147-ten-more-open-questions-tiff-components-and-looking.md).
<!-- /made -->

> Adds to [0417](0417-feature-5-shell-and-surfaces.md) §6 (file marks: facts about files, drawn by whatever shows them) a fact a folder
> may carry, `section` (kuraa.file-marks 1.1), and a component, Sections, that gives it. Uses [0608](0608-a-folder-of-a-kind-offered-its-way-back.md)'s
> folder kinds and [0571](0571-import-adds-any-file-and-create-in-plus.md)'s Create … on ＋'s menu as Document sets does.

**Status: built.** A tester's report: *"I want the ability to create sections. They are essentially folders but display
differently. For example, I have 2 socio folders but there should be a section for each"*, its screenshot showing
top-level folders for two sociology courses beside two geography ones, with nothing to gather each pair under a heading.

A folder already gathers them, as the report says; what was missing is the look. Inside an ordinary folder each group is one step further in
and one more click away: the sidebar reads as a deeper tree, not as a list with headings. The owner asked for the most
general answer, extending what components can do rather than building one concept into the app.

## What changed

- **A fact a folder may carry: `section`** (`FileMark.section`, kuraa.file-marks 1.1). A mark is a fact about a file,
  never a look (0417 §6): each surface that shows files draws it its own way. Any component may mark a folder a section;
  the core knows no "Sections".
- **The file tree draws a section as a heading** (the File tree component, `packages/files`): its name in small muted
  capitals with room above it, a fold (▾/▸) before it, and what is in it listed at the heading's own indent, as though
  beside it (a folder in a section, and what is in that, one step in from there). The row after a section's last has
  the same room above it as the heading, so that what follows reads as outside the section, not as one more of it. Clicking the heading folds and
  unfolds it, as a heading does; ⌘-click and ⌥-click show the folder in a tab or beside, as a folder's do. It stays a
  folder in every other way: dropped into, renamed, deleted, its own menu; the keyboard and screen readers still find
  what is in it inside it, the mark's label (*Section*) said with its name.
- **Folded or open is yours**, as any folder's is ([0379](0379-folds-follow-you.md)): sections start open.
- **A component, Sections** (`packages/sections`, on by default, Organising): a folder is a section when a
  `.kuraa-section.yml` in it says so (`section: true`), as a set has its file: it moves and is renamed with its folder,
  is the same for everyone in the workspace, and has room for what a section may come to say of itself. Its menu items:
  - **Make a section** on an ordinary folder's menu, among the other kinds (0608), and **No longer a section** on a
    section's, offered only that way back. Nothing in it moves or is deleted, so it asks nothing first.
  - **Create section…** on ＋'s menu, and on a folder's, for a new folder by name made a section at once; never where
    something of that name is.

## Not done

- **Groups that are not folders** (headings set in the sidebar over folders that stay where they are): the sidebar
  would then show a layout kept apart from the files, and two people would see different things for the same files.
  A section is a folder, so moving a course into it is moving its folder, and every surface agrees. *Decided against: a section is a folder, so every surface agrees.*
- **Starting folded for everyone**: the file has room for it when it is asked for. *Decided against in [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md).* A section's colour or icon was decided
  against in [1147](1147-ten-more-open-questions-tiff-components-and-looking.md).
- **Other surfaces drawing headings**: a folder's view (corkboard, outline) draws a section as the folder it is, until
  one of them has a reason to draw headings.

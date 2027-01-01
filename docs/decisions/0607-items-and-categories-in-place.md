---
status: done
area: research
---
# 0607 · A shape's items and their categories, managed in place

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1137](1137-ten-more-open-questions-windows-items-and-scrivener-folders.md), [1143](1143-ten-more-open-questions-templates-arrows-and-updates.md), [1147](1147-ten-more-open-questions-tiff-components-and-looking.md) and [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md).
<!-- /made -->

Extends [0586](0586-shapes.md) (shapes: §3's language, §7's editor) and [0570](0570-kuraa-khaani.md) (a concept map's
three sections). Grows `kuraa.format` to 4.5 (an item and a list made).

**Status: decided; built.**

> The owner (2026-12-10): *"Concept maps need a clear and intuitive structure. Each has three sections (observation,
> argument, todo), but each section is comprised of individual items. Additionally, it should be possible to create
> named sections within each section, representing sub-classifications. Provide a clean and intuitive interface for
> managing this complex list structure, using shapes."*

## 1. What a concept map holds

Each of its three sections holds **items**, as a list, and **categories**: a heading inside the section, named as the
writer likes, its items under it. Before, only Observations took categories (0570); Arguments and Next steps now do
too. Still Pandoc's Markdown, read anywhere:

```markdown
## Arguments {#arguments}

- Trust is slow

### At the market

- Prices say who belongs
- Stalls are kept by families

## Next steps {#next-steps}

- [ ] Ask the stall keepers
```

Khaani's shape says it, each part named for people (§2):

```yaml
arguments:
  heading: { words: [Arguments], id: arguments }
  content: (list(claim*) | claim-category | any)*
claim-category:
  heading: {}
  label: Category
  content: (list(claim*) | any)*
claim: { item: {}, label: Claim }
next-steps:
  heading: { words: [Next steps, Next-steps], id: next-steps }
  content: (tasklist(plan*) | list(plan*) | plan-category | any)*
```

and Observations as before (`category`, its items `location`, labelled *Location*). Next steps takes a task list first,
so its new items are tasks, and a plain list as well, as before. What Khaani reads of a map is unchanged: every claim
and every plan, in a category or not (its dashboard, its next steps, a theory memo's argument).

Categories inside categories are a shape's to allow (a category's content naming itself); Khaani's take one level, as
asked.

## 2. Said by the shape, done by Shapes

No part of this is Khaani's code. The Shapes component reads it from any shape (format-kit's `partTakes`):

- **A section takes items** where its content names a list whose items are a part (`list(claim*)`); a task list where
  the first list it names is one.
- **It takes categories** where its content names a section part whose heading says neither words nor an id
  (`heading: {}`): any heading, its words the category's name.
- **A part says what it is called**, for people: `label:` on a section or an item (*Claim*, *Category*), what a control
  adding one says; else, as before, its heading's words or its name (`shapePartName`). In `shape.schema.json` too.

Such a section, or category, is a *holder* (`packages/shapes/src/lists.ts`).

## 3. In the text

The document stays the text it is: no panel or outline beside it, nothing to learn but four quiet things.

- **What may be added, at a section's foot**: *＋ Claim* where its own items end (before its categories), *＋ Category*
  where it ends, *＋ Claim* at each category's foot. Shown in the section the caret is in, and in any section or
  category that holds nothing yet, as the cue to what goes there; elsewhere nothing, so a map reads as text. A new item
  is placed at the end of the list there (a new list where there is none), the caret in it; a location's new item opens
  the chooser of what it may link to, as Enter in one does (0586 §7). A new category is a heading one level below its
  section, empty, saying *Category name* until named.
- **Enter at the end of a section's or category's heading** begins its first item, at the top of its list.
- **A handle** (⋮⋮) at the side of each item and category, shown as the pointer is over it (always, faintly, on a touch
  screen). An item's is dragged to move it anywhere in the text, the editor's own drop placing it; pressed, either
  opens a menu:
  - an item: *Move to “‹category›”* for each other category of its section, *Move out of “‹its category›”* to the
    section's own items, *Move up*, *Move down*, *Delete the claim*;
  - a category: *Move up*, *Move down* (with all it holds), *Remove the category, keep what it holds* (its heading
    gone, what was under it put at the foot of the section's own items, a list joined to the one it then follows, so
    nothing falls into the category before it), *Delete the category and all it holds*.
- Each is one edit, undone by Undo, and passes the guard like any other: Khaani's guard keeps only the three headings.

Only where the shape guards something (`guard` other than `none`), and not in a document opened to read.

## 4. Made

`kuraa.format` 4.5: `make.item(content?, checked?)` and `make.list(items, ordered?)`, Pandoc's Markdown answering them,
so Shapes adds an item, a task or a list in any format that can make one, without knowing its nodes.

## Not decided

- **Dragging a category** (its menu moves it up and down). *Done in [1143](1143-ten-more-open-questions-templates-arrows-and-updates.md).*
- **Dragging an item** to another map. *Done in [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md).*
- **Keys** for moving an item between categories (⌥⌘↑/↓ move a block in many editors).
  *Done in [1137](1137-ten-more-open-questions-windows-items-and-scrivener-folders.md).*
- **The Concepts page** could show a map's categories as well as its claims; it shows its claims, as before.
  *Done in [1147](1147-ten-more-open-questions-tiff-components-and-looking.md).*

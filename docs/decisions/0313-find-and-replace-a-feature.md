---
status: done
area: editor
---
# 0313 · Find and replace, a feature

> Follows [0298](0298-what-the-contracts-gain-so-features-leave-the-core.md) and [0311](0311-small-moves-out-of-the-core.md):
> the second review of the core (3 December 2026, kept outside the repository), its section 2, round 3. Interprets
> [0160](0160-dialogs-menus-and-find-from-libraries.md) (find and replace through prosemirror-search).

**Status: built.** The owner, on the review's section 2: *"then continue with Section 2"*.

## Why

Find and replace was the client's: its plugin in `Editor.vue`, its bar (`FindBar.vue`), its keys among the app's
own (`APP_KEYS.find`, `findNext`), its words in the client's strings and its CSS in the page's stylesheet. Nothing in
it needs the core. It is a feature like the outline or search, and a component from elsewhere should be able to do
what it does, or put something else in its place.

What it lacked was a place to draw. A feature's panel is the page's, beside the active pane, one for all editors. Find's
bar is per editor, over its top right: a document beside another, or one of a folder's written in as one text (0148),
finds in itself.

## What the feature contract gains (feature 4.2, unreleased)

- **`FeatureEditor.over(element, view)`**: an element of the feature's own over this document's editor, at its top
  right, each editor its own; empty until the feature puts something there. Given once the editor is ready; the
  feature returns how to stop. Stopped, not hidden, while the Source view is shown, and as the editor goes: what it
  drew and what it marked go with it.
- **An `editor` command's keys pressed elsewhere on the page are done in the open document's editor.** ⌘F with the
  focus on the file list or a panel opens find in the open document, as before. A key that only means something in an
  editor is one an editor command binds; with no document open, it does nothing and the key goes on.

## Find, a feature

`@kuraa/find`, on by default, in Settings › Features as *Find and replace*. Its host half says what it is; its client
half is all of it:

- in each editor of a document laid out as text (not a line-by-line source file, whose Source view has CodeMirror's
  own find), prosemirror-search's plugin and its two commands, **Find and replace** (⌘F: the selected words looked
  for) and **Next match** (⌘G);
- its bar, drawn with `over`, its words and its CSS (in the component, with the page's colours);
- its lines on the Markdown and shortcuts sheet, in the client's *Finding your way* group (`helpGroup`).

⌘F and ⌘G leave the app's keys (`APP_KEYS`); the app refuses a component a key of its own, so they could not stay
there. Turning the feature off takes the keys with it: ⌘F then does what the platform does.

What the core keeps: `foldCase` (`docActions.ts`), with which a Search result is found in the document; its tests,
which were find's, are the client's again.

## What it costs

Nothing for a workspace. A page with the feature off has no find in documents. The bar's look and its keys are
unchanged.

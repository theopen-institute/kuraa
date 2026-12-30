---
status: done
area: interface
---
# 0220 · Saved searches

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1117](1117-ten-more-open-questions-choosing-searching-and-moving.md) and [1118](1118-ten-more-open-questions-colours-columns-and-marks.md).
<!-- /made -->

**Status: built.** Step 5 of [0203](0203-search-by-properties.md), the last of its steps. A search can be saved
under a name, and opened again from Search's panel. It can also be shown as a list across the whole workspace: the
documents it finds, a column for each property its conditions are on. This is a set drawn by a search rather than
by a folder ([0142](0142-document-sets.md)).

The owner, after step 4: *"Merge then go ahead with 5."*

## What is decided

### Kept in the workspace, for everyone in it

The saved searches are the workspace's, as its bookmarks are ([0210](0210-the-inspector.md)): one file at its top,
`.kuraa-searches.yml`, which Search's host half declares (`files`) and alone writes. Everyone who works in the
workspace has the same saved searches, and each is committed and synced with the rest of its files. A search of
your own, kept only for you, is not decided (below).

```yaml
# Saved searches (Kuraa, 0220): each a name and what is typed in Search.
searches:
  - name: Harbour drafts
    query: tag:harbour status:draft
  - name: Uncommented chapters
    query: in:Chapters -has:comments
```

**What a saved search is.** A saved search is its query, as typed, words and conditions together. It is searched
again each time, so it finds what the workspace has now. It is not saved with its results.

**Names.** Each saved search has a name of its own. Saving under a name already used replaces that search, after
saying so. Saving a query already saved under another name says which name it is saved under.

**The file.** A file that cannot be read as saved searches is left as it is and said, and nothing is saved until it
is put right; nothing in it is written over. Entries without a name or a query are passed over, and a name used a
second time is passed over too.

**The routes.** Search's routes are `GET searches`, and `POST searches` with one change: `{ save: { name, query } }`
or `{ remove: name }`. They are not the whole list, as bookmarks' are, so two people saving at once do not take away
each other's. Changes are made one at a time, each written and committed in the name of whoever made it. Pages are
told when the list changes, here or by a merge.

### In Search's panel

- **While nothing is typed**, **Saved searches** comes first, above **Narrow by**: each by its name, its query
  beside it. Choosing one puts its query in the field, so it is searched for and can be changed. Pointing at one
  shows **Show as list** (▤) and **Remove** (×).
- **While something is typed** (by words, not Match case), **Save…** is in the bar beside Match case. It asks for a
  name, its words first. A search already saved says *Saved as …* instead.

### Shown as a list

**Show as list** opens a page of Search's own in the main area, as a library's item is opened
([0179](0179-an-item-whole-in-the-main-area.md)), named by the saved search.

- **Rows.** Every document the search finds, up to 1,000. With no words they are ordered by when each last changed;
  with words, by how well each answers them. Search's `GET search?…&list=1` gives them with their titles and values
  from what its index keeps, reading no file's text unless a phrase must be found in it.
- **Columns.** The title, its folder, then a column for each property a condition is on, holding the file's value
  for it, as the results show values beside each file. Clicking a column's heading sorts by it.
- **Opening.** A row opens its document, in a tab of its own with ⌘.
- **Kept in step.** The list is searched again when the workspace's files change, and on **Refresh**.

It is a list to read, not to edit. Editing values in its cells, as a set's list does, is not decided.

## Not decided

- **Your own saved searches**, kept in your settings ([0205](0205-your-settings-kept-in-step.md)) rather than the
  workspace's. *Done in [1117](1117-ten-more-open-questions-choosing-searching-and-moving.md).*
- **Editing in the list**, as a set's list does, through `documents.setHeader`. *Done in [1117](1117-ten-more-open-questions-choosing-searching-and-moving.md).*
- **Saved searches in the file list**, beside the folders, as a set's folder is. *Decided against: they have a place of
  their own, under Search, and the file list shows files.*

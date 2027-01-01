---
status: in progress
area: interface
changes: [0877, 0601]
---
# 0878 · Workspace parameters

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0888](0888-a-notes-workspaces-txt-notes-read-as-markdown.md), [1108](1108-ten-open-questions-answered.md) and [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md).
<!-- /made -->

**Status: step 1 built.** Generalises [0877](0877-a-notes-workspace-shown-as-the-notes-app-shows-it.md), which gave a
notes workspace its own behaviour by branching on "notes" in some ten places of the host and the page.

> The owner (2026-12-17), asked whether 0877 was done in a generalisable way or hardcoded, and told it was hardcoded:
> *"let's start the process of generalization, with workspace parameters defining different types of behavior."*

## What is decided

- **A workspace has parameters**, each a named behaviour with a default (`WorkspaceParameters`, core-routes'), and
  the page branches on a parameter, never on what kind of workspace it is. Two so far, the two 0877 needed:
  - `naming`: how a document is known. `title` (the default): by its header's title, its file a slug of it (0022).
    `file`: by its file's name, which is its title as typed (0877): the host lists it so, the editor draws no title
    line, ＋ asks the title first and names the file after it, Rename… renames the file, no blank page is made.
  - `search`: where the workspace's search is. `view` (the default): opened over the files by the magnifier (0276).
    `built-in`: its field above the files always (0877).
- **Where they are set.** Under the defaults, a **kind**'s preset; over both, the workspace's **own file**.
  - A *kind* of workspace (`WORKSPACE_KINDS`, the host's, by the 0208 name that says a workspace is of it) holds the
    types and the features' host halves it keeps alone, and presets parameters. The notes kind (`kuraa-notes`, 0601)
    is the one so far: Markdown, Search, `naming: file`, `search: built-in`. What 0601 §2 and 0877 hardcoded as
    `NOTES_TYPES` and `NOTES_FEATURES` are that row. A host opened on a workspace of a kind (`HostOptions.kind`, found
    from the format file as `notes` was) holds what the kind names; `coreKnows` and `coreWritten` know a kind's name
    only there, as before for the notes kind.
  - The workspace's own file, `.kuraa/workspace.json`, which holds its name (0061), may hold `parameters` beside it:
    `{"name": "Plain", "parameters": {"naming": "file"}}`. Read with the name (`parseWorkspaceFile`), kept through a
    rename, and synced to every device as the name is; a value a parameter cannot take, or a key it does not know, is
    passed over, as a Kuraa from before this passes the whole over. No 0208 name is needed for it: an older Kuraa
    shows such a workspace as any other and harms nothing.
- **The host publishes them** (`WorkspaceInfo.parameters`, always), and navigation is told the one it draws by
  (`NavigationRegion.workspace().search`, shell.surfaces 2.6; in place of 0877's `notes`, which never shipped). The
  page's root says `data-workspace-naming="file"` where the editor is to draw no title line.

## Steps

1. The parameters, the kinds table, the file, the host's and the page's branches on the parameters alone, with 0877's
   tests moved onto them and a test of a plain workspace whose file sets `naming: file`. *Built.*
2. Settings › Workspace shows the parameters and lets whoever may change the workspace set them (committed, as a
   rename is). *Built in [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md).*
3. Further parameters as they are wanted: the files' order (newest first, as the notes app lists them: 0877's open
   item; *the order done in [1108](1108-ten-open-questions-answered.md)*), what ＋ makes, which views the sidebar offers.

## Not decided

- Whether a kind should be more than a preset: a component could declare one (a manifest's `kind`), with its types,
  features and parameters, where the core's table holds only the notes kind now. *Decided against in [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md).*
- Whether a parameter set in the file may contradict the kind's preset (it may now: the file wins), or a kind should
  fix some of its parameters. *Settled by [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md): the file wins.*

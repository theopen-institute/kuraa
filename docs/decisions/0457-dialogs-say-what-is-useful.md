---
status: done
area: interface
---
# 0457 · Dialogs and settings say only what is useful

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0930](0930-fewer-words-everywhere.md).
<!-- /made -->

> Asked by the owner (2026-12-07), showing the header-art picker's Upload tab, where *"A picture from your computer,
> kept with the document's own files, as a picture dropped in it is."* sat under a tab called Upload and above a
> *Choose a picture…* button: *"There's a lot of redundant verbose text in the dialogs … Give a full pass over the app
> to streamline explanation in dialogs and settings panes to include just what is actually useful."*

**Status: asked for by the owner; built.** It interprets [0044](0044-polish.md)'s words: the same plain, calm
British English, said in fewer of them.

## The rule

A line of explanation in a dialog, a settings pane, a tooltip or a component's description stays only if it helps
the person act or decide:

- **Kept:** what a control does where its label does not say; a consequence they would regret not knowing (work
  lost, something others can now read, something sent off the device, a key that can act as them); steps they
  cannot guess (where to make a token, and with which scopes); an error's cause and what to do.
- **Cut:** a restatement of the title, label or button beside it; how it works inside, or why it was designed so;
  where something is kept, unless that is a privacy point (then a clause: *Kept on this computer only.*); analogies;
  edge cases most people never meet; the menu path to a place the dialog already links to.

A line with one useful fact buried in it is rewritten around that fact, not deleted. A line with nothing left is
removed with its element, not left as an empty paragraph.

## What changed

A pass over every `strings.ts` and the components' manifests (descriptions, help, hints): the client's dialogs
(workspaces, invitations, servers, devices, identity and recovery, signing out, permissions, Settings' sections), and
each component's own words (header art, Library, themes, sets, the reMarkable view, code, imports, templates,
backups, references and the rest). A few lines went entirely: header art's Upload explanation, *Your devices*' line
under its heading, and the invite dialog's *Any of the workspace's devices that is running can let them in*. The
desktop app's folder dialog (`strings.rs`) keeps its words the same as the page's.

Writing new words, follow the rule above.

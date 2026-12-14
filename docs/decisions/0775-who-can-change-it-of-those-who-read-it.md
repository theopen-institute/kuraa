---
status: done
area: people
changes: [0691]
---
# 0775 · Who can change it, of those who read it

**Status: asked for by the owner (2026-12-14); built.** The owner, with a screenshot of a document's Permissions tile
(*Who can read it: Peter Graif (you) · Who can change it: Everyone in the workspace*): *"If only one person can read it,
does it make sense that everyone can change it?"*

## Why

The tile (0691) said the two permissions side by side, each as it is set: who reads the file, and who its write rule
lets change it, *anyone in the workspace* where no rule says otherwise. Someone who can't read a file doesn't have it on
their devices, so has nothing to change: the tile said more people could change it than could.

## What is decided

- **Who can change it is said in fact**: of those its rule lets change it, whoever reads it, the workspace's owner
  among them where the owner reads everything (0110; sealed, by the workspace's rule, or where its readers name the
  owner, 0073 step 5). Where anyone may change it and fewer read it, those who read it, by name. Groups and the
  workspace's admins are kept as named: who is in them is not known there. Where none of those named can read it:
  *No one: whoever may change it can't read it*.
- **What is stored stays as it is**: the write rule is the same; only what is said of it changes.
- **The Permissions dialog says the same**: where fewer than everyone read it (as chosen there, or a folder's, as the
  folder above says), *As its folder or the workspace says (anyone who can read it)*; to someone who may not change
  who changes it, who can, of those who read it.

## How

`changersInFact` in `permissionNames.ts`, for Settings › Document's tile (`SettingsDocument.vue`) and the dialog's
line for someone who may not say (`PermissionsDialog.vue`).

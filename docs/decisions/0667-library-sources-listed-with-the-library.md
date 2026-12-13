---
status: done
area: research
---
# 0667 · Library sources listed with the Library

> Interprets [0585](0585-components-listed-by-what-they-are.md) step 1 (parts folded into what they serve) for a
> feature people reach only through another; renames [0177](0177-reference-libraries.md)'s *Reference libraries*.

**Status: asked for by the owner (2026-12-12); built.** The owner, of Settings › Components › You › Research: *"It feels
to me like "Library" should be above "Reference Libraries", because one is the dependency and the others dependents. Is
there a coherent way to visualize this? Also, does it make sense to call these "Reference Libraries"? Aren't they
"Library Sources", or something like that?"*; shown the proposal below, *"Write the decision record and build it"*.

## What was there

The Research card listed four rows:

```
Reference libraries ›            ☑
   Zotero ›                      ☑
   CSL JSON file ›               ☑
───────────────────────────────────
Library ›                        ☑
```

How they depend on one another, by their manifests:

```
Zotero, CSL JSON file  ── require references.sources ──▶  Reference libraries
Reference libraries    ── references.libraries, used by ─▶  Library (and Devices, for an item's PDF)
Library                ── library.citing, library.references ─▶  Pandoc, R Markdown (@), Khaani
```

Zotero and the CSL JSON file fold under *Reference libraries* by 0585's rule (each requires exactly one feature here).
But *Reference libraries* is a hub between the sources and the Library, not something a writer uses: it is where
sources plug in and which of their libraries are searched. With the Library off nothing cites (`@` is the Library's,
`library.citing`); with the hub off, only its sources are silenced, which each source's own switch already does. So the
row a writer recognises, the Library, sat apart and last, and the row above it was a switch with nothing of its own to
switch. And its name, *Reference libraries*, says what Zotero and a CSL file *are* (0177's kind), reading as a heading
over them, not as a thing.

## What is decided

1. **A feature may be listed with another** (its manifest's `listedWith`, a feature's id, of the same `scope`): one people
   reach only through that other. It has **no row of its own**: its parts are listed with that feature, set in, as parts
   of it (a part of a part, 0585, is folded under the first that is not one); its page, opened from anywhere (0183), is
   that feature's; and its settings are on that feature's page, under its own name.
2. **It is switched with it.** Where it is on is that feature's choice, read under that feature's id: your default, and
   its exceptions in a workspace or on this device (0657). It has no choice of its own to forget, and none to be left off
   where its row is gone. Its own `onByDefault` counts only where the other's is not there to read.
3. **Where that feature is not listed** (not on this host, or another tab's), it is listed as before, a row of its own.
4. **Reference libraries is listed with the Library, as *Library sources***. The Research card:

   ```
   Library ›  (?)                                  ☑
      Zotero ›           Added: …                  ☑
      CSL JSON file ›    Added: library.json.      ☑
   ```

   The Library's page names them (*With it: Zotero, CSL JSON file*), and under its settings has *Library sources*: which
   libraries `@` searches, and what is written back to each (References' panel, as before). A source's page says *Part of
   Library*.

The hub stays a component of its own: a third party's source still requires `references.sources`, and Devices still
uses `references.libraries` where the Library is off (it is on with the Library, so in practice with it).

## How

- `listedWith` in the manifest (`manifest-schema.ts`): a feature's id, not its own, said only by a component that brings
  a feature, as `scope` and `category` are. The host passes it on (`KnownFeature`, `FeatureStatus.listedWith`, the hub's
  list of features with no workspace open). The kits' declarations are written again (`pnpm compat --write`).
- `features.ts`: `partsOf` takes `listedWith` before `requires`; `chosenOn` and `defaultOn` read the choice under the
  `listedWith` id where one is said, and `featureChoices` with it.
- `SettingsComponents.vue`: a feature listed with one that is listed has no row (`withParts`), is not counted, and is
  not among *With it*; its panels are on that feature's page, titled with its name (`PagePanel.title`); its keys too;
  opening its page opens that feature's.
- References' manifest says `"listedWith": "library"`, its label *Library sources*; the places naming Settings ›
  Components › Reference libraries name the Library.

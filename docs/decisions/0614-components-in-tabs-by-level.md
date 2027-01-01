---
status: done
area: components
changes: [0592, 0610]
---
# 0614 · Settings › Components in tabs by level, each group a card

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1007](1007-a-components-settings-on-its-page.md), [1143](1143-ten-more-open-questions-templates-arrows-and-updates.md) and [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md).
<!-- /made -->

> Asked by the owner (2026-12-10): *"The components settings are still a mess. Let's go back to You, Workspace, and
> Device tabs, and then within that each sub-section should be broken into bounded sections. Make the hierarchies more
> clear."*

**Status: built.** It changes how the list 0592 (step 3) laid out and 0610 drew is shown; what each feature is and
where it is switched (0592) are unchanged.

## What was wrong

0610 made each level a card (For you, how the workspace is organised, This device, Document formats, Blocks, Other
downloads), with the groups (Writing, Organising…) as headings inside it. That left one long page with three depths
drawn alike: a level was a card, a group inside it a bold line in the same card, a row under that. A level ran to some
thirty rows, so where a group ended, and which level one was in, had to be read off headings scrolled out of view.

## Decided

1. **A tab for each level**: **You**, **Workspace**, **Device**, the levels a feature is switched at (0592), kept in
   view as the list scrolls. Settings › Components opens at You. They are not 0585's tiers back (Host, Workspace, You,
   each a column of the same table): each feature is in one tab, the one where its switch is, so nothing is listed
   twice. A tab with something that needs attention says how many beside its name.
2. **Under each tab, a line saying whose its switches are** (You: on for you only, in every workspace; Workspace: on
   for everyone in it or for nobody, set by whoever may change its settings, with how many are on; Device: on or off for
   this device only), and You's **Default or This device** (0486) beside it. The column head each part had (*You · this
   browser*) goes: the tab says it.
3. **Each group a card of its own**, its name and how many as its heading, folded and unfolded from there: the
   features grouped by what each does (0585 §6, 0610). The hierarchy is drawn three ways apart: the tab (a row of tabs),
   the group (a card), the component (a row in it), its parts set in beneath it (0585 step 1).
4. **What is not a feature goes in the tab of the level it belongs to**:
   - **You**: after its groups, *Document formats* (formatting as you type is yours, with its own Default or This
     device) and *Blocks* (those no feature brings), each a card; the app's own (Sidebar, File tree, the theme editor)
     last, folded, as before.
   - **Workspace**: first, the features the workspace has on that this host lacks, a card of their own; the note that
     only its admins change these, under the tab's line.
   - **Device**: after its groups (Code and rendering, The system), *Other downloads*, and *Components from elsewhere*
     (the host owner's, 0196 step 8), which stood at the foot of the whole list.
5. **Needs attention** stays the count at the head (0592 step 3): pressed, it lists only those, as one card in place of
   the tabs, each with its switch where it is switched (that card keeps its column head, as rows from every level are
   in it); *Show all* brings the tabs back.
6. **A component's page opened from elsewhere** (a link to where something is set, 0183) sets the tab to its level, so
   Back from it lands among its neighbours.

## Not decided

- Whether the tab shown should be remembered between openings of Settings.
  *Decided against in [1143](1143-ten-more-open-questions-templates-arrows-and-updates.md).*
- Whether Components from elsewhere belongs under Device or, as an owner's tool, apart from the tabs.
  *Decided against in [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md): it is what this device has.*

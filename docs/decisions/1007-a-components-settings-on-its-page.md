---
status: done
area: interface
changes: [0485, 0417, 0585, 0614, 0610, 0201, 0879]
---
# 1007 · A component's settings on its page: You, Workspace and Host the core's alone; every group folds; a × on a phone

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1008](1008-the-main-panels-drawn-by-the-core.md), [1009](1009-components-settings-by-topic.md) and [1086](1086-connections-a-line-each.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-22); built.** *"For the moment, I want all component settings in the
respective components settings, not in You, Workspace, or Host. Those three should just be for things in core."* And, of
[1006](1006-the-iphones-reports-of-21-december.md)'s two recommendations, *"Done button and Folding in components are
both good as you've recommended. Do that too"*.

## Decided

1. **Host has no features.** Its *This device* card (0485) is gone: a device's feature is switched in Components'
   Device tab and on its page, as it was there too, and its settings for this device (System notifications' kinds) are
   on its page, where there was a link to Host. A place asking for `device` (a component's, a link's) opens that tab.
   *Built.*
2. **Running code's settings on Running code's page**, for the host's owner: beside whether code runs and where (0585),
   what documents may install, whom this computer runs code for, and under Advanced the limits, what a workspace may ask
   for and where packages are kept. To anyone else, what the host allows (0201), there too. Where nothing here can run
   code (a phone), none of it is shown. *Built* (RunSettings.vue).
3. **Rendering's on Pandoc's page**: whom this computer renders for, and Markdown rendered where code runs, offered
   where there is somewhere it runs. *Built* (RenderSettings.vue).
4. **Which component does what several offer to** (0417 §7) is chosen at the top of the tab it is chosen for: the
   Workspace tab, in place of Settings › Workspace; the Device tab, in place of Host. As before, only where there is a
   choice. *Built.*
5. **These are still the host's settings**: kept in the same file, set by the same flags, applied together as Settings
   closes. One refused is said by Done, wherever one is, and the page it is on is shown. *Built.*
6. **Every group in Components folds** (0610): the formats, the blocks, the other downloads and what this host lacks as
   the features' groups do. All start open but those this device cannot use, the app's own among them, and how each was
   left is kept in this browser. *Built.*
7. **On a phone, Settings closes by a × at its top right**, over a bar with the way back to the list, and Done's bar at
   the foot is there only while something waits on it: host settings to apply, or a value refused. *Built.*

## Why

A component's settings were in four places, by who changes them or where they are kept, which is not where one looks
for them: whoever wonders about running code opens Running code. You, Workspace and Host are now what Kuraa is without
its components.

You held none: its Theme card opens the theme editor, whose switch and page are in Components.

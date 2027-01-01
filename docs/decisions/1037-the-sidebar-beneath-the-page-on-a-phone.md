---
status: done
area: apps
changes: [0294, 0994, 1024]
---
# 1037 · The sidebar beneath the page on a phone

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1078](1078-app-testing-round-16.md).
<!-- /made -->

**Status: decided by the owner (2026-12-25), built.** *"I kinda like how in some apps the sidebar opens up kinda behind
the page - can you do the same with the Kuraa iOS app."* 1024 took the swipe from those apps and left this until the lag
on an older iPhone was understood; the owner does not think the two are related. Not tried on an iPhone.

## Decided

1. **The drawer lies beneath the page and does not move.** The page goes aside from over it by the drawer's width, under
   the finger or as the button is pressed, and stands beside it, dimmed a little; pressed, or drawn back, it closes the
   drawer. At every phone's width, whatever the device.
2. **All that is on the page goes with it**: a sheet over it, a peek, and the button at its top left, which used to go as
   the drawer opened, moving the page's top band. Nothing in the page is laid out again.
3. **It is moved as it was painted**, by transforms alone, so that a long document costs no more to move than a short one.
4. A surface whose narrow form is the window's whole width (0417) has the page go aside by all of it.

## Later

- Tried on an iPhone, the older one too. *Done: the owner's iPhone has had it since, and none of their reports since is about it ([1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md)).*

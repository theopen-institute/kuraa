---
status: done
area: interface
changes: [0064, 0095]
---
# 0152 · Settings say less, with more behind a (?)

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0160](0160-dialogs-menus-and-find-from-libraries.md), [0169](0169-settings-say-whose-and-where.md), [0772](0772-your-identity-says-where-it-is-kept.md), [0930](0930-fewer-words-everywhere.md) and [1014](1014-a-line-earns-its-place.md).
<!-- /made -->

> Revises [0064](0064-four-kinds-of-settings.md) (each section says first who it applies to) and
> [0095](0095-components-in-one-table.md) (each component with what it is, beneath its name).

**Status: built.** The owner: *"The settings panel is really, really chatty. There's tons of text
there, far more than should be needed. Scale back the descriptive text, or when it's needed hide it
behind a (?) widget of some sort."*

## What changed

**A (?) beside a setting** (`HelpTip.vue`) holds what more there is to say about it. Pointing at it
or focusing it shows the text beside it; a click keeps it shown until another click, Escape (which
then closes only the text, not Settings) or a click elsewhere. The text is the button's description
for a screen reader either way. It is drawn fixed, so the window's scrolling does not cut it off,
and scrolling closes it.

**What goes behind one:** each section's longer word on who it applies to (You, Components); what a
setting is for or how it works (Other computers, starting points, relays, installs, rendering where
code runs, limits, base images, the packages folder, the host and access code); each kind of
component's line; each component's description, and how a feature stands with others (needs, adds
to, is added to); the Groups, Permissions and changes-at-once explanations; what Leave and Remove
this device do; and what happens as Settings closes.

**What stays in view:** each section's first line, shorter (*Only you, in this browser*); whatever
says how something stands or why it cannot be done (a feature waiting for another, one off on the
host, a tool's download state, why the owner cannot leave, set by a flag); warnings beside a
choice that gives code more (changing files, the network). Labels that were sentences are short
(*Starting points (address:port, one per line)*, *Packages and tools folder*, *Write to the file
after a pause of (seconds)*); the subpanel links of You have their titles alone.

Components' footer (which the host has is decided as it starts, and the flags) is the (?) by its
first line.

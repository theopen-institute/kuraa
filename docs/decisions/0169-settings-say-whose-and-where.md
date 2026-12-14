---
status: done
area: interface
changes: [0064, 0152]
---
# 0169 · Settings say whose they are and where they are kept, plainly

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0201](0201-settings-the-hosts-the-workspaces-and-yours.md), [0230](0230-workspace-settings-tidied.md) and [0769](0769-your-identity-says-where-it-is-kept.md).
<!-- /made -->

> Revises the first line of each Settings section ([0064](0064-four-kinds-of-settings.md), made
> shorter by [0152](0152-settings-say-less.md)).

**Status: built.** The owner, of You's *Only you, in this browser.*: *"What purpose does this info
have? It's not even true (many will access from app)."* And, of the fix: *"improve those taglines
to make it clear that's what you're doing."*

## What changed

**Each section's first line says what it is telling you**: who its settings apply to, then where
they are kept. Made short by 0152, the lines read as captions (*Only you, in this browser.*,
*Everyone using it, and every workspace on it.*) and not as what they are.

| Section | Its first line |
| --- | --- |
| You | Applies to you alone. Kept on this device, not shared or synced. |
| Document | Applies to everyone who opens "…". Saved in the file. |
| Workspace | Applies to everyone in "…". Kept in the workspace. |
| Host (this computer's) | Applies to everyone using this host, in every workspace on it. |
| Host (elsewhere) | Applies to everyone using this host. Only whoever runs it can change it. |

Components' line (what the app can do, and where each part is on) is not of this kind and is as it
was.

**What is yours alone is kept "on this device", not "in this browser".** In the desktop app there
is no browser to speak of; the app's own web view keeps it. What the line is for is still said:
your name, colour and the rest are not given to anyone else, and do not follow you to another
device. The same words elsewhere follow: a component hidden for you, formatting as you type, whose
comments are shown, your daily word target.

## What it does not say

A browser and the app on one computer, or two browsers, each keep their own: *this device* is
slightly too broad there. Saying so in every place would bring back the chattiness 0152 took away;
*this device* is right for the app and near enough for a browser.

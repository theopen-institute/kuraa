---
status: done
area: interface
changes: [0647, 0638]
---
# 0722 · Settings in parts, each under a heading

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0900](0900-a-testers-fifth-round-second-quick-batch.md) and [0947](0947-a-servers-settings-saved-as-changed.md).
<!-- /made -->

> Amends [0647](0647-your-servers-as-people-are-listed.md) and [0638](0638-a-servers-settings-from-the-app.md): a
> server's own view, one card with small headings inside it, is a card for each of its parts.

**Status: asked for by the owner (2026-12-13); built.** Of a server's own view (Settings › You › Your servers › a
server): *it needs to be broken down into subsections. The wall of text is too much. As a general rule, settings should
be broken down into parts, with a clear header, and ideally less than a full window size of content. It can go longer
than this, but if it starts getting longer it's a sign there's too much.*

## Decided

1. **The rule, for all of Settings.** Each part of a section or a subpanel is a card of its own
   (`settings-part`) under a clear heading (its `pref-group`'s legend), and is ideally shorter than the Settings
   window. A part that runs longer is a sign there is too much in it: split it, or fold what is seldom needed (a
   list of every component, a log) under a line saying what is in it.
2. **A server's own view, by that rule.** Its one card, with headings inside, becomes these cards: **Status** (your
   role, whether it is reached, Check again, what was recovered); **Workspaces** (New workspaces, then this device's
   workspaces to add it to, [0718](0718-a-server-added-to-several-workspaces.md)); **Owner and admins**; **From a
   browser**; its settings as **Settings** (name, days kept, updates, the last changes), **Server devices**,
   **Accounts** and **Mail** (the sender, the mail server, a test mail); **People with accounts**; **Workspaces
   given**; **For people with accounts**; **How it stands**; and, last, **Remove from your servers**.
3. **One Save for the settings' four cards.** They stay one form, saved and restarted together as before: its bar
   (Revert, Save, Restart…, what is not yet in effect) beneath Mail, kept at the window's foot while there are changes
   and any of the four is in view, so a change made in the first is saved without looking for the button.
4. **What an action says, in its card.** A message or an error is shown in the card where it was done (Add an
   admin…'s words under Owner and admins, a failed invitation under People with accounts), not at the view's foot.
5. **For people with accounts** folds its list of components, a row each (more than a window), under a line saying
   how many are set (*Components: 2 set, 31 as they choose*). A component it does not set now shows *As they choose*,
   where its select was blank.

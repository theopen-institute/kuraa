# 0486 · Your component choices follow you, or stay on this device: said in Components

**Status: asked for by the owner (2026-12-07); built.** It changes how [0241](0241-set-differently-on-this-device.md)
shows [0201](0201-settings-the-hosts-the-workspaces-and-yours.md)'s override (its step 2) in Settings › Components'
You tab. What an override is, where it is kept and how it is applied are as 0201 and
[0205](0205-your-settings-kept-in-step.md) have them; your email and your workspaces' keys keep 0241's way.

The owner, asking how to override your component settings on one device, then of 0241's way: *"This interface is
still confusing. Is there a better way? I like how it's minimal, but it's not intuitive."* Of what is below: *"It's a
good idea, but keep it in the components section."*

## What was there

In the You tab, *Set differently on this device* beside the Document formats and Features headings, seen only as the
pointer or focus was on the heading; once chosen, beneath it a *This device* mark, *Your other devices use your usual
choices*, and *Use those here too*. So:

- **Found only by chance**: nothing said it was there until the pointer happened on a heading.
- **Nothing seemed to happen**: choosing it copied the choices to this device and changed none of them, yet where the
  next change was kept had changed.
- **What it covered was unsaid**: on a heading, it reads as the heading's; that it was all of formatting as you type,
  or every feature you hid, was not said.
- **An idea of its own**: *overriding* a setting, where most people know *choosing what syncs* (a browser's sync
  settings, an editor's).

## What is decided

- **Said as what syncs.** At the You tab's head, beneath *How it works for you alone*, one line: *Your choices here
  follow you to every device.* and *Keep some on this device only…*. Nothing beside a setting.
- **A short list.** The link opens, beneath the line, each choice that may be kept here, by what it is, with a menu:
  *Follows you* or *This device only*: **Formatting as you type** and **Which features are shown**. Beneath them what
  each means: kept here, a change made here stays here; following you again, this device takes your other devices'
  choices. The link says *Done* while it is open.
- **Kept here, said where it applies.** A kind whose choice is this device's has *This device only* beside its heading,
  always (not on pointing), and the line says *…except those kept on this device only* with *Change…*. The mark opens
  the list, its choice focused.
- **In Components.** The list is in the Components section's You tab, where those choices are made, not in Settings ›
  You or This device (the owner's).
- **The columns say it as before**: the You column's *your devices* or *this device*, and the explanations
  *on all your devices*, as 0241 has them.

Other ways were weighed:

| Way | Why not |
| --- | --- |
| The line and its list at the foot of Settings › You, for your email and keys too | the owner: keep it in Components |
| A switch atop the tab, *Every device* or *This device* | 0241's reason: a change made in the wrong one unseen |

## As built

- `FollowYou.vue`: the line, its link and the list (`v-model:open`, shared with the marks; `show(key)` opens it with a
  choice focused), each choice a `select` that calls `DeviceOverrides.toggle`.
- `SettingsComponents.vue`: the list under the You tab's first line where your settings follow you (`here`); a kind's
  *This device only* mark (`here-editorsOff`, `here-featuresHidden`) opening it. `DeviceOverride` is no longer used
  there (it stays for your email and your workspaces' keys).
- Strings: `S.components.followYou`.
- Tried by hand in `pnpm dev` with `KURAA_YOU=on` and a scratch identity: the line, the list opened, formatting as you
  type kept here and marked beside Document formats, the list closed and opened again from the mark with its choice
  focused, and given back to *Follows you*, the mark gone.

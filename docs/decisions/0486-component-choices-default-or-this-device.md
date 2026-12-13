---
status: done
area: components
changes: [0201, 0241]
---
# 0486 · Your component choices: Default or This device, beside each kind in Components

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0657](0657-a-persons-feature-set-otherwise-on-its-page.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-07); built.** It changes how [0241](0241-set-differently-on-this-device.md)
shows [0201](0201-settings-the-hosts-the-workspaces-and-yours.md)'s override (its step 2) in Settings › Components'
You tab. What an override is, where it is kept and how it is applied are as 0201 and
[0205](0205-your-settings-kept-in-step.md) have them; your email and your workspaces' keys keep 0241's way.

The owner, asking how to override your component settings on one device, then of 0241's way: *"This interface is
still confusing. Is there a better way? I like how it's minimal, but it's not intuitive."* Of a line and a list of what
*follows you* at the You tab's head: *"It's a good idea, but keep it in the components section"*; then, of that built:
*"Move each bar to the sections they cover, and get rid of 'follows you'... that's strange. Call it 'Default' and
'This device'."*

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

- **A menu beside each kind's heading**, always shown: beside **Document formats** for formatting as you type, beside
  **Features** for which are shown. Each is **Default** or **This device**. Nothing at the tab's head, nothing seen
  only on pointing.
- **Default** is the same on all your devices (0205); **This device** keeps that kind's choices here, a change made here
  staying here. Set back to Default, this device takes your other devices' choices. Said in the menu's tooltip.
- **This device stands out**: the menu in the accent colour while it is this device's.
- **In Components.** Beside the choices it governs, not in Settings › You or This device.
- **The columns say it as before**: the You column's *your devices* or *this device*, and the explanations
  *on all your devices*, as 0241 has them.

Other ways were weighed:

| Way | Why not |
| --- | --- |
| A line and a list at the foot of Settings › You, for your email and keys too | the owner: keep it in Components |
| A line at the You tab's head (*Your choices here follow you to every device*), opening a list of *Follows you* or *This device only*, a kind kept here marked beside its heading | built first; the owner: each menu by the section it covers, and *follows you* strange |
| A switch atop the tab, *Every device* or *This device* | 0241's reason: a change made in the wrong one unseen |

## As built

- `DeviceChoice.vue`: a kind's menu, *Default* or *This device*, calling `DeviceOverrides.toggle`
  (`device-choice-editorsOff`, `device-choice-featuresHidden`).
- `SettingsComponents.vue`: the menu in each kind's head in the You tab, where your settings follow you (`here`).
  `DeviceOverride` is no longer used there (it stays for your email and your workspaces' keys).
- Strings: `S.components.deviceChoice`.
- Tried by hand in `pnpm dev` with `KURAA_YOU=on` and a scratch identity: Document formats set to This device and
  marked so, Features left at Default. Setting one back to Default was tried with the earlier list, through the same
  `toggle`.

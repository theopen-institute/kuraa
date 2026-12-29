---
status: done
area: interface
changes: [0201]
---
# 0241 · Set differently on this device: offered when asked for, not a checkbox beside every setting

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0486](0486-component-choices-default-or-this-device.md) and [1085](1085-once-each-and-said-plainly.md).
<!-- /made -->

> Changes how [0201](0201-settings-the-hosts-the-workspaces-and-yours.md)'s override of a setting of
> yours on one device (its step 2) is shown, and which of your settings offer it. What an override is,
> where it is kept and how it is applied are as 0201 and [0205](0205-your-settings-kept-in-step.md)
> have them.
>
> In Settings › Components' You tab, shown since as [0486](0486-component-choices-default-or-this-device.md) has it: a menu
> beside each kind's heading, *Default* or *This device*, always shown.

**Status: built.** The owner, of Settings › You: *"The 'Only on this device' checkboxes everywhere are
annoying, and they're also unclear. Is there another, better way to allow device-specific overrides
in the settings?"*; then, of what is below: *"yes, implement that"*.

## What was there

Beneath your name, your email and your colour, and in Components' You tab beside formatting as you
type and the features you hid, a checkbox, *Only on this device*. So:

- **A row and a decision for every setting**, for something rarely done.
- **Unclear**: *only on this device* could say where the setting is kept, where it applies, or that it
  exists only here; what turning it off did was in a tooltip alone.
- **Said against itself**: the section's first line still said *Kept on this device, not shared or
  synced*, from before your settings followed you (0205), above checkboxes that only mean anything
  because they do.

## What is decided

- **Nothing beside a setting until asked for.** As the pointer or focus is on a setting that offers it
  (always, on a touch screen), its name has beside it *Set differently on this device*. Chosen, the
  value it has now becomes this device's, and the field is focused to be changed.
- **Once set differently, said beneath it**: a mark, *This device*; what your other devices use (*Your
  other devices use peter@…*, a colour with its swatch; *your usual choices* for formatting as you type
  and the features you hid); and *Use that here too*, which gives it up, yours applying again. In place of
  turning a checkbox off.
- **Which settings offer it**: your **email** (a work computer crediting a work address), **formatting
  as you type** and **the features you hid**. Not your **name** or **colour**: those are how others see
  you beside what you type, and differing by device would only confuse them. One of them set
  differently before this still shows its note, so it can be given up.
- **The section's first line says what is so**: where your settings follow you, *Applies to you, on
  every device of yours.*, its (?) saying which settings can be set differently on one device, and that
  your theme is still chosen on each (0196 keeps themes in the browser). Elsewhere, as before: *Kept on
  this device, not shared or synced.*
- **Components' You tab says the same**: where your settings follow you, its You column is *your
  devices* (*this browser* before), or *this device* while the features you hid are set differently
  here; its explanations and a feature's settings for you say *on every device of yours*.
- **The form shows a change from elsewhere** (a setting given up here, another computer's change) as it
  comes, unless that field is being typed in; it had kept what it showed when opened.

Other ways were weighed:

| Way | Why not |
| --- | --- |
| A switch atop You, *Every device* or *This device*, each setting edited in the one chosen | easy to change a setting in the wrong one without seeing it; what is overridden is seen only by switching |
| No override for any of the three | an email kept apart on a work computer is a real need |

0201's *Left open* still stands: layout settings, when they come, may be better kept in You by screen
size than overridden on each device.

## As built

- `DeviceOverride.vue`: `part="offer"` (beside a setting's name, where `offered`) and `part="note"`
  (beneath it, where set differently), for a value, a colour or a set of choices.
- `you.ts`: `useYou` gives `everywhere`, your settings as the hub keeps them, for the note; the
  `DeviceOverrides` type (`on`, `yours`, `toggle`) is what Settings is given.
- `SettingsForm.vue`: each of your name, email and colour a field with a head (its label, and the
  offer); `SettingsComponents.vue`: the offer in a kind's head in the You tab, the note beneath it.
- Strings: `S.settings.setHere`, `here`, `otherDevicesUse`, `useThat`, …; `S.sections.youScopeKept`,
  `youHelpKept`; `S.components.levels.youWhoKept`, `youWhoHere`, `youAboutKept`, `editingAboutKept`,
  `featureSettingsYouKept`. *Only on this device* (`onlyHere`) is gone.
- Tried by hand in `pnpm dev` with a store of its own (`KURAA_YOU=on`, `KURAA_PERSON` a scratch
  identity): the offer seen on pointing, the email set differently and changed, the store keeping the
  other; *Use that here too* putting it back in the field; a colour set differently before still
  noted; Components' You column following. `you.test.ts` checks what your other devices use is given.

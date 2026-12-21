---
status: done
area: components
changes: [0486, 0592]
---
# 0657 · A person's feature set otherwise on its page; Settings' explanations behind (?)

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0772](0772-your-identity-says-where-it-is-kept.md).
<!-- /made -->

> Changes [0592](0592-components-say-where-they-are-relevant.md) (one switch per feature, at its level) for a person's
> features: the switch in the list is your default, and a feature's page sets exceptions to it, for one workspace or on
> this device. Changes [0486](0486-component-choices-default-or-this-device.md)'s *Default or This device* menu for *Which
> features are on for you*: gone, its work done per feature on its page. Extends
> [0152](0152-settings-say-less.md) (settings say less, the rest behind a (?)) to the lines Settings drew under its
> headings.

**Status: asked for by the owner (2026-12-12); built.** The owner: *"Throughout the settings panel, especially in
components, there's lots of useless text like 'What the app can do, and where each part is on.' Pare back as much of
it as we can, and move important details to (?) tooltips. Additionally, each component in 'You' now has a details
sub-menu. That is now the correct place to put workspace-specific and device-specific overrides on the default. The
main page turns it all on and all off, and the details page allows more fine grained control."*

## What was there

Each Settings section opened with a line under its name saying whom it applies to, some with a (?) beside it; Settings
› Components added a line under each tab, one under some cards, one over each settings panel on a component's page,
and one over its keys. Read once, they said nothing new the next time, and pushed the switches down.

A person's feature (0417 §10) had one switch, for you in every workspace (0592). The only way to have it otherwise
anywhere was 0486's menu at the head of the You tab, which kept *the whole list* on this device: there was no way to
have Corkboard on in one workspace and off in the others, or Read aloud off on a phone alone.

## What is decided

### Explanations behind (?)

- **A section's line under its name** (whom it applies to, and what its (?) said) is one (?) beside its name.
  Components' own line (*What the app can do…*) is gone: the (?) says who decides which components the host has.
- **Settings › Components**: the line under each tab, and the note that only some may change the workspace's, are one
  (?) at the head of the list, beside the count, saying each tab's in turn. The workspace's *n of m on* is gone (the
  switches show it). The lines under Document formats, Blocks and Needs attention are (?) beside their names.
- **A component's page**: whom its settings are for is a (?) beside *Settings* where it has one panel, a small heading
  over each where it has two (the workspace's and yours); where your keys are kept is a (?) beside *Your keys* (and
  beside each key's name).
- **Elsewhere**: This device's features' note, Host's styles' warning and the workspace order's instructions are (?)
  beside their headings.

What says how something stands (a problem, *not added yet*, *in use: …*) stays where it is, as do the warnings beside
a switch that gives code more (*Code could then rewrite or delete anything…*): they are read at the moment they matter.

### A person's feature: your default, and exceptions on its page

- **The list's switch is your default**: on or off for you in every workspace and on all your devices, as before.
- **Its page has the same switch, *On for you*, and under it *Except***: *On this device*, then *In “…”* for each
  workspace this device holds, each a menu of **Default (on/off)**, **On** and **Off**.
- **Which wins**: this device's choice, then the open workspace's, then your default (then the manifest's
  `onByDefault`). A device's choice comes first because it is usually about the device (a feature you do not want on a
  phone), whichever workspace is open.
- **Where any is set, the switch is mixed** (indeterminate), in the list and on the page. **Switching it sets the
  feature the same everywhere**: the default changed and every exception for it given up, this device's and each
  workspace's, as the owner asked (*"the main page turns it all on and all off"*).
- **Kept**: a workspace's exceptions are yours, kept with your settings (`personFeaturesIn`, 0205), so they follow you
  between your computers; a workspace is named there by its own id where it syncs (0394), the same on every device,
  else by its id on this hub's list (as 0463's order names it). This device's are its own, in this browser
  (`kuraa:features-person-here`), as 0201's overrides are, never sent.
- **0486's menu for the whole list goes**; a list already set differently on this device becomes this device's
  exceptions, feature by feature, where it differs from your default, and the list is yours again. The menu stays for
  formatting as you type (Document formats).
- Only a person's features have exceptions: a workspace's is the workspace's for everyone in it, and a device's is the
  device's already.

## How

- `features.ts`: `FeatureChoices` takes `workspace` and `here`; `chosenOn` reads a person's feature as `here`, then
  `workspace`, then `person`; `defaultOn` is the default alone (the switch); `withException`, `withoutExceptions`,
  `exceptionsOf` and `exceptionKey` keep the map by workspace.
- `featureStatus.ts` holds `personIn` and `personHere` beside `personChosen`, and fills `choices` from the open
  workspace's key (`workspaceKey`, from App: the open hub workspace's `workspace ?? id`). So every use of `chosenOn`
  (which features run, how they stand, Settings) takes the exceptions without more.
- `App.vue`: `setPersonFeature` gives up the feature's exceptions; `setPersonFeatureIn` and `setPersonFeatureHere`;
  `personFeaturesIn` in your settings, applied as they come; the one-time carrying over of 0486's whole-list override.
- Host: `YouSettings.personFeaturesIn`, checked (`switchedIn`: at most 500 workspaces, ids of 200 characters, feature
  ids as `FEATURE_ID`); a workspace's host reads its own exceptions for the backup kinds it makes (by `kuraa.workspace`).
- `SettingsComponents.vue` passes the exceptions to `ComponentPage.vue` (`PageException`, `component-exceptions`,
  `exception-here-<id>`, `exception-in-<id>`); the list's person switch is `defaultOn`, `indeterminate` where
  `excepted`.
- Specs: scope.spec's *a person's feature set otherwise…*; preferences.spec and components.spec read the scope and the
  tabs' lines behind their (?).

## Not decided

- Exceptions set for a workspace this device does not hold are kept but not listed here (they are given up by the
  list's switch, like the rest). *Answered in the item itself.*
- The host's other uses of your default (which backups a new workspace is offered, which a backup is copied from)
  read the default alone: they are not of one open workspace. This device's exceptions do not reach the host.
  *Settled by [1000](1000-what-the-review-of-21-december-found.md) (R7): the host reads your choices as the page does
  (feature-kit's `onForYou`), with the workspace's exceptions where there is one; this device's are kept by its hub
  (`personHere`), and reach the host.*
- Formatting as you type keeps 0486's menu for the whole list; per-format exceptions on a format's page would follow
  the same pattern. *Done in [0662](0662-formatting-as-you-type-set-otherwise-on-its-page.md).*

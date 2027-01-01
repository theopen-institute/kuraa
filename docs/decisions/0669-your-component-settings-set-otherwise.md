---
status: done
area: components
---
# 0669 · A component's settings for you set otherwise in a workspace or on this device

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1093](1093-a-change-to-your-settings-as-its-steps.md) and [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md).
<!-- /made -->

> Extends [0657](0657-a-persons-feature-set-otherwise-on-its-page.md) and
> [0662](0662-formatting-as-you-type-set-otherwise-on-its-page.md) (whether a feature or a format is on: your default,
> with exceptions for a workspace or this device) to a component's own settings for you (`ctx.you`,
> [0205](0205-your-settings-kept-in-step.md) part 4, drawn by its `you` panel, [0417](0417-feature-5-shell-and-surfaces.md)
> §1). `shell.settings` 1.1.

**Status: asked for by the owner (2026-12-12); built.** The owner: *"Should we allow the You settings to have
workspace-specific overrides, in addition to device-specific overrides? How should that work?"*, then, given the
proposal below, *"write the decision record and build it"*.

## What was there

Whether a feature of yours is on could be set otherwise for one workspace or on this device (0657), but its settings for
you could not: `ctx.you` was one set of values, the same in every workspace and on all your computers. Settings › You's
own *Set differently on this device* (0201, 0241) covers your email and the workspaces' order, not a component's
settings. So smart punctuation could not be off in the one workspace written in a language whose quotes it gets wrong,
nor the formatting bar's fading off on a phone alone.

## What is decided

- **A component's settings for you have your default, and may be set otherwise in a workspace or on this device**, a
  setting at a time, as 0657 has it for on and off.
- **Which value wins**, for each of its settings: this device's, then the open workspace's, then your default, as for
  on and off (a device's choice is usually about the device, whichever workspace is open).
- **The component says whether its settings may be set otherwise, and where**: its `you` panel's `varies`, `workspace`
  and or `device`. None said, none offered: an account, a key or the list of your devices means nothing per workspace.
  The text editor's (smart punctuation, the bar fading while you type) says both.
- **On its page**, over that panel, **For**: *Everywhere* (your default), *On this device*, then *In “…”* for each
  workspace this device holds, those set otherwise marked. The panel is drawn for the place chosen, showing your default
  with what is set otherwise there, and what is changed in it is kept there. Where any is set otherwise, *Use your
  default here* gives it up. Changing your default leaves what is set otherwise as it is: unlike a switch, a setting
  differs from your default in one thing, and the rest still follows it.
- **The component reads one set of values** (`ctx.you.get()`), as it did: the host lays them one over another for the
  open workspace on this device, and tells it (`onChanged`) as the open workspace changes, as well as when they do. So a
  component that only reads its settings needs nothing new. A change it makes outside its panel (`ctx.you.set`) is kept
  where each setting it changes comes from: this device's where set otherwise here, else the workspace's, else your
  default; so the change is seen.
- **What a place keeps**: only the settings that differ from your default there. One taken away there (absent, where a
  component reads absent as its default, as smart punctuation does) is kept as null, and read as absent.
- **Kept**: a workspace's with your settings (`featuresIn`, by workspace as `personFeaturesIn` names them, then by
  component), so they follow you between your computers; each component's in each workspace kept whole, the later
  change winning, as 0657's exceptions are. This device's in this browser (`kuraa:you-features-here`), never sent.
- **Only where your settings follow you** (your hub keeps them, not only read: 0205, 0582), as 0657's exceptions are:
  elsewhere a component's settings are this browser's already, and no place is offered.

## How

- page-kit: `SettingsPanel.varies` and `SettingsPanelFrame.you` (the settings for the place chosen, which a panel that
  says `varies` reads and writes), `@since shell.settings 1.1`; `shell.settings` 1.1.
- Client: `youLayers.ts`, the layering (`layered`, `differences`, `routed`); `you.ts` keeps this device's
  (`kuraa:you-features-here`) and gives `featureSettings` laid for the open workspace (`workspaceKey`, App's
  `openWorkspaceKey`), `featureAt`/`setFeatureAt` for a place, `featureSet` (which places have any), and tells a
  component as the open workspace changes. `SettingsComponents.vue` gives `ComponentPage.vue` a panel's places
  (`PagePanel.places`), the page its *For* menu (`panel-place-<id>`) and *Use your default here*
  (`panel-place-reset-<id>`), the panel drawn again for each.
- Host: `YouSettings.featuresIn`, each `featureIn:<component>:<workspace>` an entry of its own, checked (a component's
  id as `FEATURE_ID`, a workspace's of at most 200 characters, at most 64 KiB a component in a workspace).
- text-editor: its panel says `varies: ['workspace', 'device']` and draws through `frame.you`; manifest
  `shell.settings` 1.1.

## Not decided

- A feature's part for you on the host (`PersonContext.settings`, 0417 §4) reads your default alone: it is not of one
  workspace, and this device's settings do not reach the host. *Known limit.*
- Settings › You's own settings (your name, email, colour, theme…) set otherwise for a workspace: your email per
  workspace (one for work, one for yourself) is the case for it; not done here.
  *Decided against in [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md).*
- Settings set otherwise for a workspace this device does not hold are kept but not listed, as 0657's are.
  *Answered in the item itself.*

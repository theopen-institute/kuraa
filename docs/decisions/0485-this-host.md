# 0485 · This host: This device and Host one section; This document, This workspace

**Status: asked for by the owner (2026-12-07); built.** It joins [0417](0417-feature-5-shell-and-surfaces.md) §10's
Settings › This device to Host ([0064](0064-four-kinds-of-settings.md)), and renames three of Settings' sections.

The owner asked what the difference was between This device and Host. In the Kuraa app the host runs on the same
computer, so the two looked like one thing said twice ("Host · This computer"); they came apart only in a browser
signed in to a server. Told so, they chose: *"merge This Device and Host everywhere, both on desktop and while logged
into a server"*, and *"Document => This Document, Workspace => This Workspace, Host => This Host"*.

## Decided

- **This host**, one section, in the Kuraa app and in a browser on a server alike: first *This device's features*
  (the menu bar, pop-up menus, taps, notifications: on or off for this device only, kept on it) and which feature does
  what here where several offer to; then the host's settings (battery and data, links from other apps, other computers,
  running code, new workspaces), its owner's to change. The window has six sections, not seven.
- **What it says first**: in the app, that it applies to this computer, whoever uses it, in every workspace on it; in a
  browser on a server, that this device's features are changed here and the host's settings only by whoever runs it.
  Its (?) says what each half is. Beneath its name in the list: *This computer* in the app; in a browser, how many of
  this device's features are on (it is no longer greyed out there, as they can be changed).
- **This document, This workspace, This host**: the sections' names in the list, and wherever the app, the wiki and
  the code's comments say *Settings › …*. The document's and the workspace's own names stay their headings. Written in
  sentence case, as the app writes every name (*This device* was).
- **A place asking for This device** (`{ section: 'device' }`, page-kit's `SettingsPlace`, as a component may ask)
  opens This host: the kit is unchanged.
- Settings › Components keeps its *Host* tab: it is the host's components, not this section.

## Why one section

Whoever is in front of the app sees one machine. What this device does and what its host does were two lists of the
same computer's settings, one of them two or three items long, and the difference between them was said nowhere it
was needed. In a browser on a server the two are different machines, but the host's half there is only shown, so
what is changed in the section is still this device's.

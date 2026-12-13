---
status: done
area: interface
---
# 0183 · Settings opened at a place

**Status: built.** A component can open Settings where something it speaks of is set: a section, or in
Components a kind's tab and one component's own settings. The Library's *Add your Zotero key in
Settings › Components › Reference libraries…* now links there, opening Zotero's own settings, where the key
goes.

The owner: *"Where it shows this text: 'Add your Zotero key in Settings...', is it possible to create a link
that opens the settings panel to exactly that location?"*

## What is decided

### A place in Settings

Settings opened only at one of its five sections (0064). It now opens at a **place**
(`SettingsPlace`, in `@kuraa/feature-kit/client`):

- `{ section: 'you' | 'document' | 'workspace' | 'host' }`: a section, as before.
- `{ section: 'components', kind?, id? }`: Components, at a kind's tab (`ComponentKind`: `formats`,
  `features`, `engines`, `environments`, `tools`, `syncs`, `references`, `devices`), and with `id` that
  component's own settings, as its row opens them: a sync's, a reference library's, a device's; a feature's
  for the workspace, else yours (its row may have both: the workspace's is the one shared, so the one first).

A kind the host does not have opens at Components as it would have opened; an `id` it does not have opens at
the tab. The component's settings open once the host has said it has the component (its list comes after
the window opens), unless the person has chosen something meanwhile: what they chose is not taken from them.

### Asked for by a component

`FeatureClientContext.openSettings?(place)`. Optional: a core from before it does not give it, and a component
then says the place in words alone, as before. Not a change to the contract that breaks anything, so the
contract's version stays.

### The Library

Its two notes that name the place, no key added (*Add your Zotero key in Settings › Components › Reference
libraries to browse your library here.*) and every library switched off (*Every library your key reaches is
switched off, in Settings › Components › Reference libraries.*), show the place as a link (`SettingsNote`). It
opens the source's own settings where there is one to open (the one source with no key; the one source with
a key), else the tab. The key added and the libraries switched on there show in the Library at once, as they
did.

## Not now

**The host's messages that name the same place.** The host says the same words in three places: the reason
citation search gives when no library can be searched, a citation or an update refused (409) for that reason,
and a note refused (403) for a key that may not write. None of them is a link:

- The search's reason is shown nowhere: `@` offers what the document's bibliography has, and the library's
  matches only where there are any. Offering a key to everyone typing `@` would be a nuisance to anyone who does
  not use a reference library. *Decided against: offering a key to everyone typing @ would be a nuisance.*
- The refusals reach a person as a notice (`notify`), which a component gives as words alone. The client's
  notices have buttons of their own already (*Restart now*), so a notice from a component could carry *Open
  Settings*: `notify` given an action, or a place. Of the three, only the note refused for a key that may not
  write is likely; the others come about only in a race (a library switched off while the Library is open).

So none was changed, until a notice with an action is wanted for more than one message.

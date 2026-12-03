# 0292 · Your name is your identity's

Interprets [0035](0035-identities-and-signing-keys.md) (an identity, with a name, vouching for each computer's
signing key) and [0205](0205-your-settings-kept-in-step.md) (your settings, your name among them, kept in
step among your computers); settles what [0136](0136-what-a-review-of-the-whole-application-found.md) left: *"someone's
name in Settings differs from the one their identity gives."*

**Status: built.** The owner, renaming themselves in Settings → You from "Peter Graif" to "Peter" and finding
Workspace → People still saying "Peter Graif": *"Is that intentional?"*, then *"yes, go ahead. Don't worry about old
versions of Kuraa."*

## What was wrong

There were two names, and nothing kept them together:

- **The name in Settings → You** is a setting in your settings' workspace (0205), used for presence and the name
  your edits are made with. Changing it changed only that.
- **The name others see** (People, a comment's author since 0136, who changed what) is your identity's: written in
  `person.json` when the identity was made, and said in each workspace in the vouch its identity signs for each of
  your computers' keys. Nothing renamed an identity, so it said the first name for good.

And a person's name, in a workspace, was each key's own: the name in the latest vouch *for that key*. Had one
computer said a new name, another computer's key, vouched for once with the old one, would have kept it.

## What Kuraa does now

**One name: the one in Settings → You, which your identity takes.**

- **Your identity takes your settings' name** (`hub.ts`, `nameIdentity`): when your settings change, here or merged
  from another computer of yours, and when the hub starts, a name set there that differs from the identity kept on
  this computer is written into it (`person.ts`, `renamePerson`: its keys and log as they were; written beside it and
  renamed over it, so the key in it is never half written). Then every workspace says it again, as when an identity is
  made or imported (`personChanged`): the vouch, signed anew with the new name, since `vouch` says one again whenever
  the name differs from the one on record.
- **Each of your computers does so for itself**, as your settings reach it: an identity is kept on each, and each
  signs its own key's vouch.
- **A person goes by the latest name their identity said for any of their keys** (`who.ts`): the latest by their
  identity's key, then by when it was said, as each key's name already was. So one computer's new vouch renames them
  wherever they are known, though their other computers' keys, a seat on a server (0174) or a computer approved from
  another (0170), which cannot sign a vouch themselves, were last vouched for with the old name.
- Nothing where no name is set in your settings, or where no identity is kept on this computer (a seat, a computer
  approved from another): the name others see is then as before.

## Not done

- **Older Kuraa** still names someone by each key's latest vouch, so a person may show there with the name one of
  their computers said last. The owner: not to be worried about.
- A name is still not unique, nor checked against anyone's: two people may call themselves the same.

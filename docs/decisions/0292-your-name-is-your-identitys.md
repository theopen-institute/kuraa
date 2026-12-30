---
status: done
area: people
---
# 0292 · Your name is your identity's

Interprets [0035](0035-identities-and-signing-keys.md) (an identity, with a name, vouching for each computer's
signing key) and [0205](0205-your-settings-kept-in-step.md) (your settings, your name among them, kept in
step among your computers); settles what [0136](0136-what-a-review-of-the-whole-application-found.md) left: *"someone's
name in Settings differs from the one their identity gives."*

**Status: built.** The owner, renaming themselves in Settings → You from "Peter Graif" to "Peter" and finding
Workspace → People still saying "Peter Graif": *"Is that intentional?"*, then *"yes, go ahead. Don't worry about old
versions of Kuraa."* Asked whether renaming should be harder: no, but renames and clashing names shown, *"yes, add
both … Include an id tag, not the inviter"*; and a step to confirm a new name.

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

## A change asked for, and shown

A name was never checked nor unique: anyone could join as "Ada" from the start, and what anyone may do follows their
identity, never their name. A wait or an admin's yes would stop no one who joins under a name not theirs, and would
weigh on whoever changes theirs for good reason. So a rename is one deliberate step, and what could mislead is shown:

- **Your name asks before it is saved** (`SettingsForm.vue`): changed in Settings, it is no longer saved on leaving the
  field, as your email and colour are; *Change name* (or Enter) saves it, *Cancel* puts it back, and a name not
  confirmed when Settings closes is let go. Beside the buttons: everyone in your workspaces will see it. The owner:
  *"so people don't just change it over and over casually."*
- **People says what someone's name was** for a month after this device saw it change (`RECENTLY_RENAMED`): "formerly
  Peter Graif", beside the name, in the list and in their own view. Each device notes the names it has seen its people
  go by (`namesSeen.ts`, `.git/kuraa/names-seen.json`, beside the records) as People is read, and when one changes,
  what it was and when. Not from the records: a workspace keeps only the latest vouch for each key (`recordStore.ts`),
  so once every computer of theirs has said the new name, the old one is on record nowhere. Nor said in the vouch: a
  record anyone passing it on could add to. A device that never saw the old name says nothing of it, as no one there
  was misled by it.
- **Two people of one name are told apart by the start of their identity's ID** (`idTag`: six hex digits), beside the
  name in People and after it wherever a feature names them (a comment's author: "Ada (3f9a2c)"). Names are the same
  as people would read them: case, spacing and how a letter is written aside (`sameName`, NFKC). Not who invited them:
  the owner's choice, as an ID cannot be had by choosing it, and one inviter may have invited both.

## What renaming costs

One vouch record per workspace for each computer of yours that keeps your identity: a few hundred bytes, signed once,
copied to everyone's devices. It replaces the one before for the same key, so renames do not pile up in the records,
and an old name leaves them once each of your computers has said the new one. What does keep every name is git: each
commit carries its author's name as it was, for good.

## Not done

- **Older Kuraa** still names someone by each key's latest vouch, so a person may show there with the name one of
  their computers said last. The owner: not to be worried about. *Decided against: the owner, not to be worried about.*
- A name is still not unique, nor checked against anyone's: two people may call themselves the same, told apart only
  by the tag. *Known limit.*
- Commits keep the name their author went by then: someone who changes their name for good cannot take the old one
  out of a workspace's history. *Known limit.*

---
status: done
area: people
changes: [0044, 0332]
---
# 0386 · Welcome to Kuraa signs you in from another device

Someone who already uses Kuraa can sign in on a new device from its first screen, without first being made into a
new person there. Changes the first run of [0044](0044-polish.md) and [0332](0332-a-device-named-by-its-person.md);
uses [0171](0171-pairing-words.md)'s words and [0205](0205-your-settings-kept-in-step.md)'s settings as they are.

**Status: built.** The owner (2026-12-04): *"When Setting up, where it says "welcome to Kuraa" make it so I can use a
key to sign in from another device."*

## Why

Before, a new install could only ask *What should we call you?*. Someone who used Kuraa elsewhere typed a name and
email, got a new identity made from that name (0038), and only then could open Settings › You › Sign in from another
device, where the identity from their other device replaced the new one. The name and email they typed were
replaced too, since your name is your identity's (0292) and your settings come with it (0205). They had to know to
look in Settings, and for a moment the device had an identity that was thrown away.

## What it does

- **Welcome to Kuraa** has a row below its questions: *I use Kuraa on another device*. It is shown where this
  device's host keeps your identity (the desktop app, the phone app, `pnpm dev`; the host's person is the page's,
  0047). It is not shown on a page that asks for the host's address, or for a seat signed in to a server from a
  browser, whose identity is the server's business (0170).
- Chosen, the questions give way to **Sign in from your other device**: how to get the words there (Settings › You ›
  Sign in from another device › Show as words), a box for the three words or a pasted `kuraa-id:` line, and *I am
  new to Kuraa* to go back. Words not answered are said there, to try again.
- Signed in, it says **Signed in as Ada Lovelace**. Where this device runs the host it asks *This device*,
  suggested from that name (0332). *Start writing* saves your name, email and colour as the other device has them,
  names the device, and opens Kuraa.

## How

- **No identity made first.** The page makes one only once it has a name (App's watch, `ensureIdentity`), and on a
  new install the name is empty until the welcome is done. So the import is the first identity here, and nothing is
  replaced. A name already given (the shell's defaults) still made one, which the import replaces, as in Settings.
- **The import is Settings'.** `WelcomeSignIn.vue` uses the same `PersonShell.import` as Settings › You
  (`POST /api/person/import`, words or line). The host then takes your settings' store from the other device in the
  background (0205's `YouKeeper.join`).
- **Your settings waited for, briefly.** The welcome asks `GET /hub/api/you` every half second, for up to 10
  seconds, until your settings are there, so the email and colour saved are yours. Meanwhile it says *Bringing your
  settings from your other device…*; you can start without waiting. Whatever has not arrived by then comes later,
  as any change from another computer of yours does. Once the welcome is done the page asks for your settings
  again (`you.load()`), so it keeps them from then on.
- `SettingsDialog` is given the host's `api` and the `hub` for this; the row appears only once `personShellFor`
  finds the host keeps your identity.

## What is left

- **Your workspaces** are not brought by the welcome. They are offered afterwards in the workspace menu, as on any
  computer of yours (0376). *Done in [0387](0387-welcome-offers-your-workspaces.md).*
- **Recovery** from the welcome (a lost device, only the recovery key left) is still in Settings › You › Account
  recovery. *Done in [0806](0806-the-recovery-key-opens-and-finds.md): I have my recovery key, on the welcome.*

## Tests

`app.spec.ts`, *the first run signs you in from another device of yours instead*: the host's person and settings
answered by the test, the way back to the questions, words not answered, the name and the device's suggestion from
the identity, the settings saved being your settings', and no identity made here.

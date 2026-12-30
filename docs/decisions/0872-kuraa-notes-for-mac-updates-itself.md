---
status: done
area: apps
changes: [0636]
---
# 0872 · Kuraa Notes for Mac updates itself

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0887](0887-kuraa-notes-appcast-in-kuraas-release.md).
<!-- /made -->

> Settles [0636](0636-kuraa-notes-released-with-kuraa.md)'s first open item: Kuraa Notes for Mac was updated by
> downloading it again. Asked for by the owner (2026-12-17): "Go ahead and build it with Sparkle." The iPhone app is
> the store's to update ([0636](0636-kuraa-notes-released-with-kuraa.md): TestFlight), and nothing changes there.

**Status: built; tried end to end at the first two releases after the owner adds the key (below).** The first version
with the updater is reached by downloading it once more; from then on it updates itself.

## What it is

- **Sparkle 2 in the app** (2.11.0, a Swift package: `apps/notes-mac/Package.swift`), the established updater for Mac
  apps outside the App Store, so that the check, the download, the swap of the app in place, the relaunch and the
  dialogs are none of ours. It looks for a newer version once a day and from **Check for Updates…** in the app's menu,
  below About, where Kuraa's own is ([0051](0051-the-app-updates-itself.md)); downloads it in the background; and puts
  it in place when the app quits, or at once when asked (`SUAutomaticallyUpdate`, as 0051 has it). A build without a
  feed, run from the repository say, has no updater, and the menu item stays dim; a scripted run
  (`KURAA_NOTES_BACKGROUND=1`) never starts it, so no dialog of its interrupts one.
- **What it trusts.** The appcast's item is signed with an EdDSA key whose public half the app carries
  (`SUPublicEDKey`), and the new app must be signed with the same Developer ID as the one installed: Sparkle's own
  rule, which is 0051's too. A host broken into cannot push code; the Developer ID alone cannot either.
- **Where it looks.** The `notes-updates` release's `appcast.xml`, at an address that never changes
  (`releases/download/notes-updates/appcast.xml`). `releases/latest` is Kuraa's (0636: installed copies of Kuraa and
  servers read it), so Kuraa Notes' releases are never the latest, and the appcast needs a place of its own that each
  release replaces. The appcast's one item names the newest version's zip in its own release, *Kuraa Notes
  &lt;version&gt;*, and carries that release's `## Kuraa Notes` notes, rendered, for the update to show
  ([0262](0262-release-notes-shown-in-the-app.md)).
- **In the release** (`.github/workflows/release.yml`): `notes-mac` builds the app with `KURAA_NOTES_UPDATES`
  (`github:<owner>/<repo>`, as `KURAA_UPDATES` tells Kuraa's build) and `KURAA_NOTES_UPDATER_PUBKEY`, which
  `make-app.mjs` writes into Info.plist; after zipping, it fetches Sparkle's tools at the version the app carries
  (checked against a hash), signs the zip into an appcast with the private key (`generate_appcast --ed-key-file -`) and
  adds the appcast to the draft. `notes-publish`, once the release is published, makes `notes-updates` the first time
  and replaces its `appcast.xml`. Without the key in the environment, the app is built as before and the run warns;
  with half of it, the job fails. A pre-release gets no appcast, as installed copies of Kuraa never update to one.
- **What it adds**, measured: Sparkle's framework thinned to Apple silicon with its headers out is 1.5 MB of the app's
  69 MB installed, and 0.5 MB of the 26 MB download. Its XPC services, for a sandboxed app, are left out, so nothing
  of theirs is signed or entitled; its helpers (Autoupdate, Updater.app) are signed with the hardened runtime, as its
  documentation has them, before the framework.

## What the owner adds once

In the `release` environment, beside 0636's and 0051's, from Sparkle's release
(`https://github.com/sparkle-project/Sparkle/releases/download/2.11.0/Sparkle-2.11.0.tar.xz`, its `bin/`):

- `./bin/generate_keys` makes an EdDSA key in your Keychain and prints its public half: the variable
  **`NOTES_UPDATER_PUBKEY`**.
- `./bin/generate_keys -x notes-updater.key` exports its private half to a file: that file's text, the secret
  **`NOTES_UPDATER_PRIVATE_KEY`**. Keep a copy, as of the Tauri updater's key: copies built with the public half take
  only updates signed with the private one.

## Not decided

- Delta updates (Sparkle's `BinaryDelta`): the whole zip is 26 MB, mostly BareKit and the host, which change seldom.
  A delta needs the earlier versions kept beside the new one when the appcast is made. Whole, for now. *Known limit.*
- Sparkle's dialogs in its 38 languages (a few hundred kilobytes) are carried; English alone, if that ever matters.
  *Known limit.*

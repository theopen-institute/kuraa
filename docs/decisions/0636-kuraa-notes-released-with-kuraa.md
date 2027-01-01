---
status: done
area: process
---
# 0636 · Kuraa Notes released with Kuraa, as a release of its own

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0758](0758-testflight-after-the-release.md), [0872](0872-kuraa-notes-for-mac-updates-itself.md), [0887](0887-kuraa-notes-appcast-in-kuraas-release.md) and [1038](1038-kuraa-notes-released-for-its-own-changes.md).
<!-- /made -->

> Carries [0601](0601-a-notes-app-on-kuraas-sync.md)'s notes app (Kuraa Notes, for Mac and iPhone) into the release
> ([0051](0051-the-app-updates-itself.md), [0272](0272-every-release-from-its-candidate.md)), beside Kuraa's
> desktop apps, server and iPhone app ([0308](0308-testflight-from-the-release.md)). Its notes are written as Kuraa's
> are ([0261](0261-release-notes-written-before-releasing.md)).

**Status: accepted; built.** The owner's: "They go together, but skip Kuraa Notes when nothing changes. Match the
Kuraa version number. Notes should get its own release entry in GitHub, though. Don't just lump it in with Kuraa."

## What it was

Kuraa Notes was made by hand: `apps/notes-mac/scripts/make-app.mjs` on the owner's Mac (signed with the Developer ID,
notarized with `--notarize`), and `apps/notes-ios/build.mjs --archive --upload` for TestFlight (0601 §5.9). Its version
was its own (0.1), and nothing in the Release workflow knew of it.

## What it is

**One version for the two.** Kuraa Notes takes Kuraa's version, `apps/tauri/package.json`'s, which `pnpm release`
sets: `make-app.mjs` writes it into the Mac app's Info.plist and `build.mjs` into the iPhone app's
(`MARKETING_VERSION`). Its iPhone build number is the release commit's count of commits, as Kuraa's iPhone app's is.

**Released with Kuraa, where it changed.** The Release workflow (`.github/workflows/release.yml`) runs
`scripts/notes-changed.mjs` at each release commit. Kuraa Notes' last release is the newest `notes-v<version>` tag in
that commit's history. It has changed since then where:

- a file of its apps changed (`apps/notes-mac`, `apps/notes-ios`), or of what builds their host or carries its libgit2
  (`packages/host-bare`, `packages/git-native`), tests and `.md` files aside;
- a file its host's bundle is made of changed: esbuild's metafile says which (`packages/host-bare/build.mjs --reach`
  bundles the notes host alone, in half a second, to `dist/notes.meta.json`);
- a package the bundle is made of is at a version the lockfile did not have then.

Where nothing changed, Kuraa is released alone, and Kuraa Notes' last release stays its newest. Where there is no
`notes-v` tag yet, it is its first release. Kuraa Notes released at 0.27.0 and left out of 0.27.1 is next released at
the version of Kuraa it goes out with, 0.28.0 say: the versions it skips are Kuraa's alone.

**A release of its own on GitHub.** Its jobs, in the same run as Kuraa's:

- **`notes`**: whether it changed (the run's summary says why).
- **`notes-draft`**: a draft release titled *Kuraa Notes &lt;version&gt;*, its tag `notes-v<version>` on the release
  commit (made once it is published), created with `--latest=false`. Installed copies of Kuraa read
  `releases/latest/download/latest.json`, and servers read the latest release, so Kuraa's must stay the latest; the
  libgit2 release (`git-native.yml`) does the same.
- **`notes-mac`**: the Mac app, built on `macos-latest` with the pinned libgit2, signed with the Developer ID (the
  `release` environment's `MAC_CERTIFICATE_P12`), notarized with the App Store Connect key, and zipped as
  `Kuraa-Notes-<version>-mac-arm64.zip` into its draft. Apple silicon alone, as its native addons are.
- **`notes-ios`**: the iPhone app, archived on the Xcode 27 image, signed by hand with the Apple Distribution
  certificate Kuraa's iPhone app uses and an App Store profile for `org.kuraa.notes` (`NOTES_APP_STORE_PROFILE`), and
  sent to App Store Connect as `xcodebuild` exports it. Without that secret, it sends nothing and says so in a warning.
- **`notes-publish`**: its draft published once Kuraa's is and its Mac app is in it, again with `--latest=false`.

**Its notes, in Kuraa's.** A release's notes stay in one file and the release tag's message. Kuraa Notes' are the
section headed `## Kuraa Notes`, which `pnpm release` drafts where its apps changed since its last release
(`scripts/release-notes.mjs`: the merges that changed them). The merges that changed only the notes apps, and docs
besides, are left out of Kuraa's "Changes". `scripts/release-notes-part.mjs` splits the notes. Kuraa's release, its
`latest.json` and the earlier releases' notes there take everything but that section. Kuraa Notes' release takes the
section, then links to the Kuraa release it went out with and says where to get each app. With no section, it says
only that.

**Kuraa does not wait for it.** Kuraa's `publish` and `failed` jobs take none of Kuraa Notes' jobs, as `publish` does
not take `ios`. A failure in Kuraa Notes holds back no release of Kuraa, whose updates reach installed copies and
servers. Kuraa Notes' draft stays a draft, without its tag. So the next release of Kuraa finds it still changed since
its last, and releases it then. Its draft can also be published by hand once its Mac app is in it.

## What the owner adds once

In the `release` environment's secrets, beside 0308's:

- **`NOTES_APP_STORE_PROFILE`**: an App Store provisioning profile for `org.kuraa.notes`, made by hand on
  developer.apple.com (Profiles › + › App Store Connect, the app id `org.kuraa.notes`, the same Apple Distribution
  certificate as `IOS_DISTRIBUTION_P12`), downloaded, base64-encoded: `base64 -i "Kuraa Notes App Store.mobileprovision"
  | pbcopy`. The profile Xcode manages, which signed 0601's upload, cannot be used here: a manual signature refuses it.

The Mac app needs nothing new: Kuraa's Developer ID and API key sign and notarize it.

## Not decided

- Whether Kuraa Notes for Mac updates itself, as Kuraa does (its own `latest.json` in its release, and Sparkle or a
  check of its own), or is updated by downloading it again. For now, by downloading it again. *Settled by
  [0872](0872-kuraa-notes-for-mac-updates-itself.md): Sparkle, from an appcast in the `notes-updates` release.*
- Whether it is on the Mac App Store, in place of the Developer ID download. *Decided against in [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md): the download updates itself.*

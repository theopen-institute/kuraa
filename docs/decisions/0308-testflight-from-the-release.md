---
status: done
area: process
---
# 0308 · TestFlight from the release

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0758](0758-testflight-after-the-release.md).
<!-- /made -->

[0291](0291-kuraa-on-an-iphone-and-in-testflight.md) sent the iOS app to App Store Connect from the owner's Mac
(`node apps/ios/build.mjs --archive --upload`). [0221](0221-a-host-on-phones.md)'s step 10 asked for a job in
`release.yml`. This is that job: each release made with `pnpm release` sends the iOS app to TestFlight beside the
desktop apps and the server. A workflow of its own also builds the app on each push, so a change that breaks it shows
when it is made.

**Status: built; not yet run on GitHub.** The owner (2026-12-03) asked for TestFlight uploads wired to the release,
and chose to keep the team's Apple Distribution certificate and the App Store profile in the `release` environment's
secrets. It sends nothing until they are there (below).

## The release's `ios` job

On a macOS runner, once the release's draft is made, beside the desktop builds:

1. **The release commit, with its whole history** (`fetch-depth: 0`): the build number is its count of commits, as on
   the Mac (0291). `build.mjs` refuses a shallow clone's count, which would be 1.
2. **libgit2 for iOS**, for an iPhone and for the Simulator (`build-es-git.mjs --target aarch64-apple-ios` and
   `aarch64-apple-ios-sim`; bare-link makes one framework of both). It is built from the es-git commit and patch that
   `sources.json` pins, as the libgit2 jobs of CI: Check build it, and Rust's build is kept between runs. The script
   now adds the Rust target itself (`rustup target add`), as a runner has only the host's.
3. **The certificate and the profile**, in a keychain of the job's own and where Xcode looks for profiles. The
   profile's name and team come from the profile itself.
4. **`build.mjs --archive --upload`**: archived, then exported for the App Store and sent with the App Store Connect API
   key the Mac apps are notarized with (`APPLE_API_KEY_P8`, `APPLE_API_KEY_ID`, `APPLE_API_ISSUER`, already there).

**Signed by hand, both archive and export.** With a profile named (`KURAA_IOS_PROFILE`), the archive is built with
`CODE_SIGN_STYLE: Manual`, the Apple Distribution identity and that profile, and Xcode is not asked to make anything.
Before, the archive was signed automatically (a development certificate, made by Xcode where none was), then
re-signed by the export. On the owner's Mac that reused the certificate in the keychain; on a runner, which starts
empty each time, it would have made a new development certificate for the team at every release.

**Publishing does not wait for it.** `publish` does not need `ios`, and `failed` does not count it: a failed upload
holds back neither the desktop apps nor the server, and shows as a failed job in the run. Without the certificate or
the profile in the secrets, the job sends nothing and warns. A re-run of a job whose upload went through is refused by
App Store Connect, which takes a build number once: the next release sends the next one.

## CI: iOS

`.github/workflows/ios.yml`, on each push to `main` or a candidate and each pull request (not a candidate's release
commit, which changes the version alone): libgit2 for iOS as above, then `build.mjs --check`, for an iPhone with
signing off. No secret. **`pnpm release` does not wait for it** (it waits for Check, Tauri and Browsers): the upload
holds back no release, so neither does its rehearsal. It is there so that the iOS build no longer goes untested
between releases.

## What the owner adds once

In the `release` environment's secrets (Settings › Environments › release):

- **`IOS_DISTRIBUTION_P12`**: the team's *Apple Distribution* certificate with its private key, exported from the
  keychain as a `.p12`, base64-encoded.
- **`IOS_DISTRIBUTION_PASSWORD`**: the password it was exported with.
- **`IOS_APP_STORE_PROFILE`**: the *Kuraa iOS App Store* profile (`.mobileprovision`), base64-encoded.

**When the profile lapses** (2027-06-29, with the certificate it names), the certificate and the profile are made again
on developer.apple.com and both secrets replaced. The job prints the profile's date in its log.

**Who can sign with it.** Anyone who can start the Release workflow can sign an App Store build of `org.kuraa.ios`.
That is someone who can push a version tag on a candidate that passes Check. The Developer ID certificate the Mac
apps are signed with is held the same way. A required reviewer on the `release` environment would add a person's yes
to each release. That is not set up here.

## The encryption answer

App Store Connect asks for each build whether it uses encryption, unless the app's Info.plist says so; until then,
each upload waits for that answer before testers can install it. The owner made the app's encryption declaration in
App Store Connect (2026-12-05): standard algorithms only, mass market, not on the App Store in France. From those
answers Apple asked for no documents and issued no compliance code, and said to declare in the Info.plist that the
app uses no non-exempt encryption: in Apple's terms, none that needs documents. So `build.mjs` writes
`ITSAppUsesNonExemptEncryption` false into every build, and builds go to internal testers as soon as Apple has
processed them. Testers outside the team still need Beta App Review. Should the app go on the App Store in France,
the declaration is made again, with France's documents, and the key follows what Apple says then.

## Tried

- **On the owner's Mac** (2026-12-03), in a new worktree as a runner starts: libgit2 for iOS built by
  `build-es-git.mjs` with the target added by the script. The archive first failed: `host-bare/build.mjs --ios` also
  packed the host for the computer, which needs libgit2 built for the Mac, as a runner has not. With `--ios` it now
  packs only what the iOS app carries. Then `--archive` with the profile named signed both archive and export by
  hand: Kuraa 0.22.0 (1994), signed *Apple Distribution* for team 329R5JWLNS, extended virtual addressing on, no
  `get-task-allow`, 37 frameworks. Exported, not uploaded.
- **The job's reading of the profile** (its name, team and UUID), on the profile itself.
- **Not tried:** the jobs on GitHub. They run on the first push to `main` (CI: iOS) and at the next release (`ios`).

## Decided, and not

- **libgit2 for iOS built at each run, not taken from the libgit2 release.** The desktop apps and the server carry
  libgit2 builds pinned byte for byte (0281), so that code-only updates (0280) do not carry it again for nothing. The
  iOS app has no such updates: each version is the whole app, from the App Store. Putting iOS builds in the libgit2
  release would mean a new release tag, and new bytes for every desktop platform with it. Its source is pinned all the
  same. Taking pinned iOS builds too can follow when the libgit2 release is made again for another reason.
- **`macos-latest`, Xcode as the image has it.** The App Store asks for a recent SDK, and GitHub's newest image has
  one. Each job prints `xcodebuild -version`.
- **Not a pull request's upload.** Only a release sends a build; a build of `main` between releases goes nowhere but
  to the owner's own phone (`--device`).

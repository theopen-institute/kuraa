---
status: done
area: apps
---
# 0291 · Kuraa on an iPhone, and in TestFlight

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0360](0360-every-transport-let-go-in-the-background.md), [0931](0931-components-released-on-their-own.md) and [0943](0943-the-page-reconnects-as-it-comes-back.md).
<!-- /made -->

[0275](0275-kuraa-on-ios-a-first-app.md)'s app, taken from the Simulator to an iPhone and to App Store Connect: what
[0221](0221-a-host-on-phones.md)'s step 8 still lacked for the owner to try it on their own phone, and step 10's
build for TestFlight, made by `apps/ios/build.mjs` on this Mac (a job in `release.yml` since
[0308](0308-testflight-from-the-release.md)).

**Status: built; on the owner's iPhone, and uploaded to TestFlight (0.21.0, build 1907).** The owner (2026-12-03), shown what remained
for a working iOS app in TestFlight, asked for the first group: what it takes to have the app on their phone through
TestFlight. The rest (invite links opening the app, renders in the page, the page for touch, a phone's credentials, CI
for the app's build, Beta App Review for testers outside the team) follows in decisions of its own.

## Built for an iPhone, signed, installed

`node apps/ios/build.mjs` builds as asked:

- **(nothing):** for the Simulator, as before.
- **`--device`:** for an iPhone, signed with your Apple team (`KURAA_APPLE_TEAM`), then installed and started on the
  iPhone connected to the Mac (`xcrun devicectl`; `KURAA_IOS_DEVICE` names one of several; `--no-install` only builds).
  The Xcode project is written anew by each build, so a team chosen in Xcode would be lost: the build gives it.
- **`--check`:** for an iPhone with signing off, whether it builds: what CI can ask with no Apple team.
- **`--archive`:** a Release archive for the App Store, exported as an `.ipa`; **`--archive --upload`** sends it to
  App Store Connect, where TestFlight takes it.

Signing is automatic: Xcode makes the certificates and profiles it needs (`-allowProvisioningUpdates`), signed in with
the App Store Connect API key the desktop app is notarized with (`APPLE_API_KEY`, `APPLE_API_KEY_ID`,
`APPLE_API_ISSUER`), or else the account signed in to Xcode. Uploading needs the key.

**For the App Store, a profile of the owner's making.** The team's API key has the Developer role: it makes development
profiles (an iPhone build), but neither App Store profiles nor signing with Apple's cloud-managed distribution
certificate, which Xcode's automatic export asks for. Rather than widen a key that also sits in GitHub's secrets, the
owner made the App Store profile once, by hand (*Kuraa iOS App Store*, with the team's Apple Distribution certificate,
for a year); `KURAA_IOS_PROFILE` names it, and the export signs with it and the certificate in the keychain. The app's
record in App Store Connect (*Kuraa Writer*) is the owner's too: Apple's API
makes none.

- **Its version is the desktop app's** (`apps/tauri/package.json`): one Kuraa, one version. **Its build number** is the
  number of commits to HEAD, which only grows on `main`; `KURAA_IOS_BUILD` gives another (the same commit sent twice).
- **iPhone and iPad**, every way round on an iPad (its multitasking asks it): the page is the same, laid out by the
  screen; how well it reads on each is step 6's.
- **Its icon:** the desktop's line drawing (0141) on its paper, full-bleed and opaque, as iOS draws the corners itself
  and refuses transparency (`apps/ios/icon/make-ios-icon.py`, one 1024 image, a heavier line, as a home screen shows
  it at 120–180 pixels).
- **A privacy manifest** (`App/PrivacyInfo.xcprivacy`), which App Store Connect requires: no tracking, nothing
  collected for Kuraa's makers, and the reasons for the APIs Apple asks about as Bare, libuv and libgit2 use them (file
  timestamps, the clock since start, free disk space, the app's own defaults).

## Going to the background

iOS stops an app soon after it leaves the screen. The app now tells the host, as bare-kit offers (`Worklet.suspend`,
Bare's `suspend` event), and asks the system for the time to finish (a background task):

1. **Every workspace saved and committed** (`Hub.suspend`, as `saveAll` on quitting), then **its devices let go of**:
   each link closed, and Hyperswarm's connections, discovery and the DHT node suspended (`PeerNode.suspend`), so no
   device is left holding a link this one has given up.
2. The host says it is done; the app ends its background task, and the worklet idles (after 25 s at most).
3. **Back on the screen:** the worklet resumes, the DHT node and discovery with it, and each workspace's devices are
   dialled and looked up as at the start (`PeerNode.resume`).
4. **If its page no longer answers** (iOS may take a suspended app's listening socket, Apple's TN2277), the app starts
   the host again: it saved everything going to the background, so nothing is lost, and the page loads anew.

A refresh in the background now and then (0221's step 8) is not built: the app syncs while it is open.

## What the host says, where it can be read

A worklet's console reached neither Xcode nor the system log (0221's step 0). The host now sends each line it or any
library writes to the console to the app (a `log` line on Bare's channel), which logs it with the system's logger
(`os.Logger`, subsystem `org.kuraa.ios`, category `host`; the app's own in `app`): in Console.app with the iPhone
connected, in Xcode, or `log stream`. Its `host.log` in the app's folder stays. In a Debug build the page can be
inspected from Safari's Develop menu.

**Measured as it goes,** for 0221's open question of speed and memory on a phone (V8 without a JIT): the app logs how
long the host took to serve, and its memory as iOS counts it (the footprint the system ends apps for, and how much more
it may take) as it starts, serves, goes to the background and comes back, and on a memory warning.

## Keys under iOS's data protection

The app's folder (your identity, keys and settings) and Documents (the workspaces) are given iOS's protection class
*complete until first user authentication*, so the files made there from then on take it: unreadable while the phone
has not been unlocked since it started, readable after, so the host can save and sync while the phone is locked again.
It is the class iOS gives an app's files by default; said here so it does not depend on that. A stricter class
(*complete*) would leave the host unable to read its keys or write a save a few seconds after the phone locks.

## The page at one address

The app's host serves on the same port at each start (47213), not on any the system gives: the page keeps what it
keeps (your name and colour, the workspace you had open) by its address, as any page does, and the app gives it none
of these as the desktop app does (its bridge). At a new port each start the page was a new one, and asked your name
again every time (the owner, 2026-12-03). Taken by another app (apps share the phone's loopback), it serves on any,
and says so in its log.

## Nothing fetched to run (App Store rule 2.5.2)

An app may not download code that changes what it does. On a phone the host fetches no renderer or voice
(`refuseDownloads`): pandoc's and Typst's WebAssembly, LibreOffice's and ONNX Runtime are code. Each says *Not on this
device* in the Components panel, and a render that needs one says so. Components from elsewhere were already off on a
phone (0275); the desktop's code-only updates (0280) and the server's self-update are not in the phone's host. Renders
come back to a phone in the page (0221's step 5), carried by the app.

## Tried

- **The Simulator** (iOS 26.5, a workspace in it): the host served 0.63 s after the app started it, the app at 94 MB;
  sent to the background (another app opened), it saved, committed and suspended in 65 ms, and came back with its page
  still answering. Every line in the system log, under `org.kuraa.ios`.
- **For an iPhone, unsigned** (`--check`): it builds, with its icon, privacy manifest, version and 35 frameworks in it.
- **Devices across the background** (`peers.test.ts`, with the git program and with libgit2 alone): a device suspended
  goes offline on the other, work done on each meanwhile stays there, and once it resumes both are online again and
  have each other's work.
- **The owner's iPhone** (2026-12-03, signed with their team over the network): the first build ended as the host
  started, in V8's setup (`js_create_platform`). V8 reserves more virtual memory than iOS allows an app by default, as
  bare-kit-swift's README says; the Simulator does not hold an app to it. The app now asks for **extended virtual
  addressing** (`Kuraa.entitlements`, written by the build; automatic signing adds the capability to the App ID), and
  the host starts and serves on the phone (in 4 ms from its first line to serving, with no workspace).
- **Joining from the phone:** the owner signed in, pasted an invite link and joined a workspace of theirs; the phone
  found a device in 17 s (the DHT), copied the workspace (0.2 MiB) in half a second, took edits made on a computer
  (merged and committed by libgit2 on the phone), and the workspace's other people saw it online. It named itself
  *localhost* (the host's name on iOS): the app now gives `KURAA_DEVICE_NAME` as iOS names the device to it (*iPhone*,
  *iPad*; the name its person gave it needs an entitlement Apple grants on request); a device already joined keeps its
  name until renamed under Devices.
- **Not tried:** how fast V8 is on the iPhone without a JIT, measured; memory against its limit; data protection on a
  locked phone; the host started again after iOS took its socket.
- **Uploaded** (`--archive --upload`, 2026-12-03): 0.21.0 (1907) taken by App Store Connect. Its symbols for the
  addons' frameworks were not (they are built without dSYMs): crash reports from TestFlight name no function in them.

## Decided, and not

- **The encryption answer**, the owner's (2026-12-03): Kuraa uses standard encryption of its own (Noise, XChaCha20,
  Ed25519 through libsodium; OpenSSL in libgit2), not only Apple's, to protect its people's data: a mass-market item
  (5D992.c, EAR §740.17(b)(1)), declared as such, not as exempt. Declared in App Store Connect on 2026-12-05, not for
  France: Apple asked for no documents and gave no compliance code, and said to set `ITSAppUsesNonExemptEncryption`
  false in the Info.plist, which every build now does (0308). France asks a declaration of its own before the App
  Store offers the app there, to be settled before a release, not for TestFlight.
- **JavaScriptCore in place of V8:** if the host is too slow on an iPhone without a JIT, bare-kit-swift's other engine
  is tried then.

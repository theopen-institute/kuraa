---
status: done
area: process
changes: [0308, 0636]
---
# 0758 · TestFlight after the release

Changes [0308](0308-testflight-from-the-release.md) and [0636](0636-kuraa-notes-released-with-kuraa.md): the release's
`ios` and `notes-ios` jobs sent the iPhone apps to App Store Connect as soon as the release's draft was made, beside
the desktop builds.

**Status: built.** The owner (2026-12-14): TestFlight builds were coming out before the GitHub release. *"It should not
be possible to upgrade iOS faster than servers."*

## What was wrong

TestFlight gives a build to internal testers as soon as Apple has processed it (0308's encryption answer). A server
updates only to a *published* release ([0052](0052-the-server-updates-itself.md)), looking every six hours, and at
once when a device runs a newer kuraa, at most once an hour (0099, [0477](0477-a-server-restarts-to-an-update-at-once.md)).
The upload went out while the desktop builds were still running, and sometimes long before the release was published.
An iPhone that updated then reached a server that looked for the newer release, found only a draft, and did not look
again for an hour. If a desktop build failed, the release stayed a draft while TestFlight had the version already.

## What changed

- **`ios` needs `publish`**, and **`notes-ios` needs it too**, as Kuraa Notes syncs through the same servers. The
  upload starts once the release is published, so every server that updates itself can find it as soon as an iPhone
  runs it, and a server that looks for the iPhone's version finds it at once.
- **A release that is not published sends nothing to TestFlight.** Before, a failed desktop build left TestFlight a
  version ahead of every server.
- **Kept:** `publish` still does not wait for `ios`; a failed upload holds back nothing and shows as a failed job.

## What it does not do

- **TestFlight comes later**, by the iOS job's archive (it no longer runs beside the desktop builds) and Apple's
  processing. Archiving beside the builds and only uploading after `publish` would save that time, at the cost of
  carrying the archive and the signing between two jobs. Not done: being later is the point.
- **It does not hold back a server that does not update itself** (run without `--auto-update`). Neither can a
  TestFlight update be stopped on the phone, as the desktop app's is (0293): the app says *older Kuraa* beside such a
  server, as before.

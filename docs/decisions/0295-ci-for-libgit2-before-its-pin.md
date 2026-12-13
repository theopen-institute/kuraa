---
status: done
area: process
---
# 0295 · CI for libgit2, before its pin and on every platform

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0337](0337-libgit2-checks-by-the-pin-and-what-they-reach.md).
<!-- /made -->

Interprets [0238](0238-tests-for-real-questions.md) (the whole suite is CI's) for libgit2 as the app's git
([0281](0281-libgit2-carried-by-the-app-and-the-server.md), [0288](0288-the-desktop-app-brings-no-git-program.md)).

**Status: built; changed by [0337](0337-libgit2-checks-by-the-pin-and-what-they-reach.md)**, which has Check try the pin
where it is the checkout's and run the macOS and Windows jobs only where a push reaches their tests. The owner, after
0.22.0 took five rounds of CI to release: *"should I be approaching ci differently?"*, then, of what was proposed, *"yes, do all four after the release"*.

## What went wrong at 0.22.0

- **The desktop app's tests could not run for hours.** 0288 was merged before libgit2 was pinned, and staging refuses
  an app without libgit2, so the Tauri workflow failed at staging on every push. A bug of libgit2 as the app's git (it
  read no name outside a repository, and a desktop app joining a host asked who the person was) hid behind it until
  the release.
- **Windows on Arm was tried only by the "Dependency: libgit2" workflow**, run when a release of libgit2 is made: its C
  runtime orders names beyond ASCII unlike x64's (0290), and Check, trying libgit2 on Windows x64 alone, never saw it.
- **Each try of that workflow built all six platforms again** (25 to 40 minutes), also where only the host's code or
  its tests had changed.

## What changed

- **Tauri CI builds libgit2 where no pin is this checkout's** (`pinned.mjs`: none pinned, or es-git.patch or its commit
  changed since) and stages that build (`KURAA_GIT_NATIVE_LOCAL=1`), cached as Check caches it. A release still carries
  the pin alone.
- **Check tries libgit2 on Windows on Arm** beside macOS and Windows x64. es-git's build is cached by architecture too,
  and anew where `build-es-git.mjs` changes (it changes libgit2 since 0290).
- **"Dependency: libgit2" can try an earlier run's builds** (`builds: <run id>`, within the artifacts' 7 days) without
  building them again, and publishes them only where nothing under `packages/git-native/build/` changed since that run.

## What it costs

- One more runner for each push (Windows on Arm, about as long as Windows x64's).
- A Tauri run before a pin is slower by es-git's build (a few minutes once cached).

---
status: done
area: process
changes: [0272]
---
# 0416 · A release starts by pushing main

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1031](1031-a-release-sooner.md).
<!-- /made -->

Changes [0272](0272-every-release-from-its-candidate.md)'s "pushing `main` is also the owner's to do".

**Status: built.**

## What was wrong

Chats merge into `main` on this computer and never push it. Pushing was left to the owner, so `origin`'s `main` fell
behind: when 0.23.2 was released, it was 388 commits behind. Releases did not need it, since each goes out from its
candidate branch. But the Release workflow is started by Check's run on a candidate (`workflow_run`), and GitHub runs
such a workflow as the **default branch** has it. So 0.23.2's Release ran release.yml as `main` had it a release
earlier. Its iOS job lacked the step `main` had since added for the iPhone app on Tauri (Rust's iOS target), and
TestFlight's build failed: it was built and uploaded by hand.

The owner: *"We should push everything to main when a release starts, and just use the candidate branches for
testing."*

## What changed

- **`pnpm release --candidate <version>` pushes `main` first**, as it is on this computer, then makes and pushes the
  candidate as before. So does `pnpm release <version>` when no candidate has been made yet (it makes one). With
  `--dry-run` it says how many commits it would push.
- **Only forward.** Where `origin`'s `main` has commits this `main` lacks, it stops and says to bring them in first.
- **`main` is pushed, not tested for the release.** The candidate is where the release is tested and fixed (0237,
  0272), as before. `main`'s own CI runs on the push, as on any push; nothing waits for it.
- Chats working on features still merge into `main` here and do not push. Pushing `main` is the release's job.

## What it costs

`main` reaches GitHub only as often as releases do, and every push to it runs the whole suite once more.

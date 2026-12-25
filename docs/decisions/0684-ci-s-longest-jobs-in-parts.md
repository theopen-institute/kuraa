---
status: done
area: process
---
# 0684 · CI's longest jobs in parts

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1031](1031-a-release-sooner.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-12), while 0.28.0's candidate waited on CI; built.**

## Where it stood

A push's CI waited on its longest job. The Browsers workflow ran each engine's whole suite in one job, a spec at a time
against one host (`workers: 1`, the specs sharing its workspace): Chromium 20 to 36 minutes, WebKit and Firefox up to 43.
The Check workflow's three libgit2 jobs ([0248](0248-libgit2-the-core-git-beside-it-on-servers.md),
[0260](0260-a-host-with-libgit2-alone.md)) each ran every vitest file, 22 minutes, of which `peers.test.ts` alone
took eight. Setting a job up takes a minute or two; the rest was the tests, spread over many files.

## Decided

- **Each engine's specs in three jobs** (`--shard=1/3` … `3/3`, Playwright's, by file), each on a runner of its own,
  so each with a host and workspace of its own: the specs never meet across parts, as they do not across engines. The
  phone's few specs stay whole. Expected: about 12 to 15 minutes an engine; Tauri's jobs about 15 to 19, the longest.
- **Each libgit2 job's tests in two** (`--shard=1/2`, `2/2`, vitest's, by file): six jobs.
- **`peers.test.ts` in five files** by what they test, sharing `peers-setup.ts` (the local DHT, the hooks that make
  and close devices, the helpers that start, pair and join them): `peers.test.ts` (devices of one workspace,
  annotations, a backup, run outputs), `peers-joining`, `peers-forks`, `peers-invites`, `peers-finding`. No file of
  eight minutes left to hold one part up. A file importing `peers-setup.ts` counts as integration (vitest.config.ts).
- **Tauri: built as released beside the tests**, in a job of its own for each platform (`release-build`, named
  *macos (as released)* and so on), as setting a runner up takes a minute and a half; the manifests job waits on it.
- **The desktop tests' made-up code releases packed quickly**: `packBrotli` takes a quality, 11 (a release's, the
  smallest) unless told; `tauri.spec.ts` asks for 1. At 11 each archive took over a minute, four of them in three
  tests, about six of the spec's ten minutes; any quality reads back the same.
- `pnpm flaky` names an engine once, whichever of its parts a test was flaky in.

The repository is public: GitHub's standard runners cost nothing, and the plan runs these jobs at once.

## Not done

- Tauri's specs stay one file, in order (`mode: 'serial'`): about four minutes once packed quickly. *Decided against: they stay one file, run in order.*
- A spec that passed only after another one, in the same workspace, may fail in a part without it: then it is fixed
  to make what it needs itself. *Answered in the item itself.*

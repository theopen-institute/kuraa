---
status: done
area: process
---
# 0580 · The tests leave your Keychain alone

Adds to [0193](0193-tests-for-the-change.md) (how the tests run here).

**Status: built.**

> Asked for by the owner (2026-12-09), after a review of what the Keychain holds.

The host's tests reach a test host's git with its token in the address (`git clone
http://kuraa:<token>@127.0.0.1:<port>/git`, in `host.test.ts`, `hub.test.ts`, `safety.test.ts`, `changes.test.ts` and
others). The git a Mac has (Homebrew's, Apple's) names a credential helper in its own settings, `osxkeychain`, which
keeps whatever let git in: one Keychain item for each test host, each port a new one. The owner's login Keychain had
3,404 of them, made between 2026-11-16 and 2026-12-09, each a token no longer good for anything; they were deleted.

- **Every git the tests start names no helper**: `GIT_CONFIG_PARAMETERS="'credential.helper='"` in vitest's and
  Playwright's environment, as `-c credential.helper=` would say (an empty helper empties the list git had from its
  settings). A test that names its own git settings replaces it, and names no helper either.
- **The app's own git was never at fault**: it runs with no settings but its own (`git.ts`, `gitProgram.ts`:
  `credential.helper=` too).
- **Not the person's own git.** `kuraa host` prints a `git clone` line with the token in its address (cli.ts); a person
  who runs it keeps the token as their git keeps any.

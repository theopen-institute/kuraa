---
status: done
area: components
changes: [0944]
---
# 1034 · A component's release tested by its own tests, in the apps people have

> Changes 0944 (components released on their own): what a release of one waits for, and a fault in how the app takes one.

**Status: done.** The workflow has not run on GitHub yet: the first tag is its trial. Asked for by the owner
(2026-12-25): should a component's release run the full suite?

## What there was

`pnpm component-release <id>` refused a commit on which the whole suite had not passed on `main`: most of an hour, most
of it for what the component cannot touch, and one unrelated flaky test held it up. And nothing ran the component inside
the app people have, which is what it goes out to. The first try there (Khaani 0.1.3 in 0.37.1) found two faults the
suite could not:

- **The app went on without the page of a component updated alone.** A page starts the components built into it, then
  hears of the newer one; it remembered what it had started by id alone, so the newer was never started and the older no
  longer shown. Every release since 0.35.0 has it: Khaani's dashboard would have gone from 0.37.1.
- Khaani said it needed less of the app than it uses, and 0.35.1 took it and could not load it.

## Decided

1. **A release is tested by what can fail for it**, once its tag is pushed and before anything is published: lint, types
   and `pnpm compat`; its own tests, those elsewhere that name or import it, and those every component goes through
   together; its browser tests in Chromium and WebKit (`dev/scripts/component-tests.ts`).
2. **And in the released apps.** Built and zipped as it would be, it is run inside the newest patch of each of the last
   three minor versions, from 0.35.0: it loads, the app opens and stays open, and its own spec passes. An older one that
   refuses it (its `requires` not served) is passed over, as it is for people there; the newest may not refuse it.
3. **A tag whose tests failed was released to no one**, so its version may be tagged again on a newer commit.
4. **The page starts the newer version of a component in place of the one it had**, stopping that one first.
5. The whole suite stays `main`'s and the app's release's.

6. **A component with a page part asks for `kuraa.page` 6.2 to go out on its own**: the page of (4). `pnpm
   component-release` refuses one that does not. So the apps of before, up to 0.37.1, pass it over and keep the one they
   carry, and none can go out on its own until an app with (4) has: by (2), the newest app refuses it.

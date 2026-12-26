---
status: done
area: process
changes: [0636]
---
# 1038 · Kuraa Notes released for its own changes, not for each of the host's

**Status: decided by the owner (2026-12-25), built.** *"Is it necessary to issue a new Kuraa notes release with every Kuraa
release?"* No. 0636 left Kuraa Notes out where nothing in it had changed, but its app holds the host it shares with Kuraa,
some three hundred files, and one of them changes in nearly every release: it had gone out with every one since 0.36.0.

## Decided

1. **It goes out by itself** where one of these holds since its last release (`dev/scripts/notes-changed.mjs`):
   - **its own code changed**: its two apps, or its host's own files;
   - **the copies people have would be cut off**: the protocol devices speak or the one rooms are led by changed, or a
     workspace needs a name they do not know before they may save in it (0208);
   - **its last release is nine weeks old**: a TestFlight build stops opening after 90 days, so an iPhone's copy would
     stop working with nothing newer to take its place.
2. **Otherwise, somebody says so**: a `## Kuraa Notes` section in the release's notes sends it out, and none leaves it as
   it is. A fix in what the two share is Kuraa Notes' too, and one to syncing should not wait for months unseen. So
   `pnpm release` lists what changed there, and the chat making the release asks the owner about any that people would
   feel: changes lost, syncing, keys, security.
3. **Decided by git alone**, with nothing installed or built, so that the workflow's job is quick and has less to fail.

Of the eight releases from 0.36.0 to 0.37.2, four would have taken it along (0.36.0, 0.36.2, 0.36.3, 0.37.0), and four
would have been a question.

## What it costs

- Kuraa Notes has an older host than Kuraa for longer, and each of its releases brings more at once.

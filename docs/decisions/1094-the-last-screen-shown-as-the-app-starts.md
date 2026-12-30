---
status: in progress
area: apps
changes: [0741, 0981]
---
# 1094 · The last screen shown as the iPhone app starts, and its page loaded while the host gets ready

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1096](1096-no-picture-of-the-last-screen.md).
<!-- /made -->

> Changes [0741](0741-the-workspace-shown-opened-first.md), which decided against keeping the page's last state, and
> [0981](0981-a-start-timed-and-the-iphones-host-started-first.md), whose page began to load once the hub was ready.

**Status: asked for by the owner (2026-12-29): *"Start up on iOS is still really slow. I need it to feel almost
instantaneous."* Built, and tried on a Mac and in the Simulator. Not yet on an iPhone.**

## Where it stood

From the log of the owner's iPhone, on 0.37.2 to 0.39.0:

- Nine of the ten starts on 0.39.0 were not starts at all, but the host started again as the app came back
  (1083, not in a release yet).
- The one that was: the host's code read at 1.15 s, the hub serving at 1.59, the page beginning to load at 1.65, the
  files shown at 3.76. The best on 0.38.0 had its editor at 3.0 s.
- From the code read to the hub serving had taken some 70 ms until 26 December, and takes 300 ms or more since: what is
  carried to the device's one key asks git about every workspace first, and so waits for git's own thread to start.

No order of the work makes three seconds feel like none. What can be there at once is what was there last.

## What is decided

1. **The screen as it was left, shown at once.** As the app goes to the background it keeps a picture of its page; as it
   starts again the picture is over the web view until the page's own first screen is there, and the one fades into the
   other. It cannot be touched or typed in: what is under it is not there yet. After six seconds it goes in any case,
   and the page says what it waits for. *Built.*
2. **The page says when its first screen is there** (`kuraa:start:shown`): each document shown is open, as the surface
   that opens it says; where there is none, once nothing it asked for is on its way. Not at the first text (0136's
   preview), which is shown from its top before the editor puts it where it was. *Built.*
3. **The page's own files are served before the hub is ready**, on every device: they are the app's code, the same for
   everyone, and nothing of the hub's is in them. All else asked of it meanwhile waits until it is ready, or is cut off
   if it could not start. The iPhone loads its page as soon as they are (`pageServed`). *Built.*
4. **The log says where the time before the host's code goes**: when the app asked for its host, when the first of the
   host's code ran, when the page was served, and when the last screen was shown and gave way. *Built.*

0741 decided against keeping the page's last state for two reasons. That it would win only half a second: it was then
measured from the page's start, not the app's. And that it would bring a list or a text out of date, and keep a
document's text in the browser's storage: a picture is out of date only until the page is there, a second or two, and
nothing is read from it or written by it.

**What the picture gives away.** It holds what was on the screen, of a sealed space too. iOS keeps such a picture of
every app itself, for its app switcher. This one is in the app's caches, in no backup, readable only while the phone is
unlocked, and deleted once the page is there in front.

## What was tried, for no gain

- **Less of the host's code at the start.** The libraries for PDFs and fonts (6.7 MB) kept out of what is read, and the
  code packed so that Bare does not look through it for imports: 434, 432 and 434 ms to read it on a Mac, no gain.
- **The carries' questions asked without git.** The wait only moved to the next to ask, as every workspace needs git's
  thread to open. The page no longer waits for it (step 3).
- **Your settings opened after the first screen.** They cost a healthy start little, and since
  [1090](1090-settings-asked-for-as-they-open.md) the page waits for them.

## What it gave

- On a Mac, the phone's host with six workspaces (medians of five): its page can load at 470 ms, from 752; what the page
  asks is answered no later than before.
- In the Simulator, a build for trying it, one workspace and a document scrolled halfway: the last screen shown at 0.8 s
  after the app began, the page in its place at 2.3 s, at the same place in the text. Left before the page was there, the
  picture was kept for the next start.

## Not decided

- A picture of what the page does not come back to: an open dialog, Settings, the keyboard's room under the text. It
  fades into the page as it is. *Settled by [1096](1096-no-picture-of-the-last-screen.md)*: no picture.
- Whether the picture should say that it is one, where a start is slow. *Settled by [1096](1096-no-picture-of-the-last-screen.md)*:
  no picture.

## Later

- Measured on an iPhone, by the log's lines. *Done in [1096](1096-no-picture-of-the-last-screen.md)*.
- The desktop app's page loaded while its hub gets ready, as the hub now allows.
- The page's files served by the app itself, before the host's code is read: a second or more on the iPhone.
  *Settled: said in [1100](1100-the-page-starts-as-it-was-left.md) too, and kept there.*
- Bare's TCP tells that a server has closed before it has let go of it, and refuses a new one made at the same place in
  memory meanwhile: its authors to be told. `portFree` waits a turn for it.

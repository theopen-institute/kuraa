---
status: done
area: interface
changes: [0044, 0152, 0457, 0854, 0876]
---
# 0930 · Fewer words everywhere: a budget for each place, plain words, and the rest behind (?) or said with the error

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1014](1014-a-line-earns-its-place.md), [1108](1108-ten-open-questions-answered.md) and [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md).
<!-- /made -->

> Asked by the owner (2026-12-19): *"Kuraa's user-facing text is confusing and too verbose. Where possible, people
> should need to read much less just to navigate the user interface. … Further details can be elaborated in pop up
> modals where errors exist and info (?) disclosures. … Do an audit of all user facing text and simplify. … This
> includes settings interfaces, welcome screens, and error messages and warnings."*

[0457](0457-dialogs-say-what-is-useful.md) cut what was not useful, and [0876](0876-the-invite-and-move-pages-say-less.md)
cut five places to a heading and a line. What was left is still read by no one: a line that is *useful* is kept by
0457's rule however long it is, and most of the app's sentences are useful to someone, once. This record makes 0876's
measure the rule for every place, and says where the rest goes.

## The rule

**What is on the surface is what a person needs to choose the next thing to press.** Everything else is one step away,
or said when it happens.

1. **A budget for each place.**
   - A label, a button, a menu command, a heading: its name, one to four words. No sentence.
   - Under a heading, or beside a control: nothing, or one line of at most about twelve words.
   - A choice (radio, tab, option): its name alone. What it asks for is seen once it is chosen.
   - A state (a tile saying how something stands): the fact, in one short sentence. *Your identity key is on this
     device.*
   - A confirmation: the question, and one sentence only where something is lost or cannot be undone, the loss first.
     Otherwise the button's verb says it.
   - A result (done, moved, added): a few words, or nothing where the page already shows it.
   - An error or a warning: what happened, then what to do, each in a short sentence. Its cause, what was tried and
     what a program said go under **Details** (ErrorBanner), not in the sentence.
   - A tooltip on a labelled button: none, unless it adds a fact. On an icon: its name.
2. **The rest goes behind a (?)** (HelpTip, [0152](0152-settings-say-less.md)) beside the heading or control it is
   about: at most two or three short sentences, for whoever asks. How it works inside, where something is kept, what
   happens on other devices, edge cases. If no one would ask, it goes altogether.
3. **Consequences are said when they happen**, by the message or the error then, not in advance (0876). What a later
   step will ask for is said by that step.
4. **Plain words.** The common word for the thing, as other apps say it: *is on* (not *is kept on*), *can* (not *may*),
   *has* (not *holds*), *use*, *open*, *turn on*, *try again*. Short sentences, *you* and *your*, no colons chaining
   two sentences into one, no parentheses. No mechanism on the surface (what signs what, which key vouches for which,
   logs, refs, secrets, relays, a decision's reasoning): that is the (?)'s at most. One name for each thing,
   everywhere; the things' names stay as they are (workspace, identity key, recovery key, passkey, sealed, server,
   device, component).
5. **Never cut:** a warning that work, a key or access is lost for good, or that others can now read something. It is
   made short, not removed, and is the one sentence a confirmation keeps.
6. **A place is not told by its path where a button can go there.** *Settings › You › Add a device…* in a sentence is
   a sign the sentence stands in for a button or a link.

A line with nothing left goes with its element. A paragraph that had one fact is that fact.

## Steps

All built, as one pass over every string people read.

1. The core client's words for you, your keys and your devices (`strings/identity.ts`), and the pages that show them.
   *Built.* A state is its fact (*Your identity key, for Ada, is on this device.*); Recovery options offers its three
   choices by name; the paragraphs explaining the buttons beneath them go; *is kept on*, *keeps* and *holds* are *is
   on* and *has*.
2. People, permissions, invitations and workspaces (`strings/people.ts`, `strings/workspaces.ts`). *Built.* Health's
   lines ([0923](0923-health-said-plainly.md), [0924](0924-every-health-line-said-plainly.md)) keep what they say.
3. Settings, the welcome, the window and files (`strings/settings.ts`, `strings/shell.ts`, `strings/files.ts`), and
   the client's own errors. *Built.* The welcome's ways in ([0854](0854-the-welcome-in-two-parts.md)) are under *Sign
   in*, a short line each, where 0854 gave each a sentence or two. An error is what happened, then what to do (*That
   name is taken. Choose another.*).
4. The components' words, their settings and their descriptions. *Built.* Each component's description in Settings is
   one line. *Kept in step* is *sync* everywhere, on buttons too (*Sync now*).
5. The server's pages and mails (sign-in, accounts, pairing), the desktop app's own words, the Notes apps'. *Built.*
   What is for someone whose Kuraa is on another computer is under a fold on the sign-in page.
6. What the host says when it refuses, where the page shows it as said. *Built.* What a program matches by its text,
   and what goes between devices or to a server on another version, is left as it was.

The command line's help and the developers' schemas are reference, read on purpose, and are left as they are; so are
log lines and what a component's author reads when a manifest is refused.

## Not decided

- Whether a (?) on a phone, where nothing is pointed at, should open as a sheet.
  *Done in [1108](1108-ten-open-questions-answered.md).*

## Later

- The host's refusals of under a dozen words, and those it was not plain a page shows, were not gone through one by one.
- The components have no (?) of their own (HelpTip is the core client's): what was cut from them was shortened or
  dropped, not moved. A (?) in `feature-ui` would give them the place. *Done in [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md).*
- The wiki's running text still says *kept in step* where it describes syncing in its own words. *Done, with 1105.*

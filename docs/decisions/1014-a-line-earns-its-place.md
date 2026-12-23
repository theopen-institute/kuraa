---
status: done
area: interface
changes: [0073, 0152, 0417, 0854, 0914, 0930]
---
# 1014 · A line on screen earns its place: no text that repeats its label, describes the usual, or warns ahead of a confirmation

> Asked by the owner (2026-12-23), first of *Its owner, and its servers, read everything in it* under a pasted invite
> link (*"Remove it completely. It's not necessary here"*), then: *"Audit the rest of the app to streamline unnecessary
> text like this. There's too much text in Kuraa in general. It clogs up user attention. Do a full audit of the
> frontend … and streamline unnecessary text placement throughout the app."*

[0930](0930-fewer-words-everywhere.md) made every sentence short, and gave each place a budget: under a heading or
beside a control, *nothing, or one line*. Most places took the line. A screen of short lines is still a screen of text,
and each was read, or passed over, by everyone, for the few it told something.

## The rule

**The budget under a heading or beside a control is nothing.** A line stands there only if, without it, someone would
not know what to do next, or would lose something, or let someone read something, without knowing. So these go:

1. **What repeats its label, heading or placeholder.** *Paste an invite link…* over a field called *Invite link, or
   four words*; *You have another device with Kuraa at hand* under *Sign in from another device*.
2. **What describes the usual.** That versions are kept, that everyone sees your new name, that a server keeps things
   in sync, what a count counts.
3. **What a later step says.** A button whose confirmation says what it does has no (?) saying it first.
4. **What is said only to say all is well.** *Nothing else is stored in the file*, *Saving neither now*, *All pairs are
   readable*. A state is shown when there is something to see.

A line that stays is shown when it applies: what letting code write could do, once it is ticked; who else can read a
file, once fewer than everyone are chosen.

What stays: errors and what went wrong; what an empty place offers to do next; what is lost for good; what the other
side of a step needs (the words to type, and where); why a control is not there or cannot be used.

## Steps

1. The core client: adding a workspace, a server and people; permissions and privacy; the welcome; Settings; a
   server's own view. *Built.* What a role may do is a tooltip on it, and what a
   component does, on its name in Settings › Components; a key it has or lacks is said on its page, not in its row
   ([0417](0417-feature-5-shell-and-surfaces.md), step on credentials).
2. The components, their settings and the fields' form. *Built.* A field's description is a tooltip on its name; Khaani's
   keys are folded under *Keyboard*, and what a kind of writing is, a tooltip on its heading.
3. The desktop app's own pages. *Built.*

The server's sign-in page ([0948](0948-sign-in-by-situation.md)) is as it was: what it says is its steps, and
warnings against giving a code away. So are Health's lines, said only while something is wrong.

What a server can read is said where one is added to a workspace (**Add a server…**), under **Privacy**, and in the (?)
of Your servers; no longer beside each tick that adds one of your own.

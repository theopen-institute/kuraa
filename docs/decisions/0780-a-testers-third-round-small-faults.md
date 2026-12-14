---
status: done
area: interface
changes: [0299, 0306]
---
# 0780 · A tester's third round: the small faults

**Status: asked for by the owner (2026-12-14), from a tester's reports; built.** The tester's third round in the App
Testing workspace held thirteen reports. These six had a plain cause and a small mend; the others (what a device's
state says, the server's list, the keyboard in a set, tables, the New document box, copying from a git repository or
a server) are for records of their own.

## Decided

- **Comments works in a new workspace.** Comments is on by default ([0299](0299-comments-and-coding-on-one-base.md)),
  but it needs Annotations, its base, which was not: so in a new workspace Comments did nothing, and Settings ›
  Components said *Needs Annotations: off until it is on* of a component nobody had turned on. Annotations is now on by
  default too, as 0299 meant (it draws nothing of its own). A workspace that has said nothing of it has it on; one that
  turned it on keeps it. And turning a component on now turns on with it what it needs that the workspace has off, so
  the waiting line is not a dead end: turning Comments on turns Annotations on. Turning one off turns nothing else off.
  With Comments working from the start, a document open as it is sent to a tablet asks for the tablet's marks before
  the send, and was answered from what the host had kept of the tablet for a minute; a send now lets go of that, so
  the document sent is known at once.
- **A row dropped below the last row goes last.** The space below the file tree's rows took no row already at the top
  level, and one from a folder it put at the top of an arranged workspace (0306's place for what is new there), so the
  last place could not be reached by dropping. Now the space below the rows means after the last of them: for a row of
  that level, moved to the end; for one from elsewhere into a folder arranged by hand, last. One from elsewhere into a
  sorted folder still goes where the sort puts it.
- **Composition mode is one colour to the top.** On a Mac the app draws no row of its own in composition mode, so the
  desktop app puts a strip there to drag the window by; that strip showed the window's own background, darker than the
  page, as a band. It is the page's colour now. The black above it on a Mac with a notch is the system's, beside the
  camera.
- **A phone's tree further from the edge.** On a touch screen the file tree's rows start 16 points in, not 8, clear of
  a phone's rounded corners; and a document's emoji icon takes an icon's width, so its title lines up with the others'.
- **The page with no workspace has margins.** Its block (what a workspace is, Add a workspace…, your workspaces
  elsewhere) keeps room at either side however narrow the window, where on a phone it ran to the screen's edges.
- **A banner's second line is not covered on a phone.** On a phone the drawer and the page reach up under the clock
  and battery, which put them over a banner's second line (its Dismiss); with a banner above them they no longer
  reach up. And copying one of your workspaces here, asked again while it is being copied (Copy here… pressed twice,
  or from two windows), waits for that copy, where it said *This workspace is being opened here already*.

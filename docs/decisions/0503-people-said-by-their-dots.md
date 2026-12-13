---
status: done
area: people
changes: [0072, 0111, 0485]
---
# 0503 · People said by their dots; each removal its own view; This device

> Asked by the owner (2026-12-08), of Settings › Workspace's People: *"The offline/online here is unecessary, since the
> indicators already show it. Remove the last seen details too. That can be visible from inside the details view. It's
> not useful here. It can be a tooltip too, when hovering over the indicator. Also, create a subtle division between the
> users and the servers list, but keep it all one section."*
> Of its Recent removals: *"The "confirmed by" isn't needed here. Instead, create a > for more details and options.
> Also, get rid of the "A removal takes effect..." explanation"*.
> Of Settings › Host: *"Why is there so much space above "This device's features"? ALso, just make it "This device""*,
> and of its Battery and data and Other computers: *"And here the text is misaligned outside of the box"*.

**Status: asked for by the owner; built.** It changes how [0111](0111-people-first.md)'s list says each one's
state and how [0072](0072-ranks-devices-and-changes-not-kept.md)'s recent removals are listed, and names
[0485](0485-this-host.md)'s first card. The host says each removal's policy entry (`op`) beside it, so a view keeps to
one removal as the list is read again.

## Decided

- **People**: a line says no *online*, *offline* or *last seen*. The dot says whether someone is online; pointing at it
  says so in words, with when they were last seen where they are offline. Their own view still says it. A screen reader
  hears it as before, said on the line but not shown. The servers come after the people in the same list, a hairline
  above the first.
- **Recent removals**: each is one line, what was removed and by whom, with a › that opens its own view in the
  section's place, as a member's line does. The view says who has heard of it so far and who in the workspace not yet,
  and, for a person taken out, offers **Invite people…** (they can come back if invited again). The list no longer says
  who confirmed each, nor that a removal takes effect on each device as it hears of it.
- **This device**: the first card of Settings › Host is headed *This device* (not *This device's features*), and its
  heading is as the other cards' are, without the space an h4's margins put above and below it.
- **Host's cards that are fieldsets** (Battery and data, Other computers, Running code, …): their heading inside the
  card, as everywhere else. The desktop app on a Mac (WebKit) drew a legend on its fieldset's border where the fieldset
  is laid out as a grid, its float (feature-ui's way to keep it inside) ignored, so the heading sat across the card's top
  edge with a gap beneath it. Those cards are laid out as blocks, where WebKit and Chromium alike keep a floated legend
  inside; the grid's gap is their children's margins.

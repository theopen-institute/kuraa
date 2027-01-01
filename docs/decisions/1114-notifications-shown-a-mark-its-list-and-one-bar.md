---
status: in progress
area: interface
changes: [0351, 0514, 0949]
---
# 1114 · Notifications shown: a mark, its list, and one bar

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1123](1123-the-systems-notification-settings-opened.md), [1137](1137-ten-more-open-questions-windows-items-and-scrivener-folders.md) and [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md).
<!-- /made -->

> The look and use that [1113](1113-notifications-kept-by-the-core-said-by-a-component.md) left for a record of its
> own. Shown a sketch (the mark and its list, the one bar, a phone's sheet, the settings page) and four choices, each
> with a recommendation, the owner (2026-12-30): *"Yes, move forward with your recommendations"*.

**Status: decided by the owner (2026-12-30). Steps 1 and 2 built; step 3, the list, but for its grouped words; steps 4 and 5; step 6; step 7, the number on the icon, written and untried on a device.**

## What there is

- **What waits for you** (0514): a quiet word in the window's row, over navigation, only while something does: an
  update, a recovery key not saved (0949). At the window's lower right where the row is not along the top. Not shown
  at a phone's width.
- **Bars over the page**, one for each thing, stacked: the page refused, offline, not saving, deletions held, the
  history damaged, a file deleted elsewhere, changes not kept, separate copies, a backup wanted, an error. Ten at most.
- **A note in the corner** (0351), one at a time; **the system's notification**, while Kuraa is not in front.

## Decided

### 1. The mark

What waits for you, made general: 0514's place, not a bell.

- **It says the most pressing thing in a word, and how many more**: *Changes not kept +3*; where nothing waits but
  something is new, *2 new*.
- **Only while something waits or is new.** Otherwise the row is as empty as now, and the list opens from the menu
  and by a key.
- **Where navigation is put away** (a phone's width, or put away on a computer): the button that brings it back
  carries a dot, and the mark is in its row once it is open. No mark floats over the page.
- Pressed, it opens the list.

### 2. The list

A popover from the mark on a computer, a sheet at a phone's width: one component, the Notifications component's
(1113 §1). Two parts under plain headings:

- **Needs you**: the conditions, the most urgent first, each with its own buttons (*See them…*, *Restart to update*).
  A condition is there while it is true.
- **New**: the events since the list was last opened, newest first, grouped by what they are about (*Mateo and Ana
  commented · 3*, under the document's name). Pressed, an entry opens its document at its place. Under them, quiet,
  those seen before; older ones folded under *Earlier*, for thirty days (1113 §3).
- **One list for all your workspaces.** An entry of another workspace says its name, and pressing it goes there.
- **Opening the list is seeing it**: what was new is no longer counted in the mark.
- **A component gives words and buttons; the list draws them.** No component draws its own row.

### 3. One bar

- **Only what is urgent takes the bar**: what asks you something only you can answer, or work of yours at risk.
  The most urgent one, with its own buttons, and *and 1 more*, which opens the list.
- **What becomes of today's bars:**

  | Today | Becomes |
  |---|---|
  | The page refused, offline, not saving, an error | Stay as they are: the window cannot work, which is no news |
  | Deletions held (0821, 0822) | An urgent condition: *Delete*, *Restore* |
  | The history damaged (0860) | An urgent condition |
  | Changes of yours not kept (1084) | An urgent condition: *See them…* |
  | Files deleted on another device (0822, 0824) | An event: *Put back* |
  | Separate copies (1074), a backup wanted (1077) | Conditions, in the mark |
  | An update (0514), a recovery key not saved (0949), a newer server (0951) | Conditions, in the mark |
  | Sync trouble that lasts | A condition, in the mark; the light says it as now (0666) |

- The bar and the mark are the core's (1113 §5): seen with the component off, when the mark opens what it names in
  place of the list.

### 4. While you are looking

- **Kuraa in front**: something new is a note in the corner (0351), with *Open*. No system notification.
- **Kuraa not in front**: the system's notification.
- **Looking at the thing itself** (the document open, the comment in view): nothing, and it is seen.

### 5. On the document

A small dot in the file list beside a document something new is about, until it is opened or its entry dismissed.

### 6. Dismissing

- **An event dismissed** is gone, on every device of yours (1113 §3). On a touch screen, a row swiped away.
- **A condition dismissed** leaves the mark and the bar, and stays in the list while it is true. Nothing true is
  hidden altogether.

### 7. Settings › Notifications

- **Notifications on this device**, one switch, the device's: whether this device interrupts you (the system's
  notifications, pushes, the number on the icon). The list stays.
- **The kinds, by component, a switch each**, labels only (1113 §4). **A kind turned off is none at all**: not
  worked out, not in the list, not pushed. Two levels, no table of ways for each kind.

### 8. The number on the app's icon

The count of new events for you; nothing for conditions. Where the platform offers one, and while *Notifications on
this device* is on.

## Steps

1. The mark from the core's list (1113's step 2): in the row, at the lower right, and the dot on navigation's button.
   *Built: the mark says the first that waits (an update, your recovery key, then the list's conditions) and how many
   more, or how many are new; pressed, with no list yet (step 3), it opens the first: its document, in its workspace,
   or what it says said again, and it is seen. The dot on navigation's button. At a phone's width, with
   navigation open (its button aside with the page), the mark is at the drawer's foot, left of the button that puts
   it away; drawn by the shell over the drawer, so navigation's component need not know of it.*
2. The one bar, and today's bars moved as the table says. *Built: the bar, for the list's urgent conditions: the
   first, with its own buttons, answered by the component that raised it, and Dismiss; "and 1 more" in words, until
   there is a list for it to open (step 3); what is in the bar is not said in the mark too; one of another workspace
   says its name. Deletions held, the history damaged and changes of yours not kept are in it, and files deleted on
   another device are an event in the list (1113's step 4). Separate copies, a claim of ownership and a backup wanted are in the mark
   (*Separate copies*, *Ownership claimed*, *No backup*: my words, the sentence each bar said beneath in the
   list, with See People or Add a backup…), raised by the workspace's host as the core's conditions (owner,
   2026-12-31; they were the window's own at first, each browser's alone): worked out as its devices, people or
   backups change and as it opens (`core/host/src/copies-said.ts`), so said by the system where Kuraa is not in
   front, of every workspace open on the device and not the one in the window alone, and dismissed on all your
   devices at once; their buttons the window's to do, in that workspace, gone to first where it is another. A claim
   dismissed in People is dismissed in the list, and the other way (one dismissed in a browser before is still
   hidden in People there). Whatever changes a workspace's devices, people or backups says so to its host by one method
   (`linkChanged`), which tells the pages and looks at the copies again. The mark
   says first the window's own, then what is of the workspace open in it, then the rest, so a claim made in the
   workspace in front is not behind an older thing of none (*Save recovery key +1*). A workspace's host served
   alone, by no hub (tests), has no list, and says these in People only. Their bars are gone. Sync trouble that lasts is the core's condition (owner, 2026-12-30): each
   time the hub looks at its open workspaces' sync (every ten minutes), trouble seen for an hour is raised as that
   workspace's (`core`, `sync`: *Notes is not syncing*, and the light's line), in the mark, and withdrawn as soon
   as it syncs again. The hour's rule was the Notifications component's; it is the core's now (`syncNotices.ts`),
   so the list has it with that component off. The system's notification follows from the raise: a condition is
   told to the notices' listeners as it becomes true (once: not as its part says it again, nor after a restart
   while it was true before), and when it is over they are told so (`kuraa.notices` 1.2, `over`) and take away
   what the system showed (0651). So deletions held and a damaged history are said by the system too, while Kuraa
   is not in front. The hub's `sync` event, each time it looked, is told no more.*
3. The list: popover and sheet, seen on opening, dismissing, grouping. *Built: the list is the Notifications
   component's (named System notifications until step 6), drawn in a frame the shell opens (`shell.notifications`
   1.0: a popover from the mark, a sheet at a phone's width, closed by Escape, a press elsewhere or the mark again)
   from the device's list as the page gives it to a part that may read it (`kuraa.page.notifications` 1.0, behind a
   new `may`, `notifications.read`: the list is every workspace's and every component's). Needs you, with each one's
   own buttons and Dismiss; New, under the name of the document each is about, a row opening it and closing the list;
   then those seen before, and under Earlier those more than a week old. Opening is seeing; what was new stays under
   New while the list is open. What the window itself knows waits (an update, your recovery key) is in the same list
   (ownNotifications.ts), with its notice's own buttons, dismissed for the window's time, until the hub keeps them
   (1113's step 4). The bar's "and 1 more" opens the list; so does Notifications among the commands, by a shortcut
   where one is given (none at first). With the component off the mark opens the first that waits, as before.
   A row swiped sideways with a finger is dismissed (a third of its width, or 120 px), as its Dismiss does.
   Many about one document (more than three: a merge that brought a dozen comments) are its newest two, the rest
   folded under their count (**3 more**), unfolded by a press and still so as one of them is dismissed. Not one
   line made of them (§2's *Mateo and Ana commented · 3*): that needs words from the component that raised them,
   for each language, and the count alone keeps the list short without. A row opens its document at its place where one was given (`about.anchor`, as a
   search match says one: 1113's step 3), the words there selected: a comment's passage.*
4. In front, not in front, looking at it. *Built: in the window in front, something new since it last looked is a
   note in the corner (0351) with Open (its document; where several are new at once, how many, and Open is the
   list), fading as a note does; what is new about the document open in front of you is seen at once, with no note,
   and so is what was new about a document as you open it or come back to its window. Not in front, the system's
   notification, as the notices' listeners already say it (1113's step 5: one for a document). What was new before
   a window opened is not said in it: the mark has it. "The comment in view" is not told from "its document open":
   the document open in front is looking.*
5. The dot in the file list. *Built: a mark on the file (`kuraa.file-marks`), given by the Notifications component
   from the list as the page gives it, so wherever files are shown: beside each document of the open workspace
   that an event not yet seen is about, until it is seen (its document opened in front of you, or the list opened,
   as opening it is seeing) or dismissed. With the component off, no dot.*
6. Settings › Notifications. *Built: the kinds, a switch each, labels only, are one of your settings, the core's to
   keep (`noticeKinds`, carried between your devices as the others are; owner, 2026-12-30: the core keeps the
   switches), and the core's to draw (`SettingsNoticeKinds.vue`): under Settings › Notifications every kind the
   components in use declare, by component, the core's first under "Kuraa" (the hub's
   `/hub/api/notifications/kinds`); and on each component's own page, its own (1027): one setting, shown twice. A
   kind turned off is none at all: the hub tells the notices' listeners none of it, gives its pages none of it, and
   keeps no event of it, so that nothing is new on the day it is turned on again; a condition is kept while true
   and given again then. So with the Notifications component off, a kind off is still off. What needs you
   (`needs`) has no switch. The switches as System notifications kept them before (among its own settings for you)
   are still read, until 0.42. **Notifications on this device**: a setting of the device's, kept by its hub
   (`/hub/api/notifications/here`, its owner's to change), on unless turned off; off, the hub tells the notices'
   listeners nothing and looks for nothing to tell, and the list stays; drawn by the Notifications component in
   its panel, with the system's permission (`kuraa.page.notifications` 1.1: `here`, `setHere`). Left: the window's own (an update),
   which no switch reaches. A part asking whether its kind is wanted before it works anything out is under Later:
   what it raises of a kind turned off is not kept or said as it is, so asking would save only its own work, which
   is slight in every part there is. The component is a person's (owner, 2026-12-30), named Notifications: on for you on
   every device of yours, under Components › You; what is a device's is the one switch, Notifications on this
   device, which its panel keeps for the device. The hub reads its listener where its person has it on.*
7. The number on the icon. *Built (owner, 2026-12-30), untried on a device: the hub counts the events not yet
   seen, of the kinds wanted (a condition is not counted: the mark has it), and says the number to the device's app
   as it changes (`platform.notify` 1.4, `badge`); none while Notifications on this device is off, and none once the
   list is opened, as opening is seeing. The Mac's app sets it on its Dock icon where the system has it (macOS 13),
   the iPhone's on its icon; both ask for the badge with the notifications' permission, so where notifications were
   allowed before this, the system may show none until they are allowed again. Not in a browser, not on Windows
   or Linux, not on Android. Several people signed in on one device: the icon is one, so the number is that of the person whose window is in
   front, and theirs again as another's comes in front (2026-12-31; before, the last hub's that said one).*

## Later

- A part asking whether its kind is wanted before it works anything out (`ctx.notifications`), when one's work is
  heavy enough to be worth a point of the kit. *Decided against in [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md).*
- Several events about one document said as one line of words (*Mateo and Ana commented*), the words the raising
  component's; they are folded under their count meanwhile. *Done in [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md).*
- A component drawing its own row in the list. *Decided against in [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md).*
- Something put off until later (*Remind me tomorrow*). *Decided against in [1137](1137-ten-more-open-questions-windows-items-and-scrivener-folders.md): the list stays simple.*

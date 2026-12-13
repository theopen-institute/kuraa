---
status: done
area: interface
changes: [0540]
---
# 0650 · Changed rows take their places once you are done in the list

> Changes [0540](0540-a-changed-row-stays-put.md) (a row changed in a sorted list held where it was until the list is
> sorted or filtered again, or left): held only while you work in the list. Its glide is [0117](0117-motion.md)'s.

**Status: built.** Reported by the owner (2026-12-11), in a set sorted by *Finished* ▲: *"I newly checked the top two.
They don't automatically go to the bottom"*. Asked when a row should move, they chose once the pointer leaves the list
over a short pause wherever the pointer is (a row could still move as you aim at the next) and over keeping 0540 as it
was.

## What changed

- **Held rows take their places once you are done in the list**: as the mouse leaves it; from the keyboard, as the
  focus leaves it; by touch, which leaves no pointer over the list, two seconds after the last change there (each change
  starting the two seconds again). Changed from a row's sheet of fields (0546), the mouse and the focus elsewhere, at
  once. Never while a field in the list is typed in: then as it is left. So you may tick several boxes in a row, and
  nothing moves under the pointer as you do (0540's reason holds).
- **They glide there**: each row in sight from where it was, 160 ms, easing out, as the file tree's rows do (0117: a
  change you caused); none where motion is reduced. A box focused as its row moves keeps the focus.

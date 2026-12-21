---
status: done
area: components
changes: [0389, 0944]
---
# 0988 · The catalogue waits for the device's budget

Builds [0944](0944-components-released-on-their-own.md)'s *Later* item: downloads paced by the device's budget
([0389](0389-saving-battery-and-data.md)), none on a metered connection or low battery.

## Decided

- **What waits**: the catalogue's daily look and the downloads of newer versions of Kuraa's own components it starts,
  while the device saves data (a costly or constrained network, under the person's Save data), saves battery (Low Power
  Mode or battery saver, under Save battery), or is offline.
- **The look waits too**, not only the downloads. 0389 lets the desktop app's own update look go on while data is
  saved, and puts off only the download. The catalogue's look is put off as well: it is done once a day and shows
  nothing that cannot wait, and a look that downloads nothing would only have to be made again.
- **Done once the budget allows**: the hub listens to the budget while something waits, and looks and fetches as soon
  as the device spends again; a download stopped half way through the list goes on from where it stopped.
- **Asked for, done regardless**: Check for updates (Settings › Components, or Check for Updates… in the app's menu)
  looks and downloads whatever the budget says.
- **Said once** in the log as it is put off, with why (*the catalogue and its updates wait while this device saves
  data*); not again until the budget has allowed it.

Built: `core/host/src/hub-components.ts`; tested in `core/host/test/hub-components-budget.test.ts`.

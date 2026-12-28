# A trial on a copy of real state

For trying a branch that changes how devices are known (1040) on a computer's real Kuraa state without touching it:
the real workspaces, keys, devices and servers stay as they are, and the copy meets nothing but the trial's own
network and server.

1. **The copy** (`copy.mts <copy> [workspace ids]`): `~/.kuraa`, the `Kuraa Workspaces` folders and the app's
   `people` and `components` copied to `<copy>/home`, readable by its owner alone; the paths in it that named the real
   folders made to name the copy's (each repository's config, each folder's `.git`, the lists of workspaces); the real
   host's locks and its known network nodes left out. It holds the workspaces and their secrets: **delete it once the
   trial is read** (`rm -rf <copy>`).
2. **What keeps it apart**, in layers:
   - `sandbox.sb`: nothing written under the real home folder; nothing said to or heard from any other computer.
   - `preload.ts`: the local network not listened on (the real Kuraa on the same computer says where it is there, with
     the same workspaces' secrets); no TCP connection but to this computer; the key store never written.
   - a network of the trial's own (its DHT nodes, started by `run.mts`), which the real devices are not on.
3. **The Keychain.** The app keeps each of a device's keys as an item of its own, which only the app reads without
   asking. The trial's host is node: for each item macOS shows a dialog wanting the login password. So:
   - `run.mts <copy>` asks for nothing. It writes the names the host wanted to `<copy>/names.txt` and prints them,
     with their count.
   - `run.mts <copy> --ask` asks for those names and no others, each once, ever: an answer is kept in the copy
     (`key-store-overlay.json`), and a name refused is not asked again. Only with the word of the person whose
     Keychain it is, who has seen the list. **Never "Always Allow"**: it would let any node program read that item
     from then on. The identity's key and the recovery key are never asked for.
   - A key not given is "not now" to the host, never "gone": it makes no new key in its place (storedKeys.ts,
     `secretInStore`).
4. **What it says** (`<copy>/run.log`, and printed): each workspace opened or why not, whether the device or the
   person reads as removed, what was carried, every connection tried beyond this computer (all refused), and, with
   `--server <id>`, whether a server of the trial's joined that workspace and got what the copy wrote.

Run on the owner's Mac, 2026-12-26, on one workspace shared with a second person and two servers, sealed from its
servers: six keys asked of the Keychain, each once. The workspace and the settings' store were carried to the device's
one key; the workspace opened with its 7 devices and 2 servers read as in, the device and its person not read as
removed; a server of the trial's joined by a link, was read as in, connected, and was sent the sealed packs of every
device's log (344 MB), which it carries and cannot read. Not shown by it: that the copy's last write was in what the
server carried (the check looked for a file in the clear, which a server of a sealed workspace never has; it now
counts the logs carried). Every connection beyond the computer was refused (the catalogue of components, the
workspace's real server). An earlier run that day, before the Keychain was bounded as above, asked again at each
refusal until it was stopped.

Run again 2026-12-28, on all eight of the owner's workspaces, for the pack logs let go of (0868, step 7, part 6, which says
what it found): the six keys above, each once, and none asked for by the later runs, which read them from the copy.
`--server` now compares the sealed chains the server holds with the copy's, and checks that each is whole there. `--stay`
prints, at its end, what Health says of the sealed copies in each workspace: older ones kept and why (Health says so only a week
after a device first looked; to see it sooner, set `lookedSince` back in the copy's `pack-logs.json` files), damaged, refused.

The run of 2026-12-26 found one thing that is not the branch's: the pack logs refuse to open from a copy ("Invalid device file, was
modified"); `copy.mts` takes their mark out of the copy. A computer restored from a backup is such a copy (1040, Later).

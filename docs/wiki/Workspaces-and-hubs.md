# Many workspaces: a hub

A hub serves many workspaces at one address and token, and lets people add them from the app
([decision 0029](../decisions/0029-hub.md)):

```sh
pnpm host --workspaces ~/research --static apps/web/dist
```

In the app, the workspace's name at the top of the sidebar switches between them and adds new
ones: a new folder (made a git repository, inside `~/research`), or a workspace someone shared,
joined with their invite link. **Invite people…** (there, and in the menu) makes an invite link
for the open workspace, to send to whoever should join it, or to show as three words (**Show as
words**) for someone with Kuraa open now to type in Add a workspace
([0171](../decisions/0171-pairing-words.md)); another computer of yours is added the other way round:
it shows the words, typed in Settings › You › Add a device… on the device holding your identity
([0454](../decisions/0454-one-place-holds-your-identity.md)). The desktop app works this way by itself:
new workspaces go in `~/Kuraa Workspaces` (or `--workspaces <folder>`), and **Open a folder…** adds
any folder on the computer. A workspace in a folder iCloud Drive, Dropbox, Google Drive or OneDrive
keeps in sync says so, as those services hold back its files while they upload them (it can take
minutes to open), and **Move it…** moves it into that folder (0103).

**A workspace has one name, the same for everyone in it**
([0061](../decisions/0061-one-name-for-a-workspace.md)). Whoever makes it names it; it is kept in
the workspace itself, in `.kuraa/workspace.json`, so whoever joins sees it by that name and is not
asked for one. **Rename workspace…** in the menu renames it for everyone: the rename is a commit,
crediting who made it, which reaches every device as any change does, and each device's list of
workspaces follows. A workspace made before then goes by what each device calls it until it is
first shared (its first invite link names it, as that device calls it) or renamed. Two renames at
once keep the first of them, the same on every device, until someone renames it again. The folder
a joined workspace is copied into is `shared-workspace` (or `-2`, …): only its name is shared.

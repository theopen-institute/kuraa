// The points page-kit describes (0403; its own table since 0434, moved from feature-kit's), each at its version,
// `major.minor`: the one place a version of them is written, and where it goes up.
//
// Each member added within a major is marked `@since` with its point, which kuraa-component check reads (0403, step 6):
// `@since page 6.1`, `@since shell.tabs 1.1`. A point's .0 members carry none, but those of a point split out of
// another (0434 §5: `kuraa.drag`, `kuraa.page.files`, `kuraa.page.window`), so that `check` sees their use.
//
// Beside each version, the point's kind (0468): a contribution point or a service point. A contribution point whose
// owner passes what it gathers on to other components, through a service point or a frame of its own, is a provider
// contract, and says what passes it on ("passed on by …").
//
// Plain data: no Node, no DOM, nothing imported but a type, so that every module of the kit may read it.
import type { PointVersion } from '@kuraa-writer/feature-kit';

/** page-kit's points, by id. */
export const POINTS = Object.freeze({
  // A feature's page part (0417 §3): its base context (who, how it stands, its settings for the workspace and for you, its
  // routes, notices, the services and providers it names, the device's budget and moments) and `styles` (definePage).
  // Its members are marked `@since page 6.1` from its first minor on. 6.0 (0434 §5): without `ctx.drag` (`kuraa.drag`),
  // `ctx.files` (`kuraa.page.files`) and `ctx.window` (`kuraa.page.window`), each a point of its own, and without the
  // window's ProseMirror view (`kuraa.prosemirror`); 5.0 served (SERVED), a component naming it given all of them as
  // before (src/translate/kuraa-page-5.ts). 6.1: a route's reply streamed, read chunk by chunk as it comes (`ctx.route`
  // of a route whose reply is `streamOf(…)`, 0907).
  // 6.2 (1034): no member new: a newer version of a component, come after the page started, is started in its place, so
  // one of Kuraa's own released alone asks for it.
  'kuraa.page': '6.2', // service point
  // The workspace's files as a page part has them (0434 §5: `ctx.files`, its tree, files opened, moved, made, file drags
  // within the page, what was dropped from the computer), apart from `kuraa.page`. Its members are marked
  // `@since kuraa.page.files 1.n`, its .0 ones too; the page gives `ctx.files` only to a part whose manifest names it.
  // kuraa.page.files 1.1: a dropped folder's empty folders (`droppedTree`). 1.2: files added as they are (`add`, 0571).
  // 1.3: a file kept beside a document that is not there says which (`NavigationFile.besideGone`, 0800). 1.4: one file
  // edited alone told with it (`onChange`'s `file`, 0835). 1.5: the files opened lately here (`recent`, 0955).
  // 1.6: a file a link names not yours to read (`notYours`, 0960). 1.7: a document opened while it is made
  // (`openWhenMade`, 1016). 1.8: when a file last changed, where the newest are listed first (`NavigationFile.modified`, 1108).
  // 1.9: a delete answers what puts it back (`delete`, 1109). 1.10: the title given a file that is no document
  // (`NavigationFile.called`, 1112). 1.11: whether the person may make a file in a folder (`mayMakeIn`, 1116).
  // 1.12: a drag of several files at once (`FileDrag.together`, 1118). 1.13: a folder's own icon, read and set
  // (`folderIcon`, `setFolderIcon`, 1131).
  'kuraa.page.files': '1.13', // service point
  // The window as a page part has it (0434 §5: `ctx.window`, menus, popovers, dialogs, questions, surfaces opened, what
  // the main area shows), apart from `kuraa.page`. Marked and given as `kuraa.page.files` is.
  // kuraa.page.window 1.1: a menu item that is one of the system's own edits (`edit`, 0791). 1.2: a command listed but
  // not to be done now (`PaletteCommand.disabled`, 0909: the open workspace in Go). 1.3: the ways a document can be
  // opened now, one of them a window of its own (`waysToOpen`, `OpenIn`'s `window`, 1016). 1.4: a new workspace made for
  // something of the part's own (`newWorkspace`, `mayMakeWorkspace`, 1086). 1.5: several files
  // shown together (`showFiles`, 1116).
  'kuraa.page.window': '1.5', // service point
  // The page's drags (0426 H4: `ctx.drag`, Pragmatic drag and drop's shapes), apart from `kuraa.page` since 0434 §5, so
  // that a break in a third-party library's shape majors this point alone. Its members are marked `@since kuraa.drag 1.n`,
  // its .0 ones too, so that `check` sees their use; the page gives `ctx.drag` only to a part whose manifest names it.
  // kuraa.drag 1.1: several files chosen together dragged at once (`DragItem.together`, `Dragged.together`, 1118). 1.2: an
  // item dropped on the workspace's files, wherever another part shows them (`DragItem.onFiles`, `DragTarget.files`, 1131).
  'kuraa.drag': '1.2', // service point
  // The shell's (0417 §1, 0418 §4): a surface, in a region of the window or in its layer (0417 §2). Its members are
  // marked `@since shell.surfaces 2.n`.
  // shell.surfaces 1.1: navigation told of a workspace chosen from the core's menu of them (`workspaceMenu`'s
  // `o.chosen`), and each view's `scope` in `views()` (0429). 1.2: that menu with the workspaces alone (`o.workspacesOnly`).
  // 2.0 (0434 §5): without the editor's views (`SurfaceFrame.editor`, `SurfaceDocument.view()`), now
  // `kuraa.prosemirror`'s; 1.2 served (SERVED), a component naming it given them as before
  // (src/translate/shell-surfaces-1.ts). 2.1: whether the person may make a file where ＋ makes it
  // (`NavigationRegion.mayMakeHere`, 0508), and whether the core draws navigation's button in the window's row
  // (`NavigationRegion.navigationButton`, 0514). 2.2: the room navigation leaves at its top line for the window's own
  // buttons (`NavigationRegion.windowButtons`, 0565). 2.3: items before the core's in ＋'s menu (`newMenu`'s `first`,
  // 0568). 2.4: how the workspace's syncing stands, for navigation's light (`ConnectionInfo.sync`, 0662). 2.5: the
  // workspaces' menu without its Settings (`workspaceMenu`'s `o.settings`, 0770). 2.6: where the open workspace has its
  // search, a view or built in (`workspace().search`, 0877, 0878). 2.7: the open workspace not all here yet, and what it
  // waits for (`ConnectionInfo.waiting`, 0868's trial). 2.8: how far it has come, a bar (`ConnectionInfo.waiting.bar`, 0927).
  // 2.9: a document made by its title (`NavigationRegion.newNamed`, 1108). 2.10: several files moved at once
  // (`NavigationRegion.move`'s `together`, 1118).
  'shell.surfaces': '2.10', // contribution point, passed on by the navigation frame (NavigationRegion) and kuraa.page.window (their commands)
  // The ⋯ menu's foot and the views of shown files' (0417 §1), offered by the core and declared in
  // @kuraa-writer/editor/contract until they are the shell's (0423 §1): their members are marked
  // `@since editor.footer 1.n` and so on. The editor's own points (`editor.plugins`, the bands over and under the title,
  // `editor.embed`) are its component's (0423 step 4), provided by text-editor's manifest, their versions in the
  // contract's own `POINTS`; these three are the core's, which no manifest provides (0434 §1).
  // shown.places 1.1 (1147): entries for a shown file's ⋯ menu (`ShownParts.menu`).
  'editor.footer': '1.0', 'shown.places': '1.1', // contribution point
  // A file shown by its format's view, a service a page part asks for by its token (0417 §3, 0468: `ctx.service(SHOWN_VIEW)`); 1.1, a layer over each page (0426 H9); 1.2, Open in… for a file in its own tab (`FormatViewContext.openIn`, 0527); 1.3, the pane's top band for its bar (`FormatViewContext.top`, 0764); 1.4, what can be done with a passage selected in it (`ShownViewOptions.selectionActions`, 1117); 1.5, a point of a page's own space placed in its layer (`PageLayer.place`, 1118).
  'shown.view': '1.5', // service point
  // Facts about files that every surface showing files reads (0417 §6): `FileMark`, with its `state`; 1.1, a folder that
  // is a section of what is beside it (`section`, 0685), drawn as a heading over what is in it.
  'kuraa.file-marks': '1.1', // contribution point, passed on by the tab's frame (TabNavigation.marks())
  // The shell's menus, settings, tabs, views (0424) and providers (0417 §1, step 4b; shell.ts), each marked
  // `@since shell.<point> 1.n`. The providers a point each (0434 §5), each a slot (0417 §7): the page's pop-up menus,
  // the editors' citing, the workspace's search, links followed, a folder's text, and the theme editor (no slot: each
  // offered), split from `shell.providers` 1 (retired: SERVED, below).
  // shell.menus 2.0 (0434 §5): without the ⋯ menu's editor view (`DocumentMenuContext.view()`), now
  // `kuraa.prosemirror`'s; 1.0 served (SERVED), a component naming it given it as before (src/translate/shell-menus-1.ts).
  // shell.menus 2.1 (0571): an item that makes something (`FeatureMenuItem.makes`), listed apart in a folder's menu, and
  // one that adds files (`addsFiles`), in place of the core's Add files….
  // shell.menus 2.2 (0608): an item that makes a folder one of a kind or an ordinary one again (`folderKind`), its own
  // group in a folder's menu, a folder of a kind offered only its way back.
  // shell.menus 2.3 (1112): a file's menu told what its row is chosen with (`fileMenu`'s `together`).
  // shell.menus 2.4 (1149): a folder of a component's kind by the folder it is in (`ofKind`), offered no other kind.
  // shell.menus 2.5 (1160): entries for the ⋯ menu of a file shown as it is (`shownMenu`).
  'shell.menus': '2.5', // contribution point, passed on by kuraa.page.window (commandList(), editorCommands())
  // shell.settings 1.1 (0669): a `you` panel's settings set otherwise in a workspace or on this device (`varies`), drawn
  // for the place chosen (`SettingsPanelFrame.you`). 1.2 (1009): whether another feature's key is in the panel's card
  // (`SettingsPanelFrame.keyHere`). 1.3 (1086): a panel for the open workspace, a card in Settings › Workspace
  // (`open-workspace`), left out while it has nothing there (`SettingsPanelFrame.show`).
  'shell.settings': '1.3', // contribution point
  // shell.tabs 2.0 (0434 §5): a folder's view and a page alone, a document's surface now `shell.document-surface`'s; 1.0
  // served (SERVED), a component naming it given its document tabs as surfaces (src/translate/shell-tabs-1.ts). 2.1: one
  // file edited alone told with it (`TabNavigation.onChange`'s `file`, 0835), as shell.views 1.2. 2.2: the files on
  // their way as a workspace opens (`TabNavigation.filesComing`, 0911), as shell.views 1.3. 2.3: files and folders
  // copied within the workspace (`TabNavigation.copyInto`, 1111), as shell.views 1.4. 2.4: an editor's commands done in a
  // folder view's own editors (`FolderTabFrame.editorCommands`, 1116). 2.5: a file's menu for those chosen in the view
  // itself (`TabNavigation.fileMenu`'s `together`, 1117), as shell.views 1.5. 2.6: several files moved and placed at once
  // (`TabNavigation.move`'s and `place`'s `together`, 1118), as shell.views 1.6. 2.7: the document worked in, in a
  // folder view's own editors (`FolderTabFrame.worksIn`, 1155).
  'shell.tabs': '2.7', // contribution point, passed on by the folder tab's frame (FolderTabFrame.folderViews()) and kuraa.page.window (showFolder)
  // What draws a document in its tab (0434 §5, split out of `shell.tabs`): the surface (`SHELL_DOCUMENT_SURFACE`), the
  // frame the shell gives it, the open document it gives back (`OpenDocument`) and a past version drawn in its place.
  // Its members are marked `@since shell.document-surface 1.n`, its .0 ones too; the page reads a surface only from a
  // component whose manifest names it. 1.1: part of its text replaced, read and replaced in one step
  // (`OpenDocument.replaceRange`, `replaceInDocument`, 0907).
  'shell.document-surface': '1.1', // contribution point, passed on by the surface's frame (SurfaceDocument.opened()) and the document's menu (DocumentMenuContext.opened())
  // shell.views 1.1: a view's `scope`, the workspace's or the person's (0429). 1.2: one file edited alone told with it
  // (`ViewNavigation.onChange`'s `file`, 0835), as shell.tabs 2.1. 1.3: the files on their way as a workspace opens
  // (`ViewNavigation.filesComing`, 0911), as shell.tabs 2.2. 1.4: files and folders copied within the workspace
  // (`ViewNavigation.copyInto`, 1111), as shell.tabs 2.3. 1.5: a file's menu for those chosen in the view itself
  // (`ViewNavigation.fileMenu`'s `together`, 1117), as shell.tabs 2.5. 1.6: several files moved and placed at once
  // (`ViewNavigation.move`'s and `place`'s `together`, 1118), as shell.tabs 2.6.
  'shell.views': '1.6', // contribution point, passed on by the navigation frame (NavigationRegion.views())
  'shell.popup-menus': '1.0', // contribution point
  'shell.citing': '1.0', // contribution point, passed on by kuraa.page (provider('citing'))
  // shell.search 1.1: the field told whether anything was found (`SearchField.found`, 1108). 1.2: the field says which
  // workspace is open (`SearchField.workspaceId`, 1117).
  'shell.search': '1.2', // contribution point, passed on by the navigation frame (NavigationRegion.search())
  'shell.open-link': '1.0', // contribution point, passed on by kuraa.page.window (openLink()) and kuraa.page (provider('openLink'))
  'shell.folder-text': '1.0', // contribution point, passed on by kuraa.page.files (folderText())
  // The kind of file New document makes in a folder (1143).
  'shell.new-document': '1.0', // contribution point
  'shell.theme-editor': '1.3', // contribution point
  // The list of the device's notifications (1114 §2), drawn by one part in the frame the shell opens from its mark.
  'shell.notifications': '1.0', // contribution point
  // The core's services to page halves (`ctx.host`, CoreHost): documents, renders, tools, a document's code, publications.
  // kuraa.code 1.1: a document's runner, the room's (`runner`, 0423 step 2). kuraa.renders 1.1: your name in the files
  // you export, shown and changed where you export (`nameInFiles`, 0484). kuraa.documents 1.1: the parts a save
  // changed, a field (`DocumentVersion.parts`, 1000 K10), not read from its message by pattern. kuraa.renders 1.2: a document's comments put
  // in as the workspace holds them, everyone's or only yours (`render`'s `comments`, 1118).
  'kuraa.documents': '1.1', // service point
  'kuraa.renders': '1.2', // service point
  'kuraa.tools': '1.0', // service point
  // kuraa.code 1.2: a session's state named by the chunks' keys, and what is out of date run (0842). 2.0 (1000 M2): the
  // open document's session alone, without a document's runner and what draws its chunks (`runner`, `drawChunks`), now
  // Running code's `code.runner`, their types in its contract; 1.2 served, a component naming it given them as before
  // (src/translate/kuraa-code-1.ts).
  'kuraa.code': '2.0', // service point
  // What the open workspace's host runs, and its routes for running a document's chunks, its session and packages (1000
  // M2, running.ts): what the Code component's runner asks. 1.1: the files a run's output was made from (1155).
  'kuraa.running': '1.1', // service point
  'kuraa.publications': '1.0', // service point
  // How the open workspace's other devices and online copies stand (0417 §6, sync.ts): a page part's, by name. 1.1: work
  // waiting for its key (`keyAwaitedSince`); 1.2 (0899): work held back for the policy (`policyWaits`); 1.3 (1041): this device waiting for its person's own key
  // (`ownKeyAwaited`); 1.4: their own key still to be named (`ownKeyOwed`).
  'kuraa.sync-state': '1.4', // service point
  // A document's live state, its room over the session (0423 §4, rooms.ts): a page part's, by name, `workspace.live` in
  // its manifest's `may`. 2.0 (0434 §6): without ProseMirror's binding (`prosemirror`), now `kuraa.prosemirror`'s; 1.0
  // served, a component naming it given the binding as before (src/translate/kuraa-rooms-1.ts).
  // 2.1 (1000 M2): what a service of the host says of a document in its room, on its word (`Room.onWord`).
  // 2.2 (1115): once the host has said who may change it (`Room.mayChangeSaid`).
  'kuraa.rooms': '2.2', // service point
  // What a document's format does in an editor (its editor module, the languages formats give), and the blocks block
  // renderers draw in it (0423 §4, formats.ts): page parts', by name; 1.1 a page half by its type (`format(type)`, 0428
  // step 3). The host's service of a document type by its id is host-kit's `kuraa.document-types` (0434 §5). 2.0 (0434
  // §6): without a type's editor module (`editor`, ProseMirror's), now `kuraa.prosemirror`'s; 1.1 served, a component
  // naming it given the module as before (src/translate/kuraa-formats-1.ts). 2.1 (0906): the contributions to a format's
  // own points (`contributions`), for what edits its documents to hand on.
  'kuraa.formats': '2.1', // service point
  // kuraa.blocks 1.1 (0475): what a renderer needs downloaded (`needs`, `fetch`), and a block changed from its drawing
  // (`edit`). 1.2 (0510): the languages the renderers draw (`languages`).
  'kuraa.blocks': '1.2', // service point
  // Your personal backups of the open workspace (0422: `BackupService`), a panel's; the kinds contributed to the core
  // are host-kit's `kuraa.git-sites` (0434 §5). 1.1 (0544): a repository Kuraa made said (`BackupView.made`), and
  // deleted with its backup where asked (`remove(name, { repository: true })`).
  // 1.2 (1157): where a backup goes instead, its address rewritten by git's settings (`BackupView.goesTo`).
  'kuraa.backups': '1.2', // service point
  // The device's notifications to a page part (1113, 1114 §2: `PageNotificationsService`): the list, what its person
  // makes of each, one opened; for a part that may `notifications.read`. 1.2: how an event is said together with
  // others about the same document (`together`, 1157).
  'kuraa.page.notifications': '1.2', // service point
} as const satisfies { readonly [id: string]: PointVersion });

/**
 * The older majors of page-kit's points still served (0434 §2), each at its last minor (`{ 'shell.tabs': ['1.3'] }`), each
 * through its translations (src/translate/). A point's new major keeps its old declarations beside the new
 * (`SHELL_TABS` and `SHELL_TABS_2`), names the old major's last minor here, and ships its translation in the same merge.
 *
 * `kuraa.page` 5.0: the context before `ctx.drag`, `ctx.files` and `ctx.window` left it (0434 §5), the shape v0.24.0
 * shipped; `kuraa.rooms` 1.0 and `kuraa.formats` 1.1, before their ProseMirror members left them (0434 §6); `kuraa.code`
 * 1.2, before a document's runner left it for Running code's `code.runner` (1000 M2).
 *
 * `shell.tabs` 1.0: a folder's view, a page and a document's surface through the one point, before the surface was
 * split out into `shell.document-surface` (0434 §5); a document tab contributed to it is read as a surface
 * (src/translate/shell-tabs-1.ts).
 *
 * `shell.surfaces` 1.2 and `shell.menus` 1.0: before the editor's views (a surface's frame's, the open document's beside
 * it, the ⋯ menu's) left them for `kuraa.prosemirror` (0434 §5); a contribution to either read as before, its manifest
 * taken to name `kuraa.prosemirror` 1.2 (src/translate/shell-surfaces-1.ts, shell-menus-1.ts).
 *
 * `shell.providers` 1.0 is retired (0434 §5): offered no more (not in POINTS), its six slots each a point of its own,
 * served for a component built against it, whose contribution is read as one to each point it gives to (its
 * retirement, src/translate/shell-providers-1.ts).
 */
export const SERVED = Object.freeze({
  'kuraa.page': ['5.0'],
  'kuraa.rooms': ['1.0'],
  'kuraa.formats': ['1.1'],
  'kuraa.code': ['1.2'],
  'shell.providers': ['1.0'],
  'shell.tabs': ['1.0'],
  'shell.surfaces': ['1.2'],
  'shell.menus': ['1.0'],
} as const satisfies { readonly [id: string]: readonly PointVersion[] });

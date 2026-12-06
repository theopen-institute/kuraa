// The points feature-kit describes (0403), each at its version, `major.minor`: the one place a version of them is
// written. The constants the contracts have said their versions by (THEME_API_…, STYLE_API_…, LANGUAGE_API_…, the
// platform's services' numbers) are read from here; what each minor added is said beside its constant. A point's
// version goes up here, and nowhere else.
//
// Each member added within a major is marked `@since` with its point, which kuraa-component check reads (0403, step 6):
// `@since page 5.1`, `@since platform.notify 1.1`, `@since kuraa.theme 1.7`. A point's .0 members carry none.
//
// Plain data: no Node, no DOM, nothing imported, so that every module of the kit may read it.

/** A point's version, as people and manifests write it: '4.15'. */
export type PointVersion = `${number}.${number}`;

/** feature-kit's points, by id. */
export const POINTS = Object.freeze({
  // A feature's host part (0417 §4): its data and its parts, for a workspace and for its person (defineHost). Its
  // members are marked `@since host 5.1` from its first minor on.
  'kuraa.host': '5.0',
  // A feature's page part (0417 §3): its base context, `files`, `window` and `styles` (definePage). Its members are marked
  // `@since page 5.1` from its first minor on.
  'kuraa.page': '5.0',
  // The shell's (0417 §1, 0418 §4): a surface, in a region of the window or in its layer (0417 §2). Its members are
  // marked `@since shell.surfaces 1.n`.
  // shell.surfaces 1.1: navigation told of a workspace chosen from the core's menu of them (`workspaceMenu`'s
  // `o.chosen`), and each view's `scope` in `views()` (0429).
  'shell.surfaces': '1.1',
  // The ⋯ menu's foot and the views of shown files' (0417 §1), declared in @kuraa-writer/editor/contract until they are
  // the shell's (0423 §1): their members are marked `@since editor.footer 1.n` and so on. The editor's own points
  // (`editor.plugins`, the bands over and under the title, `editor.embed`) are its component's (0423 step 4), provided
  // by text-editor's manifest, their versions in the contract's own `POINTS`.
  'editor.footer': '1.0', 'shown.places': '1.0',
  // A file shown by its format's view, a service a page part asks for by name (0417 §3: `ctx.service('shown.view')`); 1.1, a layer over each page (0426 H9).
  'shown.view': '1.1',
  // Facts about files that every surface showing files reads (0417 §6): `FileMark`, with its `state`.
  'kuraa.file-marks': '1.0',
  // The shell's menus, settings, tabs, views (0424) and providers (0417 §1, step 4b; shell.ts), each marked
  // `@since shell.<point> 1.n`.
  'shell.menus': '1.0',
  'shell.settings': '1.0',
  'shell.tabs': '1.0',
  // shell.views 1.1: a view's `scope`, the workspace's or the person's (0429).
  'shell.views': '1.1',
  'shell.providers': '1.0',
  // A theme's file: the page's colours and fonts (0302).
  'kuraa.theme': '1.7',
  // A style's CSS (0212): folded into a theme's own CSS, unversioned, in a later step of 0403.
  'kuraa.style': '1.0',
  // A language pack's file of messages (0269).
  'kuraa.language': '1.0',
  // The core's services (0403, step 3), each a point of its own. The host's, which a host half asks for
  // (`ctx.service`): documents linked, the workspace's index, runs. (The person's reference libraries left the core for
  // the References feature's `references.libraries`, 0427 §3, their voices for read aloud's `read-aloud.speech`, and
  // their devices for Devices' `devices.connections`, 0427 §4.)
  'kuraa.linked-documents': '1.0',
  'kuraa.workspace-index': '1.0',
  'kuraa.runs': '1.0',
  // What the core renders, as a feature sends it on, and the workspace as a PDF's origin names it (0427 §5).
  'kuraa.rendered': '1.0',
  // The page's, which a page half asks for (`ctx.host`, CoreHost): documents, renders, tools, a document's code, publications.
  // kuraa.code 1.1: a document's runner, the room's (`runner`, 0423 step 2).
  'kuraa.documents': '1.0',
  'kuraa.renders': '1.0',
  'kuraa.tools': '1.0',
  'kuraa.code': '1.1',
  'kuraa.publications': '1.0',
  // How the open workspace's other devices and online copies stand (0417 §6, sync.ts): a page part's, by name.
  'kuraa.sync-state': '1.0',
  // A document's live state, its room over the session (0423 §4, rooms.ts): a page part's, by name, `workspace.live` in
  // its manifest's `may`.
  'kuraa.rooms': '1.0',
  // What a document's format does in an editor (its editor module, the languages formats give), and the blocks block
  // renderers draw in it (0423 §4, formats.ts): page parts', by name; 1.1 a page half by its type (`format(type)`, 0428
  // step 3). kuraa.formats is the host's too, one service with the page's (0426 H6): a document type by its id
  // (`FORMATS_SERVICE`), for a host half.
  'kuraa.formats': '1.1',
  'kuraa.blocks': '1.0',
  // The core's own points (0417 §5): what the core asks of the features in use, contributed to as any point is.
  'kuraa.compile-folder': '1.0',
  'kuraa.new-document': '1.0',
  'kuraa.send-back': '1.0',
  'kuraa.draft-text': '1.0',
  'kuraa.render-links': '1.0',
  'kuraa.outside-links': '1.0',
  'kuraa.folder-text': '1.0',
  'kuraa.commit-line': '1.0',
  // Personal backups (0422): the kinds a feature contributes (where the core copies a workspace's history, and what it
  // signs in there with), and the page's service for them (`BackupService`), a panel's.
  'kuraa.backups': '1.0',
  // What the device offers (0369), each service a point of its own; their minors are 0403's step 5.
  'platform.spelling': '1.0',
  'platform.speech': '1.0',
  'platform.save': '1.0',
  'platform.share': '1.0',
  'platform.open': '1.0',
  'platform.menuBar': '1.0',
  'platform.pick': '1.0',
  'platform.popupMenus': '1.1',
  'platform.haptics': '1.0',
  'platform.device': '1.0',
  'platform.notify': '1.1',
  'platform.links': '1.0',
  'platform.searchIndex': '1.0',
  'platform.keyStore': '1.0',
  'platform.wake': '1.0',
} as const satisfies { readonly [id: string]: PointVersion });

/**
 * Whether an offer of a point serves one asked for (0403): the same major, a minor no older. One asked for that is not
 * a version (`major.minor`) is served by none.
 */
export function serves(offered: PointVersion, asked: string): boolean {
  const at = /^(\d+)\.(\d+)$/.exec(asked);
  if (!at) return false;
  const o = versionParts(offered);
  return Number(at[1]) === o.major && Number(at[2]) <= o.minor;
}

/** A point's version as numbers: '4.15' → { major: 4, minor: 15 }. */
export function versionParts(version: PointVersion): { major: number; minor: number } {
  const at = /^(\d+)\.(\d+)$/.exec(version);
  if (!at) throw new Error(`"${version}" is not a point's version (major.minor)`);
  return { major: Number(at[1]), minor: Number(at[2]) };
}

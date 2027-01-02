// The points host-kit describes (0403; its own table since 0434, moved from feature-kit's), each at its version,
// `major.minor`: the one place a version of them is written, and where it goes up.
//
// Each member added within a major is marked `@since` with its point, which kuraa-component check reads (0403, step 6):
// `@since host 6.1`, `@since kuraa.runs 1.1`. A point's .0 members carry none.
//
// Beside each version, the point's kind (0468): a contribution point or a service point. A contribution point whose
// owner passes what it gathers on to other components, through a service point or a frame of its own, is a provider
// contract, and says what passes it on ("passed on by …").
//
// Plain data: no Node, no DOM, nothing imported but a type, so that every module of the kit may read it.
import type { PointVersion } from '@kuraa-writer/feature-kit';

/** host-kit's points, by id. */
export const POINTS = Object.freeze({
  // A feature's host part (0417 §4): its data and its parts (defineHost), its base context (settings, storage and kept
  // files, routes, edits, rounds). Its members are marked `@since host 6.1` from its first minor on. 6.0: without its
  // person part, its credentials and its downloads, now points of their own (0434 §5); 5.0 served (SERVED), a component
  // naming it given them as before (src/translate/kuraa-host-5.ts). 6.1: `rename`, `remove`, `setHeaders` (0465). 6.2:
  // `readBytes` (0471). 6.3: `NewFile.copiedFrom`, `FileChange.copiedFrom` (0604). 6.4: `otherWorkspaces.ownFiles` (0798).
  // 6.5: a route's reply streamed, its handler giving chunks as it makes them (`streamOf`, 0907). 6.6: whose a device on
  // a shelf is, and what its person may change (`DeviceDataShelf.whose`, 0978). 6.7: the history's log bounded, the
  // newest at most (`FeatureHistory.log`'s `max`, 1000 K10). 6.8: the workspace's name (`workspaceName`).
  // 6.9: a converted file's comments' replies, and whether a thread is resolved (`ConvertedFile`). 6.10: a file's fields
  // wherever it keeps them (`fields`, 1115).
  // 6.11: a notice's kind is one its manifest declares (`notices.kinds`, 1113 §4), any id of its own in place of the
  // four of before; one it does not declare is refused. And a notification raised into the device's list and withdrawn,
  // its buttons answered (`notifications`, 1113 §2).
  // 6.12: whether a file has changed, without reading it (`stamp`, 1137).
  // 6.13: a document's text put in another's place, its own files with it (`broughtText`, 1143).
  // 6.14: several files renamed or moved in one commit (`renameAll`, 1149).
  // 6.15: whether a file was changed by a move alone (`FileChange.moved`, 1154).
  // 6.16: when a file was made and last changed on this device's disk (`fileTimes`, 1155).
  // 6.17: how an event is said together with others about the same document (`NotificationGiven.together`, 1157).
  // 6.18: a document's text cut from another's (`NewFile.split`, `FileChange.split`), and your own file beside a document
  // changed while it is open (`changeOwn`), 1159.
  'kuraa.host': '6.18', // service point
  // What left `kuraa.host` at 6.0 (0434 §5), each a point of its own so that a break in one majors it alone. Their
  // members are marked `@since <point> 1.n`, their .0 ones too, so that `check` sees their use; the host gives each only
  // to a feature whose manifest names it. A feature's part for its person (0298: `HostFeature.person`, `PersonContext`,
  // `PersonPart` with its services and contributions, 0427 §5). 1.1: what it takes back once it is off for its person
  // (`HostFeature.offForPerson`, 1000 R7).
  'kuraa.host.person': '1.1', // service point
  // A feature's part for a server (1001 §1: `HostFeature.server`, `ServerContext`, `ServerPart`), made in a server's own
  // process alone, for a feature whose manifest says `"scope": "server"`.
  'kuraa.server': '1.0', // service point
  // What a server's web side answers with no one signed in (1001 §3: `ServerPart.routes`, `serverRoute`). 1.1: how many
  // of a route's requests are answered at once (`atOnce`, 1001 §5: the reports inbox's).
  'server.web': '1.1', // contribution point
  // What a server's part answers a person's computer, by kind, who may ask checked by the core (1001 §3:
  // `ServerPart.requests`, `serverRequest`).
  'server.requests': '1.0', // contribution point
  // What a feature asks the person for (0417's credentials step: `HostFeature.credentials`, a server device's too, 0385), and a
  // part's `credential(name)`; the declaration's shape, which a device's kind and a kind of backup declare too. 1.1: what
  // to do where it was made, should it be in someone else's hands (`revoke`, 0474).
  'kuraa.host.credentials': '1.2', // service point
  // What a feature fetches when first needed (0427 §5: `HostFeature.downloads`), and a part's `download(id)`; the
  // declaration's shape, which a renderer declares too (run-kit's `downloads`). 1.1: files of it pages may load
  // (`served`, 0475). 1.2: one that is data alone (`data`). 1.3: an id after its publisher's name and a dot, for a
  // component from elsewhere (`acme.model`, 1000 K10), as the host takes from it since.
  'kuraa.host.downloads': '1.3', // service point
  // The core's services to host halves (0403, step 3), each a point of its own, which a host half asks for
  // (`ctx.service`): documents linked, the workspace's index, runs, what the core renders as a feature sends it on and
  // the workspace as a PDF's origin names it (0427 §5), and a document type by its id (0426 H6; apart from the page's
  // `kuraa.formats` since 0434 §5).
  'kuraa.linked-documents': '1.0', // service point
  'kuraa.workspace-index': '1.1', // service point
  'kuraa.runs': '1.0', // service point
  'kuraa.rendered': '1.0', // service point
  'kuraa.document-types': '1.0', // service point
  // The person's workspaces on this device (0629), the hub's: a person part's, for what works across them (the system's
  // search).
  'kuraa.workspaces': '1.0', // service point
  // The core's own points on the host (0417 §5): what the core asks of the features in use, contributed to as any point is.
  // kuraa.compile-folder 1.1: a book's documents' comments asked for (CompiledFolder.comments, 0999). 1.2: only yours (1118).
  // 1.3: as the folder's settings have it, and as it was at a version (FilesAt, 1159).
  'kuraa.compile-folder': '1.3', // contribution point
  'kuraa.new-document': '1.0', // contribution point
  'kuraa.send-back': '1.0', // contribution point
  'kuraa.moved-in': '1.0', // contribution point
  // kuraa.draft-text 1.1: who makes the draft, and the day it is for them (DraftBy). 1.2: the files its text names,
  // copied beside it once it is written (DraftBegun, 1143).
  'kuraa.draft-text': '1.2', // contribution point
  'kuraa.render-links': '1.0', // contribution point
  // kuraa.document-comments 1.1: only one person's (`of`, 1118).
  'kuraa.document-comments': '1.1', // contribution point
  'kuraa.outside-links': '1.0', // contribution point
  'kuraa.folder-text': '1.0', // contribution point, passed on by kuraa.host (folderText())
  'kuraa.commit-line': '1.0', // contribution point
  // Personal backups (0422): the kinds a feature contributes (where the core copies a workspace's history, and what it
  // signs in there with); `kuraa.backups` until 0434 §5, which left that id to the page's service of them (page-kit's).
  // 1.1: a kind may make a repository for a new workspace (`make`, 0466). 1.2: and delete one it made, by the id the
  // site gave it (`make` → `id`, `delete`, 0544).
  'kuraa.git-sites': '1.2', // contribution point, passed on by kuraa.backups (now().kinds)
  // What the hub tells of for the person to hear while Kuraa is not in front (0628): a notice said, a render or run done,
  // the open workspaces' sync; the listeners a device's features contribute decide what becomes a notification.
  // 1.1: a notice said comes with its kind as declared (`declared`, 1113 §4): its label, and whether it is off until
  // turned on.
  // 1.2: what a notice told of is over (`over`: taken away from what the system shows); sync trouble is a notice said
  // once it has lasted (1114 §3), no event of its own.
  'kuraa.notices': '1.2', // contribution point
} as const satisfies { readonly [id: string]: PointVersion });

/**
 * The older majors of host-kit's points still served (0434 §2), each at its last minor (`{ 'shell.tabs': ['1.3'] }`), each
 * through its translations (src/translate/). A point's new major keeps its old declarations beside the new
 * (`SHELL_TABS` and `SHELL_TABS_2`), names the old major's last minor here, and ships its translation in the same merge.
 * `kuraa.host` 5.0: the context before its person part, credentials and downloads left it (0434 §5), the shape v0.24.0
 * shipped.
 */
export const SERVED = Object.freeze({ 'kuraa.host': ['5.0'] } as const satisfies { readonly [id: string]: readonly PointVersion[] });

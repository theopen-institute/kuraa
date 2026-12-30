// What the Sites feature's panel says.
export const S = {
  /** In Connections, with your sites; and the open workspace's card in Workspace (1086). */
  settings: 'Sites',
  settingsHere: 'Linked sites',
  loading: 'Loading…',
  noneHere: 'None.',
  whole: 'The whole workspace',
  folder: (path: string) => `${path}/`,
  by: (name: string, you: boolean) => (you ? 'Linked by you' : `Linked by ${name}`),
  states: {
    waiting: 'Not synced yet.',
    filling: (documents: number, waiting: number) => `${documents} documents here, ${waiting} to come.`,
    'in-step': (documents: number) => `Synced: ${documents} documents.`,
    elsewhere: 'Synced by whoever linked it.',
    problem: 'Not syncing:',
  },
  at: (when: string) => `Last checked ${when}.`,
  /** Whether the site's drafts come here too (1108). */
  drafts: 'Drafts too',
  keep: 'Sync now',
  keeping: 'Syncing…',
  unlink: 'Unlink',
  unlinkAsk: (place: string, site: string) => `Unlink ${place} from ${site}?`,
  alsoDelete: 'Also delete its documents here',
  unlinkAndDelete: 'Unlink and delete',
  unlinking: 'Unlinking…',
  cancel: 'Cancel',

  link: 'Link a site',
  linkAbout: 'The site undoes changes you make to its documents here.',
  which: 'Site',
  where: 'Where',
  whereWhole: 'The whole workspace',
  whereFolder: 'A folder',
  folderName: 'Folder',
  /** A workspace of its own, made and linked in one go (1086). */
  ownWorkspace: 'New workspace for this site…',
  ownWorkspaceFor: (site: string) => `New workspace for ${site}…`,
  notLinked: (workspace: string, why: string) => `“${workspace}” was made, but the site isn’t linked to it. ${why}`,
  linkIt: 'Link',
  linking: 'Linking…',
  linked: (place: string) => `Linked to ${place}. Its documents arrive in a few minutes.`,
};

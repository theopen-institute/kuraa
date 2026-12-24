// The client's words for the people in a workspace (0044): invites, their devices and servers, blocking a key, who
// may read and change what (access, permissions, readers, rules), and people themselves. Each section made with
// `messages('core', …, '<section>')` (0269), so a language pack may give its plain strings; strings.ts puts them
// together as `S`.
import { messages } from '@kuraa-writer/language-kit';
import { list } from './wording.js';

export const peopleStrings = {
  invite: messages('core', {
    title: (workspace: string) => `Invite people to ${workspace}`,
    label: 'Invite people',
    about: 'Whoever joins can read and change everything here.',
    /** With Can only read chosen (0508). */
    aboutReading: 'Whoever joins can read everything here, and comment.',
    /** What whoever joins may do (0508): change everything, or only read. */
    whatTheyDo: 'What they can do',
    canChange: 'Read and change',
    onlyRead: 'Only read',
    /** Where the workspace's permission says who changes it in a way of its own (0508). */
    changersSet: 'Who can change things is set under Permissions.',
    asAdmin: 'Invite as an Administrator',
    adminAbout: 'Admins also invite and remove people, and set who can change each file. Only the owner makes admins.',
    turnsOn: ' This turns on syncing.',
    forWhom: 'Who it is for',
    one: 'One person',
    anyone: 'Anyone with the link',
    expires: 'Expires',
    inA: (what: string) => `in ${what}`,
    day: 'a day',
    week: 'a week',
    never: 'never',
    oneAbout: 'Lets in the first person to use it.',
    anyoneAbout: 'Works until it expires or you revoke it.',
    until: (when: string) => `until ${when}`,
    noExpiry: 'with no expiry',
    /** The link made (0515), to send: said in a heading and one line (0876), whom it lets in and until when. */
    later: 'Send them this link',
    madeFor: (once: boolean, until: string) => `${once ? 'For one person' : 'For anyone who has it'}, ${until}.`,
    /** Sent with the link, for whoever gets it. */
    howToUse: 'In Kuraa, choose Add a workspace… › Invite link, and paste this link.',
    made: 'Links made here',
    /** On the row that opens them: how many still let people in. */
    stillWork: (n: number) => (n === 0 ? 'none still work' : n === 1 ? '1 still works' : `${n} still work`),
    back: 'Back',
    sections: { active: 'Still working', used: 'Used', expired: 'Expired', revoked: 'Revoked' },
    forOne: 'For one person',
    forAnyone: 'For anyone with the link',
    notUsed: 'not used yet',
    usedBy: (name: string | undefined) => (name ? `used by ${name}` : 'used'),
    madeAt: (when: string) => `Made ${when}`,
    worksUntil: (when: string) => `, until ${when}`,
    worksAlways: ', no expiry',
    expiredAt: (when: string) => `, expired ${when}`,
    revoke: 'Revoke',
    making: 'Making…',
    make: 'Make the link',
    another: 'Make another',
    /** The same link as four words, shown as soon as it is made, for someone with Kuraa open now (0515): the heading says it all (0876). */
    now: 'Or read them these words, while they have Kuraa open',
    showWords: 'Show the words',
    /** The words expired unused, where no server holds the workspace (0867): the one time the network is spoken of (0876). */
    noServerExpired: 'If their computer could not reach yours, add a server to the workspace.',
    /** The words used (0518): said in their place, then who was let in, once the link's record says. */
    handed: 'They have the link',
    handedAbout: 'Their computer is joining now.',
    handedIn: (name: string) => `${name} is in`,
    handedInAbout: 'Their computer is copying the workspace.',
    moreWords: 'Words for someone else',
  }, 'invite'),

  devices: messages('core', {
    alone: 'Only on this computer.',
    aloneHelp: 'Invite people to work on it with you.',
    invite: 'Invite people…',
    nobody: 'No one else has joined yet.',
    on: (person: string, device: string) => `${person} on ${device}`,
    /**
     * A person's device on a server (0697: Kuraa there working for them while they are signed in, named `On <server>`),
     * told apart from the server itself, which keeps the workspace (0920: a tester read the two as one, saying opposite
     * things).
     */
    yoursOnServer: (server: string) => `Your device on ${server}`,
    deviceOnServer: (server: string) => `Device on ${server}`,
    personsOnServer: (person: string, server: string) => `${person}’s device on ${server}`,
    onServerTitle: (server: string, yours: boolean) => `Kuraa running for ${yours ? 'you' : 'them'} on ${server}. Not the server itself.`,
    separate: 'separate copy',
    separateTitle: 'A separate copy. Its work does not sync here.',
    sameComputer: 'on this computer',
    sameComputerTitle: 'Another copy of this workspace on this computer.',
    otherVersion: 'other version',
    otherVersionTitle: 'It runs another version of Kuraa. Work still syncs.',
    isOnline: 'online',
    isOffline: 'offline',
    newer: 'newer Kuraa',
    newerTitle: 'It runs a newer Kuraa. Update this one to sync.',
    older: 'older Kuraa',
    olderTitle: 'It runs an older Kuraa. Update it to sync.',
    releaseTitle: (version: string) => `Kuraa ${version} when it last connected`,
    ownReleaseTitle: (version: string) => `This computer runs Kuraa ${version}`,
    through: (via: string) => `online, through ${via}`,
    throughTitle: (via: string) => `Not connected directly yet. Its work reaches you through ${via}.`,
    viaLan: 'online, on this network',
    viaLanTitle: 'Connected over your local network.',
    viaTcp: 'online, by its address',
    viaTcpTitle: 'Connected at the address it gave.',
    viaTunnel: 'online, through another device',
    viaTunnelTitle: 'Connected through another device in the workspace.',
    lastSeen: (when: string) => `offline, last seen ${when}`,
    /** Whether it has this computer's latest work (0551): connected, as it says its branch; else when it last had. */
    synced: 'synced',
    syncedTitle: 'It has all your work from this computer.',
    syncing: 'syncing…',
    syncingTitle: 'It is getting your latest work.',
    notSynced: (since: string) => `not synced since ${since}`,
    notSyncedTitle: 'Connected, but missing your work since then.',
    /** Not when it was last connected (`lastSeen`), but when it last held all of it (0890: the two read as one). */
    lastSynced: (when: string) => `last had all your work ${when}`,
    lastSyncedTitle: 'When it last had all your work from this computer.',
    /** When it last had it is when it was last seen (0900): the time said once, by `lastSeen`. */
    hadAll: 'had all your work',
    /** What a device can do (0368): its languages, where it runs them ("in a Podman container"). */
    runs: (languages: string, where: string) => `Runs ${languages} ${where}.`,
    /** The formats it renders to. */
    renders: (formats: string) => `Renders to ${formats}.`,
    network: {
      starting: '',
      open: '',
      router: '',
      hard: 'This network slows direct connections. Connecting can take a minute.',
    },
    /**
     * Direct connections over the internet blocked here (0953: the DHT not reached, UDP blocked), said by what still
     * syncs: a server connected, or devices on this network alone. Nothing connected: nothing said, the light says it (0666).
     */
    blocked: {
      servers: 'This network blocks direct connections. Syncing through your servers.',
      lan: 'This network blocks direct connections. Only devices on this network sync.',
    },
    tooLarge: 'This device no longer gets changes to who is in the workspace. You can still edit everything.',
    removed: 'This device was removed from the workspace and no longer syncs. Your work is still here. To rejoin, ask for a new invite link.',
    /** Removed from another device of yours (0433): it comes back by signing in again. */
    removedComeBack: 'This device was removed from your workspaces. Your work is still here. Sign in again to sync.',
    comeBack: 'Sign in again…',
    /** Out with no way back in (0138): this copy founded again alone (0740). */
    foundAloneAbout: 'Or claim ownership from this copy.',
    /** Beside it (0730): Add a workspace… opened to join this one again by the link they are sent. */
    rejoin: 'Join again…',
    /** 0504, 0903: changes to who is in it and what they may do, not settled for long. */
    unsettled: (since: string) => `Since ${since}, changes to who is in this workspace are waiting for the owner’s devices.`,
    unsettledAwaiting: (since: string) => `Since ${since}, a change to who is in this workspace has not arrived here.`,
    /** 1013: on a device of the owner's that is not the one confirming them. */
    unsettledYours: (since: string) => `Since ${since}, changes to who is in this workspace are waiting for another of your devices.`,
    keepOrderHere: 'Confirm them on this device',
    /** 1013: two branches of checkpoints with as many writers, on a device of the owner's that is not the writer. */
    dispute: 'Two of your devices each confirmed changes to who is in this workspace while apart.',
    /** 1013: the owner's checkpoint says another state than this device works out from the same records. */
    disagrees: 'This device and the owner’s read who is in this workspace differently. Update Kuraa on both.',
    unsettledHelp: 'One of the owner’s devices puts these changes in one order for everyone. Until it does, a late change from a device that was offline could come first.',
    /** 0745: something Kuraa writes by itself, made too often lately, held back. */
    writesHeld: (made: number, what: string) => `Kuraa wrote ${what} ${made} times in the last hour, so it is pausing. Your work is not affected.`,
    writesHeldWhat: (kind: string, settings: boolean) => (settings ? `your settings (${kind})` : `this workspace’s shared records (${kind})`),
    noContact: (since: string) => `No other device has connected since ${since}. They may be offline, or this device was removed.`,
    renameAsk: 'Name this device. Everyone in your workspaces sees it.',
    rename: 'Rename this computer…',
    notAdmin: 'Only admins invite and remove people.',
    thisComputer: 'this computer',
    others: 'Not known to be anyone’s',
    renameShort: 'Rename…',
  }, 'devices'),

  // A computer or server blocked (0111): its key, for good, from the person's or server's own view; said by what it does (0138).
  keys: messages('core', {
    lost: 'Block…',
    lostTitle: 'Stop this computer syncing here for good',
    blockButton: 'Block it',
    blockAsk: (who: string) => `Block ${who}? It can never rejoin this workspace, and keeps its copy. To invite the person back later, remove them instead.`,
    blockServerAsk: (name: string) => `Block the server ${name}? Its key can never join this workspace again, and it may keep its copy. Do this only if someone else may have its key.`,
    blockedNotRevoked: (name: string) => `${name} is blocked here only. To block it in your other workspaces, remove it on the device that has your identity key.`,
  }, 'keys'),

  // Servers (0099): always-on computers in the workspace as themselves, with no person.
  servers: messages('core', {
    title: 'Servers',
    about: 'An always-on computer that keeps the workspace in sync. It can read everything in it.',
    /** Where private files are sealed and the rest is not (0938). */
    aboutPrivateSealed: 'An always-on computer that keeps the workspace in sync. It can read everything in it but end-to-end encrypted private files.',
    /** In a sealed workspace (0073, 0757): a carrier, which knows who is in it and nothing of what is in it. */
    aboutSealed: 'An always-on computer that keeps the workspace in sync. It can’t read what is in it.',
    add: 'Add a server…',
    /** The Add a server… dialog (0507): your servers first, then a link for any other. */
    addTitle: 'Add a server',
    yoursNone: 'No server is paired with you yet.',
    yoursAllIn: 'Your servers are all in this workspace.',
    addYours: 'Add',
    byLink: 'Any other server',
    making: 'Making a link…',
    linkFor: 'An invite link for one server, for a week:',
    howToUse: 'On the server, run kuraa server join with this link.',
    copyLink: 'Copy link',
    copied: 'Copied',
    youAre: 'This computer is a server here.',
    remove: 'Remove…',
    removeAsk: (name: string) => `Remove the server ${name}? It stops syncing and deletes its copy.`,
    removeFromWorkspace: 'Remove from workspace…',
    removeAbout: 'It stops syncing and deletes its copy.',
    holdsMine: 'Holds your latest work.',
    /** It lacks your latest work, for a moment only: on its way (0459). */
    takingMine: 'Taking in your latest work…',
    /** How it says it stands (0121): room on its disk, when it last took in work, anyone's (0890: not yours, which `behind` says). */
    health: (free: string | null, last: string | null) => [free ? `${free} free on its disk` : null, last ? `last took in anyone’s work at ${last}` : null].filter(Boolean).join('; ').replace(/^./, (c) => c.toUpperCase()) + '.',
    /** Said as the light says it (0995 steps 2, 3): to whoever runs it, what to do there; to others, whose it is to mend. */
    lowOnSpace: (yours: boolean) => `It has stopped taking in work: its disk has less than 1 GB free. ${yours ? 'Free space on the computer it runs on.' : 'Whoever runs it has to free space on it.'}`,
    behind: (since: string, yours: boolean) => `Missing some of your work since ${since}. ${yours ? 'Check that it is running and up to date in Settings › You › Your servers.' : 'Kuraa keeps sending it. If this lasts, tell whoever runs it.'}`,
    behindTag: 'behind',
    behindTitle: 'It does not have your latest work',
    block: 'Block this server’s access…',
    blockAbout: 'Only if someone else may have its key. It can never sync here again.',
    blockButton: 'Block access',
    former: 'Removed servers',
    formerAbout: 'Block one only if someone else may have its key.',
  }, 'servers'),

  access: messages('core', {
    /** Above each document, for someone who only reads the workspace (0508): the admins to ask. */
    onlyReading: (admins: string[]) => `You can read and comment here, but not make changes.${admins.length === 1 ? ` Ask ${admins[0]} to change that.` : admins.length ? ` Ask an admin (${admins.join(', ')}) to change that.` : ''}`,
    /** The quiet mark at a read-only document's top right (0639); why, in its tooltip. */
    readOnlyMark: 'Read only',
    readOnly: (by: string[]) => (by.length ? `Only ${list(by)} can change this document.` : 'You can’t change this document.'),
    notKept: (date: string) => `Your changes of ${date} were not kept. They are in the document’s history.`,
    show: 'Show them',
    dismiss: 'OK',
  }, 'access'),

  permissions: messages('core', {
    menu: 'Permissions…',
    /** Settings › Document's tile of the document's permissions (0646, 0656): its heading, and what it is about. */
    documentHeading: 'Permissions',
    /** The tile says them (0691); its button opens the dialog, where you may change them. */
    documentChange: 'Change…',
    who: (names: string[]) => list(names),
    title: (name: string) => `Permissions for ${name}`,
    read: 'Who can read it',
    write: 'Who can change it',
    readOnlyRead: 'Only someone who can change it sets who reads it.',
    /** With no rule of its own (0876): the choice named by whom the rule above comes to, and where it is said, as a note. */
    asSays: (path: string) => `(as ${path === '' ? 'the workspace' : path} says)`,
    /** Where fewer than everyone read it (0775): only someone who reads it has it to change. */
    everyoneReading: 'Everyone who can read it',
    /** Where none of those who may change it can read it (0775). */
    noOne: 'No one: whoever may change it can’t read it',
    fromRule: (path: string, who: string[]) => `${list(who)}, by the rule for ${path === '' ? 'everything' : path}`,
    adminsSay: 'Only admins set who can change what.',
    admins: 'The workspace’s admins',
    /** The owner as such (0073, step 5): whoever has the role. */
    theOwner: 'The workspace’s owner',
    you: ' (you)',
    chooseSomeone: 'Choose who can change it.',
    unchanged: 'Nothing changed.',
    titleFolder: (name: string) => `Permissions for the folder ${name}`,
    titleEverything: 'Permissions for everything in the workspace',
    /** Said once fewer than everyone are chosen (0876). */
    folderReadAbout: 'Only they get this folder’s files. Anyone taken out keeps what they had.',
    /** In a sealed workspace (0073, step 5): readers only. */
    folderReadAboutSealed: 'Only they can read this folder’s files, not the servers. Anyone taken out keeps what they had.',
    /** Sealed, or about to be, in a workspace not sealed (0938): the owner still reads it, said on its own line. */
    folderReadAboutEncrypted: 'This folder’s files are end-to-end encrypted: the servers can’t read them. Anyone taken out keeps what they had.',
    anyoneChoice: 'Everyone in the workspace',
    cannotRead: (names: string[]) => `${list(names)} could change it but not read it. Let them read it too, or leave them out.`,
    saved: 'Permissions saved.',
    everything: 'everything in the workspace',
  }, 'permissions'),

  readers: messages('core', {
    title: (words: string) => `Who can read it: ${words}`,
    line: (words: string) => (words === 'Only you' ? 'Only you can read this document.' : `Only ${words.replace(/^You/, 'you')} can read this document.`),
    /** Said once fewer than everyone are chosen (0876). */
    about: 'Only they get this file. Anyone taken out keeps what they had.',
    /** In a sealed workspace (0073, step 5): readers only. */
    aboutSealed: 'Only they can read this file, not the servers. Anyone taken out keeps what they had.',
    /** Sealed, or about to be, in a workspace not sealed (0938): the owner still reads it, said on its own line. */
    aboutEncrypted: 'End-to-end encrypted: the servers can’t read it. Anyone taken out keeps what they had.',
    /** Read by everyone until now (0938): what was plain stays so, in the history everyone and the servers have. */
    narrowed: 'Its name and earlier versions stay in the workspace’s history, where everyone and the servers can read them.',
    folderNarrowed: 'The names and earlier versions of files already here stay in the workspace’s history, where everyone and the servers can read them.',
    /** Beside a document's readers in its settings (0938). */
    encrypted: 'End-to-end encrypted. The servers can’t read it.',
    everyone: 'Everyone in the workspace',
    onlyMe: 'Only you',
    /** Only you, where the owner reads everything and it is not you (0110, 0687). */
    onlyMeAndOwner: 'Only you and the workspace’s owner',
    /** Who reads everything in the workspace besides each file's readers (0110). */
    readsEverything: (youOwn: boolean) => (youOwn ? 'As owner, you can read everything.' : 'The owner can read everything.'),
    /** Sealed (0073, step 5): the owner reads only what names them, unless they read everything by the workspace's rule. */
    readsSealed: (youOwn: boolean, ownerReads: boolean) => (ownerReads
      ? (youOwn ? 'As owner, you can read everything.' : 'The owner can read everything.')
      : (youOwn ? 'As owner, you read only what is shared with you.' : 'No one else can read it, not the owner or the servers.')),
    /** Whom a file's audience proposes, waiting for a reader's yes (0073, steps 2b and 5). */
    proposed: (words: string) => `Waiting for a reader to agree: ${words} would read it too.`,
    proposedYes: 'Let them read it',
    proposedNo: 'No',
    /** Where groups are among those who may be chosen (0110): a group's readers are its admins' to say. */
    groupsAbout: 'A group’s admins choose who is in it.',
    /** New private file (0687), the first time, for anyone but the owner: what it hides and what it does not. */
    privateNotice: 'Only you will see this file in your list. The owner and the servers can still read it.',
    /** Where private files are sealed in a workspace not sealed (0938): kept from the servers, not from the owner. */
    privateNoticeEncrypted: 'Only you will see this file in your list. The owner can still open it. The servers can’t.',
    /** Sealed, where the owner reads everything by the workspace's rule (0073, step 5). */
    privateNoticeOwnerReads: 'Only you will see this file in your list. The owner can still open it.',
    privateCreate: 'Create',
    privateDontShow: 'Don’t show this again on this device',
    locked: 'Only whoever set this, or the owner, can change who reads it.',
    chosen: 'These people and groups:',
    save: 'Save',
    notShared: 'Invite someone first.',
    saved: (words: string) => (words ? `${words} can read it now.` : 'Everyone in the workspace can read it now.'),
  }, 'readers'),

  /** Settings › Workspace's Privacy (0914): whether it is sealed, and whether its owner reads everything. */
  privacy: messages('core', {
    title: 'Privacy',
    about: 'Who can read the workspace besides the people its files are shared with.',
    /** Unsealed, as a workspace is unless its owner chose sealed: it stays so until they seal it. */
    unsealed: 'Not end-to-end encrypted. The servers can read everything.',
    /** Not sealed, but private files are, or some still from when they were (0938). */
    unsealedButPrivate: 'Only private files are end-to-end encrypted. The servers can read everything else.',
    unsealedButSome: 'Only some private files are end-to-end encrypted. The servers can read everything else.',
    /** How many sealed files this device holds: those this person can read. */
    privateFiles: (n: number) => (n === 1 ? 'You can read 1 encrypted file.' : `You can read ${n} encrypted files.`),
    privateBox: 'Encrypt private files end to end (experimental)',
    privateAbout: 'Experimental. The servers can’t read files that only some people can read. You still can. Links to them, and what the shared library keeps of them, are not encrypted.',
    privateAsk: 'Encrypt private files end to end? It is experimental. The servers stop reading files that only some people can read, but may have read them already. If you turn this off later, files already encrypted stay so.',
    privateButton: 'Encrypt',
    sealed: 'End-to-end encrypted. Servers know who is in the workspace, not what is in it. A file for some people is read by them alone.',
    ownerReads: (youOwn: boolean) => (youOwn ? 'As owner, you can read everything.' : 'The owner can read everything.'),
    ownerReadsNot: 'The owner reads only what is shared with them.',
    seal: 'Encrypt end to end (experimental)…',
    sealAbout: 'Experimental. End-to-end encrypted, each file is read only by the people chosen for it, and servers can’t read what is in the workspace. It can’t be undone.',
    sealAsk: 'Encrypt this workspace end to end? It is experimental. Servers stop reading it, and so do you, but for files shared with you. It can’t be undone.',
    sealButton: 'Encrypt',
  }, 'privacy'),

  rules: messages('core', {
    title: 'Permissions',
    about: 'Who can read and change files and folders. A file’s own permissions win over its folder’s.',
    change: 'Change…',
    private: 'A file or folder you cannot read',
    /** The owner's (0687): files they hold that their file list leaves out, as those who read them do not include them. */
    notListed: 'Not in your file list',
    notListedAbout: 'Files you are not a reader of. As owner you can still open them.',
    /** Sealed (0073, step 5): what the owner kept from before, which no longer changes for them. */
    notListedAboutSealed: 'Files you are no longer a reader of, as you last had them. Changes to them no longer reach you.',
    open: 'Open',
    says: (read: string[] | null, write: string[] | null) => [read ? `read by ${list(read)}` : '', write ? `changed by ${list(write)}` : ''].filter(Boolean).join('; '),
    setFor: 'Set permissions…',
    none: 'No file or folder has permissions of its own.',
    by: (who: string[]) => list(who),
    admins: 'admins',
    path: 'File or folder',
    pathHint: 'Another file or folder: chapters/one.md, or chapters/',
    who: 'Who can change it',
    add: 'Add',
    remove: 'Remove',
    groups: 'Groups',
    groupsAbout: 'A group names several people at once. Its admins change who is in it.',
    noGroups: 'No groups yet.',
    newGroup: 'New group’s name, e.g. editors',
    newGroupWho: 'Its first admin',
    addTo: 'Add',
    member: 'member',
    admin: 'admin',
    takeOut: 'Take out',
    /** How the workspace is read (0073, step 5): said first under Permissions. */
    /** The owner's box (0876): short; what it does is its tip's. */
    ownerReads: 'Owner can read everything',
    ownerReadsAbout: 'New files are yours to read at once. For files already there, their readers are asked first. Everyone is told.',
    ownerReadsOffAsk: 'Stop reading everything? You keep what you have, and from now on read only what is shared with you.',
    ownerReadsOffButton: 'Stop',
    /** Sealed refs, switched to by the owner (0868, Tried first 6): experimental, once, for good. */
    sealedRefsSwitch: 'Switch to the new encrypted sync (experimental)…',
    sealedRefsAbout: 'Experimental. Sends encrypted work between devices in a new way. Devices on older versions of Kuraa can’t sync until they update.',
    sealedRefsAsk: 'Switch this workspace to the new encrypted sync? It is experimental and can’t be undone. Devices on older versions of Kuraa stop syncing until they update.',
    sealedRefsButton: 'Switch',
    /** Readers asked about whom their files' audiences propose (0073, step 5). */
    asked: (n: number) => (n === 1 ? 'Can someone else read a file you read?' : `Can others read ${n} files you read?`),
    askedRow: (proposed: string, readers: string) => `${proposed.charAt(0).toUpperCase()}${proposed.slice(1)} would read it too. Now: ${readers}.`,
    askedMore: (n: number) => (n === 1 ? 'and one more file' : `and ${n} more files`),
    askedYes: 'Yes',
    askedNo: 'No',
    askedYesAll: 'Yes to all',
    askedNoAll: 'No to all',
    /** A change that did not count (0078, 0504), a line in Health (0876): made again by whoever may. */
    redo: 'Make it again',
    redoTitle: 'Try this change again.',
    /** The line of a change that had no effect taken away from Health, on this device (0937). */
    dismiss: 'Dismiss',
    dismissTitle: 'Stop showing this here. Nothing in the workspace changes.',
    /** Who can change the workspace (0508): everyone, or only those chosen; the rest read, and comment. */
    changers: 'Who can change things',
    changersAbout: 'Everyone, or only people you choose. The others can read and comment. Admins can always change things.',
    everyone: 'Everyone',
    chosen: 'Only people you choose',
    canChange: 'Can change',
    adminAlways: 'Admins can always change things.',
    chosenAbout: 'People who join later can only read, unless their invite says otherwise.',
    changersSetAbout: 'Set by groups or names, which the switch can’t show. Use Change… to edit it.',
    toEveryoneAsk: 'Let everyone in this workspace change everything, including those who only read now?',
    toEveryone: 'Let everyone',
    /** The group of those chosen, wherever it is named (0508), never by its own name. */
    changersWords: 'whoever can change the workspace',
  }, 'rules'),

  people: messages('core', {
    title: 'People',
    admin: 'admin',
    member: 'member',
    you: ' (you)',
    unknown: 'Someone not yet known here',
    /** Someone who changed their name lately (0292): what it was. */
    formerly: (name: string) => `formerly ${name}`,
    formerlyTitle: 'Their earlier name.',
    /** The start of someone's identity ID, beside their name where another here has the same one (0292). */
    tagTitle: 'Tells apart people with the same name.',
    roleOf: (name: string) => `${name}’s role`,
    /** The choices in a person's role menu: the owner's hands the role over, so it asks first. */
    roleChoice: { member: 'Member', admin: 'Admin', owner: 'Owner…' } as Record<'member' | 'admin' | 'owner', string>,
    removeFromWorkspace: 'Remove from workspace…',
    removeAbout: 'Their computers stop syncing here. You can invite them back.',
    memberTitle: 'Members read and change what permissions allow.',
    role: 'Role',
    server: 'server',
    computersOf: 'Computers',
    serverDevices: 'Its device here',
    noComputers: 'None known here yet.',
    gone: 'No longer in the workspace.',
    adminTitle: 'Admins invite and remove people, and set permissions.',
    owner: 'owner',
    ownerTitle: 'The owner is an admin who also makes admins and can transfer ownership.',
    makeOwner: 'Transfer ownership',
    /** Handing over the workspace (0121): what goes with it, the servers named. */
    makeOwnerAsk: (name: string, servers: string[]) =>
      `Make ${name} the owner? You stay an admin, but only ${name} can make admins and manage servers` +
      (servers.length ? ` (${servers.join(', ')})` : '') +
      `. ${name} can then read everything, and you only what is shared with you.`,
    removeAsk: (who: string) => `Remove ${who}? Their computers stop syncing and keep their copy. You can invite them back.`,
    /** Every invite link still open closed with them (0676), not only the one they joined by. */
    removeCloseLinks: 'Also close every open invite link',
    /** A new identity in someone's place, who lost theirs (0686): beside its name. */
    continues: (name: string) => `continues ${name}`,
    continuesTitle: 'The same person, with another identity key. An admin gave it this place.',
    continuesSomeone: 'someone who left',
    /** A lost identity's name where what it made is shown (0689): comments, annotations, coding. */
    continuedAs: (was: string, now: string) => (was === now ? `${was} (before)` : `${was} (now ${now})`),
    /** Giving the place of someone who lost their identity to their new one, already here (0686), on the lost one's page (0752). */
    givePlaceAbout: (name: string) => `Already here with a new identity key? Give it ${name}’s place.`,
    givePlaceTo: 'Their new identity key',
    givePlaceChoose: 'Choose their new identity key…',
    givePlaceButton: 'Give them the place…',
    takesPlaceAsk: (next: string, lost: string) =>
      `Give ${next} the place of ${lost}? Be sure ${next} really is ${lost} first. ${lost}’s old identity key and computers are removed.`,
    /** Someone here who lost their identity, invited back in their place by a link (0738), on their page. */
    inviteBack: 'Lost their identity key?',
    /** The owner's page (0753): their place is never given; a claim is how ownership passes. */
    ownerLost: (name: string) => `An owner’s place can’t be given to anyone. If ${name} can’t come back, claim ownership, then invite their new identity key back as owner.`,
    inviteBackAbout: (name: string) => `Invite ${name}’s new identity key back in their place. Their old one is removed.`,
    inviteBackButton: 'Invite back in their place…',
    inviteBackAsk: (name: string) => `Make a link that gives ${name}’s place to whoever uses it? Send it only to ${name}, once you are sure it is them. It works once, for a week.`,
    /** A link already made to invite them back (0740), on the lost person's page, until it is used. */
    invitedBack: (when: string) => `A link to invite them back was made ${when} and is not used yet.`,
    /** Someone who goes on as another identity of theirs (1010), by their own word: what is said, and giving it their place. */
    goesOn: (name: string, next: string) => `${name} goes on as ${next}, another identity key of theirs.`,
    goesOnTag: (next: string) => `goes on as ${next}`,
    goesOnYou: (next: string) => `You asked for your place here to go to ${next}. An admin gives it.`,
    goesOnOwner: 'Only the owner can give an admin’s place.',
    goesOnAsk: (name: string, next: string) => `Give ${next} the place of ${name}? ${name} asked for this, and leaves once ${next} has everything.`,
    takesPlaceLeft: (n: number) => `Done. ${n === 1 ? 'One space' : `${n} spaces`} they read ${n === 1 ? 'waits' : 'wait'} for ${n === 1 ? 'its' : 'their'} maker or the owner to add the new identity key.`,
    /** Yours to decide (0702, H5): spaces to carry over to someone's new identity (0689), places to give back (0688). */
    proposed: (spaces: number, places: number) => [
      spaces ? `${spaces === 1 ? 'A space of yours names' : `${spaces} spaces of yours name`} someone who now has a new identity key.` : '',
      places ? `${places === 1 ? 'One place' : `${places} places`} from before the workspace was started anew ${places === 1 ? 'is' : 'are'} yours to give back.` : '',
    ].filter(Boolean).join(' '),
    proposedButton: 'Accept…',
    proposedAsk: (spaces: number, places: number) => [
      spaces ? `Add the new identity key as a reader of ${spaces === 1 ? 'that space' : `those ${spaces} spaces`}?` : '',
      places ? `Give back ${places === 1 ? 'that place' : `those ${places} places`}?` : '',
    ].filter(Boolean).join(' '),
    /** The workspace founded again by someone who has left it, in the place of its owner who lost their identity (0689). */
    removals: 'Recent removals',
    removal: (kind: 'person' | 'computer' | 'server' | 'server-out', who: string, by: string | null) => (kind === 'person' ? `${who} removed` : kind === 'server-out' ? `The server ${who} removed` : kind === 'server' ? `The server ${who}’s access blocked` : `A computer of ${who}’s blocked`) + (by ? ` by ${by}` : ''),

    /** A removal's own view (0072): who has heard of it so far, and who not yet (it takes effect on a device as it does). */
    heardBy: (names: string[]) => (names.length ? `Has reached ${list(names)}.` : 'Has not reached anyone else yet.'),
    notHeardBy: (names: string[]) => `Has not reached ${list(names)} yet.`,
    /** A removal's view, once it is no longer among the latest. */
    removalGone: 'No longer among the recent removals.',
    /** A person removed may be invited again (0111): said beside Invite people… in their removal's view. */
    inviteAgain: (who: string) => `${who} can come back if invited again.`,
  }, 'people'),
  /**
   * Claiming ownership (0753): a fork of the workspace, you its owner, which others join or not. Its dialog of steps,
   * and the notices of claims made: a reclaim (the claimant says they are the owner, under a new identity) or a
   * contest (in the owner's place), each with who joined.
   */
  claim: messages('core', {
    open: 'Claim ownership…',
    title: (workspace: string) => `Claim ownership of ${workspace}`,
    stepOf: (n: number, of: number) => `Step ${n} of ${of}`,
    next: 'Next',
    back: 'Back',
    whatTitle: 'What a claim is',
    what: 'A claim starts a new copy of this workspace, with you as owner. Your copy leaves this workspace for good. Everyone else stays unless they move over.',
    notIn: 'A claim starts a new copy of this workspace, with you as owner. Everyone in it stays unless they move over.',
    /** No policy here to claim a place in (no genesis, 0915): the claim begins it with you its owner. */
    waiting: 'This copy doesn’t know who is in the workspace. Claiming it starts it with you as owner and no one else in it.',
    ownerSeen: (owner: string, seen: string) => `${owner} owns it. Their devices were last seen ${seen}.`,
    ownerOnline: (owner: string) => `${owner} owns it. A device of theirs is online now.`,
    ownerNotSeen: (owner: string) => `${owner} owns it. This device has never seen a device of theirs.`,
    youOwn: 'You own it already. A claim starts it anew, and the others choose whether to move over.',
    alsoIn: (names: string[]) => `Also in it: ${list(names)}.`,
    claimsBefore: 'Claims already made:',
    whoTitle: 'Who you are',
    whoAsk: (owner: string) => `Are you ${owner}, its owner, under a new identity key?`,
    yesOwner: (owner: string) => `Yes, I’m ${owner}`,
    yesOwnerAbout: 'Their permissions become yours.',
    notOwner: 'No',
    notOwnerAbout: (owner: string) => `Everyone will see that you claimed it in place of ${owner}.`,
    comesTitle: 'What comes along, and what doesn’t',
    filesStay: 'Your files and their history come along as they are.',
    offer: (count: number) => `Offer everyone their places back as they join (${count === 1 ? '1 place' : `${count} places`})`,
    offerNone: 'No one else had a place in it.',
    notOffered: 'Whoever joins comes in as a member.',
    sealedWaits: (path: string, readers: string) => `${path} is encrypted: it comes along once ${readers} joins.`,
    sealedNoReader: (path: string) => `${path} is encrypted, and no one who reads it is in the workspace: it can’t come along.`,
    sealedSpace: 'An encrypted space',
    linksStop: (count: number) => (count === 1 ? 'Your invite link stops working.' : `Your ${count} invite links stop working.`),
    serversAgain: (names: string[]) => `${list(names)} ${names.length === 1 ? 'stays' : 'stay'} with the old workspace. Add ${names.length === 1 ? 'it' : 'them'} to yours again if you want.`,
    confirmTitle: 'Confirm',
    confirmAsk: (workspace: string) => `Type the workspace’s name, ${workspace}, to confirm.`,
    confirmLabel: 'The workspace’s name',
    confirm: 'Claim ownership',
    claiming: 'Claiming…',
    done: 'Claimed. Invite people to move over. Each invite link offers them their place back.',
    // The notices of claims (0753): every claim, by its claimant, with who moved over to it.
    reclaims: (claimant: string, owner: string) => `${claimant} says they are ${owner}, its owner, with a new identity key, and reclaims this workspace.`,
    anew: (owner: string) => `${owner}, its owner, started this workspace anew.`,
    contests: (claimant: string, owner: string) => `${claimant} claims ownership of this workspace, in place of ${owner}.`,
    joined: (names: string[]) => `Moved over so far: ${list(names)}.`,
    noneJoined: 'No one has moved over yet.',
    youJoined: 'You moved over to it.',
    several: (count: number) => `${count} claims of ownership:`,
    join: 'To move over to a claim, ask whoever made it for an invite link. To stay, do nothing.',
    folded: (count: number) => (count === 1 ? 'Claims of ownership (1)' : `Claims of ownership (${count})`),
    someone: 'Someone',
    waitsForYou: (paths: string[]) => `${list(paths)} ${paths.length === 1 ? 'comes' : 'come'} along only if you move over, as no one there can read ${paths.length === 1 ? 'it' : 'them'}.`,
    /** A claim made in the place of an owner who lost every device, handed back to their new identity (0862). */
    handBackHead: (owner: string) => `Claimed for ${owner}?`,
    handBackAbout: (owner: string) => `Claimed it for ${owner}? Invite their new identity key back as owner. You stay an admin.`,
    handBackButton: (owner: string) => `Invite ${owner} back as its owner…`,
    handBackAsk: (owner: string) => `Make a link that makes whoever uses it the owner, in place of you? Send it only to ${owner}, once you are sure it is them. It works once, for a week.`,
    handBackConfirm: 'Make the link',
    handBackInvited: (when: string) => `A link to hand it back was made ${when} and is not used yet.`,
    stillBefore: (names: string[]) => `${list(names)} ${names.length === 1 ? 'is' : 'are'} still in the old workspace. Send ${names.length === 1 ? 'them' : 'each'} an invite link to move over.`,
  }, 'claim'),
};

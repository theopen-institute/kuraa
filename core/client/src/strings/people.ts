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
    about: 'Whoever joins can read and change everything in this workspace. Share links only with people you trust.',
    /** With Can only read chosen (0508). */
    aboutReading: 'Whoever joins can read everything in this workspace, and comment, but change nothing. Share links only with people you trust.',
    /** What whoever joins may do (0508): change everything, or only read. */
    whatTheyDo: 'What they can do',
    canChange: 'Read and change',
    onlyRead: 'Only read',
    /** Where the workspace's permission says who changes it in a way of its own (0508). */
    changersSet: 'Who can change this workspace is set in a way of its own, in Settings › Workspace › Permissions.',
    asAdmin: 'Invite as an Administrator',
    adminAbout: 'An administrator can do more than read and change everything: they invite people, remove people and their computers, and say who may change each file or folder. Only the owner makes or unmakes administrators.',
    turnsOn: ' Making one turns on syncing for this workspace.',
    forWhom: 'Who it is for',
    one: 'One person',
    anyone: 'Anyone with the link',
    expires: 'Expires',
    inA: (what: string) => `in ${what}`,
    day: 'a day',
    week: 'a week',
    never: 'never',
    oneAbout: 'The first person to use it joins; after that it lets no one else in.',
    anyoneAbout: 'Anyone with the link can join, until it expires or you revoke it.',
    until: (when: string) => `until ${when}`,
    noExpiry: 'with no expiry',
    /** The link made, for someone to join whenever they like (0515). */
    later: 'To join later: send them this link',
    laterAbout: (once: boolean, until: string) => `${once ? 'It lets one person in' : 'It lets in anyone who has it'}, ${until}. They paste it under Add a workspace… › Invite link.`,
    /** The link made, where it goes through the workspace's server (0850): the surer way, offered first. */
    laterServer: 'Send them this link: the surer way, now or later',
    throughServer: 'It goes through the workspace’s server, which gets their computer in where yours and theirs cannot connect directly.',
    /** The link made, where no server holds the workspace (0867): said plainly that it may not get through. */
    noServer: 'With no server, their computer has to reach yours directly, which some networks (a phone’s hotspot, a campus network) do not allow. A server, added under Workspace settings › Add a server…, gets them in from anywhere.',
    howToUse: 'They add it under Add a workspace… › Invite link.',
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
    /** The same link as four words, shown as soon as it is made, for someone with Kuraa open now (0515). */
    now: 'To join right now: read them these words',
    wordsAbout: 'While both computers have Kuraa open, they type these words under Add a workspace… › Invite link.',
    /** Once the words were stopped. */
    nowAbout: 'Four words to read out, for someone with Kuraa open now.',
    showWords: 'Show the words',
    /** The words, where the link goes through the workspace's server (0850): offered second, made only when asked for. */
    nowServer: 'Or, to join right now: four words to read out',
    nowServerAbout: 'Where sending the link is awkward: four words to read out, for someone with Kuraa open now.',
    /** The words used (0518): said in their place, then who was let in, once the link's record says. */
    handed: 'They have the link',
    handedAbout: 'Their computer is joining the workspace now: it is let in, then copies it.',
    handedIn: (name: string) => `${name} is in`,
    handedInAbout: 'Their computer was let in, and is copying the workspace. It opens there once copied.',
    moreWords: 'Words for someone else',
  }, 'invite'),

  devices: messages('core', {
    alone: 'Only on this computer.',
    aloneHelp: 'Invite people to work on it with you, from their own computers.',
    invite: 'Invite people…',
    nobody: 'No one else has joined yet.',
    on: (person: string, device: string) => `${person} on ${device}`,
    separate: 'separate copy',
    separateTitle: 'A separate copy made from this workspace: its work does not come in on its own.',
    sameComputer: 'on this computer',
    sameComputerTitle: 'Another copy of this workspace on this computer. To stop it syncing, take it off the list where it is.',
    otherVersion: 'other version',
    otherVersionTitle: 'It runs another version of Kuraa; work done apart still comes together.',
    isOnline: 'online',
    isOffline: 'offline',
    newer: 'newer Kuraa',
    newerTitle: 'It runs a newer Kuraa: the two do not sync until this one is updated.',
    older: 'older Kuraa',
    olderTitle: 'It runs an older Kuraa: the two do not sync until it is updated.',
    releaseTitle: (version: string) => `Kuraa ${version}, as it said when it last connected`,
    ownReleaseTitle: (version: string) => `This computer runs Kuraa ${version}`,
    through: (via: string) => `online, through ${via}`,
    throughTitle: (via: string) => `Online, but not connected to this computer yet. Its work reaches you through ${via}.`,
    viaLan: 'online, on this network',
    viaLanTitle: 'Connected over the network you are both on, without the internet.',
    viaTcp: 'online, by its address',
    viaTcpTitle: 'Connected at the address it gave.',
    viaTunnel: 'online, through another device',
    viaTunnelTitle: 'Connected through another device of the workspace, as their networks block a direct connection.',
    lastSeen: (when: string) => `offline, last seen ${when}`,
    /** Whether it has this computer's latest work (0551): connected, as it says its branch; else when it last had. */
    synced: 'synced',
    syncedTitle: 'It has everything written on this computer.',
    syncing: 'syncing…',
    syncingTitle: 'It is taking in what was just written on this computer.',
    notSynced: (since: string) => `not synced since ${since}`,
    notSyncedTitle: 'It is connected, but has not taken in what was written on this computer since then.',
    lastSynced: (when: string) => `last synced ${when}`,
    lastSyncedTitle: 'When it last had everything written on this computer.',
    /** What a device can do (0368): its languages, where it runs them ("in a Podman container"). */
    runs: (languages: string, where: string) => `Runs ${languages} ${where}.`,
    /** The formats it renders to. */
    renders: (formats: string) => `Renders to ${formats}.`,
    offersTitle: 'What this device can do, as it said when it last connected.',
    network: {
      starting: '',
      open: '',
      router: '',
      hard: 'This network makes direct connections slow (a phone hotspot, or an office or campus network): connecting may take a minute.',
      unreachable: 'This computer cannot reach others over the internet now. Devices on the same network, and servers, still sync.',
    },
    tooLarge: 'This workspace’s permission history has grown too large to work out, so this device no longer takes changes to who is in it and what they may do. Everything here can still be edited.',
    removed: 'This device was removed from the workspace, so it no longer syncs. Everything up to then is still here. To rejoin, ask someone there for a new invite link, then choose Join again.',
    /** Removed from another device of yours (0433): it comes back by signing in again. */
    removedComeBack: 'This device was removed from your workspaces on another of your devices. Everything here is still here. Sign in again to sync.',
    /** Out only as a device added before Kuraa 0.29 (0727): no one removed it. */
    addedBeforeComeBack: 'This device was added before Kuraa 0.29, so your workspaces no longer count it as yours. Everything here is still here. Sign in again to sync.',
    comeBack: 'Sign in again…',
    /** Out with no way back in (0138): this copy founded again alone (0740). */
    foundAloneAbout: 'Or claim ownership of it from this copy: a new beginning of it with you its owner, history and all, which the others may join.',
    /** 0712: a workspace made by a Kuraa from before its fresh start, never started. */
    waiting: 'This workspace was made by an older Kuraa and waits for its owner to begin it again. Ask them for a new invite link, then choose Join again.',
    /** Waiting, with no Join again here (no hub, or this device signs in again first): the link alone. */
    waitingLink: 'This workspace was made by an older Kuraa and waits for its owner to begin it again. Ask them for a new invite link.',
    /** Waiting for you, its owner, on a device that signs in again first (0727). */
    waitingSignIn: 'This workspace was made by an older Kuraa and needs to begin again. Sign in again first: then you, its owner, can begin it again here.',
    /** Beside either (0730): Add a workspace… opened to join this one again by the link they are sent. */
    rejoin: 'Join again…',
    waitingOwner: 'This workspace was made by an older Kuraa and needs to begin again. Your files and history stay; who is in it and what they may do start from nothing, and you invite the others again.',
    /** 0747: waiting, and the fresh start not followed is this person's, or someone's by name. */
    waitingYours: 'Kuraa no longer counts you as this workspace’s owner, so no one can be invited to it or removed from it. Your files and their history are fine.',
    /** Beneath it: why, and what Claim ownership… does; doing nothing is the other choice. */
    waitingYoursWhy: 'Ownership changed hands in an older version of Kuraa, and this version goes only by the owner it was first made with, listed below.',
    waitingYoursClaim: 'Claim ownership… makes you its owner, from a new beginning: your files and history stay, and you invite the others again by a new link. Until then, it stays as it is.',
    /** 0813: beneath the claim, the case where it was claimed already, on another device of this person's. */
    waitingYoursElsewhere: (rejoin: boolean) => `Claimed it already on another device? Then don’t claim it again here, which would make a second beginning of it. On that device, choose Invite people…, and paste the link here${rejoin ? ' with Join again….' : ' in Add a workspace….'}`,
    waitingStartedBy: (name: string) => `Kuraa no longer counts ${name} as this workspace’s owner, so no one can be invited to it or removed from it. Your files and their history are fine.`,
    waitingStartedByWhy: (name: string, rejoin: boolean) => `Ownership changed hands in an older version of Kuraa, and this version goes only by the owner it was first made with. Once ${name} claims ownership, they send you a new invite link${rejoin ? ': choose Join again and paste it there.' : '.'}`,
    /** 0504: changes to who is in it and what they may do, not settled for long. */
    unsettled: (since: string) => `Changes to who is in this workspace and what they may do have not been settled since ${since}. They still count, but a late change from a device that was offline could still come before them.`,
    unsettledOwner: (since: string) => `Changes to who is in this workspace and what they may do have not been settled since ${since}. If the devices that settle them are gone for good, begin settling again from here.`,
    unsettledHelp: 'Changes to who is in a workspace and what they may do are put in one order that every device agrees on, and settled once most of the devices that settle them have it (servers, or else the owner’s devices). Once settled, a late change from a device that was offline can no longer come before them. Beginning again makes your devices the ones that settle, and carries everything over.',
    settlingHeldBack: 'Kuraa began settling again by itself three times in the last hour, so it holds off now in case something is wrong. If the devices that settled changes are gone for good, begin again from here.',
    settlingUncounted: 'Kuraa does not begin settling again here: as the workspace’s shared records have it, this device is not in the workspace, so a new start would stop the same way. Someone may need to claim ownership of it.',
    /** 0745: something Kuraa writes by itself, made too often lately, held back. */
    writesHeld: (made: number, what: string) => `Kuraa wrote ${what} by itself ${made} times in the last hour, far more than it should, so it holds off for now in case something is wrong. Your work is not affected; if this stays, say so to whoever looks after Kuraa for you.`,
    writesHeldWhat: (kind: string, settings: boolean) => (settings ? `your settings (${kind})` : `this workspace’s shared records (${kind})`),
    settleAgain: 'Begin settling again…',
    settleAgainAsk: 'Begin settling again? Every change so far is carried over, and from now on your devices and the workspace’s servers settle them.',
    settleAgainButton: 'Begin again',
    noContact: (since: string) => `No other device has connected since ${since}. They may all be offline, or this device may have been removed while it was offline.`,
    renameAsk: 'What should this device be called? Your other devices and everyone in your workspaces will see it.',
    rename: 'Rename this computer…',
    notAdmin: 'Only the workspace’s admins invite and remove people.',
    thisComputer: 'this computer',
    others: 'Not known to be anyone’s',
    renameShort: 'Rename…',
  }, 'devices'),

  // A computer or server blocked (0111): its key, for good, from the person's or server's own view; said by what it does (0138).
  keys: messages('core', {
    lost: 'Block…',
    lostTitle: 'Stop this computer syncing with this workspace, for good: for one lost, stolen or no longer used',
    blockButton: 'Block it',
    blockAsk: (who: string) => `Block ${who}? It stops syncing here for good, and can never rejoin, even by a new invite link. Whoever has it keeps their copy up to now. To take a person out and be able to invite them back, remove them instead.`,
    blockServerAsk: (name: string) => `Block the server ${name}’s access? Use this only if someone else may have its key: that key can never join this workspace again. Whoever has it may keep a copy of the workspace. Its other workspaces are not told.`,
    blockedNotRevoked: (name: string) => `${name} is blocked here, but not in your other workspaces, as your identity key is not on this computer. Remove it from a computer that has it (Settings › You › Your devices).`,
  }, 'keys'),

  // Servers (0099): always-on computers in the workspace as themselves, with no person.
  servers: messages('core', {
    title: 'Servers',
    about: 'An always-on computer that keeps everyone’s work and passes it on while you are apart. It reads everything in the workspace, and changes nothing.',
    /** In a sealed workspace (0073, 0757): a carrier, which knows who is in it and nothing of what is in it. */
    aboutSealed: 'An always-on computer that keeps everyone’s work, sealed, and passes it on while you are apart. The workspace is sealed: the server knows who is in it, never what is in it, and changes nothing.',
    add: 'Add a server…',
    /** The Add a server… dialog (0507): your servers first, then a link for any other. */
    addTitle: 'Add a server',
    yoursNone: 'None paired with you yet. Pair one to add it here, and to any workspace after, with nothing typed on it.',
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
    removeAsk: (name: string) => `Remove the server ${name} from this workspace? It stops syncing and deletes its copy. You can invite it back later.`,
    removeFromWorkspace: 'Remove from workspace…',
    removeAbout: 'It stops syncing here and deletes its copy; you can invite it back later.',
    holdsMine: 'Holds your latest work.',
    /** It lacks your latest work, for a moment only: on its way (0459). */
    takingMine: 'Taking in your latest work…',
    /** How it says it stands (0121): room on its disk, when it last took in work. */
    health: (free: string | null, last: string | null) => [free ? `${free} free on its disk` : null, last ? `last took in work at ${last}` : null].filter(Boolean).join('; ').replace(/^./, (c) => c.toUpperCase()) + '.',
    lowOnSpace: 'It has stopped taking in work: less than 1 GB is free on its disk. Make room there, or move it to a larger disk.',
    behind: (since: string) => `Has not taken in your latest work since ${since}. Check that the server is running and up to date.`,
    behindTag: 'behind',
    behindTitle: 'It has not taken in your latest work for a while: see its view',
    block: 'Block this server’s access…',
    blockAbout: 'Only if its key may be in someone else’s hands: that key can never sync with this workspace again.',
    blockButton: 'Block access',
    former: 'Removed servers',
    formerAbout: 'Block one only if its key may be in someone else’s hands.',
  }, 'servers'),

  access: messages('core', {
    /** Above each document, for someone who only reads the workspace (0508): the admins to ask. */
    onlyReading: (admins: string[]) => `You can read this workspace, and comment, but not change it.${admins.length === 1 ? ` Ask ${admins[0]} if you should.` : admins.length ? ` Ask an admin (${admins.join(', ')}) if you should.` : ''}`,
    /** The quiet mark at a read-only document's top right (0639); why, in its tooltip. */
    readOnlyMark: 'Read only',
    readOnly: (by: string[]) => (by.length ? `Only ${list(by)} can change this document. You can read it.` : 'You cannot change this document. You can read it.'),
    notKept: (date: string) => `Your changes of ${date} were not kept: you could not change this document by then. They are in its history.`,
    show: 'Show them',
    dismiss: 'OK',
  }, 'access'),

  permissions: messages('core', {
    menu: 'Permissions…',
    /** Settings › Document's tile of the document's permissions (0646, 0656): its heading, and what it is about. */
    documentHeading: 'Permissions',
    /** The tile says them (0691); its button opens the dialog, where you may change them. */
    documentChange: 'Change…',
    documentChangeTitle: 'Change who can read this document, and who can change it',
    who: (names: string[]) => list(names),
    title: (name: string) => `Permissions for ${name}`,
    read: 'Who can read it',
    write: 'Who can change it',
    readOnlyRead: 'Only someone who can change this document says who reads it.',
    inherit: 'As its folder or the workspace says',
    anyone: 'anyone in the workspace',
    /** Where fewer than everyone read it (0775): only someone who reads it has it to change. */
    anyoneReading: 'anyone who can read it',
    /** Where none of those who may change it can read it (0775). */
    noOne: 'No one: whoever may change it can’t read it',
    fromRule: (path: string, who: string[]) => `${list(who)}, by the rule for ${path === '' ? 'everything' : path}`,
    writeAbout: 'Everyone else sees it read only. Folders have permissions too (right-click one).',
    adminsSay: 'Only the workspace’s admins say who can change what.',
    admins: 'The workspace’s admins',
    /** The owner as such (0073, step 5): whoever has the role. */
    theOwner: 'The workspace’s owner',
    you: ' (you)',
    chooseSomeone: 'Choose who can change it.',
    unchanged: 'Nothing changed.',
    titleFolder: (name: string) => `Permissions for the folder ${name}`,
    titleEverything: 'Permissions for everything in the workspace',
    folderReadAbout: 'Only those chosen, and the workspace’s owner, get this folder’s files on their devices. Whoever is added later gets them with their history; whoever is taken out keeps what they had.',
    /** In a sealed workspace (0073, step 5): readers only. */
    folderReadAboutSealed: 'Only those chosen get this folder’s files on their devices, sealed for them: the workspace’s servers keep them but can’t read them. Whoever is added later gets them with their history; whoever is taken out keeps what they had.',
    asAbove: 'As the folder above says',
    readFromRule: (path: string, who: string[]) => `${list(who)}, as ${path} says`,
    anyoneChoice: 'Everyone in the workspace',
    cannotRead: (names: string[]) => `${list(names)} could change it but not read it: let them read it too, or leave them out.`,
    saved: 'Permissions saved.',
    everything: 'everything in the workspace',
  }, 'permissions'),

  readers: messages('core', {
    title: (words: string) => `Who can read it: ${words}`,
    line: (words: string) => (words === 'Only you' ? 'Only you can read this document.' : `Only ${words.replace(/^You/, 'you')} can read this document.`),
    about: 'Only those chosen, and the workspace’s owner, get this file on their devices. Whoever is added later gets its history too; whoever is taken out keeps what they had.',
    /** In a sealed workspace (0073, step 5): readers only. */
    aboutSealed: 'Only those chosen get this file on their devices, sealed for them: the workspace’s servers keep it but can’t read it. Whoever is added later gets its history too; whoever is taken out keeps what they had.',
    everyone: 'Everyone in the workspace',
    onlyMe: 'Only you',
    /** Only you, where the owner reads everything and it is not you (0110, 0687). */
    onlyMeAndOwner: 'Only you and the workspace’s owner',
    /** Who reads everything in the workspace besides each file's readers (0110). */
    readsEverything: (youOwn: boolean) => (youOwn ? 'As the workspace’s owner, you read everything in it.' : 'The workspace’s owner reads everything in it.'),
    /** Sealed (0073, step 5): the owner reads only what names them, unless they read everything by the workspace's rule. */
    readsSealed: (youOwn: boolean, ownerReads: boolean) => (ownerReads
      ? (youOwn ? 'You also read everything in it, as the workspace’s owner, by its rule.' : 'The workspace’s owner also reads everything in it, by its rule.')
      : (youOwn ? 'The workspace is sealed: as its owner, you read only what names you.' : 'The workspace is sealed: no one else reads it, not its owner, nor its servers.')),
    /** Whom a file's audience proposes, waiting for a reader's yes (0073, steps 2b and 5). */
    proposed: (words: string) => `Waiting for a reader’s yes: ${words} would read it too.`,
    proposedYes: 'Let them read it',
    proposedNo: 'No',
    /** Where groups are among those who may be chosen (0110): a group's readers are its admins' to say. */
    groupsAbout: 'A group’s readers are whoever its admins put in it.',
    /** New private file (0687), the first time, for anyone but the owner: what it hides and what it does not. */
    privateNotice: 'Only you will see this file in your list. The workspace’s owner can still open it, as they can open everything in the workspace.',
    /** Sealed, where the owner reads everything by the workspace's rule (0073, step 5). */
    privateNoticeOwnerReads: 'Only you will see this file in your list. The workspace’s owner can still open it: they read everything in it, by its rule.',
    privateCreate: 'Create',
    privateDontShow: 'Don’t show this again on this device',
    locked: 'Who reads it is for whoever chose that, or the workspace’s owner, to change.',
    chosen: 'These people and groups:',
    save: 'Save',
    notShared: 'Invite someone first: permissions are for a shared workspace.',
    saved: (words: string) => (words ? `${words} can read it now.` : 'Everyone in the workspace can read it now.'),
  }, 'readers'),

  rules: messages('core', {
    title: 'Permissions',
    about: 'Who can read and change files and folders. Set them here, or from a file’s or folder’s Permissions… (right-click it). A file’s or folder’s own permissions count instead of those of the folders it is in, and Who can change things counts where none says otherwise.',
    change: 'Change…',
    private: 'A file or folder you cannot read',
    /** The owner's (0687): files they hold that their file list leaves out, as those who read them do not include them. */
    notListed: 'Not in your file list',
    notListedAbout: 'Files whose readers don’t include you. As the workspace’s owner you can still open them; they are left out of your file list to keep it tidy.',
    /** Sealed (0073, step 5): what the owner kept from before, which no longer changes for them. */
    notListedAboutSealed: 'Files whose readers don’t include you, as you had them when you last read them. You can still open them, but changes to them no longer reach you.',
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
    readingOpen: 'The workspace’s owner, and its servers, read everything in it, whoever each file is for, until it is sealed: as soon as its owner opens it in Kuraa 0.31.1 or later.',
    readingSealed: 'Sealed: its servers know who is in it, never what is in it. A file only some people read is read by them alone: others’ computers keep it sealed, without being able to read it.',
    ownerReadsLine: (youOwn: boolean) => (youOwn ? 'You also read everything in it, as its owner: said to everyone, and to whoever is invited, before they join.' : 'Its owner also reads everything in it, by the workspace’s rule.'),
    ownerReads: 'I read everything in it, as its owner',
    ownerReadsAbout: 'Files made from now on are yours to read at once. For each file there already, its readers are asked first. Said to everyone, and to whoever is invited before they join.',
    ownerReadsOffAsk: 'Stop reading everything? You keep what you have, but from now on read only what names you.',
    ownerReadsOffButton: 'Stop',
    /** Sealed refs, switched to by the owner (0868, Tried first 6): experimental, once, for good. */
    sealedRefsSwitch: 'Switch to sealed refs (experimental)…',
    sealedRefsAbout: 'Passes the workspace’s sealed work between devices on git refs of its own, in place of its logs. Each device sends its whole history once as it switches; devices on older versions of Kuraa cannot sync it until they update.',
    sealedRefsAsk: 'Switch this workspace to sealed refs? It is experimental, and cannot be undone. Each device sends a whole copy of what it reads once, and devices on older versions of Kuraa stop syncing it until they update.',
    sealedRefsButton: 'Switch',
    sealedRefsLine: 'Its sealed work travels on refs of its own (experimental).',
    /** Readers asked about whom their files' audiences propose (0073, step 5). */
    asked: (n: number) => (n === 1 ? 'A file you read asks whether someone else may read it too.' : `${n} files you read ask whether someone else may read them too.`),
    askedRow: (proposed: string, readers: string) => `${proposed.charAt(0).toUpperCase()}${proposed.slice(1)} would read it too. Now: ${readers}.`,
    askedMore: (n: number) => (n === 1 ? 'and one more file' : `and ${n} more files`),
    askedYes: 'Yes',
    askedNo: 'No',
    askedYesAll: 'Yes to all',
    askedNoAll: 'No to all',
    clashes: 'Changes that did not count',
    clashesAbout: 'Changes to who is in the workspace, and who may do what, are put in the same order on every device. A change counts only if whoever made it could still make it at its place in that order: one made while something else changed (a person taken out, a link revoked) may not have. Each says why.',
    clashesAboutAdmin: 'Changes to who is in the workspace, and who may do what, are put in the same order on every device. A change counts only if whoever made it could still make it at its place in that order: one made while something else changed (a person taken out, a link revoked) may not have. Each says why. Make it again to have it count now.',
    redo: 'Make it again',
    redoTitle: 'Make the change that did not count again, now.',
    /** Who can change the workspace (0508): everyone, or only those chosen; the rest read, and comment. */
    changers: 'Who can change things',
    changersAbout: 'Everyone in the workspace, or only the people you choose. The others can read everything and comment, but whatever they change reaches no one else. Admins can always change things.',
    everyone: 'Everyone',
    chosen: 'Only people you choose',
    canChange: 'Can change',
    readsOnly: 'Reads only',
    adminAlways: 'Admins can always change things.',
    chosenAbout: 'People who join from now on can only read, unless their invite says they can change things.',
    changersSetAbout: 'Who can change things in the whole workspace, where it names more than the switch can show (groups, or people by name). Change… to set it.',
    toEveryoneAsk: 'Let everyone in this workspace change everything in it, including those who only read now?',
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
    formerlyTitle: 'They changed their name lately; this is what it was.',
    /** The start of someone's identity ID, beside their name where another here has the same one (0292). */
    tagTitle: 'Someone else here has the same name: this tells them apart.',
    roleOf: (name: string) => `${name}’s role`,
    /** The choices in a person's role menu: the owner's hands the role over, so it asks first. */
    roleChoice: { member: 'Member', admin: 'Admin', owner: 'Owner…' } as Record<'member' | 'admin' | 'owner', string>,
    removeFromWorkspace: 'Remove from workspace…',
    removeAbout: 'Their computers stop syncing here; you can invite them back. For a lost or stolen computer, use Lost or stolen… beside it instead.',
    memberTitle: 'Members read and change what the workspace’s permissions let them.',
    role: 'Role',
    server: 'server',
    computersOf: 'Computers',
    serverDevices: 'Its device here',
    noComputers: 'None known here yet.',
    gone: 'No longer in the workspace.',
    adminTitle: 'Admins invite people, take members out, and say who can read and change what.',
    owner: 'owner',
    ownerTitle: 'The owner is an admin who also makes and unmakes admins, and can give the role to someone else.',
    makeOwner: 'Transfer ownership',
    /** Handing over the workspace (0121): what goes with it, the servers named. */
    makeOwnerAsk: (name: string, servers: string[]) =>
      `Make ${name} the workspace’s owner? You give up the role: you stay an admin, but only ${name} will make and unmake admins` +
      (servers.length ? `, and add, remove and block its servers (${servers.join(', ')}), which keep running where they are` : ', and add and remove servers') +
      `. ${name} will read every space; you, only those whose readers include you.`,
    removeAsk: (who: string) => `Remove ${who} from this workspace? Their computers stop syncing; they keep their copy up to now. You can invite them back later.`,
    /** Every invite link still open closed with them (0676), not only the one they joined by. */
    removeCloseLinks: 'Also close every invite link still open, in case they have one. Anyone sent one who has not joined yet will need a new one.',
    /** A new identity in someone's place, who lost theirs (0686): beside its name. */
    continues: (name: string) => `continues ${name}`,
    continuesTitle: 'They lost their identity key and made a new one; an admin gave this one the place the old one had.',
    continuesSomeone: 'someone who left',
    /** A lost identity's name where what it made is shown (0689): comments, annotations, coding. */
    continuedAs: (was: string, now: string) => (was === now ? `${was} (before)` : `${was} (now ${now})`),
    /** Giving the place of someone who lost their identity to their new one, already here (0686), on the lost one's page (0752). */
    givePlaceAbout: (name: string) => `Already here with their new identity key? Give it ${name}’s place now instead.`,
    givePlaceTo: 'Their new identity key',
    givePlaceChoose: 'Choose their new identity key…',
    givePlaceButton: 'Give them the place…',
    takesPlaceAsk: (next: string, lost: string) =>
      `Give ${next} the place of ${lost}? Do this only once you are sure ${next} is ${lost} — ask them something only they would know, or check with them in person. ${lost}’s old identity key is taken out of the workspace with every computer of theirs, and what they made here stays theirs.`,
    /** Someone here who lost their identity, invited back in their place by a link (0738), on their page. */
    inviteBack: 'Lost their identity key?',
    /** The owner's page (0753): their place is never given; a claim is how ownership passes. */
    ownerLost: (name: string) => `${name}’s place as owner can’t be given to anyone. The workspace goes on without them, but no one can make admins or do what only the owner may. If that is needed, anyone may claim ownership: a new beginning of the workspace, which the others choose whether to join. If ${name} lost every device and their recovery key, claim it for them: once it is claimed, invite their new identity key back as its owner.`,
    inviteBackAbout: (name: string) => `If ${name} lost their identity key and made a new one, invite it back in their place: whoever joins by this link takes ${name}’s groups, roles, and what they could read and change, and ${name}’s old identity key is taken out.`,
    inviteBackButton: 'Invite back in their place…',
    inviteBackAsk: (name: string) => `Make a link that gives ${name}’s place to whoever joins by it? Send it only to ${name}, once you are sure it is them: ask them something only they would know, or check with them in person. It lets one person in, within a week.`,
    /** A link already made to invite them back (0740), on the lost person's page, until it is used. */
    invitedBack: (when: string) => `A link to invite them back was made ${when} and hasn’t been used yet. Make another only if that one was lost.`,
    takesPlaceLeft: (n: number) => `Done. ${n === 1 ? 'One space' : `${n} spaces`} they read can only be changed by ${n === 1 ? 'its' : 'their'} maker or the owner, who ${n === 1 ? 'is' : 'are'} asked to add the new identity key.`,
    /** Yours to decide (0702, H5): spaces to carry over to someone's new identity (0689), places to give back (0688). */
    proposed: (spaces: number, places: number) => [
      spaces ? `${spaces === 1 ? 'A space of yours still names' : `${spaces} spaces of yours still name`} someone who lost their identity key and goes on as a new one.` : '',
      places ? `${places === 1 ? 'One place' : `${places} places`} people had before the workspace was founded again ${places === 1 ? 'is' : 'are'} yours to give back.` : '',
    ].filter(Boolean).join(' '),
    proposedButton: 'Accept…',
    proposedAsk: (spaces: number, places: number) => [
      spaces ? `Add the new identity key as a reader of ${spaces === 1 ? 'that space' : `those ${spaces} spaces`}, in the lost one’s place?` : '',
      places ? `Give back ${places === 1 ? 'that place' : `those ${places} places`}, as the founder said they were?` : '',
    ].filter(Boolean).join(' '),
    /** The workspace founded again by someone who has left it, in the place of its owner who lost their identity (0689). */
    removals: 'Recent removals',
    removal: (kind: 'person' | 'computer' | 'server' | 'server-out', who: string, by: string | null) => (kind === 'person' ? `${who} removed` : kind === 'server-out' ? `The server ${who} removed` : kind === 'server' ? `The server ${who}’s access blocked` : `A computer of ${who}’s blocked`) + (by ? ` by ${by}` : ''),

    /** A removal's own view (0072): who has heard of it so far, and who not yet (it takes effect on a device as it does). */
    heardBy: (names: string[]) => (names.length ? `Heard of by ${list(names)}.` : 'Not heard of by anyone else yet.'),
    notHeardBy: (names: string[]) => `Not yet heard of by ${list(names)}.`,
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
    what: 'Claiming ownership doesn’t change this workspace. It starts a new beginning of it, with you its owner. Your copy leaves this workspace for good and never syncs with it again. Everyone else stays where they are, unless they choose to move their copy over to yours.',
    notIn: 'Your copy isn’t in this workspace now, so nothing changes there. Your claim starts a new beginning of it, with you its owner. Everyone in it stays where they are, unless they choose to move their copy over to yours.',
    waiting: 'This workspace was made by an older Kuraa and waits for its owner. Claiming it starts it anew with you its owner, from nothing: no one else is in it until they join.',
    ownerSeen: (owner: string, seen: string) => `${owner} owns it. Their devices were last seen ${seen}.`,
    ownerOnline: (owner: string) => `${owner} owns it. A device of theirs is online now.`,
    ownerNotSeen: (owner: string) => `${owner} owns it. This device has never seen a device of theirs.`,
    youOwn: 'You own it. Claiming starts it anew with you still its owner; the others move over to it or not, as with any claim.',
    alsoIn: (names: string[]) => `Also in it: ${list(names)}.`,
    claimsBefore: 'Claims already made:',
    whoTitle: 'Who you are',
    whoAsk: (owner: string) => `Are you ${owner}, its owner, under a new identity key?`,
    yesOwner: (owner: string) => `Yes, I’m ${owner}`,
    yesOwnerAbout: 'You reclaim it: wherever a permission or space named them, it names you.',
    notOwner: 'No',
    notOwnerAbout: (owner: string) => `Your claim will be shown as made in place of ${owner}. If ${owner} is still around, everyone will see both.`,
    comesTitle: 'What comes along, and what doesn’t',
    filesStay: 'Your files and their history come along as they are.',
    offer: (count: number) => `Offer everyone their places back as they join (${count === 1 ? '1 place' : `${count} places`})`,
    offerNone: 'No one else had a place in it.',
    notOffered: 'Whoever joins comes in as a member; you give them their places yourself.',
    sealedWaits: (path: string, readers: string) => `${path} is sealed: it comes along once ${readers} joins.`,
    sealedNoReader: (path: string) => `${path} is sealed, and no one who reads it is in the workspace: it can’t come along.`,
    sealedSpace: 'A sealed space',
    linksStop: (count: number) => (count === 1 ? 'Your invite link stops working: make new ones for your claim.' : `Your ${count} invite links stop working: make new ones for your claim.`),
    serversAgain: (names: string[]) => `${list(names)} ${names.length === 1 ? 'keeps' : 'keep'} the workspace as it is: add ${names.length === 1 ? 'it' : 'them'} to your claim again if you want.`,
    confirmTitle: 'Confirm',
    confirmAsk: (workspace: string) => `Type the workspace’s name, ${workspace}, to claim ownership.`,
    confirmLabel: 'The workspace’s name',
    confirm: 'Claim ownership',
    claiming: 'Claiming…',
    done: 'Your claim is made. Invite people to move their copy over to it: each invite link from People offers the person their place back.',
    // The notices of claims (0753): every claim, by its claimant, with who moved over to it.
    reclaims: (claimant: string, owner: string) => `${claimant} says they are ${owner}, its owner, under a new identity key, and reclaims this workspace.`,
    anew: (owner: string) => `${owner}, its owner, started this workspace anew.`,
    contests: (claimant: string, owner: string) => `${claimant} claims ownership of this workspace, in place of ${owner}.`,
    joined: (names: string[]) => `Moved over so far: ${list(names)}.`,
    noneJoined: 'No one has moved over yet.',
    youJoined: 'You moved over to it.',
    several: (count: number) => `${count} claims of ownership:`,
    join: 'To move your copy over to a claim, ask whoever made it for an invite link. To stay, do nothing.',
    folded: (count: number) => (count === 1 ? 'Claims of ownership (1)' : `Claims of ownership (${count})`),
    someone: 'Someone',
    waitsForYou: (paths: string[]) => `Sealed, ${list(paths)} ${paths.length === 1 ? 'comes' : 'come'} along to it only if you move over, as no one there reads ${paths.length === 1 ? 'it' : 'them'} yet.`,
    /** A claim made in the place of an owner who lost every device, handed back to their new identity (0862). */
    handBackHead: (owner: string) => `Claimed for ${owner}?`,
    handBackAbout: (owner: string) => `If you claimed it for ${owner}, who lost every device and their recovery key, invite their new identity key back as its owner: whoever joins by this link takes the places ${owner} had, and the owner’s role. You stay an admin.`,
    handBackButton: (owner: string) => `Invite ${owner} back as its owner…`,
    handBackAsk: (owner: string) => `Make a link that makes whoever joins by it this workspace’s owner, in place of you? Send it only to ${owner}, once you are sure it is them: ask them something only they would know, or check with them in person. It lets one person in, within a week.`,
    handBackConfirm: 'Make the link',
    handBackInvited: (when: string) => `A link to hand it back was made ${when} and hasn’t been used yet. Make another only if that one was lost.`,
    stillBefore: (names: string[]) => `${list(names)} ${names.length === 1 ? 'is' : 'are'} still in the workspace before: send ${names.length === 1 ? 'them an invite link' : 'each an invite link'} to move over, with their place offered back.`,
  }, 'claim'),
};

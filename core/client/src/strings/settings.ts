// The client's words for the Settings window (0044): its sections, preferences, components (here and from
// elsewhere), features, the credentials they ask for, acknowledgments, theme, language and style. Each section made
// with `messages('core', …, '<section>')` (0269), so a language pack may give its plain strings; strings.ts puts
// them together as `S`.
import { message, messages } from '@kuraa-writer/language-kit';
import { pointOwner, type FeatureCategory } from '@kuraa-writer/feature-kit';
import { either, list, lowered, quote } from './wording.js';

/** A credential by what it is for, its name said once where that ends with it (*CSL JSON file*, whose credential is a file). */
const credentialOf = (what: string, credential: string) => (what.toLowerCase().endsWith(` ${credential.toLowerCase()}`) ? what : `${what} ${lowered(credential)}`);

export const settingsStrings = {
  settings: messages('core', {
    title: 'Settings',
    welcome: 'Welcome to Kuraa',
    /**
     * The welcome where this device keeps your work (0640): what Kuraa is, in place of a question asked by no one.
     * Your identity is made here as the welcome is saved (0637).
     */
    welcomeAbout: 'Your writing stays on this device and syncs with your other devices. No account needed.',
    name: 'Your name',
    /** Your name changed in Settings, before it is saved (0292). */
    changeName: 'Change name',
    email: 'Email (optional)',
    colour: 'Cursor colour',
    /** Beside a setting of yours (0201, step 2; 1085), over its menu: everywhere, or this device alone. */
    setForLabel: (setting: string) => `${setting}: set for`,
    setForAbout: 'Everywhere: the same on all your devices. This device: changes here stay on this device.',
    host: 'Host address',
    code: 'Access code',
    saveConnection: 'Save connection',
    save: 'Save settings',
    start: 'Start writing',
    /**
     * Welcome to Kuraa, beside making your identity here (0640): for someone whose identity a device of theirs holds
     * (0386), and a way of its own to a server's account (0611, 0620), signed in to or made, as anyone may make one.
     */
    haveKuraa: 'Sign in from another device',
    /**
     * The welcome in two parts (0854): making your identity here, and beneath Start writing, the way to the part for
     * someone who already uses Kuraa, where each way in is said plainly.
     */
    existing: 'I already use Kuraa',
    signInQuestion: 'Sign in from another device',
    useServer: 'Use a server account',
    signInAbout: 'On your other device, open Settings › You › Add a device… and type these words.',
    /**
     * "I have my recovery key" (0806, step 3): a device with nothing of yours but that key, your servers found by it,
     * and asked, and an address asked for where none answers; or a link from someone in one of your workspaces (0828).
     */
    /** Not one of the ways in (1002): a line of its own below them, for when every device is lost. */
    lostEveryDevice: 'Lost every device?',
    haveRecoveryKey: 'Use your recovery key…',
    recoverQuestion: 'Recover with your recovery key',
    recoverAddressLabel: 'Where to look (optional)',
    recoverAddressAbout: 'A server’s address, or an invite link',
    recoverFound: (servers: string[], members: string[], workspaces: number) => {
      const where = [...servers, ...members.map((m) => `a device of ${m}’s`)];
      return `Found ${list(where)}${workspaces ? `, with ${workspaces === 1 ? 'one workspace' : `${workspaces} workspaces`} of yours` : ''}.`;
    },
    /** 0862: found, but no server of yours keeps your settings (a member's device keeps only workspaces, 0828). */
    recoverNoSettings: 'Your workspaces come back. Your settings and credentials don’t: only a server of yours keeps them.',
    recoverAction: 'Recover',
    signingIn: 'Signing in…',
    signInNone: 'That didn’t sign you in. Try again with new words.',
    newHere: 'I am new to Kuraa',
    signedInAs: (name: string) => `Signed in as ${name}`,
    bringing: 'Bringing your settings from your other device…',
    /** Your workspaces on your other devices, offered as the welcome signs you in (0387). */
    yoursLegend: 'Copy to this device',
    /** Settings › You › Your workspaces, beneath their order (0484): those on your other devices, not here. */
    yoursElsewhere: 'On your other devices',
    /** Where it would be copied from (0464): "from", so that it is not read as on this device already. */
    yoursOn: (on: string[], backups: string[] = []) => (on.length ? `from ${either(on)}` : `from your backup at ${backups[0] ?? ''}`),
    /** The same list in Settings › You, each with its own Copy here… (0376). */
    yoursHereAbout: 'Workspaces on your other devices or backups, not on this one. A new one shows here once this device has synced with a device that has it.',
    yoursCopy: 'Copy here…',
    /** How far this device has heard from your others (0461), under the list: why one may be missing. */
    yoursArriving: 'Your workspaces show here once your settings arrive from your other device.',
    /** 1018: awaited, and no device holding them reached. */
    youNotKept: (why: string) => `A change to your settings was not kept. ${why}`,
    yoursStalled: 'Your settings have not arrived from your other devices yet.',
    yoursStartHere: 'Go on without them…',
    yoursStartHereAsk: 'This device starts with settings of its own. Yours come once you add this device again from one that has them.',
    yoursStartHereButton: 'Go on without them',
    yoursConnected: (names: string[]) => `Connected to ${list(names)}. New workspaces can take a few minutes to show.`,
    yoursNotConnected: (names: string[], ago: string | null) =>
      `Not connected to ${list(names)}${ago ? ` (last connected ${ago})` : ''}.`,
    /**
     * In a browser signed in to a server (0467): the server cannot see your list of workspaces, so your other devices
     * are asked for it.
     */
    yoursAskAbout: 'This server can’t see your other devices’ workspaces.',
    yoursAsk: 'Ask your other devices…',
    yoursAskAgain: 'Ask again…',
    yoursAsking: 'Asking…',
    yoursAsked: 'As your other devices last answered.',
    yoursAskedNone: 'Your other devices have no workspace that isn’t here already.',
    yoursAskConnected: (names: string[]) => `Connected to ${list(names)}.`,
    yoursAskNotConnected: (names: string[], ago: string | null) =>
      `Not connected to ${list(names)}${ago ? ` (last connected ${ago})` : ''}. Open Kuraa on ${names.length > 1 ? 'one of them' : 'it'} to ask.`,
  }, 'settings'),

  /** The Settings window's sections (decision 0064): what each is, and who it applies to. */
  sections: messages('core', {
    label: 'Settings',
    you: 'You',
    document: 'Document',
    workspace: 'Workspace',
    /** The host's settings (the core's alone, 1007). */
    host: 'Host',
    /** Beneath Host in the list: whose it is. */
    thisComputer: 'This computer',
    elsewhere: 'Shown only',
    noDocument: 'Open a document to change its settings.',
    /** Beneath it (1023): the documents opened lately, to open one there. */
    openRecent: 'Open a recent document…',
    documentNone: 'This kind of document has no settings of its own.',
    noWorkspace: 'Open a workspace to change its settings.',
    /** In the bar at the window's foot, on a phone at the foot of the list (0552): another workspace opened, Settings staying open on it. */
    switchWorkspace: 'Workspace',
    /** Beside the heading of the list, quietly: the release this device's host runs, or that it runs from the repository. */
    release: (version: string | null) => (version ? `Kuraa ${version}` : 'Kuraa, from the repository'),
    switchWorkspaceTitle: (key: string | null) => `Open another workspace here${key ? ` (${key} for the first)` : ''}`,
    name: 'Name',
    components: 'Components',
    /** The topics components' settings are listed under (1009), each with what it is about beneath. */
    editor: 'Editor',
    editorAbout: 'Typing and formatting',
    notifications: 'Notifications',
    notificationsAbout: 'What tells you, and when',
    connections: 'Connections',
    connectionsAbout: 'Library, tablets, sites',
    'running-code': 'Running code',
    runningCodeAbout: 'Where it runs, and its limits',
    /** Beneath Document in the list, with none open. */
    noDocumentOpen: 'No document open',
    /** Beneath Components in the list, and at the head of it (0585, step 3): how many are on for you, and how many need attention. */
    componentsOn: (on: number, of: number, attention: number) => `${on} out of ${of} active${attention ? ` · ${attention} need${attention === 1 ? 's' : ''} attention` : ''}`,
    /** Settings › Acknowledgments (0267): the open-source projects Kuraa is built on; nothing to set there. */
    acknowledgments: 'Acknowledgments',
    acknowledgmentsAbout: 'We ♡ Open Source',
    engines: 'Languages',
  }, 'sections'),

  /** A file's fields in Settings › Document (0766): any file's, kept in it or beside it, in the fields form. */
  fields: messages('core', {
    /** Under the heading: the file, and where its fields are kept (`in report.pdf.files/fields.yml`). */
    about: (name: string, where: string) => `${name} · kept ${where}`,
    /** The fields offered when adding one, grouped under this. */
    group: 'About the file',
    title: 'Title',
    author: 'Author',
    subject: 'Subject',
    date: 'Date',
    status: 'Status',
    keywords: 'Keywords',
    abstract: 'Abstract',
  }, 'fields'),

  preferences: messages('core', {
    title: 'Settings',
    you: 'You',
    connection: 'Host',
    host: 'This computer’s host',
    network: 'Other computers',
    syncHint: 'Shared workspaces sync directly between computers, and through a server if they have one.',
    advanced: 'Advanced',
    bootstrap: 'Starting points (address:port, one per line)',
    bootstrapHelp: 'Where Kuraa starts looking for other computers. Empty uses the public ones.',
    relays: 'Relays (one key per line)',
    relaysHelp: 'For two computers that can’t connect directly, as on some office and phone networks. A relay’s key comes from kuraa relay. A relay can’t read what it passes on.',
    /** Where its settings are not this page's to change, and the hub gives no reason. */
    notYours: 'These are set by whoever runs this host.',
    /** What a host lets code do, to anyone but its owner (0201). */
    allows: 'What this host allows',
    allowsRun: (where: string, sandboxed: boolean) => `Code in documents runs${where ? ` ${where}` : ''}${sandboxed ? '' : ', not sandboxed'}.`,
    allowsNoRun: 'Code in documents doesn’t run here.',
    allowsNetwork: 'A workspace can ask for the network for its code.',
    allowsNoNetwork: 'Code never gets the network.',
    allowsWrite: 'A workspace can ask to write to its own folder.',
    allowsNoWrite: 'Code can read its workspace’s files, not change them.',
    allowsInstalls: 'Packages and tools can be installed.',
    /** The longest a run may take here (0137), in minutes; null: none. */
    allowsLongestRun: (minutes: number | null) => (minutes === null ? 'Runs have no time limit.' : minutes === 60 ? 'A run can take an hour at most.' : `A run can take ${minutes % 60 === 0 ? `${minutes / 60} hours` : `${minutes} minutes`} at most.`),
    allowsNoInstalls: 'Nothing can be installed.',
    run: 'Run R code in documents',
    where: 'Where code runs',
    onlyOne: 'The only one available',
    noEnvironment: 'No environment to run code in is loaded.',
    runsIn: (label: string) => `Code runs ${label}.`,
    installs: 'Let documents install packages and download tools',
    installsHint: 'Installs use the network. The code in your documents doesn’t get it this way.',
    /** Who may ask this computer to run their code (said "here": "for other devices" was read as running it on them). */
    runFor: 'Run code here for',
    runForHint: 'Devices that can’t run code, such as a phone, can ask this computer to run it while it’s on. Sandboxed, and only for documents their person can read.',
    runForNobody: 'No one',
    runForOwn: 'My other devices',
    runForMembers: 'Everyone in the workspace',
    renderFor: 'Render here for',
    renderForHint: 'Devices that can’t render a document, to PDF say, can ask this computer to while it’s on. Only documents their person can read.',
    renderWhereCodeRuns: 'Render Markdown where code runs',
    renderWhereCodeRunsHint: 'Uses the pandoc in Podman instead of the built-in one. Slower to start, but with LaTeX for every PDF.',
    limits: 'Limits for each document’s code',
    memory: 'Memory',
    cpus: 'CPUs',
    disk: 'Disk',
    limitsHint: 'Sizes such as 4g or 512m. Empty: the default shown.',
    mayAsk: 'What a workspace can ask for',
    mayAskHelp: 'A workspace asks for these in its settings file.',
    allowWrite: 'Let code change files in its own workspace',
    allowWriteHint: 'Code could then rewrite or delete anything in the workspace. Your history keeps earlier versions.',
    allowNetwork: 'Let code use the network',
    allowNetworkHint: 'Code could then send what it can read anywhere.',
    dataDir: 'Packages and tools folder',
    dataDirHint: 'For all workspaces. Choose an empty folder. What’s installed isn’t moved, but installed again as needed.',
    workspaces: 'New workspaces',
    /** Battery and data (0389): what this device saves, when its system asks, always, or never. */
    batteryAndData: 'Battery and data',
    batteryAndDataHint: 'Saving battery, Kuraa syncs and looks for your devices less often. Saving data, it downloads no updates and fetches only what it needs. Your edits still sync.',
    saveBattery: 'Save battery',
    saveData: 'Save data',
    /** When the system asks (0389), by the name the system gives it: Apple's modes on a Mac or an iPhone (0895). */
    saveWhenAsked: (key: 'saveBattery' | 'saveData', apple: boolean) =>
      key === 'saveBattery' ? (apple ? 'In Low Power Mode' : 'When battery saver is on') : apple ? 'In Low Data Mode' : 'On a metered network',
    saveAlways: 'Always',
    saveNever: 'Never',
    /** What the device saves now, said under the choices. */
    savingNow: (battery: boolean, data: boolean) =>
      battery && data ? 'Saving battery and data now.' : battery ? 'Saving battery now.' : data ? 'Saving data now.' : 'Saving neither now.',
    savingFailed: (why: string) => `Could not save this: ${why}`,
    /** Looking for updates on its own (0964): one line, and why one would turn it off behind its (?), in the desktop app and on a host without it. */
    lookForUpdates: 'Look for updates automatically',
    lookForUpdatesApp: 'A few times a day, Kuraa asks GitHub for a newer version of itself and of its components. GitHub sees this computer’s address. Off, Kuraa looks only when you choose Check for Updates…, or if it cannot start.',
    lookForUpdatesHub: 'Once a day, Kuraa asks GitHub for newer versions of its components. GitHub sees this computer’s address. Off, it looks only when you ask.',
    saving: 'Saving',
    saveSeconds: 'Write to the file after a pause of (seconds)',
    versionSeconds: 'Save a version after a pause of (seconds)',
    gitProgram: 'Use the git program too',
    gitProgramHint: 'If git is installed here, Kuraa also uses it for cloning, tidying old data, backups with your own sign-in, and signed versions.',
    gitNoLibgit: 'Kuraa’s own git didn’t load, so no workspace can open. The reason is below.',
    gitInUse: (what: string) => `In use: ${what}.`,
    fromEnv: (name: string) => `Set by ${name} in the environment Kuraa started in.`,
    choose: 'Choose…',
    default: 'Default',
    /** Shown by Done once a host setting is changed. */
    applyOnClose: 'Applied when you close Settings.',
    applyOnCloseHelp: 'Your workspaces reopen, saving any edits first, and the page reloads.',
    couldNotSave: (why: string) => `Could not save: ${why}`,
    applying: 'Applying…',
    /** Closing was refused (a value not valid): closes, keeping nothing not saved yet. */
    discard: 'Discard changes',
    /** Closing was refused: the theme editor has changes it cannot keep (0557), and why. */
    themeUnsaved: (why: string) => `Your theme changes aren’t saved: ${why}.`,
    fromFlag: (flag: string) => `Set by ${flag} on the command line.`,
    whereNew: 'Where new workspaces go',
    whereData: 'Where packages and tools are kept',
  }, 'preferences'),

  /** Settings › Host, Disk use (0742): what each workspace here takes on this computer's disk. */
  diskUse: messages('core', {
    legend: 'Disk use',
    working: 'Adding it up…',
    failed: message('Could not add it up: {why}', 'why'),
    inAll: message('{size} in all, for {count, plural, one {# workspace} other {# workspaces}}.', 'size', 'count'),
    free: message('{free} free of {size} on this disk.', 'free', 'size'),
    /** What is kept of workspaces deleted or taken off, where there is no Trash (a phone): thirty days (0900). */
    kept: message('Removed workspaces, kept for 30 days: {size}.', 'size'),
    /** One of them, put back (1131): the day it was removed. */
    keptSince: message('removed {day}', 'day'),
    tools: message('Packages, tools and caches: {size}.', 'size'),
    each: message('Each of the {count} workspaces', 'count'),
    workspace: 'Workspace',
    folder: 'Folder',
    folderHint: 'Your documents and files.',
    history: 'History',
    historyHint: 'Every saved version, and the encrypted copy sent to other devices.',
    records: 'Records',
    recordsHint: 'Who is in the workspace, their keys, and what this device keeps for it.',
    total: 'Total',
    none: '—',
    files: message('{count, plural, one {# file} other {# files}}', 'count'),
    versions: message('{count, plural, one {# version} other {# versions}}', 'count'),
    recordCount: message('{count, plural, one {# record} other {# records}}', 'count'),
    /** Histories kept beside a folder that is gone, of no workspace listed (1066). */
    left: message('{count, plural, one {# history} other {# histories}} without a folder: {size}', 'count', 'size'),
    leftHint: 'A workspace’s history is kept apart from its folder, and stays when the folder is deleted or moved. It may be the last copy. Put back, the folder has your files as they were in the last saved version.',
    leftWhat: message('{versions}, the last {day}', 'versions', 'day'),
    leftPutBack: 'Put back…',
    leftPutBackAbout: message('Put back the folder of {name}', 'name'),
    keptPutBackAbout: message('Put back {name}', 'name'),
    /** Asked where the folder goes, in the page's own folder picker. */
    leftWhere: message('Where to put “{name}” back', 'name'),
    leftIsBack: message('“{name}” is in your list again: {folder}', 'name', 'folder'),
    leftIsOwn: message('“{name}” is in your list again as a private copy: {folder}. It no longer syncs with the workspace it was part of.', 'name', 'folder'),
    leftRemove: 'Remove…',
    leftRemoveAbout: message('Remove the history of {name}', 'name'),
    leftAsk: message('Remove the history of “{name}”? Its folder is no longer at {folder}. If you moved the folder, open it from where it is now instead. The history goes to the Trash, or is kept for 30 days where there is none.', 'name', 'folder'),
    leftRemoveOk: 'Remove',
  }, 'diskUse'),

  /** Settings › Host, beside Disk use (0756): past versions of large files kept on this device, or fetched when opened (experimental: 0803). */
  pastVersions: messages('core', {
    legend: 'Past versions of large files',
    hint: 'Earlier versions of files of 1 MB or more, such as PDFs and pictures. Fetched when opened, this device lets them go once another device has them all, fetches one back when you open it, and keeps it for 30 days. Your files as they are now always stay here.',
    kept: 'Kept on this device',
    fetched: 'Fetched when opened (experimental)',
    experimental: 'Experimental. This device relies on another that keeps every version.',
    letGo: message('{name}: {count, plural, one {# past version} other {# past versions}} ({size}) fetched when opened', 'name', 'count', 'size'),
    comingBack: message('{name}: {count, plural, one {# past version} other {# past versions}} ({size}) being fetched back', 'name', 'count', 'size'),
    opened: message('{name}: {count, plural, one {# past version} other {# past versions}} you opened ({size}), kept here for 30 days', 'name', 'count', 'size'),
    letGoOpened: 'Let them go now',
    failed: message('Could not change it: {why}', 'why'),
  }, 'pastVersions'),

  /** Settings › You › Error logging, and Send a report… (0936, 0953): this device's logs sent, sealed, to a server that takes them. */
  reports: messages('core', {
    legend: 'Error logging',
    about: 'A report holds this device’s logs and the app’s errors. They name your workspaces, files and devices, never what they say. It is encrypted, so only whoever runs the server can read it, and kept 30 days.',
    to: 'Send to',
    toPlaceholder: 'kuraa.example.org',
    toWrong: 'Give a server’s address, such as kuraa.example.org.',
    otherChoice: 'Other…',
    /** Under the choices (1026), not to be chosen: your servers being asked, and those that cannot be sent to, each saying why. */
    asking: 'Asking your servers…',
    takesNone: message('{name} (doesn’t take reports)', 'name'),
    notReached: message('{name} (not reached)', 'name'),
    daily: 'Send reports automatically each day and after a crash',
    open: 'Send a report…',
    title: 'Send a report',
    holds: 'This device’s logs and the app’s errors. They name your workspaces, files and devices, never what they say.',
    what: 'What happened? (optional)',
    nowhere: 'No server set: save it as a file to send yourself.',
    send: 'Send',
    save: 'Save as file…',
    sent: message('Sent to {to}. Its code is {id}.', 'to', 'id'),
    notSent: message('Not sent: {why}', 'why'),
    notSaved: message('Not saved: {why}', 'why'),
    failed: message('Could not change it: {why}', 'why'),
  }, 'reports'),

  /** Settings › Workspace, Health (0744): what is wrong with the workspace, shown only then (0876); its owner's and admins'. */
  health: messages('core', {
    legend: 'Health',
    /** 0862: no one else, no server and no backup keeps a copy: losing your devices loses it, recovery key or not. */
    yoursAlone: 'Only your own devices have a copy of this workspace. If you lose them all, it is gone, even with your recovery key. Add a server, or a personal backup, to keep a copy elsewhere.',
    versions: message('{count, plural, one {# version} other {# versions}}', 'count'),
    unsettled: message('Changes to who is in this workspace have been waiting since {since} for the owner’s primary device. It settles them once it is online. If it is lost, the owner signs it out and chooses another of theirs.', 'since'),
    unsettledChoose: 'This workspace needs a primary device: one of yours, often on, to settle changes to who is in it. Choose it in People, on that device.',
    unsettledNotBegun: 'Changes to who is in this workspace are waiting for the owner to open it with this version of Kuraa.',
    /** 1044: said to the owner, whose device signed in again and left the primary device behind. */
    unsettledGone: 'This workspace’s primary device was one of your devices before it signed in again, so it settles nothing now. Make this device the primary one in People.',
    unsettledAwaiting: message('Changes to who is in this workspace have been waiting since {since} for one from the owner’s device that has not reached this device yet. It comes once a device that has it is online.', 'since'),
    /** 1013: two branches of checkpoints with as many writers, that end with two owners. */
    dispute: 'This workspace has two histories that disagree about who owns it. Every device follows the same one. If it is the wrong one, the owner can claim the workspace again.',
    /** 1013: the owner's checkpoint says another state than this device works out from the same records. */
    disagrees: 'This device and the owner’s read who is in this workspace differently. Update Kuraa on both.',
    tooLarge: 'This device was sent far more changes to who is in this workspace than people make, and has not kept all of them. The owner can remove whoever sent them, then tidy the record of changes in People.',
    /** 1020: changes made on this device were not kept as the record was tidied; this device cannot follow. */
    notKept: message('{n, plural, one {# change} other {# changes}} you made to who is in this workspace on this device may not have been kept. Check People, and make {n, plural, one {it} other {them}} again if {n, plural, one {it is} other {they are}} missing.', 'n'),
    /** 1047: people this device knew taken out, in again as the record was restated from a device that had not heard. */
    backIn: message('{names} {n, plural, one {was} other {were}} removed from this workspace, and {n, plural, one {is} other {are}} in it again: its record of who is in it was restated from a device that had not heard. Remove them again in People if they should not be in.', 'names', 'n'),
    someone: 'Someone',
    /** 1048: on the primary device; a device of the owner's, since signed out, restated the record, and changes were confirmed under that. */
    otherCopy: message('{how, select, handed {This workspace was handed on, and some devices went on without hearing of it. It now continues as two copies: this one, and one owned by {names}.} other {This workspace now continues as two copies: this one, and one owned by {names}.}} What is changed in one, in its files or in who is in it, does not reach the other.', 'names', 'how'),
    besideBegun: message('Some devices in this workspace still follow a device of yours that has been signed out, and {n, plural, one {# change} other {# changes}} to who is in it {n, plural, one {was} other {were}} confirmed there. To bring them back, choose Tidy the record of changes in People; {n, plural, one {that change is} other {those changes are}} then undone, to be made again if wanted.', 'n'),
    beginningDiffers: 'The owner’s device has restated who is in this workspace, and it does not match what this device has on record. This device has not accepted it. Update Kuraa on both; if it stays, check with the owner.',
    beginningDisagreed: 'The owner’s device has restated who is in this workspace, and it did not match what this device had on record. This device goes by the owner’s device. Look over People; update Kuraa on both devices if this comes up again.',
    missed: 'This device was away while this workspace changed and can no longer follow who is in it. Ask someone in it for a new invitation link.',
    proposed: 'Something in People is waiting for your decision.',
    recordsFast: message('{day, plural, one {# change} other {# changes}} to this workspace’s people, devices and permissions in the last day, more than in the whole week before ({week}). Each is kept for good on every device: check People for anything repeating.', 'day', 'week'),
    see: 'See People',
    yourServers: 'See Your servers',
    notCarried: message('Kuraa couldn’t finish updating this workspace for this version: {what} ({why}). It tries again each time the workspace opens.', 'what', 'why'),
    /** 0868, step 6: a whole sealed copy that does not hold the whole history, another's or this device's own. */
    sealedRefused: message('{name}’s device sent its history with a part missing ({why}, at {at}), so this device stopped taking it in. Your files here are fine; {name}’s device has to repair its history before it can send it again.', 'name', 'at', 'why'),
    /** 0868: a damaged sealed copy no device has given a good one of yet. */
    sealedDamaged: message('This device’s encrypted copy of work from {names} is damaged (found {at}). It is replaced once a device with a good copy connects.', 'names', 'at'),
    /** 0868, step 7: older sealed copies kept until a newer one is known to hold their work. */
    logsKept: message('Older encrypted copies of work from {names} are still kept here ({why}). Nothing is lost.', 'names', 'why'),
    /** 0846, 0962: a device whose copy began a history of its own, its work not yet added to the workspace's. */
    apart: message('Not in step with {device}: no history in common. It adds its work to this workspace’s by itself once it is on and has the workspace’s history. Nothing is lost.', 'device'),
    apartOlder: message('Not in step with {device}: no history in common. It runs an older Kuraa. Update Kuraa there, and it adds its work to this workspace’s by itself.', 'device'),
    /** Another person's device (0995 step 7): theirs to update, not this person's. */
    apartOlderOther: message('Not in step with {device}: no history in common. It runs an older Kuraa, and adds its work to this workspace’s by itself once Kuraa is updated there. Nothing is lost.', 'device'),
    /** 0.34.2: the same changes read differently since an update (reading.ts). */
    rereadPeople: message('Since Kuraa was updated ({at}), this device reads who is in this workspace differently from the same changes: {change}. If that looks wrong, tell the owner.', 'at', 'change'),
    rereadIn: message('{names} now in', 'names'),
    rereadOut: message('{names} now out', 'names'),
    rereadRole: message('{names} in another role', 'names'),
    rereadOps: message('Since Kuraa was updated ({at}), {count, plural, one {# change to who may do what in this workspace counts} other {# changes to who may do what in this workspace count}} differently on this device. Who is in is the same.', 'at', 'count'),
    sealedNotWritten: message('This device could not send its history at {at}: a part was missing ({why}). Your files are fine, but your changes are not reaching anyone until its history is repaired. Kuraa tries again with each change, and tries to mend the history each day.', 'at', 'why'),
    /** 0870: changes to the workspace itself signed by a server someone made their device, or keeps their identity on. */
    fromServers: 'Changes made through a server in the last 30 days. If you don’t recognise one, undo it in People and block that server.',
    fromServer: message('{by}, from {server}: {what}, {at}', 'by', 'server', 'what', 'at'),
    fromWhat: {
      grant: 'gave someone a role',
      revoke: 'took someone out',
      rule: 'changed who can change a folder',
      perm: 'changed who reads or changes something',
      space: 'changed who reads some files',
      owner: 'handed the workspace to a new owner',
      'owner-reads': 'changed what the owner reads',
      drop: 'removed a device',
      unlink: 'revoked an invite link',
      admit: 'let someone in',
      sealed: 'made the workspace end-to-end encrypted',
      'private-sealed': 'changed whether private files are end-to-end encrypted',
      'sealed-refs': 'switched the workspace to the new encrypted sync',
    } as Record<string, string>,
    pastWrong: message('At {at}, a device that keeps every version sent wrong copies of old versions of large files this device does not keep. Kuraa is fetching them again from another.', 'at'),
    pastUnanswered: message('At {at}, no device that keeps every version answered for {count, plural, one {# old version} other {# old versions}} of large files this device does not keep. Kuraa keeps asking while one is online.', 'count', 'at'),
    pastLacking: message('{count, plural, one {# old version} other {# old versions}} of large files could not be fetched at {at}: no device reached has {count, plural, one {it} other {them}}.', 'count', 'at'),
    noWholeCopy: 'Some devices keep only the latest versions of large files, but no device is known to keep every version. Set one computer to keep them, in its Settings.',
    wholeKept: message('whole history kept on {names}', 'names'),
    /** Said after each line about past versions let go of (0803): fetching them when opened is experimental. */
    pastExperimental: '(Fetching old versions when opened is experimental.)',
    thisDevice: 'this device',
  }, 'health'),

  /** Settings › Workspace, Statistics (0744, 1085): what the workspace is made of, layer by layer, counted. */
  kept: messages('core', {
    legend: 'Statistics',
    counting: 'Counting…',
    notCounted: 'This host does not count these yet.',
    files: 'Files',
    noFiles: 'No files yet.',
    documents: message('{count, plural, one {# document} other {# documents}}', 'count'),
    pictures: message('{count, plural, one {# picture} other {# pictures}}', 'count'),
    pdfs: message('{count, plural, one {# PDF} other {# PDFs}}', 'count'),
    data: message('{count, plural, one {# data file} other {# data files}}', 'count'),
    other: message('{count, plural, one {# other file} other {# other files}}', 'count'),
    inAll: message('{size} in all', 'size'),
    largest: 'The largest files',
    history: 'History',
    noHistory: 'Nothing saved yet.',
    historyLine: message('{count, plural, one {# version} other {# versions}} since {since}; {week} in the last week', 'count', 'since', 'week'),
    byWhom: 'Versions by each person',
    historyLargest: 'The files whose versions take the most room',
    historyFile: (versions: string, bytes: string, deleted: boolean) => `${versions}, ${bytes}${deleted ? '; deleted' : ''}`,
    records: 'Records',
    recordsLine: message('{count, plural, one {# record} other {# records}}; {settled} of {inOrder} in the order settled', 'count', 'settled', 'inOrder'),
    noOrder: 'No order settled yet. The owner’s devices haven’t opened it since this version.',
    orderBegan: message('The order began {when}.', 'when'),
    checkpoints: message('Settled in {count, plural, one {# checkpoint} other {# checkpoints}}.', 'count'),
    /** 1013, 1026: which of the owner's devices is the primary one, settling the changes to who is in, said on every device. */
    confirmedHere: 'This is the primary device.',
    confirmedOn: message('The primary device is {device}.', 'device'),
    confirmedElsewhere: 'The primary device is one of the owner’s.',
    people: 'People',
    noPeople: 'Only you. It doesn’t sync with anyone yet.',
    peopleLine: message('{count, plural, one {# person} other {# people}} ({admins, plural, =0 {only the owner an admin} one {# admin besides the owner} other {# admins besides the owner}}), with {devices, plural, one {# device} other {# devices}}', 'count', 'admins', 'devices'),
    servers: message('{count, plural, one {# server} other {# servers}}', 'count'),
    rulesLine: message('{groups, plural, one {# group} other {# groups}}, {rules, plural, one {# rule} other {# rules}} for who changes what, {private, plural, one {# file or folder} other {# files or folders}} read by only some', 'groups', 'rules', 'private'),
    clashes: message('{count, plural, one {# change} other {# changes}} did not count, as another came first', 'count'),
    sync: 'Sync',
    noSync: 'Only on this device.',
    connectedNow: message('{online} of {count, plural, one {# other device} other {# other devices}} connected now', 'online', 'count'),
    viaLan: message('{count} on this network', 'count'),
    viaInternet: message('{count} over the internet', 'count'),
    viaTunnel: message('{count} through another device', 'count'),
    network: {
      starting: 'This computer is still finding out how others can reach it.',
      open: 'Others can reach this computer directly.',
      router: 'Others reach this computer through its router.',
      hard: 'This network makes direct connections slow.',
    },
    onlineCopy: message('{name}: last took changes {when}', 'name', 'when'),
    onlineNever: message('{name}: has taken no changes yet', 'name'),
    eachDevice: 'Each device and the Kuraa it runs',
    noOther: 'No other device yet.',
    releases: message('{count, plural, one {# device runs} other {# devices run}} Kuraa {version}', 'count', 'version'),
    releasesUnknown: message('{count, plural, one {# device runs} other {# devices run}} a Kuraa that is not a release, or did not say which', 'count'),
    /** Beside the device's name (0900). */
    device: message('Kuraa {release}', 'release'),
    deviceUnknown: 'its release not known',
    lastSynced: message('last synced {when}', 'when'),
    traffic: message('{sent} sent, {taken} received', 'sent', 'taken'),
    trafficSince: message('Sent and received since {when}.', 'when'),
  }, 'kept'),

  components: messages('core', {
    /** Settings › Components (decisions 0083, 0084, 0095): every component, by kind, with a column for each level it is switched at. */
    title: 'Components',
    component: 'Component',
    /** The columns: where a component is switched, and for whom; each kind has those it is switched at (0105). */
    levels: {
      /** The host's, to its owner. */
      thisComputer: 'This computer',
      thisComputerWho: 'every workspace',
      thisComputerAbout: 'On for every workspace on this computer. Applied as Settings closes.',
      /** The host's, to anyone else: shown, not switched. */
      host: 'Host',
      hostWho: 'everyone',
      hostAbout: 'On for everyone using this host. Set by whoever runs it.',
      workspace: 'Workspace',
      workspaceWho: 'everyone in it',
      workspaceAbout: 'On for everyone in the open workspace.',
      notHere: 'Not switched at this level',
    },
    forLevel: (label: string, level: string) => `${label} · ${level}`,
    noWorkspace: 'Open a workspace to switch components for it.',
    workspaceMayNot: 'Only people who can change the workspace’s settings can switch these.',
    onlyEditor: 'The only editor in use. Turn another on first.',
    /** A component the server keeping your identity set always on or off (0699). */
    setByServer: (server: string) => `Set by ${server || 'your server'}`,
    /** What a server has on for its people that their Kuraa does not have (1152). */
    serverMissing: (server: string) => `Set by ${server || 'your server'}, not in this Kuraa`,
    serverMissingAsk: 'Ask whoever runs the server where to get it.',
    serverMissingAdd: 'Add…',
    /** A feature the workspace has on that this host lacks (0201). */
    featureMissing: 'On for this workspace, but this host doesn’t have it.',
    /** How a feature stands with others (0146): what it requires, adds to, and what builds on it. */
    needs: (labels: string[]) => `Needs ${list(labels)}.`,
    /** Its part for the page written for another version of the contract (0189): not used, where before nothing said so. */
    otherVersion: (written: string, speaks: string) => `Made for another version of Kuraa (${written}, this is ${speaks}). Not used until one is updated.`,
    waitsFor: (labels: string[]) => `Needs ${list(labels)}: off until ${labels.length === 1 ? 'it is' : 'they are'} on.`,
    /** The points a feature requires that no component here provides (1000 K10): it is never on until one does. */
    unprovided: (labels: string[]) => `Needs ${list(labels)}, which nothing here provides.`,
    /** A loaded component's point, at the version a feature needs (1000 K10). */
    pointOf: (owner: string, name: string, version: string) => `${owner}’s ${name} ${version}`,
    /** What a feature needs of the device that this one does not offer (0369): it is not used here, on whatever tier. */
    lacks: (labels: string[]) => `Needs ${list(labels)}, which this device doesn’t have.`,
    /** What the shell refused of a feature (0417 §2): keys others have, a surface it cannot place. */
    refused: (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}${/[.:]$/.test(text) ? '' : '.'}`,
    /** Its page part could not start (1000 K2): what it threw, in a line. */
    couldNotStart: (why: string) => `Could not start${why ? `: ${why}${/[.!?]$/.test(why) ? '' : '.'}` : '.'}`,
    addsTo: (labels: string[]) => `Adds to ${list(labels)}.`,
    builtOnBy: (labels: string[]) => `${list(labels)} ${labels.length === 1 ? 'adds' : 'add'} to this.`,
    passedOver: (point: string, version: number, owner: string | null, offered: number[]) =>
      owner
        ? `Made for version ${version} of ${owner}’s ${point.slice(pointOwner(point).length + 1)}, which this ${owner} doesn’t have (it has ${list(offered.map(String))}). Not used.`
        : `Adds to ${point}, which no component here has. Not used.`,
    featureSettingsFor: (workspace: string) => `For everyone in ${quote(workspace)}`,
    featureSettingsYou: 'For you, on this device',
    featureSettingsYouKept: 'For you, on all your devices',
    featureSettingsDevice: 'For this device only',
    /** Of the open workspace alone (1086): its links to your sites, your backups of it. */
    featureSettingsOpen: (workspace: string) => `For ${quote(workspace)}`,
    /** A component's page (0585, step 2): everything about it, each level it is switched at with who decides. */
    page: {
      open: (label: string) => `${label}: settings, and where it is on`,
      partOf: 'Part of',
      withIt: 'With it',
      whereOn: 'Where it is on',
      settings: 'Settings',
      /** Its kinds of notification, a switch each (1114 §7). */
      notifications: 'Notifications',
      keys: 'Your keys',
      thisComputer: 'On this computer',
      noLevel: 'Always on where this host has it.',
      thisDevice: 'This device',
      thisDeviceWho: 'here only',
      setByWorkspace: (workspace: string) => `Set by whoever can change “${workspace}”’s settings.`,
      /**
       * A person's feature (0657): your default, the list's switch; and its exceptions, for this device and for each
       * workspace here, each a choice of the default, on or off.
       */
      onForYou: 'On for you',
      except: 'Except',
      exceptAbout: 'Set it differently on this device or in one workspace. This device’s choice wins. Switching it in the list sets it the same everywhere again.',
      asDefault: (on: boolean) => `Default (${on ? 'on' : 'off'})`,
      on: 'On',
      off: 'Off',
      exceptionLabel: (feature: string, where: string) => `${feature} in ${where}`,
      onThisDevice: 'On this device',
      inWorkspace: (name: string) => `In “${name}”`,
      /**
       * A component's settings for you set otherwise (0669): the menu over its panel, where they are drawn for; each
       * place set otherwise marked; and giving a place's up.
       */
      forPlace: 'For',
      forPlaceAbout: 'Set these differently on this device or in one workspace. Only what you change there differs. This device’s settings win.',
      everywhere: 'Everywhere',
      setThere: ' (set differently)',
      useDefaultHere: 'Use your default here',
      placeLabel: (feature: string) => `Where ${feature}’s settings are for`,
      notInUse: 'Its settings show here once it’s on.',
      /** With no workspace open (0874): off because there is none to be on in. */
      notInUseNoWorkspace: 'Its settings show here once it’s on in an open workspace.',
    },
    /** A topic of Settings (1009): components' settings by what they are about, each a card; one off, a line and its switch. */
    topic: {
      off: 'Off',
      turnOn: 'Turn on',
      turnOnLabel: (label: string) => `Turn on ${label}`,
      /** On a component's card, before its name (1027): the way to its page. */
      from: 'From',
      /** How each format's documents open (1019). */
      opensAs: 'Open documents as',
      opensAsAbout: 'Source in a document’s ⋯ menu switches it while it’s open.',
      opensText: 'Formatted text',
      opensSource: 'Markdown source',
      opensMixed: 'Different in some places',
      /** At Editor's foot: the theme is the core's, in You. */
      themeIn: 'Fonts, sizes and colours come from your theme, in',
      /** At Connections' foot: the servers are the core's, in You. */
      serversIn: 'Your servers are in',
      /** And what is each workspace's alone (1086), by its cards' names there. */
      perWorkspace: (cards: string[]) => `${list(cards)} ${cards.length === 1 && !/s$/.test(cards[0]!) ? 'is' : 'are'} in`,
    },
    /**
     * The list's tabs' lines (0592, step 3; tabs since 0614): whose each level's switches are. Needs attention, the
     * count at the head, pressed, shows only what keeps from working here.
     */
    parts: {
      /** The (?) beside the count at the list's head (0657): whose each tab's switches are, in place of a line under each. */
      youAbout: 'You: on or off for you, in every workspace.',
      deviceAbout: 'Device: on or off for this device only.',
      workspaceAboutIn: (name: string) => `Workspace: on or off for everyone in “${name}”.`,
      workspaceAboutNone: 'Workspace: on or off for everyone in the open workspace.',
      missing: 'On for the workspace, not on this host',
      attention: 'Needs attention',
      attentionAbout: 'These aren’t working here. Each says why.',
      /** Those that need what this device does not offer (0679): together at the tab's foot, folded at first. */
      lacking: 'Not for this device',
      lackingAbout: 'These need something this device doesn’t have, such as a menu bar.',
      /** A person's feature set otherwise somewhere (0657): its switch in the list, mixed. */
      mixed: (label: string) => `${label} is set differently in some places. Switching it here sets it the same everywhere.`,
      attentionCount: (n: number) => `${n} need${n === 1 ? 's' : ''} attention`,
      showAll: 'Show all',
    },
    /** A tab for each level a feature is switched at (0614). */
    tabs: { you: 'You', workspace: 'Workspace', device: 'Device' },
    tabsLabel: 'Where each is switched',
    tabEmpty: 'Nothing here is switched at this level.',
    /** The one column under Needs attention: each row's switch at the level it is switched at. */
    onHead: 'On',
    onHeadWho: 'where it is switched',
    onHeadAbout: 'Each component’s switch: for the open workspace, for you, or for this device.',
    /** The groups features are listed in (0585, step 4): their manifests' `category`, Other where one says none. */
    groups: {
      writing: 'Writing',
      organising: 'Organising',
      research: 'Research',
      code: 'Code and rendering',
      'reading-aloud': 'Reading aloud',
      'in-and-out': 'Bringing in and sending out',
      devices: 'Tablets and copies',
      other: 'Other',
      system: 'The app itself',
    } as Record<FeatureCategory | 'other', string>,
    /** The app's own among a device's features (0610): the system's menus, touch and notifications. */
    systemOnDevice: 'The system',
    /** What the host holds that no component here gives, at the foot of All. */
    strayTools: 'Other downloads',
    /** A person's feature (0417 §10): on for you in every workspace, and with none open; switched here, kept with your settings. */
    onForYou: (label: string) => `${label} · on for you`,
    /** What a feature contributes to running code (0427 §6), said on its page. */
    gives: {
      engine: (label: string, on: boolean) => `Runs ${label} code${on ? '' : ' (not on this host)'}.`,
      environment: (label: string, inUse: boolean) => `Where code runs: ${label}${inUse ? ', in use' : ''}`,
      renderer: (label: string) => `Renders documents: ${label}.`,
      tool: (label: string) => label,
    },
    /** Where this device's choices are kept, said with the Device tab's (?). */
    deviceKeptHub: 'Saved on this device.',
    deviceKeptBrowser: 'Saved in this browser.',
    deviceOn: (label: string) => `${label} · on for this device`,
    /**
     * The slots (0417 §7): what fills each where more than one feature offers to, chosen for the workspace or for this
     * device, at the head of its tab (1007). Kuraa's own is used where none is chosen.
     */
    slots: {
      workspace: 'Which one is used',
      workspaceAbout: 'Where several components can do the same thing, the one this workspace uses.',
      device: 'Which one is used here',
      deviceAbout: 'Where several components can do the same thing, the one this device uses.',
      mayNot: 'Only people who can change the workspace’s settings choose these.',
      failed: (message: string) => `Could not choose it: ${message}`,
      names: {
        navigation: 'Navigation',
        popupMenus: 'Pop-up menus',
        search: 'Search',
        citing: 'Citing',
        openLink: 'Opening links',
        folderText: 'A folder’s text',
        compileFolder: 'Compiling a folder',
        draftText: 'A new document’s text',
        renderLinks: 'Links in a rendered document',
        sendBack: 'Sending comments back',
      } as Record<string, string>,
    },
    /** Each kind: its name, and one line saying what a component of that kind is. */
    kinds: {
      formats: 'Document formats',
      blocks: 'Blocks',
      features: 'Features',
    },
    kindAbout: {
      formats: 'The kinds of document Kuraa opens.',
      blocks: 'Fenced blocks (```mermaid) shown as the diagram or chart they describe.',
    },
    notSandboxed: ' · not sandboxed',
    unavailable: (why: string) => `Not available: ${why}`,
    noEnvironment: 'No environment is loaded, so no code runs here.',
    files: (ext: string) => `${ext} files`,
    blockLanguages: (languages: string[]) => `${languages.map((l) => `\`\`\`${l}`).join(', ')} blocks`,
    /** A feature's block renderers, said in its row (0585). */
    draws: (languages: string[]) => `Draws ${languages.map((l) => `\`\`\`${l}`).join(', ')} blocks.`,
    /** A newer version of it in Kuraa's catalogue (0944), on its page. */
    out: (version: string) => `Version ${version} is out.`,
    outForNewer: (version: string) => `Version ${version} is out, for a newer Kuraa.`,
    /** Kuraa's own, run in a version from the catalogue (0944 §4), and how that stands. */
    updated: (version: string) => `Version ${version}, updated since this Kuraa came out.`,
    ready: (version: string) => `Version ${version} is downloaded, in use when Kuraa next starts.`,
    notFetched: (version: string) => `Version ${version} couldn’t be downloaded. Kuraa tries again tomorrow.`,
    failedHere: (version: string) => `Version ${version} didn’t work on this device, so the one before is in use.`,
    toolSize: (mb: string) => `About ${mb} to download.`,
    toolReady: (mb: string) => `Downloaded: ${mb} on this computer.`,
    toolParts: (n: number, label: string) => (n ? ` ${n.toLocaleString()} ${label} added since.` : ''),
    toolBusy: { downloading: 'Downloading…', adding: 'Adding…', removing: 'Removing…' } as Record<string, string>,
    download: 'Download',
    downloadTitle: (label: string, mb: string) => `Download ${label} (about ${mb}) to this computer`,
    remove: 'Remove',
    removeTitle: (label: string) => `Remove ${label} from this computer. Documents that need it are made without it.`,
    failed: (why: string) => `Did not work: ${why}`,
  }, 'components'),

  features: messages('core', {
    /** Turned on or off for the workspace (Settings › Components, 0095). */
    turnedOn: (label: string) => `${label} is on for this workspace.`,
    turnedOff: (label: string) => `${label} is off for this workspace. What it made is kept.`,
    closePanel: (label: string) => `Close ${label}`,
    failed: (label: string, why: string) => `${label}: ${why}`,
    /** Keys refused (0417 §2: the one keyboard map), as Settings › Components says them. */
    keysRefused: (keys: string, label: string, by: string) => `${keys} doesn’t do ${label}: ${by} has those keys.`,
  }, 'features'),

  /** Settings › Components, components from elsewhere (0196, step 8): from packages, in the Components folder or named when the host starts. */
  elsewhere: messages('core', {
    /** Your components (0925): those not part of Kuraa, added from a git repository, a zip file or a folder, managed here. */
    title: 'Your components',
    about: 'Not part of Kuraa. Each can read every document and act as you, so add only what you trust.',
    folder: (path: string) => `The Components folder: ${path}`,
    named: 'This host has no Components folder. Its components are named when it starts.',
    without: 'Kuraa started without these. They are used again once it starts as usual.',
    none: 'None.',
    add: 'Add from a folder…',
    addGit: 'Add from a git repository…',
    addZip: 'Add from a zip file…',
    adding: 'Adding…',
    /** Adding from a git repository (0925): its address, the branch followed, the folder in it. */
    gitUrl: 'Address',
    gitUrlPlaceholder: 'https://github.com/you/component',
    gitBranch: 'Branch or version',
    gitBranchPlaceholder: 'main, else master',
    gitFolder: 'Folder in it',
    gitFolderPlaceholder: 'its top',
    gitAbout: 'A branch is followed; a version (a tag) is kept. It must hold the built component, as Kuraa builds nothing. A private repository is fetched with the token saved for its site, in Personal backup.',
    gitAdd: 'Add',
    cancel: 'Cancel',
    /** Where it came from (0925 §7). */
    fromGit: (url: string, branch: string, commit: string, version?: string) => `From ${url.replace(/^https?:\/\//, '').replace(/\.git$/, '')}, ${version ? `version ${version}` : `branch ${branch}`}, at ${commit.slice(0, 7)}`,
    keepAt: 'Version',
    newest: (branch: string) => `Newest on ${branch}`,
    fromZip: (name: string) => `From a zip file, ${name}`,
    fromFolder: 'From a folder',
    /** How it stands against its repository (0925 §5). */
    upToDate: (when: string) => `Up to date, checked ${when}.`,
    check: 'Check for updates',
    checking: 'Checking…',
    updateTo: (version: string) => `Update to ${version}`,
    updating: 'Updating…',
    updateFromZip: 'Update from a zip file…',
    notOffered: (why: string) => `Its newest commit is not offered: ${why}`,
    updated: (version: string) => `Updated to ${version}. Restart Kuraa to use it.`,
    zipTooLarge: (mb: number) => `The zip file is larger than ${mb} MB.`,
    choose: 'Choose a component’s folder',
    remove: 'Remove',
    version: (v: string) => `version ${v}`,
    by: (who: string) => `by ${who}`,
    homepage: 'Its page',
    funding: 'Support it',
    brings: { feature: 'a feature', format: 'a format', theme: 'a theme', style: 'a style (full access)', language: 'languages', device: 'devices', block: 'block drawings', client: 'its part in the page' } as Record<string, string>,
    bringsList: (things: string[]) => `Brings ${things.join(', ')}.`,
    /** The points of Kuraa's it needs, uses and offers, folded under this. */
    points: 'What it needs and offers',
    requiresList: (points: string[]) => `Requires ${points.join(', ')}.`,
    usesList: (points: string[]) => `Uses ${points.join(', ')} if there.`,
    providesList: (points: string[]) => `Offers ${points.join(', ')}.`,
    may: {
      'workspace.edit': 'change the workspace’s files',
      'workspace.header': 'change documents’ headers',
      'workspace.create': 'add files to the workspace',
      'workspace.move': 'move the workspace’s files',
      'workspace.delete': 'delete the workspace’s files',
      'workspace.live': 'open documents live, with every component’s part in them',
      'workspaces.styles': 'read the export styles of your other workspaces on this computer',
      'workspaces.own': 'read its own files (a codebook, say) in your other workspaces on this computer',
      'workspaces.read': 'read your workspaces on this device',
      'workspaces.edit': 'change files in your workspaces on this device',
  'you.styles': 'keep export styles as your own, offered in every workspace of yours',
      notify: 'tell you things',
      'notifications.read': 'read your notifications, of every workspace on this device',
      network: 'reach the internet',
      'server.web': 'answer at the server’s web address, with no one signed in',
      'server.requests': 'answer what the server’s people ask of it from their computers',
    } as Record<string, string>,
    mayList: (things: string[]) => `Can ${things.join(', ')}.`,
    runtimes: { node: 'computers', bare: 'phones' } as Record<string, string>,
    runsOn: (where: string[]) => `Runs on ${where.join(' and ')}.`,
    flag: 'Named when the host started.',
    notInUse: (why: string) => `Not in use: ${why}`,
    removeLater: 'Takes effect when Kuraa next starts.',
    removed: 'Removed. Takes effect when Kuraa next starts.',
    restart: 'Restart Kuraa',
    restarting: 'Restarting…',
    added: (label: string) => `${label} added. The page reloads to use it.`,
  }, 'elsewhere'),

  /** A credential a component asks for (0298): a key, a pairing, a token, one row for each. */
  credentials: messages('core', {
    /** Its name said once where what it is for ends with it (*Your CSL JSON file*). */
    yours: (what: string, credential: string) => `Your ${credentialOf(what, credential)}`,
    /** In its one line (1086): none added, and the button that shows its fields. */
    notConnected: 'Not connected',
    connect: 'Connect…',
    connectTo: (what: string) => `Connect ${what}…`,
    change: 'Change…',
    changeOf: (what: string) => `Change ${what}…`,
    kept: (name: string) => `Added: ${name}.`,
    /** The address entered with it (0873): the site it is for. */
    at: (address: string) => `For ${address}.`,
    remove: (credential: string) => `Remove ${lowered(credential)}`,
    removeAsk: (what: string, credential: string) => `Remove your ${credentialOf(what, credential)} from this computer? Your workspaces keep what they have.`,
    add: 'Add',
    adding: 'Checking…',
    about: 'Only on this computer, never in a workspace. Others add their own.',
    /** In a server device (0382, 0385): kept there, where whoever runs the server can read it. */
    aboutOnServer: 'On this server, for you only. Whoever runs the server can read it. Others add their own.',
    notHere: 'Can only be added on the computer running this host.',
    onComputers: 'Your computers share one.',
    notOnComputers: 'None of your computers shares one.',
    notOnServer: 'Add or change it in the Kuraa app on one of your computers.',
    shareNotHere: 'For this server only.',
  }, 'credentials'),

  /** A key or a pairing on all your computers (0206). */
  sharing: messages('core', {
    onAll: 'Use on all my computers',
    allow: (label: string) => `Allow this ${label} pairing on all my computers`,
    allowAbout: (label: string) => `${label} might refuse a pairing used on several computers.`,
  }, 'sharing'),

  /** Settings › Acknowledgments (0267): what each of the core's projects does in Kuraa (acknowledgments.ts names, links and licenses them; a component's say their own). */
  acknowledgments: messages('core', {
    groups: {
      editing: 'Writing and editing',
      together: 'Working together, and keeping versions',
      documents: 'Documents, search and reading aloud',
      fonts: 'Fonts',
      platform: 'Where Kuraa runs',
      programs: 'Programs Kuraa works with',
    },
    /** Beneath a group's heading, where it needs one. */
    groupNote: {
      programs: 'Not part of the app: each is used where it is installed. Some can be installed from Components.',
    } as { [group: string]: string },
    about: {
      vue: 'The app’s interface: every window, list and form.',
      reka: 'Menus, popovers and other controls that work from the keyboard and with a screen reader.',
      prosemirror: 'The document editor: the text, its structure and its marks.',
      codemirror: 'Editing code and plain text, highlighted by its Lezer parsers.',
      dragAndDrop: 'Dragging files, cards and outline items into place.',
      lucide: 'The icons a document can have, beside its title and in the sidebar.',
      pdfLib: 'Making and changing PDF files, such as putting your name in the details of those you export.',
      plex: 'The fonts a document is written in: IBM Plex Mono, Serif and Sans, by Mike Abbink at IBM with Bold Monday.',
      atkinson: 'Atkinson Hyperlegible Mono and Next, a document’s fonts made to be told apart letter by letter, by the Braille Institute with Applied Design Works.',
      courierPrime: 'A document’s typewriter font, made for screenplays, by Alan Dague-Greene for Quote-Unquote Apps.',
      literata: 'A document’s font for long reading, made for Google Play Books by TypeTogether.',
      sourceSerif: 'Source Serif 4, a document’s font, by Frank Grießhammer at Adobe.',
      charis: 'A document’s font, after Matthew Carter’s Bitstream Charter, by SIL International.',
      newsreader: 'A document’s font, made for reading the news on screens, by Production Type.',
      inter: 'A document’s sans serif, by Rasmus Andersson.',
      dmMono: 'A document’s monospaced font, made for DeepMind by Colophon Foundry.',
      draftingMono:'A document’s typewriter font, after the lettering of technical drawings, by Indestructible Type.',
      recursive: 'A sans serif and a monospaced font in one, from linear to casual, by Arrow Type.',
      fontsource: 'The fonts above other than IBM Plex, Source Serif and Drafting Mono, in their parts by writing system.',
      yjs: 'Edits by several people at once, merged without conflicts; y-prosemirror brings them into the editor.',
      hocuspocus: 'Carrying those edits between the app and its host.',
      libgit2: 'Every version of every file, kept as git history, through es-git (MIT).',
      hyperswarm: 'Your devices and the people you work with finding each other and connecting directly, peer to peer.',
      libsodium: 'The encryption of those connections.',
      opaque: 'Pairing two computers by a short code of words, which cannot be guessed from what passes between them.',
      webauthn: 'Signing in to a server with a passkey.',
      unified: 'Reading Markdown.',
      tauri: 'The desktop app, around the system’s own web view.',
      node: 'Running the host, on a computer or a server.',
      bare: 'Running the host on a phone.',
      git: 'The git program, used beside libgit2 where it is installed.',
    },
    /** A project's licence, beside its name: what it is, said to a screen reader and on pointing at it. */
    licence: 'Licence',
    /** Kuraa's own (0707, 0964), above the projects it rests on: its licence in a line, and the link to its source. */
    own: 'Kuraa is open source too, under the GNU AGPL.',
    source: 'Source code',
    /** Beside it, in a built copy (0965): the licences of everything Kuraa carries, in full, in one file. */
    licences: 'All licences',
  }, 'acknowledgments'),

  /** The Settings window (decision 0060): you, then this computer's host. */
  theme: messages('core', {
    legend: 'Theme',
    about: 'The app’s colours and fonts, for you, in this browser. A theme can’t run anything, so any is safe to add.',
    label: 'Theme',
    own: 'Kuraa Default',
    /** The themes that come with Kuraa beside its own (0558): its document's face and sizes, the app's colours. */
    kuraaSans: 'Kuraa Sans',
    kuraaSansAbout: 'Documents in Inter, a plain sans serif.',
    kuraaSerif: 'Kuraa Serif',
    kuraaSerifAbout: 'Documents in Literata, a serif for long reading.',
    kuraaDraft: 'Kuraa Draft',
    kuraaDraftAbout: 'Documents in IBM Plex Mono, a typewriter face.',
    yours: message('{label} (yours)', 'label'),
    hostGroup: 'Added to this host',
    yoursGroup: 'Yours, in this browser',
    remove: 'Remove this theme…',
    /** Asked before a theme of yours is removed (0560), as it cannot be undone. */
    removeAsk: message('Remove the theme “{label}”? This can’t be undone.', 'label'),
    removeOk: 'Remove theme',
    /** A save the theme editor makes after its theme is removed (as it is let go): not kept. */
    removed: 'it was removed',
    notAdded: message('That theme was not added: {problem}.', 'problem'),
    /** Beside Edit… (0566): a theme saved as a file, opened and added as one of yours. */
    fromFile: 'Add a theme from a file…',
    edit: 'Edit…',
    /** Edit…'s tooltip on a theme not one's own (0566): what it opens. */
    editNotYours: message('Edit a copy of {label}', 'label'),
    /** One of yours with colours that cannot be read yet (0559): kept as a draft, not in use. */
    draftNotInUse: (why: string) => `Its latest colours aren’t in use yet: ${why}.`,
    copyOf: message('{label} (copy)', 'label'),
    /** Light or dark, whatever the theme (0302). */
    scheme: 'Appearance',
    schemes: { light: 'Light', dark: 'Dark', system: 'System' },
  }, 'theme'),

  /** Settings › You › Language (0269): the language of the app's words, for this person in this browser. */
  language: messages('core', {
    legend: 'Language',
    about: 'The language of the app’s words, for you, in this browser. A language pack can make the app say anything, so add one only from someone you trust.',
    label: 'Language',
    yours: message('{label} (yours)', 'label'),
    add: 'Add a language pack from a file…',
    remove: 'Remove your pack for this language',
    notAdded: message('That language pack was not added: {problem}.', 'problem'),
    reloading: 'Opening the app again in this language…',
    coverage: message('{translated, number} of {total, number} messages translated. The rest are in English.', 'translated', 'total'),
    refused: message('{n, plural, one {One translation is not used} other {# translations are not used}}: the English is shown in its place.', 'n'),
    refusedItem: message('{component} › {key}: {problem}', 'component', 'key', 'problem'),
  }, 'language'),

  style: messages('core', {
    legend: 'Style',
    about: 'CSS added by the host’s owner. A style can change anything on the page, hide warnings and send what is shown elsewhere. Choose one only from someone you trust.',
    label: 'Style',
    none: 'None',
    chosen: 'This style can change anything on the page. Choose None if something looks wrong.',
    notHad: (why: string) => `That style couldn’t be loaded: ${why}.`,
    hostLegend: 'Styles',
    hostOwner: 'Each can change anything on the page, hide warnings and send what is shown elsewhere. Each person chooses whether to use one.',
    hostOthers: 'Added by the host’s owner. Each can change anything on the page, hide warnings and send what is shown elsewhere. None is used unless you choose it.',
  }, 'style'),
};

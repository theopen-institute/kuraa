// The client's words for the Settings window (0044): its sections, preferences, components (here and from
// elsewhere), features, the credentials they ask for, acknowledgments, theme, language and style. Each section made
// with `messages('core', …, '<section>')` (0269), so a language pack may give its plain strings; strings.ts puts
// them together as `S`.
import { message, messages } from '@kuraa-writer/language-kit';
import type { FeatureCategory } from '@kuraa-writer/feature-kit';
import { either, list, lowered, quote } from './wording.js';

export const settingsStrings = {
  settings: messages('core', {
    title: 'Settings',
    welcome: 'Welcome to Kuraa',
    /**
     * The welcome where this device keeps your work (0640): what Kuraa is, in place of a question asked by no one.
     * Your identity is made here as the welcome is saved (0637).
     */
    welcomeAbout: 'Your writing is kept on this device. Kuraa syncs it directly with your other devices and with the people you share a workspace with. No account is needed: your identity key is made here.',
    /** Above your name, email and colour in the welcome (0640). */
    welcomeYou: 'How others see you',
    /** Your recovery key, made with your identity and on this device only (0577). */
    welcomeRecovery: 'Kuraa made you a recovery key, kept on this device only. Save it somewhere else from Settings › You: if this device is lost, your recovery key is lost with it.',
    name: 'Your name',
    /** Your name changed in Settings, before it is saved (0292). */
    nameChangeAbout: 'Everyone in your workspaces will see the new name.',
    changeName: 'Change name',
    email: 'Email (optional)',
    colour: 'Cursor colour',
    /**
     * A setting of yours set differently on this device (0201, step 2), where your settings follow you (0205): offered
     * beside the setting as it is pointed at, and once set, said beneath it with a way back (0241).
     */
    setHere: 'Set differently on this device',
    setHereAbout: 'Changes here then stay on this device.',
    here: 'This device',
    hereAbout: 'Set differently on this device: a change to it here stays here.',
    otherDevicesUse: 'Your other devices use',
    otherDevicesNone: 'Your other devices have none set.',
    otherDevicesChoices: 'Your other devices use your usual choices.',
    useThat: 'Use that here too',
    useThose: 'Use those here too',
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
    haveKuraaAbout: 'Kuraa is on another computer or phone of yours, and you have it with you. It shows you four words to type here.',
    /**
     * The welcome in two parts (0854): making your identity here, and beneath Start writing, the way to the part for
     * someone who already uses Kuraa, where each way in is said plainly.
     */
    existing: 'I already use Kuraa',
    existingAbout: 'Sign in with another device, your recovery key or a server account.',
    existingQuestion: 'Use Kuraa as you already do',
    existingHow: 'Bring your identity to this device in one of these ways. Your name, settings and workspaces come with it.',
    signInQuestion: 'Sign in from another device',
    useServer: 'Use a server account',
    useServerAbout: 'You made an account on a Kuraa server, and it keeps your identity key for you. You sign in on its page with a passkey.',
    useServerHow: 'A server that offers accounts keeps your identity key for you. Type its address: its page opens in your browser, where you sign in, or make an account, with a passkey.',
    signInAbout: 'On the device holding your identity key, open Settings › You › Add a device…, and type the four words shown here.',
    /**
     * "I have my recovery key" (0806, step 3): a device with nothing of yours but that key, your servers found by it,
     * and asked, and an address asked for where none answers; or a link from someone in one of your workspaces (0828).
     */
    haveRecoveryKey: 'I have my recovery key',
    haveRecoveryKeyAbout: 'None of your other devices is at hand, but you saved your recovery key. Your work comes back from your servers, or from the people you share workspaces with.',
    recoverQuestion: 'Recover with your recovery key',
    recoverHow: 'Paste your recovery key. Your servers, and those keeping a device of yours, are found with it; your identity is recovered from what they keep, and your workspaces are copied from them.',
    recoverAddressLabel: 'Where to look (optional)',
    recoverAddressAbout: 'Where none of your servers answers by itself: one’s address, such as kuraa.example.org, or an invite link to one of your workspaces from someone in it.',
    recoverFound: (servers: string[], members: string[], workspaces: number) => {
      const where = [...servers, ...members.map((m) => `a device of ${m}’s`)];
      return `Found ${list(where)}${workspaces ? `, with ${workspaces === 1 ? 'one workspace' : `${workspaces} workspaces`} of yours` : ''}.`;
    },
    /** 0862: found, but no server of yours keeps your settings (a member's device keeps only workspaces, 0828). */
    recoverNoSettings: 'Your settings don’t come back from here: none of what answered keeps them, and only a server of yours does. Your workspaces come back; your preferences start afresh, and your credentials (sign-ins to other services) are entered again.',
    recoverAction: 'Recover',
    signingIn: 'Signing in…',
    signInNone: 'Nothing arrived that signs you in. Try again with new words.',
    newHere: 'I am new to Kuraa',
    signedInAs: (name: string) => `Signed in as ${name}`,
    bringing: 'Bringing your settings from your other device…',
    broughtAbout: 'Your name, email and colour come from your other devices, and stay in step with them.',
    /** Your workspaces on your other devices, offered as the welcome signs you in (0387). */
    yoursLegend: 'Your workspaces',
    /** Settings › You › Your workspaces, beneath their order (0484): those on your other devices, not here. */
    yoursElsewhere: 'On your other devices',
    yoursAbout: 'Tick those to copy to this device.',
    /** Where it would be copied from (0464): "from", so that it is not read as on this device already. */
    yoursOn: (on: string[], backups: string[] = []) => (on.length ? `from ${either(on)}` : `from your backup at ${backups[0] ?? ''}`),
    /** The same list in Settings › You, each with its own Copy here… (0376). */
    yoursHereAbout: 'On your other devices or backups, but not on this one. A workspace shows here once this device has synced with one that holds it. One opened from a folder and never shared shows once it syncs.',
    yoursCopy: 'Copy here…',
    /** How far this device has heard from your others (0461), under the list: why one may be missing. */
    yoursArriving: 'Your settings are still coming from your other device. Your workspaces show here once they arrive.',
    yoursConnected: (names: string[]) => `Connected to ${list(names)}. A workspace just added there can take a few minutes to show here.`,
    yoursNotConnected: (names: string[], ago: string | null) =>
      `Not connected to ${list(names)}${ago ? ` (last connected ${ago})` : ''}. A workspace added there since shows here once ${names.length > 1 ? 'one of them' : 'it'} is on.`,
    /**
     * In a browser signed in to a server (0467): the server cannot see your list of workspaces, so your other devices
     * are asked for it.
     */
    yoursAskAbout: 'This server can’t see which workspaces are on your other devices. Ask them.',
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
    /** Beneath Host in the list, where the host is elsewhere (0485): how many of this device's features are on. */
    deviceAbout: (on: number, n: number) => `${on} of ${n} features on`,
    document: 'Document',
    workspace: 'Workspace',
    /** This device's features (0417 §10) and the host's settings, one section (0485). */
    host: 'Host',
    /** Beneath Host in the list: whose it is. */
    thisComputer: 'This computer',
    elsewhere: 'Shown only',
    noDocument: 'Open a document to change its settings.',
    documentNone: 'This kind of document has no settings of its own.',
    noWorkspace: 'Open a workspace to change its settings.',
    /** At the foot of the list (0552): another workspace opened, Settings staying open on it. */
    switchWorkspace: 'Workspace',
    /** Beside the heading of the list, quietly: the release this device's host runs, or that it runs from the repository. */
    release: (version: string | null) => (version ? `Kuraa ${version}` : 'Kuraa, from the repository'),
    switchWorkspaceTitle: (key: string | null) => `Open another workspace, Settings staying open on it.${key ? ` Its key (${key} for the first) does the same.` : ''}`,
    name: 'Name',
    components: 'Components',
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
    date: 'Date',
    status: 'Status',
    keywords: 'Keywords',
    abstract: 'Abstract',
  }, 'fields'),

  preferences: messages('core', {
    title: 'Settings',
    you: 'You',
    connection: 'Host',
    connectionAbout: 'The host this app works with, and its access code.',
    host: 'This computer’s host',
    network: 'Other computers',
    syncHint: 'Shared workspaces sync directly with the other computers they are on, and through a server where they have one.',
    advanced: 'Advanced',
    bootstrap: 'Starting points (address:port, one per line)',
    bootstrapHelp: 'Where to start finding other computers. Leave empty to use the public ones; a private network names its own.',
    relays: 'Relays (one key per line)',
    relaysHelp: 'For a workspace on only two computers that cannot connect directly (some office, campus and phone networks). A relay’s key comes from kuraa relay; it cannot read what it passes on.',
    /** Where its settings are not this page's to change, and the hub gives no reason. */
    notYours: 'Other computers, limits on running code, new workspaces and saving: set by whoever runs this host.',
    /** What a host lets code do, to anyone but its owner (0201). */
    allows: 'What this host allows',
    allowsRun: (where: string, sandboxed: boolean) => `Code in documents runs${where ? ` ${where}` : ''}${sandboxed ? '' : ', not sandboxed'}.`,
    allowsNoRun: 'Code in documents doesn’t run here.',
    allowsNetwork: 'A workspace may ask for the network while its code runs.',
    allowsNoNetwork: 'Code never gets the network.',
    allowsWrite: 'A workspace may ask to write to its own folder.',
    allowsNoWrite: 'Code reads its workspace’s files, and never writes them.',
    allowsInstalls: 'Packages and tools may be installed.',
    /** The longest a run may take here (0137), in minutes; null: none. */
    allowsLongestRun: (minutes: number | null) => (minutes === null ? 'A run may take as long as it takes.' : minutes === 60 ? 'A run may take an hour at most.' : `A run may take ${minutes % 60 === 0 ? `${minutes / 60} hours` : `${minutes} minutes`} at most.`),
    allowsNoInstalls: 'Nothing may be installed.',
    running: 'Running code',
    run: 'Run R code in documents',
    where: 'Where code runs',
    onlyOne: 'The only one available',
    noEnvironment: 'No environment to run code in is loaded.',
    runsIn: (label: string) => `Code runs ${label}.`,
    installs: 'Let documents install packages and download tools',
    installsHint: 'Installs use the network, apart from your documents; the code in them never gets it this way.',
    /** Who may ask this computer to run their code (said "here": "for other devices" was read as running it on them). */
    runFor: 'Run code here for',
    runForHint: 'Devices of the workspace that cannot run code (a phone, a computer without Podman) can ask this computer to run it, sandboxed, while it is on. Only documents their person may read.',
    runForNobody: 'No one',
    runForOwn: 'My other devices',
    runForMembers: 'Everyone in the workspace',
    renderFor: 'Render here for',
    renderForHint: 'Devices of the workspace that cannot render a document (to PDF, say) can ask this computer to, while it is on. Only documents their person may read.',
    renderWhereCodeRuns: 'Render Markdown where code runs',
    renderWhereCodeRunsHint: 'Use the pandoc in Podman, as R Markdown does, rather than the built-in one: slower to start, with LaTeX for every PDF a header asks for.',
    limits: 'Limits for each document’s code',
    memory: 'Memory',
    cpus: 'CPUs',
    disk: 'Disk',
    limitsHint: 'Sizes such as 4g or 512m. Empty: the default shown.',
    mayAsk: 'What a workspace may ask for',
    mayAskHelp: 'A workspace asks for these in its settings file.',
    allowWrite: 'Let code change files in its own workspace',
    allowWriteHint: 'Code could then rewrite or delete anything in the workspace. Your history keeps earlier versions.',
    allowNetwork: 'Let code use the network',
    allowNetworkHint: 'Code could then send what it can read anywhere.',
    images: 'Other base images for R (one per line)',
    imagesHelp: 'Images a workspace may name for running R, besides the default, which needs none listed.',
    dataDir: 'Packages and tools folder',
    dataDirHint: 'Where packages and tools are kept, for all workspaces. Choose an empty folder: what is installed is not moved, but installed again as needed.',
    workspaces: 'New workspaces',
    /** Battery and data (0389): what this device saves, when its system asks, always, or never. */
    batteryAndData: 'Battery and data',
    batteryAndDataHint: 'Saving battery, Kuraa syncs and looks for your devices less often. Saving data, it downloads no updates and fetches only what it needs. Your edits still sync as soon as they can. When the system asks: in Low Power Mode or battery saver, or on a costly network.',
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
    savingFailed: (why: string) => `This could not be kept: ${why}`,
    saving: 'Saving',
    saveSeconds: 'Write to the file after a pause of (seconds)',
    versionSeconds: 'Save a version after a pause of (seconds)',
    gitProgram: 'Use the git program too',
    gitProgramHint: 'Where this computer has git installed, Kuraa also uses it for cloning, tidying old data, backups with your own sign-in, and signed versions. Off, Kuraa uses only its own git.',
    gitNoLibgit: 'Kuraa’s own git did not load here, so no workspace can open: see below for why.',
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
    themeUnsaved: (why: string) => `Your latest changes to the theme are not saved: ${why}. Change that, or discard them.`,
    fromFlag: (flag: string) => `Set by ${flag} on the command line.`,
    whereNew: 'Where new workspaces go',
    whereData: 'Where packages and tools are kept',
  }, 'preferences'),

  /** Settings › Host, Disk use (0742): what each workspace here takes on this computer's disk. */
  diskUse: messages('core', {
    legend: 'Disk use',
    hint: 'What each workspace takes on this device’s disk: its folder, with your files; its history, every version saved; and Kuraa’s records, who is in it and what this device keeps for it.',
    working: 'Adding it up…',
    failed: message('Could not add it up: {why}', 'why'),
    inAll: message('{size} in all, for {count, plural, one {# workspace} other {# workspaces}}.', 'size', 'count'),
    free: message('{free} free of {size} on this disk.', 'free', 'size'),
    /** What is kept of workspaces deleted or taken off, where there is no Trash (a phone): thirty days (0900). */
    kept: message('Kept of workspaces deleted or taken off, for 30 days: {size}.', 'size'),
    each: message('Each of the {count} workspaces', 'count'),
    workspace: 'Workspace',
    folder: 'Folder',
    folderHint: 'The workspace’s folder: your documents and files.',
    history: 'History',
    historyHint: 'Every version saved of the workspace, kept beside its folder, with its sealed copy for the other devices.',
    records: 'Records',
    recordsHint: 'Kuraa’s records for the workspace: who is in it, their keys and their order, and what this device keeps for it.',
    total: 'Total',
    none: '—',
    files: message('{count, plural, one {# file} other {# files}}', 'count'),
    versions: message('{count, plural, one {# version} other {# versions}}', 'count'),
    recordCount: message('{count, plural, one {# record} other {# records}}', 'count'),
  }, 'diskUse'),

  /** Settings › Host, beside Disk use (0756): past versions of large files kept on this device, or fetched when opened (experimental: 0803). */
  pastVersions: messages('core', {
    legend: 'Past versions of large files',
    hint: 'Earlier versions of files of 1 MB or more, such as PDFs and pictures. Kept on this device, it keeps the whole history. Fetched when opened, it lets go of those a device that keeps the whole history (a server, or someone’s computer) has shown it holds, fetches one back when you open it, and keeps it for 30 days after you last opened it. Either way, in a sealed workspace it carries, sealed and whole, what others read. Your files as they are now, and the history itself, always stay here. Fetched when opened is experimental: changed back to Kept on this device, it fetches every past version back.',
    kept: 'Kept on this device',
    fetched: 'Fetched when opened (experimental)',
    experimental: 'Experimental: this device relies on another that keeps the whole history for past versions it let go of. Changed back to Kept on this device, it fetches them all back.',
    letGo: message('{name}: {count, plural, one {# past version} other {# past versions}} ({size}) fetched when opened', 'name', 'count', 'size'),
    comingBack: message('{name}: {count, plural, one {# past version} other {# past versions}} ({size}) being fetched back', 'name', 'count', 'size'),
    opened: message('{name}: {count, plural, one {# past version} other {# past versions}} you opened lately ({size}) kept here, each for 30 days after you last opened it', 'name', 'count', 'size'),
    letGoOpened: 'Let them go now',
    failed: message('Could not change it: {why}', 'why'),
  }, 'pastVersions'),

  /** Settings › Workspace, Health (0744): what is wrong with the workspace, shown only then (0876); its owner's and admins'. */
  health: messages('core', {
    legend: 'Health',
    hint: 'What is wrong with this workspace, shown to its owner and admins only while it lasts.',
    /** 0862: no one else, no server and no backup keeps a copy: losing your devices loses it, recovery key or not. */
    yoursAlone: 'Only your own devices have a copy of this workspace. If you lose them all, it is gone, even with your recovery key. Add a server, or a personal backup, to keep a copy elsewhere.',
    versions: message('{count, plural, one {# version} other {# versions}}', 'count'),
    unsettled: message('Changes to who is in this workspace have been waiting since {since} for one of the owner’s devices to confirm them. They are confirmed once one is online.', 'since'),
    unsettledAwaiting: message('Changes to who is in this workspace have been waiting since {since} for one from the owner’s device that has not reached this device yet. It comes once a device that has it is online.', 'since'),
    tooLarge: 'This device has stopped taking in changes to who is in this workspace: its list of them has grown too large to work through.',
    proposed: 'Something in People is waiting for your decision.',
    recordsFast: message('{day, plural, one {# change} other {# changes}} to this workspace’s people, devices and permissions in the last day, more than in the whole week before ({week}). Each is kept for good on every device: check People for anything repeating.', 'day', 'week'),
    see: 'See People',
    notCarried: message('Kuraa couldn’t finish updating this workspace for this version: {what} ({why}). It tries again each time the workspace opens.', 'what', 'why'),
    /** 0868, step 6: a whole sealed copy that does not hold the whole history, another's or this device's own. */
    sealedRefused: message('{name}’s device sent its history with a part missing ({why}, at {at}), so this device stopped taking it in. Your files here are fine; {name}’s device has to repair its history before it can send it again.', 'name', 'at', 'why'),
    /** 0.34.2: the same changes read differently since an update (reading.ts). */
    rereadPeople: message('Since Kuraa was updated ({at}), this device reads who is in this workspace differently from the same changes: {change}. If that looks wrong, tell the owner.', 'at', 'change'),
    rereadIn: message('{names} now in', 'names'),
    rereadOut: message('{names} now out', 'names'),
    rereadRole: message('{names} in another role', 'names'),
    rereadOps: message('Since Kuraa was updated ({at}), {count, plural, one {# change} other {# changes}} to who may do what in this workspace count differently on this device. Who is in is the same.', 'at', 'count'),
    sealedNotWritten: message('This device could not send its history at {at}: a part was missing ({why}). Your files are fine, but your changes are not reaching anyone until its history is repaired.', 'at', 'why'),
    /** 0870: changes to the workspace itself signed by a server someone made their device, or keeps their identity on. */
    fromServers: 'Changes made through a server in the last 30 days. A server acts for the people who use Kuraa on it: if one of these was not really theirs, undo it in People and block that server.',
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
      sealed: 'sealed the workspace',
      'sealed-refs': 'switched the workspace to sealed refs',
    } as Record<string, string>,
    pastWrong: message('At {at}, a device that keeps every version sent wrong copies of old versions of large files this device does not keep. Kuraa is fetching them again from another.', 'at'),
    pastUnanswered: message('At {at}, no device that keeps every version answered for {count, plural, one {# old version} other {# old versions}} of large files this device does not keep. Kuraa keeps asking while one is online.', 'count', 'at'),
    pastLacking: message('{count, plural, one {# old version} other {# old versions}} of large files could not be fetched at {at}: no device reached has {count, plural, one {it} other {them}}.', 'count', 'at'),
    noWholeCopy: 'Some devices keep only the latest versions of large files, but no device is known to keep every version. Add a server: it keeps them all.',
    wholeKept: message('whole history kept on {names}', 'names'),
    /** Said after each line about past versions let go of (0803): fetching them when opened is experimental. */
    pastExperimental: '(Fetching old versions when opened is experimental.)',
    thisDevice: 'this device',
  }, 'health'),

  /** Settings › Workspace, How it is kept (0744): what the workspace is made of, layer by layer, counted. */
  kept: messages('core', {
    legend: 'How it is kept',
    hint: 'What the workspace is made of, layer by layer, each built on the one before: its files, every version of them, the records of who is in it, its people and rules, and how changes travel between its devices.',
    counting: 'Counting…',
    notCounted: 'This host does not count these yet.',
    details: 'Details',
    files: 'Files',
    filesAbout: 'The workspace’s folder, as you see it on the disk.',
    noFiles: 'No files yet.',
    documents: message('{count, plural, one {# document} other {# documents}}', 'count'),
    pictures: message('{count, plural, one {# picture} other {# pictures}}', 'count'),
    pdfs: message('{count, plural, one {# PDF} other {# PDFs}}', 'count'),
    data: message('{count, plural, one {# data file} other {# data files}}', 'count'),
    other: message('{count, plural, one {# other file} other {# other files}}', 'count'),
    inAll: message('{size} in all', 'size'),
    largest: 'The largest files',
    history: 'History',
    historyAbout: 'Every version of every file, kept beside the folder, so nothing saved is lost. Its size on this computer is in Settings › Host.',
    noHistory: 'Nothing saved yet.',
    historyLine: message('{count, plural, one {# version} other {# versions}} since {since}; {week} in the last week', 'count', 'since', 'week'),
    byWhom: 'Versions by each person',
    syncMerges: 'Versions that joined work from different devices are counted in all, not by person.',
    records: 'Records',
    recordsAbout: 'Signed statements of who is in the workspace, which devices are theirs and what each may do. Every device keeps them, and they are put in one order everyone agrees on.',
    recordsLine: message('{count, plural, one {# record} other {# records}}; {settled} of {inOrder} in the order settled', 'count', 'settled', 'inOrder'),
    noOrder: 'No order settled yet: the owner’s devices have not opened it since this version.',
    orderBegan: message('The order began {when}.', 'when'),
    checkpoints: message('Settled in {count, plural, one {# checkpoint} other {# checkpoints}}.', 'count'),
    byKind: 'Records by kind',
    kindRow: message('{held} here, {inOrder} settled, {week} in the last week', 'held', 'inOrder', 'week'),
    kinds: {
      vouch: 'Devices said to be someone’s',
      signs: 'Keys the devices sign with',
      'revoke-key': 'Devices taken out',
      'key-event': 'Changes to people’s identity keys',
      policy: 'Changes to people and permissions',
      checkpoint: 'Checkpoints of the order',
      link: 'Invite links',
      'revoke-link': 'Invite links closed or used',
      secret: 'Keys made anew after a removal',
      rekey: 'Which of those keys counts',
      ack: 'Devices saying what they hold',
      continues: 'Lost identity keys carried on',
      founded: 'The workspace founded again',
    } as Record<string, string>,
    people: 'People and permissions',
    peopleAbout: 'Who is in it, and the rules that say what they may change and read.',
    noPeople: 'No one but you: it does not sync with anyone yet.',
    peopleLine: message('{count, plural, one {# person} other {# people}} ({admins, plural, =0 {only the owner an admin} one {# admin besides the owner} other {# admins besides the owner}}), with {devices, plural, one {# device} other {# devices}}', 'count', 'admins', 'devices'),
    servers: message('{count, plural, one {# server} other {# servers}}', 'count'),
    rulesLine: message('{groups, plural, one {# group} other {# groups}}, {rules, plural, one {# rule} other {# rules}} for who changes what, {private, plural, one {# file or folder} other {# files or folders}} read by only some', 'groups', 'rules', 'private'),
    clashes: message('{count, plural, one {# change} other {# changes}} did not count, as another came first', 'count'),
    sync: 'Sync',
    syncAbout: 'How changes travel: from device to device directly, and to any server or online copy.',
    /** Its sealed work on refs of its own (0868), chosen as it was made: said experimental, as 0803's choice is. */
    sealedRefs: 'Sealed work travels on refs of its own, a git-native way that is experimental.',
    noSync: 'It does not sync: it is on this device alone.',
    connectedNow: message('{online} of {count, plural, one {# other device} other {# other devices}} connected now', 'online', 'count'),
    viaLan: message('{count} on this network', 'count'),
    viaInternet: message('{count} over the internet', 'count'),
    viaTunnel: message('{count} through another device', 'count'),
    network: {
      starting: 'This computer is still finding out how others can reach it.',
      open: 'Others can reach this computer directly.',
      router: 'Others reach this computer through its router.',
      hard: 'This network makes direct connections slow.',
      unreachable: 'This computer cannot reach others over the internet now.',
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
      hostAbout: 'On for everyone using this host. Only whoever runs it switches these.',
      workspace: 'Workspace',
      workspaceWho: 'everyone in it',
      workspaceAbout: 'On for everyone in the open workspace.',
      editing: 'Formatting',
      editingWho: 'as you type',
      editingAbout: 'Formatting as you type, on this device. Off, you edit the file’s text as written.',
      /** Where your settings follow you (0205). */
      editingAboutKept: 'Formatting as you type, on all your devices. Off, you edit the file’s text as written.',
      notHere: 'Not switched at this level',
    },
    forLevel: (label: string, level: string) => `${label} · ${level}`,
    editorTitle: (label: string, about: string) => (about ? `${label}: ${about}` : label),
    noWorkspace: 'Open a workspace to switch components for it.',
    workspaceMayNot: 'Only someone who may change the workspace’s settings turns its features on and off.',
    onlyEditor: 'The only editor in use: documents would have nothing to open them. Turn another on first.',
    /** A component the server keeping your identity set always on or off (0699). */
    setByServer: (server: string) => `Set by ${server || 'the server keeping your identity key'}, while it keeps your identity key`,
    /** A feature the workspace has on that this host lacks (0201). */
    featureMissing: 'On for this workspace, but this host doesn’t have it: it does nothing here.',
    /** How a feature stands with others (0146): what it requires, adds to, and what builds on it. */
    needs: (labels: string[]) => `Needs ${list(labels)}.`,
    /** Its part for the page written for another version of the contract (0189): not used, where before nothing said so. */
    otherVersion: (written: string, speaks: string) => `Written for another version of Kuraa (${written}; this one is ${speaks}): not used until one of them is updated.`,
    waitsFor: (labels: string[]) => `Needs ${list(labels)}: off until ${labels.length === 1 ? 'it is' : 'they are'} on.`,
    /** What a feature needs of the device that this one does not offer (0369): it is not used here, on whatever tier. */
    lacks: (labels: string[]) => `Needs ${list(labels)}, which this device does not offer: not used here.`,
    /** What the shell refused of a feature (0417 §2): keys others have, a surface it cannot place. */
    refused: (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}${/[.:]$/.test(text) ? '' : '.'}`,
    addsTo: (labels: string[]) => `Adds to ${list(labels)}.`,
    builtOnBy: (labels: string[]) => `${list(labels)} ${labels.length === 1 ? 'adds' : 'add'} to this.`,
    passedOver: (point: string, version: number, owner: string | null, offered: number[]) =>
      owner
        ? `Written for version ${version} of ${owner}’s ${point.slice(point.indexOf('.') + 1)}, which this ${owner} does not offer (it offers ${list(offered.map(String))}): not used.`
        : `Adds to ${point}, which no component here offers: not used.`,
    featureSettingsFor: (workspace: string) => `For everyone in ${quote(workspace)}`,
    featureSettingsYou: 'For you, on this device',
    featureSettingsYouKept: 'For you, on all your devices',
    /** A component's page (0585, step 2): everything about it, each level it is switched at with who decides. */
    page: {
      open: (label: string) => `${label}: where it is on, and its settings`,
      partOf: 'Part of',
      withIt: 'With it',
      whereOn: 'Where it is on',
      settings: 'Settings',
      keys: 'Your keys',
      thisComputer: 'On this computer',
      noLevel: 'Nothing switches it: it is on wherever this host has it.',
      thisDevice: 'This device',
      thisDeviceWho: 'here only',
      setByWorkspace: (workspace: string) => `Set by whoever may change “${workspace}”’s settings.`,
      /**
       * A person's feature (0657): your default, the list's switch; and its exceptions, for this device and for each
       * workspace here, each a choice of the default, on or off.
       */
      onForYou: 'On for you',
      except: 'Except',
      exceptAbout: 'Set it otherwise on this device, or in one workspace. This device’s choice comes first, then the workspace’s. Switching it in the list sets it the same everywhere again.',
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
      forPlaceAbout: 'Set these otherwise on this device, or in one workspace: only what you change there differs from everywhere else. This device’s settings come first, then the workspace’s.',
      everywhere: 'Everywhere',
      setThere: ' (set otherwise)',
      useDefaultHere: 'Use your default here',
      placeLabel: (feature: string) => `Where ${feature}’s settings are for`,
      notInUse: 'Any settings it has show here once it is on.',
      /** With no workspace open (0874): off because there is none to be on in. */
      notInUseNoWorkspace: 'Any settings it has show here once a workspace is open and it is on there.',
      deviceSettings: 'Its settings for this device are in Settings › Host.',
      toHost: 'Host ›',
      hostDecides: 'Which components this host has is decided by whoever runs it.',
    },
    /**
     * The list's tabs' lines (0592, step 3; tabs since 0614): whose each level's switches are. Needs attention, the
     * count at the head, pressed, shows only what keeps from working here.
     */
    parts: {
      /** The (?) beside the count at the list's head (0657): whose each tab's switches are, in place of a line under each. */
      youAbout: 'You: on or off for you, in every workspace. A feature’s page can set it otherwise for one workspace or this device.',
      deviceAbout: 'Device: on or off for this device only. Their settings are in Settings › Host.',
      workspaceAboutIn: (name: string) => `Workspace: on for everyone in “${name}” or for nobody, set by whoever may change its settings.`,
      workspaceAboutNone: 'Workspace: on for everyone in the open workspace or for nobody.',
      missing: 'On for the workspace, not on this host',
      attention: 'Needs attention',
      attentionAbout: 'Each of these keeps from working here, and says why.',
      /** Those that need what this device does not offer (0679): together at the tab's foot, folded at first. */
      lacking: 'Not for this device',
      lackingAbout: 'These need something this device does not offer, such as the system’s menu bar, so they are not used here. Each says what it needs; on a device that offers it, they work as set.',
      /** A person's feature set otherwise somewhere (0657): its switch in the list, mixed. */
      mixed: (label: string) => `${label}: set otherwise in some places. Its page says where; switching it here sets it the same everywhere.`,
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
    onHeadAbout: 'Each component’s switch where it is switched: for the open workspace, for you, or for this device. Its page shows every level.',
    /** The groups features are listed in (0585, step 4): their manifests' `category`, Other where one says none. */
    groups: {
      writing: 'Writing',
      organising: 'Organising',
      research: 'Research',
      code: 'Code and rendering',
      'reading-aloud': 'Reading aloud',
      'in-and-out': 'Bringing in and sending out',
      devices: 'Devices and copies',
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
    /** Settings › Host (0417 §10): its features, on or off here, and their settings for it. */
    deviceFeatures: 'This device',
    deviceFeaturesAbout: 'On or off for this device only.',
    deviceKeptHub: 'Kept by this device, with its name.',
    deviceKeptBrowser: 'Kept in this browser.',
    deviceNone: 'No feature here is this device’s to switch.',
    deviceOn: (label: string) => `${label} · on for this device`,
    /**
     * The slots (0417 §7): what fills each where more than one feature offers to, chosen for the workspace (Settings ›
     * Workspace) or for this device (Settings › Host). Kuraa's own is used where none is chosen.
     */
    slots: {
      workspace: 'Which does it',
      workspaceAbout: 'Where several features offer to do the same, which one this workspace uses.',
      device: 'Which does it here',
      deviceAbout: 'Where several features offer to do the same, which one this device uses.',
      mayNot: 'Only someone who may change the workspace’s settings chooses these.',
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
      formats: 'The kinds of document the app opens and edits. Turn formatting as you type off to edit the file’s text as written.',
      blocks: 'Fenced blocks (```mermaid) shown as the diagram or chart they describe.',
    },
    credentialYours: (name: string) => `Added: ${name}.`,
    credentialNone: 'Not added yet.',
    notSandboxed: ' · not sandboxed',
    unavailable: (why: string) => `Not available: ${why}`,
    noEnvironment: 'No environment is loaded, so no code runs here.',
    files: (ext: string) => `${ext} files`,
    blockLanguages: (languages: string[]) => `${languages.map((l) => `\`\`\`${l}`).join(', ')} blocks`,
    /** A feature's block renderers, said in its row (0585). */
    draws: (languages: string[]) => `Draws ${languages.map((l) => `\`\`\`${l}`).join(', ')} blocks.`,
    toolsOff: 'Downloading tools is off in this host’s settings.',
    toolSize: (mb: string) => `About ${mb} to download.`,
    toolReady: (mb: string) => `Downloaded: ${mb} on this computer.`,
    toolParts: (n: number, label: string) => (n ? ` ${n.toLocaleString()} ${label} added since.` : ''),
    toolBusy: { downloading: 'Downloading…', adding: 'Adding…', removing: 'Removing…' } as Record<string, string>,
    download: 'Download',
    downloadTitle: (label: string, mb: string) => `Download ${label} (about ${mb}) to this computer`,
    remove: 'Remove',
    removeTitle: (label: string) => `Remove ${label} from this computer. Documents that need it are made without it until it is downloaded again.`,
    failed: (why: string) => `Did not work: ${why}`,
  }, 'components'),

  features: messages('core', {
    /** Turned on or off for the workspace (Settings › Components, 0095). */
    turnedOn: (label: string) => `${label} is on for this workspace.`,
    turnedOff: (label: string) => `${label} is off for this workspace. What it made is kept.`,
    closePanel: (label: string) => `Close ${label}`,
    failed: (label: string, why: string) => `${label}: ${why}`,
    /** Keys refused (0417 §2: the one keyboard map), as Settings › Components says them. */
    keysRefused: (keys: string, label: string, by: string) => `${keys} does not do ${label}: ${by} has those keys.`,
  }, 'features'),

  /** Settings › Components, components from elsewhere (0196, step 8): from packages, in the Components folder or named when the host starts. */
  elsewhere: messages('core', {
    /** Your components (0925): those not part of Kuraa, added from a git repository, a zip file or a folder, managed here. */
    title: 'Your components',
    about: 'Components not part of Kuraa, added from a git repository, a zip file or a folder. Each can read every document and act as you: add only what you trust.',
    folder: (path: string) => `The Components folder: ${path}`,
    named: 'This host has no Components folder: its components are named when it starts.',
    without: 'Started without components from elsewhere: none of these are in use until the app starts as usual.',
    none: 'None.',
    add: 'Add from a folder…',
    addGit: 'Add from a git repository…',
    addZip: 'Add from a zip file…',
    adding: 'Adding…',
    /** Adding from a git repository (0925): its address, the branch followed, the folder in it. */
    gitUrl: 'Address',
    gitUrlPlaceholder: 'https://github.com/you/component',
    gitBranch: 'Branch',
    gitBranchPlaceholder: 'main, else master',
    gitFolder: 'Folder in it',
    gitFolderPlaceholder: 'its top',
    gitAbout: 'The branch holds the built component, as its author releases it: Kuraa installs its files as they are, and never runs anything from the repository to build it. A private repository is fetched with the token Kuraa keeps for its site (Personal backup).',
    gitAdd: 'Add',
    cancel: 'Cancel',
    /** Where it came from (0925 §7). */
    fromGit: (url: string, branch: string, commit: string) => `From ${url.replace(/^https?:\/\//, '').replace(/\.git$/, '')}, branch ${branch}, at ${commit.slice(0, 7)}`,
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
    updated: (version: string) => `Updated to ${version}: in use when Kuraa restarts.`,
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
    usesList: (points: string[]) => `Uses ${points.join(', ')} where there.`,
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
      network: 'reach the internet',
    } as Record<string, string>,
    mayList: (things: string[]) => `May ${things.join(', ')}.`,
    runtimes: { node: 'computers', bare: 'phones' } as Record<string, string>,
    runsOn: (where: string[]) => `Runs on ${where.join(' and ')}.`,
    flag: 'Named when the host started.',
    notInUse: (why: string) => `Not in use: ${why}`,
    removed: 'Removed. Still in use until Kuraa restarts.',
    restart: 'Restart Kuraa',
    added: (label: string) => `${label} added: the page loads again to use it.`,
  }, 'elsewhere'),

  /** A credential a component asks for (0298): a key, a pairing, a token, one row for each. */
  credentials: messages('core', {
    yours: (what: string, credential: string) => `Your ${what} ${lowered(credential)}`,
    kept: (name: string) => `Added: ${name}.`,
    /** The address entered with it (0873): the site it is for. */
    at: (address: string) => `For ${address}.`,
    remove: (credential: string) => `Remove ${lowered(credential)}`,
    removeAsk: (what: string, credential: string) => `Remove your ${what} ${lowered(credential)} from this computer? What your workspaces already hold stays.`,
    add: 'Add',
    adding: 'Checking…',
    about: 'Kept on this computer only, never in a workspace. Others add their own.',
    /** In a server device (0382, 0385): kept there, where whoever runs the server can read it. */
    aboutOnServer: 'Kept on this server for you only, never in a workspace. Whoever runs the server can read it. Others add their own.',
    notHere: 'Added on the computer running this host, while it is not open to the network.',
    /** In a browser signed in to a server (0539): one kept on your computers alone. */
    notOnServerShort: 'Not available while signed in to a server.',
    onComputers: 'Your computers share one.',
    notOnComputers: 'None of your computers shares one.',
    notOnServer: (feature: string) => `Not available while signed in to a server: it is kept sealed in your settings, for your computers alone, so this server cannot read it, and ${feature} here goes without it. Add or change it in the Kuraa app on one of your computers.`,
    shareNotHere: 'Kept for this server only. Sharing with your computers is not available while signed in to a server: use the Kuraa app on one of them.',
    shareNotHereBoth: 'Kept for this server only. Your computers share one of their own, sealed so this server cannot read it; sharing is not available while signed in to a server.',
  }, 'credentials'),

  /** A key or a pairing on all your computers (0206). */
  sharing: messages('core', {
    onAll: 'Use on all my computers',
    about: 'Your other computers use it too; only they can read it. Off, they forget it and this one keeps it.',
    allow: (label: string) => `Allow this ${label} pairing on all my computers`,
    allowAbout: (label: string) => `${label} may count each computer as a separate device, and refuse a pairing used on several.`,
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
  }, 'acknowledgments'),

  /** The Settings window (decision 0060): you, then this computer's host. */
  theme: messages('core', {
    legend: 'Theme',
    about: 'The app’s colours and fonts, in this browser, for you only. A theme cannot run anything, so any theme is safe to add.',
    label: 'Theme',
    own: 'Kuraa Default',
    /** The themes that come with Kuraa beside its own (0558): its document's face and sizes, the app's colours. */
    kuraaSans: 'Kuraa Sans',
    kuraaSansAbout: 'A document in Inter, a plain sans serif, neutral and modern.',
    kuraaSerif: 'Kuraa Serif',
    kuraaSerifAbout: 'A document in Literata, a serif made for long reading on screens, its titles too.',
    kuraaDraft: 'Kuraa Draft',
    kuraaDraftAbout: 'A document in IBM Plex Mono, a typewriter’s face: it reads as a draft, and asks for writing, not polish.',
    /** Kuraa Default's (0567): its faces. */
    ownAbout: 'A document in Recursive, a little monospaced, its titles in Literata; the app in Inter.',
    yours: message('{label} (yours)', 'label'),
    hostGroup: 'Added to this host',
    yoursGroup: 'Yours, in this browser',
    remove: 'Remove this theme…',
    /** Asked before a theme of yours is removed (0560), as it cannot be undone. */
    removeAsk: message('Remove the theme “{label}”? This can’t be undone, though a copy saved as a file can be added again with Add a theme from a file….', 'label'),
    removeOk: 'Remove theme',
    /** A save the theme editor makes after its theme is removed (as it is let go): not kept. */
    removed: 'it was removed',
    notAdded: message('That theme was not added: {problem}.', 'problem'),
    /** Beside Edit… (0566): a theme saved as a file, opened and added as one of yours. */
    fromFile: 'Add a theme from a file…',
    edit: 'Edit…',
    /** Edit…'s tooltip on a theme not one's own (0566): what it opens. */
    editNotYours: message('{label} can’t be changed: edit a theme of your own, based on it', 'label'),
    /** One of yours with colours that cannot be read yet (0559): kept as a draft, not in use. */
    draftNotInUse: (why: string) => `Its latest colours are kept as a draft, not in use until they can be read: ${why}. Edit… to change them.`,
    copyOf: message('{label} (copy)', 'label'),
    /** Light or dark, whatever the theme (0302). */
    scheme: 'Appearance',
    /** The button beside Edit… that drops the choice down (0302), saying which it is. */
    schemeButton: message('Appearance · {choice}', 'choice'),
    schemes: { light: 'Light', dark: 'Dark', system: 'System' },
  }, 'theme'),

  /** Settings › You › Language (0269): the language of the app's words, for this person in this browser. */
  language: messages('core', {
    legend: 'Language',
    about: 'The language of the app’s words, in this browser, for you only. A language pack cannot run anything, but it can make the app say anything: add one only from someone you trust. Words it lacks are shown in English.',
    label: 'Language',
    builtIn: message('{label} (built in)', 'label'),
    yours: message('{label} (yours)', 'label'),
    add: 'Add a language pack from a file…',
    remove: 'Remove your pack for this language',
    notAdded: message('That language pack was not added: {problem}.', 'problem'),
    reloading: 'Opening the app again in this language…',
    coverage: message('{translated, number} of the {total, number} messages loaded here are translated; the rest are in English.', 'translated', 'total'),
    refused: message('{n, plural, one {One translation is not used} other {# translations are not used}}: the English is shown in its place.', 'n'),
    refusedItem: message('{component} › {key}: {problem}', 'component', 'key', 'problem'),
  }, 'language'),

  style: messages('core', {
    legend: 'Style',
    about: 'Styles are CSS the host’s owner added. Unlike a theme, a style can change anything on the page, hide the app’s warnings and send what is shown elsewhere: choose one only from someone you trust.',
    label: 'Style',
    none: 'None',
    chosen: 'This style can change anything on the page, including the app’s warnings. Choose None if something looks wrong.',
    notHad: (why: string) => `That style could not be had: ${why}.`,
    hostLegend: 'Styles',
    hostOwner: 'You added these styles. Each can change anything on the page, hide the app’s warnings and send what is shown elsewhere. Each person chooses whether to show one, in Settings › You.',
    hostOthers: 'The host’s owner added these styles. Each can change anything on the page, hide the app’s warnings and send what is shown elsewhere. None is shown unless you choose it.',
  }, 'style'),
};

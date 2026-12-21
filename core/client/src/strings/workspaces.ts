// The client's words for workspaces (0044): naming one, adding and opening one, switching between them, what keeps
// one from syncing, and their order and keys in Settings › You. Each section made with
// `messages('core', …, '<section>')` (0269), so a language pack may give its plain strings; strings.ts puts them
// together as `S`.
import { message, messages } from '@kuraa-writer/language-kit';
import { either, quote } from './wording.js';

export const workspacesStrings = {
  /** Renaming the workspace for everyone in it (0061). */
  workspaceName: messages('core', {
    prompt: 'Rename this workspace for everyone',
    rename: 'Rename',
    renamed: (name: string) => `Renamed to ${quote(name)} for everyone.`,
  }, 'workspaceName'),

  addWorkspace: messages('core', {
    title: 'Add a workspace',
    how: 'How',
    newFolder: 'New folder',
    join: 'Invite link',
    folder: 'Existing folder',
    /** A git repository by its address (0788): one of your backups brings that workspace back; any other, a copy. */
    repository: 'Repository',
    newAbout: 'A new folder. Every version is kept as you work.',
    joinAbout: 'Paste an invite link, or type the four words read to you.',
    /** How the workspace a link is for is read (0073, step 5), said before joining. */
    reading: { open: 'Its owner and its servers can read everything in it.', readers: 'End-to-end encrypted. Each file is read only by the people chosen for it.', owner: 'End-to-end encrypted, but its owner can read everything in it.' } as Record<'open' | 'readers' | 'owner', string>,
    /** Opened from a workspace's People to join it again (0730): only a link for it is taken. */
    rejoinTitle: (name: string) => `Join ${name} again`,
    rejoinAbout: 'Paste the new invite link, or type the four words read to you.',
    folderAbout: 'A folder on this computer. Every version is kept from now on.',
    repositoryAbout: 'Copies a git repository into a new folder. A backup of one of your workspaces brings that workspace back.',
    repositoryAddress: 'Address',
    repositoryPlaceholder: 'https://github.com/you/notes',
    needsAddress: 'Paste the address of a git repository.',
    copyButton: 'Copy',
    copyingButton: 'Copying…',
    /** A link for a workspace this computer has a copy of, founded again (0688): whether that copy continues there. */
    goOnAsk: (name: string) => `This link is for a new copy of ${name}, started by someone who claimed ownership of it. Move your copy over? It leaves the old workspace for good. Do this only if you trust who sent you the link.`,
    /** 0753: the claim's notice is here, so it is named. */
    joinClaimAsk: (claimant: string, claim: string) => `${claim} Move your copy over to ${claimant}’s? It leaves the old workspace for good. Do this only if you trust who sent you the link.`,
    goOnButton: 'Move my copy over',
    link: 'Invite link, or four words',
    linkPlaceholder: 'kuraa-invite:…  or  maple guitar sunset ocean',
    name: 'Name',
    namePlaceholder: 'Writings',
    progress: {
      pairing: 'Getting the invite link from the other computer…',
      waiting: 'Waiting for another workspace to be added…',
      looking: 'Looking for a computer with the workspace…',
      lettingIn: 'Found one. Connecting…',
      copying: (from?: string) => (from ? `Copying the workspace from ${from}…` : 'Copying the workspace…'),
      opening: 'Opening it…',
      /** Making a new one: each step as it begins, so that what holds it up is seen (a server, or a site). */
      making: 'Making the folder…',
      syncing: 'Setting up sync…',
      server: (name: string) => `Sending it to ${name}…`,
      serverAbout: 'Your server is copying the workspace.',
      backup: (site: string) => `Making its backup on ${site}…`,
      /** Seconds a step has taken, once it is more than a few. */
      seconds: (n: number) => `${n} s`,
    },
    /**
     * How far a copy is, from git's word on it (`Receiving objects:  45% (450/1000), 12.30 MiB | 1.20 MiB/s`): its
     * percentage, with the size where it says one; the stage named where it is not the download itself. Null where it
     * says nothing of how far.
     */
    howFar: (said?: string): string | null => {
      const m = /^([A-Za-z ]+):\s+(\d+)%/.exec(said ?? '');
      if (!m) return null;
      const size = /([\d.]+ [KMG]iB)/.exec(said!)?.[1];
      const stage = m[1]!.trim().toLowerCase();
      if (stage === 'receiving objects') return size ? `${m[2]}%, ${size}` : `${m[2]}%`;
      return `${stage} ${m[2]}%`;
    },
    /** Said once looking takes a while (0876): what keeps a first connection from being made, where there is no server (0867). */
    stillLooking: 'Still looking. A computer with the workspace needs Kuraa open. If one has, the network may be blocking direct connections, which a server on the workspace gets around.',
    slowNetwork: 'This network is slow to connect. It can take a minute or two.',
    needsName: 'Name the workspace.',
    needsLink: 'Paste the invite link, or type the four words.',
    creating: 'Creating…',
    joining: 'Joining…',
    create: 'Create',
    joinButton: 'Join',
    chooseFolder: 'Choose a folder…',
    /** Your servers, each a box under the name, ticked where new workspaces go to it (0442). */
    addServer: (name: string) => `Add “${name}”`,
    addServerAbout: 'Keeps it in sync while your devices are off. It can read everything in it.',
    /** Made, but a server ticked was not reached or refused (0442): said before the workspace opens. */
    serversFailed: 'The workspace is made, but not every server took it:',
    serverFailed: (name: string, why: string) => `${name}: ${why}`,
    serversRetry: 'Try again later with Add a server… in Workspace settings.',
    /** A repository made for its backup (0466), a box under the name where a token for its site is kept. */
    backupAbout: (site: string) => `A private repository on ${site}, made for this workspace.`,
    /** Made, but a repository ticked was not (0466): said before the workspace opens. */
    backupsFailed: 'The workspace is made, but not its backup:',
    backupFailed: (label: string, why: string) => `${label}: ${why}`,
    backupsRetry: 'Add one later in Settings › Components › Personal backup.',
    /** Made sealed (0914): its owner's choice as it is made, off at first, experimental; unsealed otherwise. */
    sealed: 'End-to-end encrypted (experimental)',
    sealedAbout: 'Each file is read only by the people chosen for it, and servers can’t read it. Can’t be undone. Without it, the owner and the servers can read everything.',
    open: 'Open the workspace',
  }, 'addWorkspace'),

  openFolder: messages('core', {
    choose: 'Choose a workspace folder',
    // The same words as the desktop app's dialog (apps/tauri/src-tauri/src/strings.rs).
    useAsk: (name: string) => `Use ${quote(name)} as a workspace?`,
    useDetail: (items: number) =>
      `Kuraa keeps every version of the files in it${items ? `, starting with the ${items === 1 ? 'item' : `${items} items`} already there` : ''}.`,
    use: 'Use this folder',
    opened: (name: string) => `Opened ${quote(name)}.`,
    // A copy of another device's workspace (0696): opened as this computer's own, never as that device.
    copyYours: (name: string, device: string | null) =>
      `${quote(name)} was copied from ${device ? quote(device) : 'another computer of yours'}. Open it as this computer’s own copy? It syncs with your other computers as a new one.`,
    asYours: 'Open as this computer’s',
    copyTheirs: (name: string, whose: string | null) =>
      `${quote(name)} is a copy of ${whose ? `${whose}’s workspace` : 'a workspace'}, which you are not in. To work in it, ask for an invite link. Or claim ownership of it, or make a copy of your own that syncs with no one.`,
    asClaim: 'Claim ownership…',
    copyListed: (name: string, listedAs: string) =>
      `${quote(name)} is a copy of ${quote(listedAs)}, already in your list. Open it as a separate workspace? It won’t sync with ${quote(listedAs)}.`,
    copyDuplicate: (name: string, of: string) =>
      `${quote(name)} is a duplicate of the folder at ${of}. Open it as a separate workspace? It won’t sync with the original.`,
    asOwn: 'Make a copy…',
    /** The box under Make a copy… and Duplicate… (0914): the copy made sealed; unsealed otherwise. */
    sealedBox: 'End-to-end encrypted (experimental): servers can’t read it. Without it, the owner and the servers can read everything.',
  }, 'openFolder'),

  workspaceSwitcher: messages('core', {
    cannotOpen: ' (cannot open)',
    /** Not open as a newer Kuraa last opened it (0644). */
    needsNewer: ' (needs a newer Kuraa)',
    /**
     * Being copied here (0376, 0467), by its step: what its turning sync icon says when pointed at (0562, in place of
     * words after its name, 0534), so a copy that takes a while is seen to go on, or to wait for your other device. One
     * merely opening is not marked (0917).
     */
    copyStep: (step: string, howFar: string | null) => {
      if (step === 'looking') return 'Finding your other device…';
      if (step === 'letting-in') return 'Connecting…';
      if (step === 'copying') return howFar ? `Downloading ${howFar}…` : 'Downloading…';
      return 'Opening…';
    },
    /**
     * A copy still waiting for its history (0846), and what for, as far as this device can tell (the trial of 0868): said
     * under the workspace's name and in this menu, until it has come.
     */
    waiting: 'Still being copied',
    /** Not waiting (0961): a server that carries it sealed, which can never read it (0757). */
    sealedHere: 'End-to-end encrypted',
    /** After its name in this menu, for the same. */
    sealedHereAfter: ' (end-to-end encrypted)',
    waitingFor: (why: 'room' | 'policy' | 'arriving' | 'devices' | 'key' | 'sealed', from: string[] = []) => {
      if (why === 'room') return 'This device is almost out of space. Free some up and the copy carries on.';
      if (why === 'arriving') return 'Its history is coming in.';
      // Its sealed history here, its key not given it yet (0961).
      if (why === 'key') return 'Here, but locked. It opens once another of its devices has Kuraa open.';
      if (why === 'sealed') return 'This server can’t read it. Open it on a member’s own device.';
      if (why === 'policy' && from.length) return `Waiting for ${either(from)} to have Kuraa open.`;
      return 'Waiting for another of its devices to have Kuraa open.';
    },
    /**
     * How far it has come (0927): what is here of what there is, both in the whole's unit, what is here rounded down,
     * so that it says all only once all has come ("120 of 480 MB").
     */
    cameOf: (came: number, of: number) => {
      const [unit, name] = of >= 1024 ** 3 ? [1024 ** 3, 'GB'] : of >= 1024 ** 2 ? [1024 ** 2, 'MB'] : [1024, 'KB'];
      const tenths = of / unit < 10;
      const down = (n: number) => (tenths ? (Math.floor((n / unit) * 10) / 10).toFixed(1) : String(Math.floor(n / unit)));
      const whole = tenths ? (Math.round((of / unit) * 10) / 10).toFixed(1) : String(Math.round(of / unit));
      return `${came >= of ? whole : down(came)} of ${whole} ${name}`;
    },
    /** Connected, and nothing of it has come for a while (0927). */
    stalled: (quietMs: number) => {
      const m = Math.floor(quietMs / 60_000);
      const h = Math.floor(m / 60);
      const since = m < 1 ? 'half a minute' : m < 2 ? 'a minute' : h < 1 ? `${m} minutes` : h < 2 ? 'an hour' : `${h} hours`;
      return `Nothing has arrived for ${since}. It carries on by itself.`;
    },
    /** All of it here, being put in place (0927). */
    allCame: 'All here. Opening…',
    /** Its folder is kept by a cloud storage service (0103). */
    inCloud: (service: string) => ` (in ${service})`,
    add: 'Add a workspace…',
    allSettings: 'Settings…',
    /**
     * Where none of your computers holding it answers, or none holds it, it comes from its servers (0789), then from its
     * backup (0445).
     */
    openHereAsk: (name: string, on: string[], backups: string[] = []) => {
      const what = `Download ${quote(name)}`;
      if (!on.length) return `${what} from your backup at ${backups[0] ?? ''}?`;
      const from = either(on);
      const off = on.length > 1 ? 'none of them is' : 'it is not';
      if (backups.length) return `${what} from ${from}, or from your backup at ${backups[0]} if ${off} on?`;
      return `${what} from ${from}, or from the workspace’s server if ${off} on?`;
    },
    openHere: 'Download',
    copying: (name: string, from: string) => `Downloading ${quote(name)} from ${from}…`,
    /** The same, once the copy says how it is going: asking your devices (on a server, as you confirm), connecting, how far. */
    copyingStep: (name: string, from: string, step: string | null, howFar: string | null, backup?: string, servers?: string) => {
      // Your computers not answering, its servers looked for (0789).
      if (servers && step === 'looking') return `Downloading ${quote(name)} from the server ${servers}, as ${from} is not on…`;
      if (servers && step === 'letting-in') return `Downloading ${quote(name)}: connecting to ${servers}…`;
      // Looking for your computer, not yet copying from it (0782): what it comes from instead where it is off.
      if (step === 'looking') return backup ? `Downloading ${quote(name)}: looking for ${from}, else your backup at ${backup}…` : `Downloading ${quote(name)}: looking for ${from}… It needs Kuraa open.`;
      if (step === 'letting-in') return `Downloading ${quote(name)}: connecting to ${from}…`;
      if (step === 'copying') return `Downloading ${quote(name)} from ${from}${howFar ? `: ${howFar}` : '…'}`;
      if (step === 'opening') return `Opening ${quote(name)}…`;
      return `Downloading ${quote(name)} from ${from}…`;
    },
    /** `waiting`: copied from a server that carries it sealed (0757, 0789), its files still to come. */
    copied: (name: string, backup?: string, waiting?: boolean) => (backup
      ? `${quote(name)} is on this device now, from your backup at ${backup}.`
      : waiting
        ? `${quote(name)} is on this device now. Its files arrive once another of its devices is on.`
        : `${quote(name)} is on this device now.`),
  }, 'workspaceSwitcher'),

  /** What keeps a workspace from syncing as it should (0377): the light beside its name, and its row in the workspaces' menu. */
  syncTrouble: messages('core', {
    /** Where to look said once (0924): not where the error says it already. */
    online: (error: string) => `Your personal backup did not sync: ${error}${/[.!?…]$/.test(error) ? '' : '.'} Kuraa will try again${error.includes('Settings ›') ? '.' : '. If this lasts, check Settings › Components › Personal backup.'}`,
    /** A failure that may pass, being tried again (0782): nothing to do yet. */
    onlineRetrying: (error: string) => `Your personal backup did not sync. Trying again: ${error}${/[.!?…]$/.test(error) ? '' : '.'}`,
    removed: 'This device was removed from the workspace and no longer syncs. Ask an admin for a new invite link.',
    newer: (device: string) => `${device} runs a newer Kuraa. Update Kuraa here to sync with it.`,
    /** Every server on an older Kuraa (0995): one of yours, yours to update; another's, not (said in red). */
    yourServerOlder: (server: string) => `Your server ${server} runs an older Kuraa, so this device can’t sync with it. Update it in Settings › You › Your servers.`,
    serverOlder: (server: string) => `The server ${server} runs an older Kuraa. This device can’t sync with it until whoever runs it updates it.`,
    /** Since it was first seen without your latest work (0890): not that it took nothing since, but not all of it. */
    /** The server, not a person's device on it (0920): said as what keeps the workspace. */
    serverBehind: (server: string, since: string) => `The server ${server} has been missing some of your work since ${since}. Kuraa keeps sending it.`,
    serverFull: (server: string) => `The server ${server} has stopped taking in work. Its disk is nearly full.`,
    noServer: (since: string) => `No server or other device has connected since ${since}. This device may have been removed from the workspace.`,
    keyAwaited: 'Some work shared with you can’t open here yet. It opens once someone else it is shared with is online.',
    /** Work held back for part of the workspace's policy no device online holds (0899, R2); `branch` null: work in a space. */
    policyAwaited: (device: string, branch: string | null, since: string) => `Work from ${device}${branch ? ` on ${branch}` : ''} has been waiting since ${since} for a permissions change to reach this device. It comes in once a device that has it is online.`,
    /** The light's words for what clicking it does. */
    more: 'Click to try again and see more.',
    /** A workspace not open: clicking its warning opens it. */
    open: 'Click to open it.',
  }, 'syncTrouble'),

  /** How a workspace's syncing stands, as its light shows it (0662): the first line of the light's tooltip. */
  syncHealth: messages('core', {
    good: 'Syncing: all is well.',
    delayed: 'Syncing is delayed or uneven.',
    failing: 'Syncing is failing.',
    offline: 'Offline. Your work syncs once this computer is back online.',
  }, 'syncHealth'),

  /** Settings › You › Your workspaces (0463, 0532): their order, which their keys follow. */
  workspaceKeys: messages('core', {
    legend: 'Your workspaces',
    /** The list to arrange, beneath the section's legend (0484). */
    order: 'Workspace order and keys',
    about: 'The first nine in the menu open with ⌘1 to ⌘9 (Ctrl on Windows and Linux, ⌃⌘ in a browser on a Mac). An unticked workspace stays on this device, out of the menu. Your other devices follow.',
    intro: 'Drag to reorder. Untick to leave one out of the menu.',
    drag: 'Drag to change where it is in the menu',
    up: message('Move {name} up', 'name'),
    down: message('Move {name} down', 'name'),
    /** The box at a row's right (0880): ticked, the workspace is in the menu. */
    inMenu: message('{name} in the workspaces menu', 'name'),
    notHere: 'A browser keeps Ctrl with a number for its tabs. The Kuraa app has these keys.',
  }, 'workspaceKeys'),
};
